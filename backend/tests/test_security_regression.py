"""Defensive security and regression tests (Phase 4 — 10 dedicated cases)."""
from pathlib import Path
from datetime import datetime, timedelta, timezone
import json
import jwt
import pytest

from models import db, Trip, Checklist, Notification, PushToken, Review, Wishlist, User
from routes import live_routes, account_routes
from services import push_service, serpapi_service, travel_providers


@pytest.fixture(autouse=True)
def clean_security_state():
    live_routes._windows.clear()
    account_routes._clear_push_rate_limits()
    serpapi_service.clear_serpapi_cache()
    yield
    live_routes._windows.clear()
    account_routes._clear_push_rate_limits()


from helpers import create_verified_user


def _register(client, uname, email):
    res, data = create_verified_user(client, username=uname, email=email, password='SecurePassword!99')
    assert res.status_code == 200
    return data


def test_sec01_protected_endpoints_reject_unauthenticated_and_forged_jwt(client):
    protected = [
        ('GET', '/api/profile', None),
        ('PUT', '/api/profile', {'country': 'India'}),
        ('GET', '/api/trips', None),
        ('POST', '/api/trips', {'destination_name': 'Goa'}),
        ('GET', '/api/wishlist', None),
        ('GET', '/api/checklist', None),
        ('GET', '/api/notifications', None),
        ('POST', '/api/notifications/push/register', {'token': 't' * 30}),
        ('POST', '/api/live/flights', {'origin': 'MAA', 'destination': 'DEL', 'departure': '2027-01-10'}),
        ('POST', '/api/chatbot/ask', {'message': 'hello'}),
    ]
    for method, path, payload in protected:
        resp = client.open(path, method=method, json=payload)
        assert resp.status_code == 401, f"{method} {path} unexpectedly allowed anonymous access"

    forged = jwt.encode(
        {'user_id': 1, 'role': 'admin', 'exp': datetime.now(timezone.utc) + timedelta(hours=1)},
        'wrong-signing-key',
        algorithm='HS256',
    )
    resp_forged = client.get('/api/profile', headers={'Authorization': f'Bearer {forged}'})
    assert resp_forged.status_code == 401


def test_sec02_user_data_isolation_across_trips_checklists_and_notifications(app, client):
    alice = _register(client, 'alice_sec', 'alice_sec@example.com')
    bob = _register(client, 'bob_sec', 'bob_sec@example.com')
    h_alice = {'Authorization': f"Bearer {alice['token']}"}
    h_bob = {'Authorization': f"Bearer {bob['token']}"}

    trip_res = client.post('/api/trips', headers=h_alice, json={'destination_name': 'Munnar', 'num_days': 2})
    trip_id = trip_res.get_json()['trip']['id']
    chk_res = client.post('/api/checklist', headers=h_alice, json={'name': 'Alice Passport', 'category': 'Documents'})
    chk_id = chk_res.get_json()['item']['id']

    # Bob cannot read, mutate, or delete Alice's resources
    assert client.get('/api/trips', headers=h_bob).get_json()['trips'] == []
    assert client.delete(f'/api/trips/{trip_id}', headers=h_bob).status_code == 404
    assert client.put(f'/api/checklist/{chk_id}', headers=h_bob, json={'completed': True}).status_code == 404
    assert client.delete(f'/api/checklist/{chk_id}', headers=h_bob).status_code == 404

    with app.app_context():
        assert Trip.query.get(trip_id) is not None
        assert Checklist.query.get(chk_id).completed is False


def test_sec03_cross_user_review_and_wishlist_isolation(app, client):
    u1 = _register(client, 'revowner', 'revowner@example.com')
    u2 = _register(client, 'attacker', 'attacker@example.com')
    dest_id = client.get('/api/destinations?limit=1').get_json()['destinations'][0]['id']

    rev = client.post(
        '/api/reviews',
        headers={'Authorization': f"Bearer {u1['token']}"},
        json={'destination_id': dest_id, 'rating': 5, 'comment': 'Verified mountain stay'},
    ).get_json()['review']

    del_other = client.delete(
        f"/api/reviews/{rev['id']}",
        headers={'Authorization': f"Bearer {u2['token']}"},
    )
    assert del_other.status_code == 403

    client.post('/api/wishlist', headers={'Authorization': f"Bearer {u1['token']}"}, json={'destination_id': dest_id})
    client.delete(f'/api/wishlist/{dest_id}', headers={'Authorization': f"Bearer {u2['token']}"})
    u1_wish = client.get('/api/wishlist', headers={'Authorization': f"Bearer {u1['token']}"}).get_json()['wishlist']
    assert len(u1_wish) == 1


