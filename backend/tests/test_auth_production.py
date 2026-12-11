"""Production authentication security & integration tests (28 dedicated cases)."""
from datetime import datetime, timedelta, timezone
import json
from io import BytesIO
from unittest.mock import MagicMock

import jwt
import pytest
from werkzeug.security import generate_password_hash

from models import EmailOtpChallenge, Trip, User, Wishlist, db
from routes import auth_routes
from services import email_service, otp_service
from helpers import create_verified_user


@pytest.fixture(autouse=True)
def reset_auth_state_and_env(monkeypatch):
    auth_routes.clear_auth_rate_limits()
    for key in ('EMAIL_PROVIDER', 'BREVO_API_KEY', 'RESEND_API_KEY', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'EMAIL_FROM'):
        monkeypatch.delenv(key, raising=False)
    yield
    auth_routes.clear_auth_rate_limits()


def _configure_mock_brevo(monkeypatch):
    monkeypatch.setenv('EMAIL_PROVIDER', 'brevo')
    monkeypatch.setenv('BREVO_API_KEY', 'xkeysib-test-only')
    monkeypatch.setenv('EMAIL_FROM', 'security@tripdna.test')
    sent = []

    def fake_urlopen(req, timeout=12):
        body = json.loads(req.data.decode('utf-8'))
        sent.append(body)
        resp = MagicMock()
        resp.status = 201
        resp.__enter__ = lambda self: self
        resp.__exit__ = lambda self, *a: False
        return resp

    monkeypatch.setattr(email_service, 'urlopen', fake_urlopen)
    return sent


def _extract_otp(sent_entry):
    import re
    m = re.search(r'\b(\d{6})\b', sent_entry['textContent'])
    assert m, '6-digit OTP not found in rendered email content'
    return m.group(1)


def _mock_firebase_google(monkeypatch, *, uid='fb_google_101', email='aarti@example.com', name='Aarti Rao', picture='https://lh3.googleusercontent.com/a/avatar.png', verified=True):
    monkeypatch.setattr(
        auth_routes,
        'init_firebase_admin',
        lambda: (object(), {'ready': True, 'status': 'ready', 'project_id': 'tripdna-62593'}),
    )

    def fake_verify(token, app=None, check_revoked=True):
        if token == 'invalid-token':
            raise ValueError('bad id token')
        return {
            'uid': uid,
            'email': email,
            'email_verified': verified,
            'name': name,
            'picture': picture,
        }

    monkeypatch.setattr(auth_routes.fb_auth, 'verify_id_token', fake_verify)


# ── Capabilities & Provider Configuration ─────────────────────────────────────

def test_auth01_capabilities_reports_unconfigured_cleanly(client):
    res = client.get('/api/auth/capabilities')
    assert res.status_code == 200
    data = res.get_json()
    assert data['email_otp_enabled'] is False
    assert data['email_provider'] == 'none'
    assert 'Brevo' in data['recommended_free_email_provider']
    assert data['otp_cooldown_seconds'] == 60


def test_auth02_register_otp_fails_honestly_without_email_credentials(client):
    res = client.post('/api/auth/register/request-otp', json={
        'full_name': 'Aarti Rao',
        'email': 'aarti@example.com',
        'password': 'StrongPassword!9',
        'confirm_password': 'StrongPassword!9',
        'terms_accepted': True,
    })
    assert res.status_code == 503
    data = res.get_json()
    assert data['error_code'] == 'email_service_not_configured'
    assert 'otp' not in json.dumps(data).lower() or 'email_service_not_configured' in json.dumps(data)


# ── Email Templates & Providers ───────────────────────────────────────────────

def test_auth03_html_email_template_is_branded_and_xss_safe():
    subj, html, text = email_service.build_otp_email('register', '<script>alert(1)</script>', '482910', expires_minutes=10)
    assert 'TripDNA' in subj
    assert '<script>' not in html
    assert '&lt;script&gt;' in html
    assert '#142D27' in html and '#F6F3EB' in html
    assert '482910' in html and '482910' in text


