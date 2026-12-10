import json

def test_signup_and_login(client):
    # Test User Registration
    signup_payload = {
        "username": "testexplorer",
        "email": "testexplorer@tripdna.com",
        "password": "SecurePassword123!",
        "budget_pref": "Moderate",
        "travel_style": "Solo Traveler",
        "climate_pref": "Tropical"
    }
    signup_res = client.post('/api/auth/signup', data=json.dumps(signup_payload), content_type='application/json')
    assert signup_res.status_code == 201
    signup_data = signup_res.get_json()
    assert 'token' in signup_data
    assert signup_data['user']['username'] == 'testexplorer'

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
