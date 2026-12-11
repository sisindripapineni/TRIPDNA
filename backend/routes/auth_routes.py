from collections import defaultdict
import datetime
import os
import secrets
from threading import Lock
from time import monotonic

from firebase_admin import auth as fb_auth
from flask import Blueprint, current_app, jsonify, request
import jwt
from werkzeug.security import check_password_hash, generate_password_hash

from models import User, db
from services.email_service import get_email_provider_status, send_otp_email
from services.otp_service import (
    OTP_COOLDOWN_SECONDS,
    OTP_TTL_SECONDS,
    OtpRateLimitError,
    generate_unique_username,
    issue_otp_challenge,
    normalize_email,
    rollback_failed_delivery_challenge,
    validate_password_strength,
    verify_otp_challenge,
)
from services.push_service import init_firebase_admin

auth_bp = Blueprint('auth', __name__)

_RATE_LOCK = Lock()
_LOGIN_FAILURES = defaultdict(list)       # key: ip|identifier -> [timestamps]
_NONEXISTENT_COOLDOWN = {}                # key: purpose|email -> last_ts
LOGIN_MAX_FAILURES = 10
LOGIN_WINDOW_SECONDS = 900                # 15 minutes


def clear_auth_rate_limits():
    """Clear in-memory auth rate limiters during isolated test runs."""
    with _RATE_LOCK:
        _LOGIN_FAILURES.clear()
        _NONEXISTENT_COOLDOWN.clear()


def _client_ip():
    fwd = (request.headers.get('X-Forwarded-For') or '').split(',')[0].strip()
    return (fwd or request.remote_addr or 'unknown')[:64]


def _check_login_rate_limit(key):
    now = monotonic()
    cutoff = now - LOGIN_WINDOW_SECONDS
    with _RATE_LOCK:
        recent = [ts for ts in _LOGIN_FAILURES[key] if ts > cutoff]
        _LOGIN_FAILURES[key] = recent
        return len(recent) >= LOGIN_MAX_FAILURES


def _record_login_failure(key):
    with _RATE_LOCK:
        _LOGIN_FAILURES[key].append(monotonic())


def _clear_login_failures(key):
    with _RATE_LOCK:
        _LOGIN_FAILURES.pop(key, None)


def _check_dummy_cooldown(email, purpose):
    now = monotonic()
    k = f'{purpose}|{email}'
    with _RATE_LOCK:
        prev = _NONEXISTENT_COOLDOWN.get(k)
        if prev is not None and (now - prev) < OTP_COOLDOWN_SECONDS:
            wait_s = int(OTP_COOLDOWN_SECONDS - (now - prev)) + 1
            raise OtpRateLimitError(
                f'Please wait {wait_s} seconds before requesting another verification code.',
                retry_after_seconds=wait_s,
            )
        _NONEXISTENT_COOLDOWN[k] = now


def _utc_now():
    return datetime.datetime.now(datetime.timezone.utc)


def _is_oauth_only_hash(password_hash):
    return not password_hash or str(password_hash).startswith('!oauth_only:')


def generate_token(user_id, role, token_version=1, remember_me=True):
    ttl = datetime.timedelta(days=30 if remember_me else 1)
    payload = {
        'user_id': user_id,
        'role': role,
        'ver': int(token_version or 1),
        'exp': _utc_now() + ttl,
    }
    return jwt.encode(payload, current_app.config['JWT_SECRET_KEY'], algorithm='HS256')


def get_current_user_from_token():
    auth_header = request.headers.get('Authorization')
    if not auth_header or not auth_header.startswith('Bearer '):
        return None
    token = auth_header.split(' ', 1)[1].strip()
    try:
        data = jwt.decode(token, current_app.config['JWT_SECRET_KEY'], algorithms=['HS256'])
        user = User.query.get(data['user_id'])
        if not user:
            return None
        if int(data.get('ver', 1)) != int(getattr(user, 'token_version', 1) or 1):
            return None
        return user
    except Exception:
        return None