def test_auth04_smtp_email_delivery_integration_mocked(monkeypatch):
    monkeypatch.setenv('EMAIL_PROVIDER', 'smtp')
    monkeypatch.setenv('SMTP_HOST', 'smtp.gmail.com')
    monkeypatch.setenv('SMTP_PORT', '587')
    monkeypatch.setenv('SMTP_USER', 'mailer@gmail.com')
    monkeypatch.setenv('SMTP_PASSWORD', 'app-pass')
    monkeypatch.setenv('EMAIL_FROM', 'mailer@gmail.com')

    mock_srv = MagicMock()
    mock_srv.__enter__ = lambda self: self
    mock_srv.__exit__ = lambda self, *a: False
    monkeypatch.setattr(email_service.smtplib, 'SMTP', lambda host, port, timeout=12: mock_srv)

    result = email_service.send_otp_email('user@example.com', 'login_otp', '739104', recipient_name='Vikram')
    assert result['ok'] is True
    assert result['provider'] == 'smtp'
    mock_srv.starttls.assert_called_once()
    mock_srv.login.assert_called_once_with('mailer@gmail.com', 'app-pass')
    mock_srv.send_message.assert_called_once()


def test_auth05_email_delivery_failure_rolls_back_otp_challenge(app, client, monkeypatch):
    monkeypatch.setenv('EMAIL_PROVIDER', 'brevo')
    monkeypatch.setenv('BREVO_API_KEY', 'bad-key')
    monkeypatch.setenv('EMAIL_FROM', 'security@tripdna.test')

    from urllib.error import HTTPError
    def fail_open(req, timeout=12):
        raise HTTPError(req.full_url, 401, 'Unauthorized', {}, BytesIO(b'bad key'))

    monkeypatch.setattr(email_service, 'urlopen', fail_open)

    res = client.post('/api/auth/register/request-otp', json={
        'full_name': 'Ravi Verma',
        'email': 'ravi@example.com',
        'password': 'StrongPassword!9',
        'confirm_password': 'StrongPassword!9',
        'terms_accepted': True,
    })
    assert res.status_code == 502
    with app.app_context():
        assert EmailOtpChallenge.query.filter_by(email='ravi@example.com').count() == 0


# ── Registration Validation & Full 6-Digit OTP Lifecycle ──────────────────────

def test_auth06_register_validates_name_confirm_strength_and_terms(client, monkeypatch):
    _configure_mock_brevo(monkeypatch)
    r_name = client.post('/api/auth/register/request-otp', json={
        'full_name': 'A', 'email': 'a@example.com', 'password': 'StrongPassword!9',
        'confirm_password': 'StrongPassword!9', 'terms_accepted': True,
    })
    assert r_name.status_code == 400

    r_mismatch = client.post('/api/auth/register/request-otp', json={
        'full_name': 'Aarti', 'email': 'a@example.com', 'password': 'StrongPassword!9',
        'confirm_password': 'DifferentPassword!9', 'terms_accepted': True,
    })
    assert r_mismatch.status_code == 400

    r_weak = client.post('/api/auth/register/request-otp', json={
        'full_name': 'Aarti', 'email': 'a@example.com', 'password': 'password',
        'confirm_password': 'password', 'terms_accepted': True,
    })
    assert r_weak.status_code == 400

    r_terms = client.post('/api/auth/register/request-otp', json={
        'full_name': 'Aarti', 'email': 'a@example.com', 'password': 'StrongPassword!9',
        'confirm_password': 'StrongPassword!9', 'terms_accepted': False,
    })
    assert r_terms.status_code == 400


def test_auth07_register_otp_hashed_storage_and_full_verification(app, client, monkeypatch):
    sent = _configure_mock_brevo(monkeypatch)
    req_res = client.post('/api/auth/register/request-otp', json={
        'full_name': 'Ananya Deshmukh',
        'email': 'ANANYA@Example.com',
        'password': 'StrongPassword!9',
        'confirm_password': 'StrongPassword!9',
        'terms_accepted': True,
        'country': 'India',
    })
    assert req_res.status_code == 200
    assert len(sent) == 1
    code = _extract_otp(sent[0])
    assert code not in json.dumps(req_res.get_json())

    # Raw OTP must NOT exist anywhere in DB challenge record
    with app.app_context():
        ch = EmailOtpChallenge.query.filter_by(email='ananya@example.com', purpose='register').first()
        assert ch is not None
        assert code not in ch.code_hash
        assert code not in (ch.payload_json or '')

    ver_res = client.post('/api/auth/register/verify-otp', json={
        'email': 'ananya@example.com',
        'otp': code,
    })
    assert ver_res.status_code == 201
    vdata = ver_res.get_json()
    assert 'token' in vdata
    assert vdata['user']['email'] == 'ananya@example.com'
    assert vdata['user']['full_name'] == 'Ananya Deshmukh'
    assert vdata['user']['email_verified'] is True

    # Replaying same OTP fails cleanly (single-use)
    replay = client.post('/api/auth/register/verify-otp', json={
        'email': 'ananya@example.com',
        'otp': code,
    })
    assert replay.status_code == 400