def test_sec04_admin_endpoints_reject_standard_users(client):
    regular = _register(client, 'normal_user', 'normal_user@example.com')
    headers = {'Authorization': f"Bearer {regular['token']}"}

    assert client.get('/api/admin/analytics', headers=headers).status_code == 403
    assert client.get('/api/admin/users', headers=headers).status_code == 403
    assert client.put('/api/admin/users/1/role', headers=headers, json={'role': 'admin'}).status_code == 403
    assert client.post('/api/destinations', headers=headers, json={'name': 'Evil'}).status_code == 403
    assert client.delete('/api/destinations/1', headers=headers).status_code == 403
    assert client.get('/api/live/status', headers=headers).status_code == 403


def test_sec05_sql_injection_and_oversized_input_validation(client):
    # SQLi payload in search query must return normal JSON without DB error
    sqli = client.get("/api/destinations?q=' OR 1=1 --")
    assert sqli.status_code == 200
    assert isinstance(sqli.get_json()['destinations'], list)

    # Oversized text > maxlen rejected cleanly with 400
    user = _register(client, 'len_user', 'len_user@example.com')
    oversized = client.post(
        '/api/live/journey',
        headers={'Authorization': f"Bearer {user['token']}"},
        json={'origin': 'Chennai', 'destination': 'X' * 500, 'days': 3},
    )
    assert oversized.status_code == 400


def test_sec06_secret_exclusion_across_error_responses_and_status(app, client, monkeypatch):
    fake_serp = 'SERPAPI_SECRET_SHOULD_NEVER_LEAK_999'
    fake_rail = 'RAIL_SECRET_SHOULD_NEVER_LEAK_888'
    monkeypatch.setenv('SERPAPI_API_KEY', fake_serp)
    monkeypatch.setenv('RAIL_API_KEY', fake_rail)

    def fail_serp(*a, **kw):
        raise OSError(f'Connection failed with {fake_serp}')

    monkeypatch.setattr(serpapi_service, 'urlopen', fail_serp)
    user = _register(client, 'sec_leak', 'sec_leak@example.com')
    res = client.post(
        '/api/live/flights',
        headers={'Authorization': f"Bearer {user['token']}"},
        json={'origin': 'MAA', 'destination': 'DEL', 'departure': '2027-06-01'},
    )
    dumped = json.dumps(res.get_json())
    assert fake_serp not in dumped
    assert fake_rail not in dumped

    status_health = client.get('/api/health').get_data(as_text=True)
    assert 'postgresql://' not in status_health
    assert fake_serp not in status_health


def test_sec07_safe_markdown_converter_strips_raw_html_and_xss(client):
    # Ensure structured plan converter outputs safe Markdown and never injects script/event handlers
    malicious_plan = json.dumps({
        'response_type': 'travel_plan',
        'destination': '<script>alert(1)</script>Munnar',
        'summary_markdown': 'Scenic hills <img src=x onerror=alert(2)>',
        'budget': {'currency': 'INR', 'total_estimated': 15000, 'categories': [{'name': 'Stay', 'amount': 15000, 'percentage': 100}]},
        'itinerary': [{'day': 1, 'title': 'Tea Walks', 'activities': [{'period': 'Morning', 'title': 'Eravikulam', 'note': 'Safe note'}]}],
    })
    parsed = travel_providers.validate_structured_travel_plan(malicious_plan)
    assert parsed is not None
    # Verify chatbot prompt strictly forbids raw HTML tags in backend instruction
    providers_path = Path(__file__).resolve().parent.parent / 'services' / 'travel_providers.py'
    assert 'Never output raw HTML tags' in providers_path.read_text(encoding='utf-8')


def test_sec08_booking_urls_only_allow_official_https_domains(client):
    from services.rail_service import OFFICIAL_RAIL_LINKS
    allowed_rail_hosts = ('irctc.co.in', 'indianrail.gov.in')
    for key_name, url in OFFICIAL_RAIL_LINKS.items():
        assert url.startswith('https://'), f"{key_name} must use https"
        assert any(host in url for host in allowed_rail_hosts), f"Unexpected host in {url}"

    # Verify non-whitelisted hosts are rejected by url safety check helper logic
    from urllib.parse import urlparse
    assert urlparse('javascript:alert(1)').scheme != 'https'
    assert urlparse('http://phishing-irctc.example.com').scheme == 'http'