def _issue_session_response(user, message, remember_me=True, status_code=200, extra=None):
    user.last_login_at = _utc_now()
    db.session.commit()
    token = generate_token(
        user.id,
        user.role,
        token_version=getattr(user, 'token_version', 1),
        remember_me=bool(remember_me),
    )
    body = {
        'message': message,
        'token': token,
        'user': user.to_dict(),
        'remember_me': bool(remember_me),
        'expires_in_seconds': 30 * 86400 if remember_me else 86400,
    }
    if extra:
        body.update(extra)
    return jsonify(body), status_code


def _verify_google_id_token(id_token):
    """Verify Firebase Authentication ID token exclusively on Flask backend."""
    app_instance, status = init_firebase_admin()
    if not app_instance or not status.get('ready'):
        return None, (
            jsonify({
                'error': 'Google Authentication is unavailable because Firebase Admin SDK credentials are not configured on the server.',
                'error_code': 'firebase_not_configured',
            }),
            503,
        )
    try:
        decoded = fb_auth.verify_id_token(id_token, app=app_instance, check_revoked=True)
    except Exception:
        return None, (
            jsonify({'error': 'Invalid or expired Google sign-in token. Please try signing in again.'}),
            401,
        )

    uid = str(decoded.get('uid') or decoded.get('sub') or '').strip()
    email = normalize_email(decoded.get('email') or '')
    email_verified = bool(decoded.get('email_verified'))
    if not uid or not email:
        return None, (jsonify({'error': 'Google token did not provide a valid account email.'}), 400)
    if not email_verified:
        return None, (jsonify({'error': 'Your Google email must be verified before signing in.'}), 401)

    picture = str(decoded.get('picture') or '').strip()
    if picture and not picture.startswith('https://'):
        picture = ''

    return {
        'uid': uid,
        'email': email,
        'name': str(decoded.get('name') or '').strip()[:120],
        'picture': picture[:500] if picture else '',
    }, None


def _mask_email(email):
    if '@' not in email:
        return '***'
    local, dom = email.split('@', 1)
    if len(local) <= 2:
        masked_local = local[0] + '*'
    else:
        masked_local = f'{local[:2]}***{local[-1]}'
    return f'{masked_local}@{dom}'


@auth_bp.route('/auth/capabilities', methods=['GET'])
def auth_capabilities():
    """Return safe runtime auth provider readiness flags (no credentials)."""
    email_status = get_email_provider_status()
    _app, fb_status = init_firebase_admin()
    return jsonify({
        'email_otp_enabled': bool(email_status['configured']),
        'email_provider': email_status['provider'],
        'recommended_free_email_provider': email_status['recommended_free_provider'],
        'google_auth_enabled': bool(fb_status.get('ready')),
        'otp_cooldown_seconds': OTP_COOLDOWN_SECONDS,
        'otp_expires_seconds': OTP_TTL_SECONDS,
    }), 200


# ── Legacy Unverified Signup Blocked ───────────────────────────────────────────

@auth_bp.route('/register', methods=['POST'])
@auth_bp.route('/signup', methods=['POST'])
@auth_bp.route('/auth/signup', methods=['POST'])
def register():
    """Disable legacy direct signup so email OTP verification cannot be bypassed."""
    return jsonify({
        'error': 'Direct unverified signup is disabled. Complete 6-digit email verification via /api/auth/register/request-otp and /api/auth/register/verify-otp.',
        'error_code': 'email_verification_required',
    }), 403


# ── Production OTP-Verified Registration ───────────────────────────────────────