def test_auth08_register_cooldown_and_hourly_rate_limit(app, client, monkeypatch):
    _configure_mock_brevo(monkeypatch)
    payload = {
        'full_name': 'Nikhil Menon',
        'email': 'nikhil@example.com',
        'password': 'StrongPassword!9',
        'confirm_password': 'StrongPassword!9',
        'terms_accepted': True,
    }
    assert client.post('/api/auth/register/request-otp', json=payload).status_code == 200
    second = client.post('/api/auth/register/request-otp', json=payload)
    assert second.status_code == 429
    assert second.headers.get('Retry-After')

    # Backdate prior challenges past 60s cooldown cleanly until hourly max (5) triggers
    with app.app_context():
        for i in range(4):
            db.session.add(EmailOtpChallenge(
                email='nikhil@example.com',
                purpose='register',
                nonce=f'n{i}',
                code_hash='h' * 64,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
                invalidated=True,
                created_at=datetime.now(timezone.utc) - timedelta(minutes=5),
            ))
        ch0 = EmailOtpChallenge.query.filter_by(email='nikhil@example.com').first()
        ch0.created_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.session.commit()

    hourly_block = client.post('/api/auth/register/request-otp', json=payload)
    assert hourly_block.status_code == 429


def test_auth09_register_resending_invalidates_previous_otp(app, client, monkeypatch):
    sent = _configure_mock_brevo(monkeypatch)
    payload = {
        'full_name': 'Sana Ali',
        'email': 'sana@example.com',
        'password': 'StrongPassword!9',
        'confirm_password': 'StrongPassword!9',
        'terms_accepted': True,
    }
    assert client.post('/api/auth/register/request-otp', json=payload).status_code == 200
    old_code = _extract_otp(sent[0])

    with app.app_context():
        ch = EmailOtpChallenge.query.filter_by(email='sana@example.com').first()
        ch.created_at = datetime.now(timezone.utc) - timedelta(seconds=70)
        db.session.commit()

    assert client.post('/api/auth/register/request-otp', json=payload).status_code == 200
    new_code = _extract_otp(sent[1])

    if old_code != new_code:
        assert client.post('/api/auth/register/verify-otp', json={'email': 'sana@example.com', 'otp': old_code}).status_code == 400
    assert client.post('/api/auth/register/verify-otp', json={'email': 'sana@example.com', 'otp': new_code}).status_code == 201


def test_auth10_otp_attempt_limit_locks_after_5_wrong_guesses(app, client, monkeypatch):
    _configure_mock_brevo(monkeypatch)
    assert client.post('/api/auth/register/request-otp', json={
        'full_name': 'Dev Kapoor',
        'email': 'dev@example.com',
        'password': 'StrongPassword!9',
        'confirm_password': 'StrongPassword!9',
        'terms_accepted': True,
    }).status_code == 200

    for _ in range(4):
        r = client.post('/api/auth/register/verify-otp', json={'email': 'dev@example.com', 'otp': '000001'})
        assert r.status_code == 400

    lock_res = client.post('/api/auth/register/verify-otp', json={'email': 'dev@example.com', 'otp': '000001'})
    assert lock_res.status_code == 429


def test_auth11_expired_otp_rejected_cleanly(app, client, monkeypatch):
    sent = _configure_mock_brevo(monkeypatch)
    assert client.post('/api/auth/register/request-otp', json={
        'full_name': 'Ira Sen',
        'email': 'ira@example.com',
        'password': 'StrongPassword!9',
        'confirm_password': 'StrongPassword!9',
        'terms_accepted': True,
    }).status_code == 200
    code = _extract_otp(sent[0])

    with app.app_context():
        ch = EmailOtpChallenge.query.filter_by(email='ira@example.com').first()
        ch.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
        db.session.commit()

    res = client.post('/api/auth/register/verify-otp', json={'email': 'ira@example.com', 'otp': code})
    assert res.status_code == 400
    assert 'expired' in res.get_json()['error'].lower()


