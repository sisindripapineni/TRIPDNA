from collections import defaultdict, deque
from flask import Blueprint,request,jsonify
import re
from threading import Lock
import time
from models import db,Checklist,Notification,PushToken,get_utc_now
from routes.auth_routes import get_current_user_from_token
from services.push_service import (
    get_fcm_v1_endpoint,
    get_firebase_admin_status,
    send_test_notification_to_user,
)
account_bp=Blueprint('account',__name__)
_PUSH_TEST_LOCK = Lock()
_PUSH_TEST_WINDOWS = defaultdict(deque)
PUSH_TEST_LIMIT = 5
PUSH_TEST_WINDOW_SECONDS = 300


def _clear_push_rate_limits():
    with _PUSH_TEST_LOCK:
        _PUSH_TEST_WINDOWS.clear()
@account_bp.route('/checklist',methods=['GET','POST'])
def checklist():
    u=get_current_user_from_token()
    if not u:return jsonify(error='Unauthorized'),401
    if request.method=='GET': return jsonify(items=[i.to_dict() for i in Checklist.query.filter_by(user_id=u.id).order_by(Checklist.id).all()])
    data=request.get_json(silent=True) or {}; name=data.get('name','')
    if not isinstance(name,str) or not name.strip() or len(name)>150: return jsonify(error='Invalid item name'),400
    cat=data.get('category','Essentials')
    if cat not in ['Documents','Electronics','Essentials','Clothes','Health']: return jsonify(error='Invalid category'),400
    i=Checklist(user_id=u.id,item_name=name.strip(),category=cat,completed=False); db.session.add(i);db.session.commit()
    return jsonify(item=i.to_dict()),201
@account_bp.route('/checklist/<int:item_id>',methods=['PUT','DELETE'])
def checklist_item(item_id):
    u=get_current_user_from_token()
    if not u:return jsonify(error='Unauthorized'),401
    i=Checklist.query.filter_by(user_id=u.id,id=item_id).first()
    if not i:return jsonify(error='Not found'),404
    if request.method=='DELETE': db.session.delete(i);db.session.commit();return jsonify(ok=True)
    d=request.get_json(silent=True) or {}
    if not isinstance(d.get('completed'),bool):return jsonify(error='completed must be boolean'),400
    i.completed=d['completed'];db.session.commit();return jsonify(item=i.to_dict())
@account_bp.get('/notifications')
def notifications():
    u=get_current_user_from_token()
    if not u:return jsonify(error='Unauthorized'),401
    return jsonify(notifications=[n.to_dict() for n in Notification.query.filter_by(user_id=u.id).order_by(Notification.timestamp.desc()).limit(100).all()])
@account_bp.put('/notifications/read')
def read_notification():
    u=get_current_user_from_token()
    if not u:return jsonify(error='Unauthorized'),401
    q=Notification.query.filter_by(user_id=u.id);d=request.get_json(silent=True) or {}
    if 'id' in d:q=q.filter_by(id=d['id'])
    q.update({'is_read':True});db.session.commit();return jsonify(ok=True)


def _valid_fcm_token(val):
    if not isinstance(val, str):
        return False
    cleaned = val.strip()
    if not (20 <= len(cleaned) <= 512):
        return False
    return bool(re.fullmatch(r'[A-Za-z0-9:_\-=.]+', cleaned))


@account_bp.get('/notifications/push/status')
def push_status():
    u = get_current_user_from_token()
    if not u:
        return jsonify(error='Unauthorized'), 401
    active = PushToken.query.filter_by(user_id=u.id, is_active=True).order_by(PushToken.updated_at.desc()).all()
    admin_info = get_firebase_admin_status()
    return jsonify({
        'registered': len(active) > 0,
        'active_count': len(active),
        'fcm_protocol': 'http_v1',
        'admin_sdk_ready': admin_info['ready'],
        'admin_sdk_status': admin_info['status'],
        'endpoint': get_fcm_v1_endpoint(),
        'devices': [t.to_safe_dict() for t in active],
    }), 200


@account_bp.post('/notifications/push/register')
def push_register():
    u = get_current_user_from_token()
    if not u:
        return jsonify(error='Sign in to register web push notifications.'), 401
    data = request.get_json(silent=True) or {}
    token = (data.get('token') or '').strip()
    if not _valid_fcm_token(token):
        return jsonify(error='Valid FCM registration token is required.'), 400

    platform = str(data.get('platform') or 'web').strip()[:40] or 'web'
    ua = str(request.headers.get('User-Agent') or '')[:255] or None
    now = get_utc_now()

    existing = PushToken.query.filter_by(token=token).first()
    if existing:
        existing.user_id = u.id
        existing.platform = platform
        existing.user_agent = ua
        existing.is_active = True
        existing.updated_at = now
        record = existing
    else:
        record = PushToken(
            user_id=u.id,
            token=token,
            platform=platform,
            user_agent=ua,
            is_active=True,
            created_at=now,
            updated_at=now,
        )
        db.session.add(record)

    db.session.commit()
    return jsonify({
        'registered': True,
        'fcm_protocol': 'http_v1',
        'device': record.to_safe_dict(),
    }), 200


@account_bp.route('/notifications/push/unsubscribe', methods=['POST', 'DELETE'])
def push_unsubscribe():
    u = get_current_user_from_token()
    if not u:
        return jsonify(error='Unauthorized'), 401
    data = request.get_json(silent=True) or {}
    token = (data.get('token') or '').strip()

    q = PushToken.query.filter_by(user_id=u.id, is_active=True)
    if token:
        q = q.filter_by(token=token)
    rows = q.all()
    now = get_utc_now()
    for row in rows:
        row.is_active = False
        row.updated_at = now
    db.session.commit()
    return jsonify({
        'unsubscribed': True,
        'deactivated_count': len(rows),
    }), 200


@account_bp.post('/notifications/push/test')
def push_test_notification():
    u = get_current_user_from_token()
    if not u:
        return jsonify(error='Sign in to send a test notification.'), 401

    now = time.monotonic()
    with _PUSH_TEST_LOCK:
        bucket = _PUSH_TEST_WINDOWS[u.id]
        while bucket and bucket[0] < now - PUSH_TEST_WINDOW_SECONDS:
            bucket.popleft()
        if len(bucket) >= PUSH_TEST_LIMIT:
            return jsonify(
                status='rate_limited',
                error=f'Rate limit reached ({PUSH_TEST_LIMIT} test notifications per 5 minutes). Please wait before retrying.',
            ), 429
        bucket.append(now)

    # Strictly scoped to `u.id` (never trusts client-supplied user_id or arbitrary device tokens)
    payload, status_code = send_test_notification_to_user(u.id)
    return jsonify(payload), status_code
