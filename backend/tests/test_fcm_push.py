import json


def _signup_login(client, name):
    client.post('/api/auth/signup', json={
        'username': name,
        'email': f'{name}@example.com',
        'password': 'Password123!',
    })
    res = client.post('/api/auth/login', json={
        'email': f'{name}@example.com',
        'password': 'Password123!',
    })
    return {'Authorization': f"Bearer {res.get_json()['token']}"}


def test_push_register_status_and_unsubscribe(client):
    assert client.get('/api/notifications/push/status').status_code == 401
    assert client.post('/api/notifications/push/register', json={'token': 'x'}).status_code == 401
    assert client.post('/api/notifications/push/unsubscribe').status_code == 401
    assert client.post('/api/notifications/push/test').status_code == 401

    hdr_a = _signup_login(client, 'fcm_user_a')
    hdr_b = _signup_login(client, 'fcm_user_b')

    bad = client.post('/api/notifications/push/register', json={'token': 'bad'}, headers=hdr_a)
    assert bad.status_code == 400

    valid_tok = 'fcm_test_device_token_1234567890_ABCDEF_xyz99'
    reg = client.post(
        '/api/notifications/push/register',
        json={'token': valid_tok, 'platform': 'web'},
        headers=hdr_a,
    )
    assert reg.status_code == 200
    rdata = reg.get_json()
    assert rdata['registered'] is True
    assert rdata['fcm_protocol'] == 'http_v1'
    assert rdata['device']['token_preview'].endswith('xyz99')
    assert valid_tok not in json.dumps(rdata)

    # Duplicate register updates cleanly without creating 2 active rows
    reg2 = client.post(
        '/api/notifications/push/register',
        json={'token': valid_tok, 'platform': 'web'},
        headers=hdr_a,
    )
    assert reg2.status_code == 200

    st_a = client.get('/api/notifications/push/status', headers=hdr_a).get_json()
    assert st_a['registered'] is True
    assert st_a['active_count'] == 1
    assert st_a['fcm_protocol'] == 'http_v1'
    assert '/v1/projects/' in st_a['endpoint']

    # Cross-user isolation
    st_b = client.get('/api/notifications/push/status', headers=hdr_b).get_json()
    assert st_b['registered'] is False
    assert st_b['active_count'] == 0

    unsub_b = client.post(
        '/api/notifications/push/unsubscribe',
        json={'token': valid_tok},
        headers=hdr_b,
    ).get_json()
    assert unsub_b['deactivated_count'] == 0

    # User A unsubscribes cleanly
    unsub_a = client.post(
        '/api/notifications/push/unsubscribe',
        json={'token': valid_tok},
        headers=hdr_a,
    ).get_json()
    assert unsub_a['unsubscribed'] is True
    assert unsub_a['deactivated_count'] == 1

    st_a_after = client.get('/api/notifications/push/status', headers=hdr_a).get_json()
    assert st_a_after['registered'] is False
    assert st_a_after['active_count'] == 0


def test_firebase_admin_sdk_init_and_http_v1_test_dispatch(client, monkeypatch, tmp_path):
    import firebase_admin
    from firebase_admin import messaging
    import services.push_service as ps
    from routes.account_routes import _clear_push_rate_limits

    _clear_push_rate_limits()
    ps.reset_firebase_admin_for_tests()

    # 1. Missing credential path env
    monkeypatch.setenv('GOOGLE_APPLICATION_CREDENTIALS', '')
    st_none = ps.get_firebase_admin_status()
    assert st_none['ready'] is False
    assert st_none['status'] == 'not_configured'

    # 2. Missing credential file
    monkeypatch.setenv('GOOGLE_APPLICATION_CREDENTIALS', str(tmp_path / 'does_not_exist.json'))
    st_missing = ps.get_firebase_admin_status()
    assert st_missing['ready'] is False
    assert st_missing['status'] == 'credential_file_missing'

    # 3. Valid credential path initializes Firebase Admin SDK cleanly
    fake_cred_file = tmp_path / 'firebase-admin.json'
    fake_cred_file.write_text('{"type":"service_account","project_id":"tripdna-62593"}', encoding='utf-8')
    monkeypatch.setenv('GOOGLE_APPLICATION_CREDENTIALS', str(fake_cred_file))
    monkeypatch.setenv('FIREBASE_PROJECT_ID', 'tripdna-62593')

    class _FakeApp:
        name = '[DEFAULT]'

    sent_messages = []
    monkeypatch.setattr(ps.credentials, 'Certificate', lambda path: {'cert_path': path})
    monkeypatch.setattr(ps.firebase_admin, 'initialize_app', lambda cred, options=None: (
        firebase_admin._apps.setdefault('[DEFAULT]', _FakeApp())
    ))
    monkeypatch.setattr(ps.firebase_admin, 'get_app', lambda: firebase_admin._apps['[DEFAULT]'])

    def fake_send(msg, app=None):
        sent_messages.append(msg)
        if 'expired' in msg.token:
            raise messaging.UnregisteredError('Requested entity was not found.')
        return 'projects/tripdna-62593/messages/0:mock_999'

    monkeypatch.setattr(ps.messaging, 'send', fake_send)

    hdr_a = _signup_login(client, 'fcm_admin_a')
    hdr_b = _signup_login(client, 'fcm_admin_b')

    # User B with 0 devices cannot send test notification
    r_no_dev = client.post('/api/notifications/push/test', headers=hdr_b)
    assert r_no_dev.status_code == 400
    assert r_no_dev.get_json()['status'] == 'no_registered_devices'

    # Register 1 valid + 1 expired token ONLY for user A
    good_tok = 'fcm_valid_token_user_a_1234567890_abcdef'
    exp_tok = 'fcm_expired_token_user_a_1234567890_abcdef'
    client.post('/api/notifications/push/register', json={'token': good_tok}, headers=hdr_a)
    client.post('/api/notifications/push/register', json={'token': exp_tok}, headers=hdr_a)

    # Even if user B passes user_id=1 in body, dispatch stays strictly scoped to user B (no devices)
    r_cross = client.post('/api/notifications/push/test', json={'user_id': 1}, headers=hdr_b)
    assert r_cross.status_code == 400

    # User A triggers test notification -> 1 submitted + 1 expired auto-deactivated
    r_test = client.post('/api/notifications/push/test', headers=hdr_a)
    assert r_test.status_code == 200
    tdata = r_test.get_json()
    assert tdata['status'] == 'partial'
    assert tdata['protocol'] == 'http_v1'
    assert tdata['admin_sdk_ready'] is True
    assert tdata['submitted_count'] == 1
    assert tdata['deactivated_count'] == 1
    assert 'FCM' in tdata['delivery_note']
    assert good_tok not in json.dumps(tdata)
    assert exp_tok not in json.dumps(tdata)

    # Verify expired token was deactivated in DB automatically
    st_after = client.get('/api/notifications/push/status', headers=hdr_a).get_json()
    assert st_after['active_count'] == 1

    # Verify per-user rate limit (5 requests / 5 min) -> 6th call returns 429
    for _ in range(4):
        assert client.post('/api/notifications/push/test', headers=hdr_a).status_code == 200
    r_rl = client.post('/api/notifications/push/test', headers=hdr_a)
    assert r_rl.status_code == 429
    assert r_rl.get_json()['status'] == 'rate_limited'

    ps.reset_firebase_admin_for_tests()