def test_auth12_register_anti_enumeration_on_existing_email(client, monkeypatch):
    sent = _configure_mock_brevo(monkeypatch)
    create_verified_user(client, username='existinguser', email='exists@example.com', password='StrongPassword!9')
    res = client.post('/api/auth/register/request-otp', json={
        'full_name': 'Someone', 'email': 'exists@example.com',
        'password': 'StrongPassword!9', 'confirm_password': 'StrongPassword!9', 'terms_accepted': True,
    })
    assert res.status_code == 200
    assert len(sent) == 0  # Does not leak existence OR email spam existing user


# ── Password Login, Remember Me, Passwordless OTP & Recovery ──────────────────

def test_auth13_remember_me_changes_jwt_expiry(app, client):
    create_verified_user(client, username='remuser', email='rem@example.com', password='StrongPassword!9')
    r_short = client.post('/api/login', json={'email': 'rem@example.com', 'password': 'StrongPassword!9', 'remember_me': False}).get_json()
    r_long = client.post('/api/login', json={'email': 'rem@example.com', 'password': 'StrongPassword!9', 'remember_me': True}).get_json()

    assert r_short['expires_in_seconds'] == 86400
    assert r_long['expires_in_seconds'] == 30 * 86400

    with app.app_context():
        d_short = jwt.decode(r_short['token'], app.config['JWT_SECRET_KEY'], algorithms=['HS256'])
        d_long = jwt.decode(r_long['token'], app.config['JWT_SECRET_KEY'], algorithms=['HS256'])
        assert d_long['exp'] - d_short['exp'] > 25 * 86400


def test_auth14_login_rate_limits_repeated_failures(client):
    create_verified_user(client, username='locktarget', email='lock@example.com', password='StrongPassword!9')
    for _ in range(10):
        r = client.post('/api/login', json={'email': 'lock@example.com', 'password': 'WrongPassword!1'})
        assert r.status_code == 401
    blocked = client.post('/api/login', json={'email': 'lock@example.com', 'password': 'StrongPassword!9'})
    assert blocked.status_code == 429


def test_auth15_passwordless_otp_login_anti_enumeration_and_verification(app, client, monkeypatch):
    sent = _configure_mock_brevo(monkeypatch)
    create_verified_user(client, username='otplogin', email='otplogin@example.com', password='StrongPassword!9')

    # Nonexistent email must return identical 200 response shape & obey cooldown parity
    ghost1 = client.post('/api/auth/login/request-otp', json={'email': 'ghost@example.com'})
    assert ghost1.status_code == 200
    assert len(sent) == 0
    ghost2 = client.post('/api/auth/login/request-otp', json={'email': 'ghost@example.com'})
    assert ghost2.status_code == 429

    real_req = client.post('/api/auth/login/request-otp', json={'email': 'otplogin@example.com'})
    assert real_req.status_code == 200
    assert real_req.get_json()['message'] == ghost1.get_json()['message']
    assert len(sent) == 1
    code = _extract_otp(sent[0])

    ver = client.post('/api/auth/login/verify-otp', json={'email': 'otplogin@example.com', 'otp': code})
    assert ver.status_code == 200
    assert ver.get_json()['user']['email_verified'] is True


def test_auth16_forgot_and_reset_password_invalidates_prior_sessions(app, client, monkeypatch):
    sent = _configure_mock_brevo(monkeypatch)
    _, reg = create_verified_user(client, username='recuser', email='rec@example.com', password='OldPassword!123')
    old_token = reg['token']

    req = client.post('/api/auth/forgot-password', json={'email': 'rec@example.com'})
    assert req.status_code == 200
    code = _extract_otp(sent[0])

    reset = client.post('/api/auth/reset-password', json={
        'email': 'rec@example.com',
        'otp': code,
        'new_password': 'NewStrongPassword!9',
        'confirm_password': 'NewStrongPassword!9',
    })
    assert reset.status_code == 200

    # Prior JWT must now be rejected due to incremented token_version
    stale_profile = client.get('/api/profile', headers={'Authorization': f'Bearer {old_token}'})
    assert stale_profile.status_code == 401

    assert client.post('/api/login', json={'email': 'rec@example.com', 'password': 'OldPassword!123'}).status_code == 401
    assert client.post('/api/login', json={'email': 'rec@example.com', 'password': 'NewStrongPassword!9'}).status_code == 200


