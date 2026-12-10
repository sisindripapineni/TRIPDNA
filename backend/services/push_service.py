"""Firebase Admin SDK integration for Firebase Cloud Messaging HTTP v1 delivery.

Uses GOOGLE_APPLICATION_CREDENTIALS and FIREBASE_PROJECT_ID exclusively on the backend.
Never logs, returns, or exposes private service-account fields or raw device tokens.
"""
import os
import threading

import firebase_admin
from firebase_admin import credentials, exceptions as fb_exceptions, messaging

DEFAULT_FIREBASE_PROJECT_ID = 'tripdna-62593'
FCM_V1_ENDPOINT_TEMPLATE = 'https://fcm.googleapis.com/v1/projects/{project_id}/messages:send'

_INIT_LOCK = threading.Lock()


def get_fcm_v1_endpoint(project_id=None):
    pid = (project_id or os.getenv('FIREBASE_PROJECT_ID') or DEFAULT_FIREBASE_PROJECT_ID).strip()
    return FCM_V1_ENDPOINT_TEMPLATE.format(project_id=pid)


def reset_firebase_admin_for_tests():
    """Safely tear down initialized Firebase Admin apps during isolated unit tests."""
    with _INIT_LOCK:
        for app_instance in list(firebase_admin._apps.values()):
            try:
                firebase_admin.delete_app(app_instance)
            except Exception:
                pass


def _resolve_credential_path():
    raw = (os.getenv('GOOGLE_APPLICATION_CREDENTIALS') or '').strip().strip('"').strip("'")
    if not raw:
        return None, 'not_configured'

    candidates = [raw]
    if not raw.endswith('.json.json') and raw.lower().endswith('.json'):
        candidates.append(f'{raw}.json')

    for candidate in candidates:
        if os.path.isfile(candidate):
            return candidate, 'ok'

    return None, 'credential_file_missing'


def init_firebase_admin():
    """Lazily and safely initialize Firebase Admin SDK using service account certificate."""
    project_id = (os.getenv('FIREBASE_PROJECT_ID') or DEFAULT_FIREBASE_PROJECT_ID).strip()

    with _INIT_LOCK:
        if firebase_admin._apps:
            try:
                return firebase_admin.get_app(), {
                    'ready': True,
                    'status': 'ready',
                    'project_id': project_id,
                    'protocol': 'http_v1',
                }
            except Exception:
                pass

        cred_path, state = _resolve_credential_path()
        if state == 'not_configured':
            return None, {
                'ready': False,
                'status': 'not_configured',
                'project_id': project_id,
                'protocol': 'http_v1',
                'error': 'GOOGLE_APPLICATION_CREDENTIALS is not configured on the server.',
            }
        if state == 'credential_file_missing' or not cred_path:
            return None, {
                'ready': False,
                'status': 'credential_file_missing',
                'project_id': project_id,
                'protocol': 'http_v1',
                'error': 'Firebase service account JSON file could not be located on disk.',
            }

        try:
            cert = credentials.Certificate(cred_path)
            app = firebase_admin.initialize_app(cert, {'projectId': project_id} if project_id else None)
            return app, {
                'ready': True,
                'status': 'ready',
                'project_id': project_id,
                'protocol': 'http_v1',
            }
        except Exception:
            return None, {
                'ready': False,
                'status': 'init_error',
                'project_id': project_id,
                'protocol': 'http_v1',
                'error': 'Failed to initialize Firebase Admin SDK cleanly.',
            }


def get_firebase_admin_status():
    """Return safe, credential-free Admin SDK readiness status."""
    _app, status = init_firebase_admin()
    return {
        'ready': bool(status.get('ready')),
        'status': status.get('status', 'unavailable'),
        'project_id': status.get('project_id', DEFAULT_FIREBASE_PROJECT_ID),
        'protocol': 'http_v1',
    }