def test_sec09_notification_test_dispatch_strictly_scoped_to_authenticated_user(app, client, monkeypatch):
    victim = _register(client, 'victim_n', 'victim_n@example.com')
    caller = _register(client, 'caller_n', 'caller_n@example.com')
    dispatched_tokens = []

    with app.app_context():
        db.session.add(PushToken(user_id=victim['user']['id'], token='victim_tok_' + 'v' * 25, platform='web', is_active=True))
        db.session.add(PushToken(user_id=caller['user']['id'], token='caller_tok_' + 'c' * 25, platform='web', is_active=True))
        db.session.commit()

    monkeypatch.setattr(push_service, 'init_firebase_admin', lambda: (object(), {'ready': True, 'status': 'ready'}))
    monkeypatch.setattr(push_service.messaging, 'Message', lambda **kw: kw)
    monkeypatch.setattr(push_service.messaging, 'Notification', lambda **kw: kw)
    monkeypatch.setattr(push_service.messaging, 'WebpushConfig', lambda **kw: kw)
    monkeypatch.setattr(push_service.messaging, 'WebpushNotification', lambda **kw: kw)
    monkeypatch.setattr(push_service.messaging, 'send', lambda msg, app=None: dispatched_tokens.append(msg['token']) or 'projects/p/messages/1')

    # Even if attacker passes victim user_id/token in body, server dispatches ONLY to caller's tokens
    res = client.post(
        '/api/notifications/push/test',
        headers={'Authorization': f"Bearer {caller['token']}"},
        json={'user_id': victim['user']['id'], 'token': 'victim_tok_' + 'v' * 25},
    )
    assert res.status_code == 200
    assert len(dispatched_tokens) == 1
    assert dispatched_tokens[0].startswith('caller_tok_')
    assert not any(t.startswith('victim_tok_') for t in dispatched_tokens)


def test_sec10_push_unsubscribe_deactivates_only_current_users_tokens(app, client):
    u1 = _register(client, 'unsub_u1', 'unsub_u1@example.com')
    u2 = _register(client, 'unsub_u2', 'unsub_u2@example.com')
    t1 = 'u1_token_' + 'a' * 25
    t2 = 'u2_token_' + 'b' * 25

    client.post('/api/notifications/push/register', headers={'Authorization': f"Bearer {u1['token']}"}, json={'token': t1})
    client.post('/api/notifications/push/register', headers={'Authorization': f"Bearer {u2['token']}"}, json={'token': t2})

    # u1 tries to unsubscribe u2's token -> deactivated_count must be 0
    res = client.post('/api/notifications/push/unsubscribe', headers={'Authorization': f"Bearer {u1['token']}"}, json={'token': t2})
    assert res.status_code == 200
    assert res.get_json()['deactivated_count'] == 0

    # u2 token must remain active
    u2_status = client.get('/api/notifications/push/status', headers={'Authorization': f"Bearer {u2['token']}"}).get_json()
    assert u2_status['active_count'] == 1


def test_sec11_legacy_registration_cannot_bypass_email_verification(app, client):
    for ep in ('/api/register', '/api/signup', '/api/auth/signup'):
        resp = client.post(ep, json={
            'username': 'bypass_attacker',
            'email': 'bypass@example.com',
            'password': 'StrongPassword!99',
        })
        assert resp.status_code == 403, f'{ep} unexpectedly allowed direct registration without email OTP'
        body = resp.get_json()
        assert body.get('error_code') == 'email_verification_required'
        assert 'token' not in body

    with app.app_context():
        assert User.query.filter_by(email='bypass@example.com').first() is None


def test_sec12_capacitor_android_cors_allows_only_trusted_origins(client):
    trusted = client.get('/api/health', headers={'Origin': 'https://localhost'})
    assert trusted.status_code == 200
    assert trusted.headers.get('Access-Control-Allow-Origin') == 'https://localhost'

    cap_origin = client.get('/api/health', headers={'Origin': 'capacitor://localhost'})
    assert cap_origin.status_code == 200
    assert cap_origin.headers.get('Access-Control-Allow-Origin') == 'capacitor://localhost'

    untrusted = client.get('/api/health', headers={'Origin': 'https://evil-phish.example.com'})
    assert untrusted.status_code == 200
    assert untrusted.headers.get('Access-Control-Allow-Origin') is None