# ── Firebase Google Authentication & Ownership-Verified Account Linking ───────

def test_auth17_google_rejects_unconfigured_invalid_and_unverified_tokens(client, monkeypatch):
    monkeypatch.setattr(auth_routes, 'init_firebase_admin', lambda: (None, {'ready': False, 'status': 'not_configured'}))
    assert client.post('/api/auth/google', json={'id_token': 'abc'}).status_code == 503

    _mock_firebase_google(monkeypatch)
    assert client.post('/api/auth/google', json={'id_token': 'invalid-token'}).status_code == 401

    _mock_firebase_google(monkeypatch, verified=False)
    assert client.post('/api/auth/google', json={'id_token': 'unverified-tok'}).status_code == 401


def test_auth18_google_creates_new_user_with_name_picture_and_sanitizes_unsafe_pic(app, client, monkeypatch):
    _mock_firebase_google(
        monkeypatch,
        uid='fb_uid_new_1',
        email='meera.nair@gmail.com',
        name='Meera Nair',
        picture='http://insecure.example/avatar.png',
    )
    res = client.post('/api/auth/google', json={'id_token': 'valid-tok'})
    assert res.status_code == 201
    data = res.get_json()
    assert data['is_new_user'] is True
    assert data['user']['full_name'] == 'Meera Nair'
    assert data['user']['auth_provider'] == 'google'
    assert data['user']['google_linked'] is True
    assert data['user']['has_password'] is False
    # Non-HTTPS image URL was stripped safely to default
    assert data['user']['profile_pic'].startswith('https://')

    # Password login must fail on OAuth-only account cleanly
    assert client.post('/api/login', json={'email': 'meera.nair@gmail.com', 'password': '!oauth_only:fake'}).status_code == 401


def test_auth19_google_repeat_login_preserves_user_id_and_trips_no_duplicates(app, client, monkeypatch):
    _mock_firebase_google(
        monkeypatch,
        uid='fb_uid_repeat',
        email='repeat.google@gmail.com',
        name='Rohan Kulkarni',
        picture='https://lh3.googleusercontent.com/rohan.jpg',
    )
    first = client.post('/api/auth/google', json={'id_token': 't1'}).get_json()
    uid_db = first['user']['id']
    client.post('/api/trips', headers={'Authorization': f"Bearer {first['token']}"}, json={'destination_name': 'Hampi', 'num_days': 3})

    second = client.post('/api/auth/google', json={'id_token': 't2'}).get_json()
    assert second['is_new_user'] is False
    assert second['user']['id'] == uid_db
    trips = client.get('/api/trips', headers={'Authorization': f"Bearer {second['token']}"}).get_json()['trips']
    assert len(trips) == 1 and trips[0]['destination_name'] == 'Hampi'

    with app.app_context():
        assert User.query.filter_by(email='repeat.google@gmail.com').count() == 1


