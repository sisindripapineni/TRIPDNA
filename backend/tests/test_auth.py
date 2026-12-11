import json

from helpers import create_verified_user

def test_signup_and_login(client):
    # Legacy unverified direct signup endpoint must be blocked
    legacy_payload = {
        "username": "testexplorer",
        "email": "testexplorer@tripdna.com",
        "password": "SecurePassword123!",
    }
    legacy_res = client.post('/api/auth/signup', data=json.dumps(legacy_payload), content_type='application/json')
    assert legacy_res.status_code == 403
    assert legacy_res.get_json().get('error_code') == 'email_verification_required'

    # Verified user login works cleanly
    reg_res, reg_data = create_verified_user(
        client,
        username="testexplorer",
        email="testexplorer@tripdna.com",
        password="SecurePassword123!",
        budget_pref="Moderate",
        travel_style="Solo Traveler",
    )
    assert reg_res.status_code == 200
    assert 'token' in reg_data
    assert reg_data['user']['username'] == 'testexplorer'

    # Test User Login
    login_payload = {
        "email": "testexplorer@tripdna.com",
        "password": "SecurePassword123!"
    }
    login_res = client.post('/api/auth/login', data=json.dumps(login_payload), content_type='application/json')
    assert login_res.status_code == 200
    login_data = login_res.get_json()
    assert 'token' in login_data

def test_login_invalid_credentials(client):
    login_payload = {
        "email": "nonexistent@tripdna.com",
        "password": "wrongpassword"
    }
    res = client.post('/api/auth/login', data=json.dumps(login_payload), content_type='application/json')
    assert res.status_code == 401