@auth_bp.route('/auth/register/request-otp', methods=['POST'])
def register_request_otp():
    data = request.get_json() or {}
    full_name = str(data.get('full_name') or '').strip()
    email = normalize_email(data.get('email') or '')
    password = data.get('password')
    confirm_password = data.get('confirm_password')
    terms_accepted = bool(data.get('terms_accepted'))
    privacy_accepted = bool(data.get('privacy_accepted', terms_accepted))

    if len(full_name) < 2 or len(full_name) > 120:
        return jsonify({'error': 'Please enter your full name (2–120 characters).'}), 400
    if not email:
        return jsonify({'error': 'Please enter a valid email address.'}), 400
    if not isinstance(password, str) or password != confirm_password:
        return jsonify({'error': 'Password and confirm password must match.'}), 400

    pw_ok, _score, pw_issues = validate_password_strength(password)
    if not pw_ok:
        return jsonify({'error': ' '.join(pw_issues)}), 400

    if not (terms_accepted and privacy_accepted):
        return jsonify({'error': 'You must accept the Terms of Service and Privacy Policy.'}), 400

    email_status = get_email_provider_status()
    if not email_status['configured']:
        return jsonify({
            'error': 'Real email verification service is not configured on the server yet.',
            'error_code': 'email_service_not_configured',
            'recommended_free_provider': email_status['recommended_free_provider'],
        }), 503

    try:
        # Uniform enumeration protection: do not reveal if email already has a TripDNA account
        existing = User.query.filter_by(email=email).first()
        if existing:
            _check_dummy_cooldown(email, 'register')
            return jsonify({
                'message': 'If your email is eligible for a new account, a 6-digit verification code has been sent.',
                'cooldown_seconds': OTP_COOLDOWN_SECONDS,
                'expires_in_seconds': OTP_TTL_SECONDS,
            }), 200

        now_iso = _utc_now().isoformat()
        pending_payload = {
            'full_name': full_name,
            'email': email,
            'password_hash': generate_password_hash(password),
            'country': str(data.get('country') or 'India')[:100],
            'budget_pref': str(data.get('budget_pref') or 'Moderate')[:50],
            'travel_style': str(data.get('travel_style') or 'Solo Traveler')[:50],
            'terms_accepted_iso': now_iso,
            'privacy_accepted_iso': now_iso,
        }
        challenge, otp_code = issue_otp_challenge(
            current_app.config['SECRET_KEY'],
            email=email,
            purpose='register',
            payload_dict=pending_payload,
            request_ip=_client_ip(),
        )
    except OtpRateLimitError as exc:
        resp = jsonify({'error': exc.message, 'retry_after_seconds': exc.retry_after_seconds})
        resp.headers['Retry-After'] = str(exc.retry_after_seconds)
        return resp, 429

    delivery = send_otp_email(
        to_email=email,
        purpose='register',
        otp_code=otp_code,
        recipient_name=full_name,
        expires_minutes=OTP_TTL_SECONDS // 60,
    )
    if not delivery.get('ok'):
        rollback_failed_delivery_challenge(challenge)
        code = 503 if delivery.get('status') == 'not_configured' else 502
        return jsonify({
            'error': delivery.get('error') or 'Failed to deliver verification email.',
            'error_code': delivery.get('status') or 'email_delivery_failed',
        }), code

    return jsonify({
        'message': 'If your email is eligible for a new account, a 6-digit verification code has been sent.',
        'cooldown_seconds': OTP_COOLDOWN_SECONDS,
        'expires_in_seconds': OTP_TTL_SECONDS,
    }), 200


@auth_bp.route('/auth/register/verify-otp', methods=['POST'])
def register_verify_otp():
    data = request.get_json() or {}
    email = normalize_email(data.get('email') or '')
    otp_code = data.get('otp')
    remember_me = bool(data.get('remember_me', True))

    if not email:
        return jsonify({'error': 'Valid email and 6-digit verification code are required.'}), 400

    ok, result_or_err, status = verify_otp_challenge(
        current_app.config['SECRET_KEY'],
        email=email,
        purpose='register',
        raw_otp=otp_code,
    )
    if not ok:
        return jsonify({'error': result_or_err}), status

    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'Invalid or expired verification code.'}), 400

    now = _utc_now()
    full_name = str(result_or_err.get('full_name') or 'Traveler').strip()[:120]
    user = User(
        username=generate_unique_username(full_name, email),
        full_name=full_name,
        email=email,
        password_hash=result_or_err['password_hash'],
        role='user',
        email_verified=True,
        auth_provider='password',
        country=result_or_err.get('country') or 'India',
        budget_pref=result_or_err.get('budget_pref') or 'Moderate',
        travel_style=result_or_err.get('travel_style') or 'Solo Traveler',
        terms_accepted_at=now,
        privacy_accepted_at=now,
        token_version=1,
    )
    db.session.add(user)
    db.session.commit()

    return _issue_session_response(
        user,
        'Email verified. Travel passport created!',
        remember_me=remember_me,
        status_code=201,
    )