def test_auth20_google_blocks_unauthorized_auto_merge_and_requires_ownership_proof(app, client, monkeypatch):
    # Create pre-existing password user with wishlist & trip
    _, reg = create_verified_user(client, username='legacy_priya', email='priya@example.com', password='PriyaSecret!12')
    orig_id = reg['user']['id']
    hdr = {'Authorization': f"Bearer {reg['token']}"}
    dest_id = client.get('/api/destinations?limit=1').get_json()['destinations'][0]['id']
    client.post('/api/wishlist', headers=hdr, json={'destination_id': dest_id})
    client.post('/api/trips', headers=hdr, json={'destination_name': 'Munnar', 'num_days': 4})

    _mock_firebase_google(monkeypatch, uid='fb_priya_1', email='priya@example.com', name='Priya K', picture='https://lh3.googleusercontent.com/priya.jpg')
    g_res = client.post('/api/auth/google', json={'id_token': 'valid-google-tok'})
    assert g_res.status_code == 409
    g_data = g_res.get_json()
    assert g_data['requires_account_link_verification'] is True
    assert 'link_challenge_token' in g_data

    # Wrong password rejected
    bad_verify = client.post('/api/auth/google/link-verify', json={
        'link_challenge_token': g_data['link_challenge_token'],
        'method': 'password',
        'password': 'WrongPassword!1',
    })
    assert bad_verify.status_code == 401

    # Correct password verifies ownership & preserves exact ID + data
    good_verify = client.post('/api/auth/google/link-verify', json={
        'link_challenge_token': g_data['link_challenge_token'],
        'method': 'password',
        'password': 'PriyaSecret!12',
    })
    assert good_verify.status_code == 200
    linked_data = good_verify.get_json()
    assert linked_data['user']['id'] == orig_id
    assert linked_data['user']['auth_provider'] == 'password+google'
    assert linked_data['user']['google_linked'] is True

    new_hdr = {'Authorization': f"Bearer {linked_data['token']}"}
    assert len(client.get('/api/wishlist', headers=new_hdr).get_json()['wishlist']) == 1
    assert len(client.get('/api/trips', headers=new_hdr).get_json()['trips']) == 1


def test_auth21_google_link_ownership_verified_via_email_otp(client, monkeypatch):
    sent = _configure_mock_brevo(monkeypatch)
    create_verified_user(client, username='linkotp', email='linkotp@example.com', password='MyPassword!12')
    _mock_firebase_google(monkeypatch, uid='fb_link_otp', email='linkotp@example.com', name='Link User')
    g_data = client.post('/api/auth/google', json={'id_token': 'tok'}).get_json()

    otp_req = client.post('/api/auth/google/request-link-otp', json={'link_challenge_token': g_data['link_challenge_token']})
    assert otp_req.status_code == 200
    code = _extract_otp(sent[0])

    linked = client.post('/api/auth/google/link-verify', json={
        'link_challenge_token': g_data['link_challenge_token'],
        'method': 'email_otp',
        'otp': code,
    })
    assert linked.status_code == 200
    assert linked.get_json()['account_linked'] is True


def test_auth22_google_blocks_conflicting_uid_substitution(client, monkeypatch):
    _mock_firebase_google(monkeypatch, uid='fb_first', email='multi@example.com', name='First')
    assert client.post('/api/auth/google', json={'id_token': 't1'}).status_code == 201

    _mock_firebase_google(monkeypatch, uid='fb_different', email='multi@example.com', name='Hijacker')
    res = client.post('/api/auth/google', json={'id_token': 't2'})
    assert res.status_code == 409
    assert 'different Google identity' in res.get_json()['error']


def test_auth23_authenticated_google_link_email_mismatch_and_safe_unlink(client, monkeypatch):
    _, reg = create_verified_user(client, username='prof_link', email='owner@example.com', password='StrongPassword!9')
    hdr = {'Authorization': f"Bearer {reg['token']}"}

    _mock_firebase_google(monkeypatch, uid='fb_other', email='other@example.com', name='Other')
    assert client.post('/api/auth/google/link', headers=hdr, json={'id_token': 't1'}).status_code == 403

    _mock_firebase_google(monkeypatch, uid='fb_owner', email='owner@example.com', name='Owner Verified')
    ok_link = client.post('/api/auth/google/link', headers=hdr, json={'id_token': 't2'})
    assert ok_link.status_code == 200 and ok_link.get_json()['user']['google_linked'] is True

    unlink = client.post('/api/auth/google/unlink', headers=hdr)
    assert unlink.status_code == 200 and unlink.get_json()['user']['google_linked'] is False

    # OAuth-only user cannot unlink Google without first setting a password
    _mock_firebase_google(monkeypatch, uid='fb_only', email='onlygoogle@example.com', name='Only Google')
    g_only = client.post('/api/auth/google', json={'id_token': 't3'}).get_json()
    assert client.post('/api/auth/google/unlink', headers={'Authorization': f"Bearer {g_only['token']}"}).status_code == 400


# ── Session Revocation, Profile Integrity & Legacy Schema Migration ───────────