def send_fcm_v1_notification(
    device_token,
    title,
    body,
    link_url='./notifications',
    extra_data=None,
    project_id=None,
):
    """Send a push notification via Firebase Admin SDK (FCM HTTP v1 API)."""
    tok = (device_token or '').strip()
    if not tok:
        return {
            'sent': False,
            'status': 'invalid_token',
            'protocol': 'http_v1',
            'should_deactivate': False,
            'error': 'Missing device token.',
        }

    app, status_info = init_firebase_admin()
    if not app:
        return {
            'sent': False,
            'status': status_info.get('status', 'not_configured'),
            'protocol': 'http_v1',
            'endpoint': get_fcm_v1_endpoint(project_id),
            'should_deactivate': False,
            'error': status_info.get('error', 'Firebase Admin SDK is not initialized.'),
        }

    data_payload = {'url': str(link_url or './notifications')[:300]}
    if isinstance(extra_data, dict):
        for k, v in extra_data.items():
            if k and v is not None:
                data_payload[str(k)[:40]] = str(v)[:300]

    webpush_cfg = None
    if str(link_url or '').startswith('https://'):
        webpush_cfg = messaging.WebpushConfig(
            fcm_options=messaging.WebpushFcmOptions(link=str(link_url)[:300])
        )

    msg = messaging.Message(
        token=tok,
        notification=messaging.Notification(
            title=str(title or 'TripDNA Travel Briefing')[:120],
            body=str(body or '')[:400],
        ),
        data=data_payload,
        webpush=webpush_cfg,
    )

    try:
        message_id = messaging.send(msg, app=app)
        return {
            'sent': True,
            'status': 'submitted_to_fcm',
            'protocol': 'http_v1',
            'message_id': str(message_id),
            'should_deactivate': False,
        }
    except (messaging.UnregisteredError, messaging.SenderIdMismatchError):
        return {
            'sent': False,
            'status': 'unregistered',
            'protocol': 'http_v1',
            'error_code': 'UNREGISTERED',
            'should_deactivate': True,
            'error': 'Device registration token is expired or unregistered.',
        }
    except fb_exceptions.InvalidArgumentError as exc:
        msg_low = str(exc).lower()
        is_bad_tok = 'registration token' in msg_low or 'invalid token' in msg_low
        return {
            'sent': False,
            'status': 'unregistered' if is_bad_tok else 'invalid_argument',
            'protocol': 'http_v1',
            'error_code': 'INVALID_ARGUMENT',
            'should_deactivate': is_bad_tok,
            'error': 'Invalid FCM registration token.' if is_bad_tok else 'Rejected FCM message payload.',
        }
    except messaging.QuotaExceededError:
        return {
            'sent': False,
            'status': 'quota_exceeded',
            'protocol': 'http_v1',
            'error_code': 'QUOTA_EXCEEDED',
            'should_deactivate': False,
            'error': 'Firebase Cloud Messaging quota exceeded.',
        }
    except messaging.ThirdPartyAuthError:
        return {
            'sent': False,
            'status': 'auth_error',
            'protocol': 'http_v1',
            'error_code': 'THIRD_PARTY_AUTH_ERROR',
            'should_deactivate': False,
            'error': 'Web push / VAPID authentication error from FCM.',
        }
    except Exception:
        return {
            'sent': False,
            'status': 'unavailable',
            'protocol': 'http_v1',
            'error_code': 'FCM_SEND_FAILED',
            'should_deactivate': False,
            'error': 'Unable to submit push notification to FCM HTTP v1.',
        }


def send_test_notification_to_user(
    user_id,
    title='TripDNA Test Notification',
    body='Your Firebase Cloud Messaging HTTP v1 push channel is active.',
    link_url='./notifications',
):
    """Send an FCM HTTP v1 notification strictly to `user_id`'s own active tokens in Supabase."""
    from models import db, PushToken, get_utc_now

    tokens = PushToken.query.filter_by(user_id=user_id, is_active=True).order_by(
        PushToken.updated_at.desc()
    ).all()

    admin_state = get_firebase_admin_status()
    if not tokens:
        return {
            'status': 'no_registered_devices',
            'protocol': 'http_v1',
            'admin_sdk_ready': admin_state['ready'],
            'admin_sdk_status': admin_state['status'],
            'attempted': 0,
            'submitted_count': 0,
            'deactivated_count': 0,
            'failed_count': 0,
            'delivery_note': 'No active registered push devices found for your account.',
        }, 400

    if not admin_state['ready']:
        return {
            'status': admin_state['status'],
            'protocol': 'http_v1',
            'admin_sdk_ready': False,
            'admin_sdk_status': admin_state['status'],
            'attempted': len(tokens),
            'submitted_count': 0,
            'deactivated_count': 0,
            'failed_count': len(tokens),
            'error': 'Firebase Admin SDK credentials are not ready on the server.',
        }, 503

    submitted = 0
    deactivated = 0
    failed = 0
    results_summary = []
    now = get_utc_now()

    for row in tokens:
        res = send_fcm_v1_notification(
            row.token,
            title=title,
            body=body,
            link_url=link_url,
            extra_data={'kind': 'test_notification'},
        )
        if res.get('sent'):
            submitted += 1
        else:
            failed += 1
            if res.get('should_deactivate'):
                row.is_active = False
                row.updated_at = now
                deactivated += 1
        results_summary.append({
            'device_id': row.id,
            'status': res.get('status'),
            'deactivated': bool(res.get('should_deactivate')),
        })

    if deactivated > 0:
        db.session.commit()

    overall_status = (
        'submitted' if submitted == len(tokens)
        else ('partial' if submitted > 0 else 'failed')
    )
    http_code = 200 if submitted > 0 else 502

    return {
        'status': overall_status,
        'protocol': 'http_v1',
        'admin_sdk_ready': True,
        'admin_sdk_status': admin_state['status'],
        'attempted': len(tokens),
        'submitted_count': submitted,
        'deactivated_count': deactivated,
        'failed_count': failed,
        'devices': results_summary,
        'delivery_note': (
            f'Submitted to FCM HTTP v1 for {submitted} device(s). '
            'FCM acceptance means Google accepted the payload; actual browser display depends on device online status and OS permission.'
            if submitted > 0
            else 'FCM HTTP v1 rejected the registered device token(s). Expired tokens have been deactivated automatically.'
        ),
    }, http_code