# ── Password Login ─────────────────────────────────────────────────────────────

@auth_bp.route('/login', methods=['POST'])
@auth_bp.route('/auth/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    raw_identifier = data.get('email')
    password = data.get('password')
    remember_me = bool(data.get('remember_me', True))

    if not isinstance(raw_identifier, str) or not isinstance(password, str):
        return jsonify({'error': 'Invalid credentials.'}), 401

    ident = raw_identifier.strip()
    ident_lower = ident.lower()
    rate_key = f'{_client_ip()}|{ident_lower[:80]}'
    if _check_login_rate_limit(rate_key):
        return jsonify({'error': 'Too many failed sign-in attempts. Please wait 15 minutes or use Forgot Password.'}), 429

    user = User.query.filter(
        (User.email == ident_lower) | (User.email == ident) | (User.username == ident)
    ).first()

    if not user or _is_oauth_only_hash(user.password_hash) or not check_password_hash(user.password_hash, password):
        _record_login_failure(rate_key)
        return jsonify({'error': 'Invalid credentials.'}), 401

    _clear_login_failures(rate_key)
    return _issue_session_response(user, 'Login successful!', remember_me=remember_me, status_code=200)


# ── Passwordless Email OTP Login ───────────────────────────────────────────────

@auth_bp.route('/auth/login/request-otp', methods=['POST'])
def login_request_otp():
    data = request.get_json() or {}
    email = normalize_email(data.get('email') or '')
    if not email:
        return jsonify({'error': 'Please enter a valid email address.'}), 400

    email_status = get_email_provider_status()
    if not email_status['configured']:
        return jsonify({
            'error': 'Email delivery service is not configured on the server yet.',
            'error_code': 'email_service_not_configured',
            'recommended_free_provider': email_status['recommended_free_provider'],
        }), 503

    user = User.query.filter((User.email == email) | (User.email == email.lower())).first()
    try:
        if not user:
            _check_dummy_cooldown(email, 'login_otp')
            return jsonify({
                'message': 'If an account exists for this email address, a 6-digit sign-in code has been sent.',
                'cooldown_seconds': OTP_COOLDOWN_SECONDS,
                'expires_in_seconds': OTP_TTL_SECONDS,
            }), 200

        challenge, otp_code = issue_otp_challenge(
            current_app.config['SECRET_KEY'],
            email=email,
            purpose='login_otp',
            payload_dict={'user_id': user.id},
            request_ip=_client_ip(),
        )
    except OtpRateLimitError as exc:
        resp = jsonify({'error': exc.message, 'retry_after_seconds': exc.retry_after_seconds})
        resp.headers['Retry-After'] = str(exc.retry_after_seconds)
        return resp, 429

    delivery = send_otp_email(
        to_email=email,
        purpose='login_otp',
        otp_code=otp_code,
        recipient_name=user.full_name or user.username,
        expires_minutes=OTP_TTL_SECONDS // 60,
    )
    if not delivery.get('ok'):
        rollback_failed_delivery_challenge(challenge)
        code = 503 if delivery.get('status') == 'not_configured' else 502
        return jsonify({'error': delivery.get('error') or 'Failed to deliver verification email.'}), code

    return jsonify({
        'message': 'If an account exists for this email address, a 6-digit sign-in code has been sent.',
        'cooldown_seconds': OTP_COOLDOWN_SECONDS,
        'expires_in_seconds': OTP_TTL_SECONDS,
    }), 200


@auth_bp.route('/auth/login/verify-otp', methods=['POST'])
def login_verify_otp():
    data = request.get_json() or {}
    email = normalize_email(data.get('email') or '')
    otp_code = data.get('otp')
    remember_me = bool(data.get('remember_me', True))

    if not email:
        return jsonify({'error': 'Invalid or expired verification code.'}), 400

    ok, result_or_err, status = verify_otp_challenge(
        current_app.config['SECRET_KEY'],
        email=email,
        purpose='login_otp',
        raw_otp=otp_code,
    )
    if not ok:
        return jsonify({'error': result_or_err}), status

    user = User.query.get(result_or_err.get('user_id'))
    if not user or user.email.lower() != email:
        return jsonify({'error': 'Invalid or expired verification code.'}), 400

    user.email_verified = True
    return _issue_session_response(user, 'Signed in with email verification.', remember_me=remember_me, status_code=200)


# ── Password Recovery (Forgot + Reset) ─────────────────────────────────────────

@auth_bp.route('/auth/forgot-password', methods=['POST'])
def forgot_password():
    data = request.get_json() or {}
    email = normalize_email(data.get('email') or '')
    if not email:
        return jsonify({'error': 'Please enter a valid email address.'}), 400

    email_status = get_email_provider_status()
    if not email_status['configured']:
        return jsonify({
            'error': 'Password recovery email service is not configured on the server yet.',
            'error_code': 'email_service_not_configured',
            'recommended_free_provider': email_status['recommended_free_provider'],
        }), 503

    user = User.query.filter((User.email == email) | (User.email == email.lower())).first()
    try:
        if not user:
            _check_dummy_cooldown(email, 'password_reset')
            return jsonify({
                'message': 'If an account exists for this email address, a 6-digit password reset code has been sent.',
                'cooldown_seconds': OTP_COOLDOWN_SECONDS,
                'expires_in_seconds': OTP_TTL_SECONDS,
            }), 200

        challenge, otp_code = issue_otp_challenge(
            current_app.config['SECRET_KEY'],
            email=email,
            purpose='password_reset',
            payload_dict={'user_id': user.id},
            request_ip=_client_ip(),
        )
    except OtpRateLimitError as exc:
        resp = jsonify({'error': exc.message, 'retry_after_seconds': exc.retry_after_seconds})
        resp.headers['Retry-After'] = str(exc.retry_after_seconds)
        return resp, 429

    delivery = send_otp_email(
        to_email=email,
        purpose='password_reset',
        otp_code=otp_code,
        recipient_name=user.full_name or user.username,
        expires_minutes=OTP_TTL_SECONDS // 60,
    )
    if not delivery.get('ok'):
        rollback_failed_delivery_challenge(challenge)
        code = 503 if delivery.get('status') == 'not_configured' else 502
        return jsonify({'error': delivery.get('error') or 'Failed to deliver password reset email.'}), code

    return jsonify({
        'message': 'If an account exists for this email address, a 6-digit password reset code has been sent.',
        'cooldown_seconds': OTP_COOLDOWN_SECONDS,
        'expires_in_seconds': OTP_TTL_SECONDS,
    }), 200


@auth_bp.route('/auth/reset-password', methods=['POST'])
def reset_password():
    data = request.get_json() or {}
    email = normalize_email(data.get('email') or '')
    otp_code = data.get('otp')
    new_password = data.get('new_password')
    confirm_password = data.get('confirm_password')

    if not email:
        return jsonify({'error': 'Valid email address is required.'}), 400
    if not isinstance(new_password, str) or new_password != confirm_password:
        return jsonify({'error': 'New password and confirmation do not match.'}), 400

    pw_ok, _score, pw_issues = validate_password_strength(new_password)
    if not pw_ok:
        return jsonify({'error': ' '.join(pw_issues)}), 400

    ok, result_or_err, status = verify_otp_challenge(
        current_app.config['SECRET_KEY'],
        email=email,
        purpose='password_reset',
        raw_otp=otp_code,
    )
    if not ok:
        return jsonify({'error': result_or_err}), status

    user = User.query.get(result_or_err.get('user_id'))
    if not user or user.email.lower() != email:
        return jsonify({'error': 'Invalid or expired verification code.'}), 400

    user.password_hash = generate_password_hash(new_password)
    user.email_verified = True
    user.token_version = int(getattr(user, 'token_version', 1) or 1) + 1
    user.auth_provider = 'password+google' if user.firebase_uid else 'password'
    db.session.commit()

    return jsonify({'message': 'Password updated successfully. Please sign in with your new password.'}), 200


# ── Firebase Google Sign-In & Safe Identity Linking ────────────────────────────

@auth_bp.route('/auth/google', methods=['POST'])
def google_sign_in():
    data = request.get_json() or {}
    id_token = str(data.get('id_token') or '').strip()
    remember_me = bool(data.get('remember_me', True))
    if not id_token:
        return jsonify({'error': 'Missing Google authentication token.'}), 400

    verified, err_resp = _verify_google_id_token(id_token)
    if err_resp:
        return err_resp

    uid = verified['uid']
    email = verified['email']
    g_name = verified['name']
    g_pic = verified['picture']

    # Case 1: Already linked to this exact Firebase UID
    by_uid = User.query.filter_by(firebase_uid=uid).first()
    if by_uid:
        if g_name and (not by_uid.full_name or by_uid.full_name == by_uid.username):
            by_uid.full_name = g_name
        if g_pic and ('photo-1534528741775' in (by_uid.profile_pic or '') or not by_uid.profile_pic):
            by_uid.profile_pic = g_pic
        by_uid.email_verified = True
        return _issue_session_response(
            by_uid,
            'Signed in with Google.',
            remember_me=remember_me,
            status_code=200,
            extra={'is_new_user': False},
        )

    # Case 2: Existing account matches email -> prevent unauthorized auto-linking!
    by_email = User.query.filter((User.email == email) | (User.email == email.lower())).first()
    if by_email:
        if by_email.firebase_uid and by_email.firebase_uid != uid:
            return jsonify({
                'error': 'This email address is already linked to a different Google identity.',
            }), 409

        has_pw = not _is_oauth_only_hash(by_email.password_hash)
        link_challenge = jwt.encode(
            {
                'purpose': 'google_link',
                'user_id': by_email.id,
                'email': by_email.email.lower(),
                'firebase_uid': uid,
                'google_name': g_name,
                'google_picture': g_pic,
                'exp': _utc_now() + datetime.timedelta(minutes=10),
            },
            current_app.config['JWT_SECRET_KEY'],
            algorithm='HS256',
        )
        methods = ['password', 'email_otp'] if has_pw else ['email_otp']
        email_ready = bool(get_email_provider_status()['configured'])
        return jsonify({
            'requires_account_link_verification': True,
            'link_challenge_token': link_challenge,
            'email_masked': _mask_email(by_email.email),
            'link_methods': methods,
            'email_otp_available': email_ready,
            'message': 'An existing TripDNA account uses this email. Verify ownership to safely link Google Sign-In and preserve your trips and wishlist.',
        }), 409

    # Case 3: Brand new Google user
    now = _utc_now()
    display_name = g_name or email.split('@')[0]
    default_pic = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
    user = User(
        username=generate_unique_username(display_name, email),
        full_name=display_name,
        email=email,
        password_hash=f'!oauth_only:{secrets.token_hex(24)}',
        role='user',
        email_verified=True,
        firebase_uid=uid,
        auth_provider='google',
        profile_pic=g_pic or default_pic,
        country='India' if email.endswith('.in') else 'Global Explorer',
        budget_pref='Moderate',
        travel_style='Solo Traveler',
        terms_accepted_at=now,
        privacy_accepted_at=now,
        token_version=1,
    )
    db.session.add(user)
    db.session.commit()

    return _issue_session_response(
        user,
        'Welcome to TripDNA! Google account connected.',
        remember_me=remember_me,
        status_code=201,
        extra={'is_new_user': True},
    )


def _decode_link_challenge(raw_token):
    try:
        payload = jwt.decode(raw_token, current_app.config['JWT_SECRET_KEY'], algorithms=['HS256'])
        if payload.get('purpose') != 'google_link':
            return None
        return payload
    except Exception:
        return None


@auth_bp.route('/auth/google/request-link-otp', methods=['POST'])
def google_request_link_otp():
    data = request.get_json() or {}
    challenge_token = str(data.get('link_challenge_token') or '').strip()
    payload = _decode_link_challenge(challenge_token)
    if not payload:
        return jsonify({'error': 'Link session expired. Please click Continue with Google again.'}), 401

    user = User.query.get(payload.get('user_id'))
    if not user:
        return jsonify({'error': 'Account not found.'}), 404

    email_status = get_email_provider_status()
    if not email_status['configured']:
        return jsonify({
            'error': 'Email delivery service is not configured on the server. Verify using your existing password instead.',
            'error_code': 'email_service_not_configured',
        }), 503

    email = user.email.lower()
    try:
        challenge, otp_code = issue_otp_challenge(
            current_app.config['SECRET_KEY'],
            email=email,
            purpose='link_google',
            payload_dict={'user_id': user.id, 'firebase_uid': payload['firebase_uid']},
            request_ip=_client_ip(),
        )
    except OtpRateLimitError as exc:
        resp = jsonify({'error': exc.message, 'retry_after_seconds': exc.retry_after_seconds})
        resp.headers['Retry-After'] = str(exc.retry_after_seconds)
        return resp, 429

    delivery = send_otp_email(
        to_email=email,
        purpose='link_google',
        otp_code=otp_code,
        recipient_name=user.full_name or user.username,
        expires_minutes=OTP_TTL_SECONDS // 60,
    )
    if not delivery.get('ok'):
        rollback_failed_delivery_challenge(challenge)
        code = 503 if delivery.get('status') == 'not_configured' else 502
        return jsonify({'error': delivery.get('error') or 'Failed to send ownership verification email.'}), code

    return jsonify({
        'message': 'A 6-digit verification code has been sent to confirm ownership before linking Google.',
        'cooldown_seconds': OTP_COOLDOWN_SECONDS,
    }), 200


@auth_bp.route('/auth/google/link-verify', methods=['POST'])
def google_link_verify():
    data = request.get_json() or {}
    challenge_token = str(data.get('link_challenge_token') or '').strip()
    method = str(data.get('method') or 'password').strip().lower()
    remember_me = bool(data.get('remember_me', True))

    payload = _decode_link_challenge(challenge_token)
    if not payload:
        return jsonify({'error': 'Link verification session expired. Please try Google sign-in again.'}), 401

    user = User.query.get(payload.get('user_id'))
    if not user:
        return jsonify({'error': 'Target account no longer exists.'}), 404

    uid = payload['firebase_uid']
    other_with_uid = User.query.filter_by(firebase_uid=uid).first()
    if other_with_uid and other_with_uid.id != user.id:
        return jsonify({'error': 'This Google identity is already linked to a different TripDNA account.'}), 409

    if method == 'password':
        password = data.get('password')
        rate_key = f'glink|{_client_ip()}|{user.id}'
        if _check_login_rate_limit(rate_key):
            return jsonify({'error': 'Too many incorrect password attempts. Please verify via Email OTP instead.'}), 429
        if _is_oauth_only_hash(user.password_hash) or not isinstance(password, str) or not check_password_hash(user.password_hash, password):
            _record_login_failure(rate_key)
            return jsonify({'error': 'Incorrect password. Account ownership could not be verified.'}), 401
        _clear_login_failures(rate_key)
    elif method == 'email_otp':
        ok, otp_data, status = verify_otp_challenge(
            current_app.config['SECRET_KEY'],
            email=user.email.lower(),
            purpose='link_google',
            raw_otp=data.get('otp'),
        )
        if not ok:
            return jsonify({'error': otp_data}), status
        if otp_data.get('firebase_uid') != uid:
            return jsonify({'error': 'Verification token mismatch. Please restart linking.'}), 400
    else:
        return jsonify({'error': 'Unsupported ownership verification method.'}), 400

    # Safely bind Google UID while preserving exact Supabase User ID, wishlist, trips, prefs
    user.firebase_uid = uid
    user.email_verified = True
    user.auth_provider = 'password+google' if not _is_oauth_only_hash(user.password_hash) else 'google'
    g_name = str(payload.get('google_name') or '').strip()
    g_pic = str(payload.get('google_picture') or '').strip()
    if g_name and (not user.full_name or user.full_name == user.username):
        user.full_name = g_name[:120]
    if g_pic and ('photo-1534528741775' in (user.profile_pic or '') or not user.profile_pic):
        user.profile_pic = g_pic[:500]
    db.session.commit()

    return _issue_session_response(
        user,
        'Google Sign-In verified and linked to your existing TripDNA passport.',
        remember_me=remember_me,
        status_code=200,
        extra={'account_linked': True},
    )


@auth_bp.route('/auth/google/link', methods=['POST'])
def google_link_authenticated():
    """Allow an already authenticated user to link their Google identity from Profile."""
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    data = request.get_json() or {}
    id_token = str(data.get('id_token') or '').strip()
    if not id_token:
        return jsonify({'error': 'Missing Google authentication token.'}), 400

    verified, err_resp = _verify_google_id_token(id_token)
    if err_resp:
        return err_resp

    if verified['email'] != (user.email or '').strip().lower():
        return jsonify({'error': 'Google account email must match your TripDNA account email to link.'}), 403

    other = User.query.filter_by(firebase_uid=verified['uid']).first()
    if other and other.id != user.id:
        return jsonify({'error': 'This Google identity is already linked to another TripDNA account.'}), 409

    user.firebase_uid = verified['uid']
    user.email_verified = True
    user.auth_provider = 'password+google' if not _is_oauth_only_hash(user.password_hash) else 'google'
    if verified['name'] and (not user.full_name or user.full_name == user.username):
        user.full_name = verified['name']
    if verified['picture'] and ('photo-1534528741775' in (user.profile_pic or '') or not user.profile_pic):
        user.profile_pic = verified['picture']
    db.session.commit()

    return jsonify({'message': 'Google Sign-In linked to your account.', 'user': user.to_dict()}), 200


@auth_bp.route('/auth/google/unlink', methods=['POST'])
def google_unlink_authenticated():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401
    if _is_oauth_only_hash(user.password_hash):
        return jsonify({'error': 'Set a password using Forgot Password before unlinking Google Sign-In.'}), 400

    user.firebase_uid = None
    user.auth_provider = 'password'
    db.session.commit()
    return jsonify({'message': 'Google Sign-In unlinked cleanly.', 'user': user.to_dict()}), 200


# ── Logout & Profile ───────────────────────────────────────────────────────────

@auth_bp.route('/logout', methods=['POST'])
def logout():
    return jsonify({'message': 'Logged out successfully.'}), 200


@auth_bp.route('/auth/logout-all', methods=['POST'])
def logout_all_sessions():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401
    user.token_version = int(getattr(user, 'token_version', 1) or 1) + 1
    db.session.commit()
    return jsonify({'message': 'All active sessions across devices have been signed out.'}), 200


@auth_bp.route('/profile', methods=['GET'])
def get_profile():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized or invalid token.'}), 401
    return jsonify({'user': user.to_dict()}), 200


@auth_bp.route('/profile', methods=['PUT'])
def update_profile():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    data = request.get_json() or {}

    if 'username' in data and isinstance(data['username'], str):
        new_un = data['username'].strip()[:80]
        if new_un and new_un != user.username:
            if User.query.filter_by(username=new_un).first():
                return jsonify({'error': 'Username already taken.'}), 400
            user.username = new_un

    if 'full_name' in data and isinstance(data['full_name'], str):
        clean_name = data['full_name'].strip()[:120]
        if len(clean_name) >= 2:
            user.full_name = clean_name

    # Prevent silent email takeover unless explicitly unchanged
    if 'email' in data and isinstance(data['email'], str):
        requested_email = normalize_email(data['email'])
        if requested_email and requested_email != (user.email or '').lower():
            return jsonify({'error': 'Email changes require dedicated verification.'}), 400

    if 'age' in data:
        user.age = data['age']
    if 'gender' in data:
        user.gender = data['gender']
    if 'country' in data:
        user.country = data['country']
    if 'budget_pref' in data:
        user.budget_pref = data['budget_pref']
    if 'travel_style' in data:
        user.travel_style = data['travel_style']
    if 'climate_pref' in data:
        user.climate_pref = data['climate_pref']
    if 'profile_pic' in data and isinstance(data['profile_pic'], str):
        pic = data['profile_pic'].strip()
        if not pic or pic.startswith('https://') or pic.startswith('http://') or pic.startswith('/'):
            user.profile_pic = pic[:500]

    db.session.commit()
    return jsonify({'message': 'Profile updated successfully!', 'user': user.to_dict()}), 200