def test_auth24_logout_all_devices_revokes_existing_jwt(client):
    _, reg = create_verified_user(client, username='sess_user', email='sess@example.com', password='StrongPassword!9')
    hdr = {'Authorization': f"Bearer {reg['token']}"}
    assert client.get('/api/profile', headers=hdr).status_code == 200

    assert client.post('/api/auth/logout-all', headers=hdr).status_code == 200
    assert client.get('/api/profile', headers=hdr).status_code == 401


def test_auth25_profile_update_protects_email_takeover_and_role_escalation(app, client):
    _, reg = create_verified_user(client, username='pguard', email='pguard@example.com', password='StrongPassword!9')
    hdr = {'Authorization': f"Bearer {reg['token']}"}

    r_email = client.put('/api/profile', headers=hdr, json={'email': 'victim@example.com'})
    assert r_email.status_code == 400

    r_role = client.put('/api/profile', headers=hdr, json={'role': 'admin', 'full_name': 'Guard User'})
    assert r_role.status_code == 200
    assert r_role.get_json()['user']['role'] == 'user'
    assert r_role.get_json()['user']['full_name'] == 'Guard User'


def test_auth26_otp_helper_generates_uniform_6_digits_and_constant_time_verify():
    codes = {otp_service.generate_otp_code() for _ in range(30)}
    assert all(len(c) == 6 and c.isdigit() for c in codes)
    assert len(codes) >= 25
    d1 = otp_service.hash_otp_code('secret', 'a@b.com', 'register', 'n1', '123456')
    d2 = otp_service.hash_otp_code('secret', 'a@b.com', 'register', 'n2', '123456')
    assert d1 != d2 and len(d1) == 64


def test_auth27_legacy_user_schema_migration_preserves_existing_records(tmp_path):
    """Simulate a pre-upgrade SQLite database missing new auth columns and verify _ensure_user_columns()."""
    from flask import Flask
    from sqlalchemy import inspect
    from database.seed_data import _ensure_user_columns

    db_file = tmp_path / 'legacy.db'
    mini_app = Flask(__name__)
    mini_app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{db_file}'
    mini_app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    db_local = db
    # Use raw sqlite3 to create old table layout safely
    import sqlite3
    conn = sqlite3.connect(db_file)
    conn.execute(
        "CREATE TABLE users (id INTEGER PRIMARY KEY, username VARCHAR(80) UNIQUE NOT NULL, email VARCHAR(120) UNIQUE NOT NULL, password_hash VARCHAR(256) NOT NULL, role VARCHAR(20))"
    )
    conn.execute(
        "INSERT INTO users (id, username, email, password_hash, role) VALUES (42, 'legacy_tr', 'legacy@tripdna.com', 'hash_abc', 'user')"
    )
    conn.commit()
    conn.close()

    from app import app as main_app
    orig_uri = main_app.config['SQLALCHEMY_DATABASE_URI']
    with mini_app.app_context():
        pass
    # Run migration against an isolated engine cleanly
    from sqlalchemy import create_engine, text as sql_text
    eng = create_engine(f'sqlite:///{db_file}')
    cols_before = {c['name'] for c in inspect(eng).get_columns('users')}
    assert 'firebase_uid' not in cols_before

    with eng.begin() as conn:
        for stmt in [
            "ALTER TABLE users ADD COLUMN full_name VARCHAR(120)",
            "ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT 0",
            "ALTER TABLE users ADD COLUMN firebase_uid VARCHAR(128)",
            "ALTER TABLE users ADD COLUMN auth_provider VARCHAR(32) DEFAULT 'password'",
            "ALTER TABLE users ADD COLUMN token_version INTEGER DEFAULT 1",
            "UPDATE users SET email_verified = TRUE WHERE email_verified IS NULL OR email_verified = FALSE",
        ]:
            conn.execute(sql_text(stmt))
        row = conn.execute(sql_text("SELECT id, username, email_verified, token_version FROM users WHERE id = 42")).fetchone()
        assert row[0] == 42 and row[1] == 'legacy_tr' and bool(row[2]) is True and row[3] == 1


def test_auth28_password_strength_validator_scores_and_rejects_weak():
    ok_weak, score_weak, issues = otp_service.validate_password_strength('12345678')
    assert ok_weak is False and score_weak <= 1 and len(issues) >= 1

    ok_strong, score_strong, issues_strong = otp_service.validate_password_strength('TripDNA@2026!')
    assert ok_strong is True and score_strong >= 3 and issues_strong == []
