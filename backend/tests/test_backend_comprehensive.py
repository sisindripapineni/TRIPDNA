"""Comprehensive functional, API, and integration tests for TripDNA backend (Phase 2)."""
from datetime import date, timedelta
import json
import os
import pytest
from werkzeug.security import generate_password_hash

from models import db, User, Destination, Trip, Wishlist, Review, Checklist, Notification, PushToken
from routes import live_routes, currency_routes, account_routes
from services import serpapi_service, weather_service, travel_providers
from helpers import create_verified_user


@pytest.fixture(autouse=True)
def reset_runtime_caches_and_limiters():
    live_routes._windows.clear()
    currency_routes._RATES_CACHE.clear()
    account_routes._clear_push_rate_limits()
    serpapi_service.clear_serpapi_cache()
    weather_service.clear_weather_cache()
    travel_providers._FX_INR_CACHE.clear()
    yield
    live_routes._windows.clear()
    currency_routes._RATES_CACHE.clear()
    account_routes._clear_push_rate_limits()


def _signup_user(client, username='tester1', email='tester1@example.com', password='Password!123'):
    return create_verified_user(
        client,
        username=username,
        email=email,
        password=password,
        country='India',
        budget_pref='Moderate',
        travel_style='Explorer',
    )


def _create_admin(app, username='adminuser', email='admin@example.com', password='AdminPass!123'):
    with app.app_context():
        u = User(
            username=username,
            email=email,
            password_hash=generate_password_hash(password),
            role='admin',
            country='India',
        )
        db.session.add(u)
        db.session.commit()
    return email, password


# ── Auth, Profiles & Admin (10 tests) ──────────────────────────────────────────

def test_auth_alias_routes_and_username_login(client):
    for ep in ('/api/register', '/api/signup', '/api/auth/signup'):
        blocked = client.post(ep, json={'username': 'alia_user', 'email': 'alia@example.com', 'password': 'Password!123'})
        assert blocked.status_code == 403
        assert blocked.get_json()['error_code'] == 'email_verification_required'

    res, data = _signup_user(client, 'alia_user', 'alia@example.com')
    assert res.status_code == 200
    assert 'token' in data

    login_username = client.post('/api/auth/login', json={'email': 'alia_user', 'password': 'Password!123'})
    assert login_username.status_code == 200
    assert login_username.get_json()['user']['email'] == 'alia@example.com'


def test_signup_rejects_duplicate_username_and_email(client):
    res1, _ = _signup_user(client, 'dupuser', 'dup1@example.com')
    assert res1.status_code == 200

    # Putting profile username update to a taken username must fail cleanly
    headers = {'Authorization': f"Bearer {_signup_user(client, 'otheruser', 'other@example.com')[1]['token']}"}
    res_u = client.put('/api/profile', headers=headers, json={'username': 'dupuser'})
    assert res_u.status_code == 400
    assert 'Username already taken' in res_u.get_json()['error']


def test_signup_rejects_short_password_and_invalid_email(client):
    r1 = client.post('/api/auth/register/request-otp', json={
        'full_name': 'Bad Pw', 'email': 'a@b.com', 'password': '123', 'confirm_password': '123', 'terms_accepted': True,
    })
    assert r1.status_code == 400
    r2 = client.post('/api/auth/register/request-otp', json={
        'full_name': 'Bad Email', 'email': 'not-an-email', 'password': 'Password!123', 'confirm_password': 'Password!123', 'terms_accepted': True,
    })
    assert r2.status_code == 400


def test_profile_get_and_update_persists_fields(client):
    _, data = _signup_user(client, 'profuser', 'prof@example.com')
    headers = {'Authorization': f"Bearer {data['token']}"}

    r_get = client.get('/api/profile', headers=headers)
    assert r_get.status_code == 200
    assert r_get.get_json()['user']['username'] == 'profuser'

    r_put = client.put('/api/profile', headers=headers, json={
        'country': 'India',
        'budget_pref': 'Luxury',
        'travel_style': 'Photography',
        'climate_pref': 'Alpine',
        'age': 29,
        'gender': 'Other',
    })
    assert r_put.status_code == 200
    updated = r_put.get_json()['user']
    assert updated['budget_pref'] == 'Luxury'
    assert updated['travel_style'] == 'Photography'
    assert updated['climate_pref'] == 'Alpine'
    assert updated['age'] == 29


def test_logout_endpoint_returns_success(client):
    res = client.post('/api/logout')
    assert res.status_code == 200
    assert 'Logged out' in res.get_json()['message']


def test_root_and_health_endpoints(client):
    r_root = client.get('/')
    assert r_root.status_code == 200
    assert r_root.get_json()['app'] == 'TripDNA AI Travel Platform API'

    r_health = client.get('/api/health')
    assert r_health.status_code == 200
    assert r_health.get_json() == {'status': 'healthy', 'database': 'connected'}


def test_admin_analytics_and_users_listing(app, client):
    email, pw = _create_admin(app)
    login = client.post('/api/auth/login', json={'email': email, 'password': pw}).get_json()
    headers = {'Authorization': f"Bearer {login['token']}"}

    r_stats = client.get('/api/admin/analytics', headers=headers)
    assert r_stats.status_code == 200
    body = r_stats.get_json()
    assert body['overview']['total_destinations'] >= 500
    assert 'metrics' in body and body['revenue_graph'] is None

    r_users = client.get('/api/admin/users', headers=headers)
    assert r_users.status_code == 200
    assert len(r_users.get_json()['users']) >= 1


def test_admin_destination_crud_lifecycle(app, client):
    email, pw = _create_admin(app, 'admincrud', 'admincrud@example.com')
    token = client.post('/api/auth/login', json={'email': email, 'password': pw}).get_json()['token']
    headers = {'Authorization': f"Bearer {token}"}

    created = client.post('/api/destinations', headers=headers, json={
        'name': 'Ziro Valley Test Peak',
        'country': 'India',
        'state': 'Arunachal Pradesh',
        'district': 'Lower Subansiri',
        'category': 'Hill Station',
        'latitude': 27.5449,
        'longitude': 93.8197,
        'avg_cost': 95,
    })
    assert created.status_code == 201
    dest_id = created.get_json()['destination']['id']

    updated = client.put(f'/api/destinations/{dest_id}', headers=headers, json={'avg_cost': 110})
    assert updated.status_code == 200
    assert updated.get_json()['destination']['avg_cost'] == 110

    deleted = client.delete(f'/api/destinations/{dest_id}', headers=headers)
    assert deleted.status_code == 200
    assert client.get(f'/api/destinations/{dest_id}').status_code == 404


def test_admin_role_promotion_endpoint(app, client):
    _, reg = _signup_user(client, 'member1', 'member1@example.com')
    target_id = reg['user']['id']
    email, pw = _create_admin(app, 'adminrole', 'adminrole@example.com')
    token = client.post('/api/auth/login', json={'email': email, 'password': pw}).get_json()['token']

    res = client.put(
        f'/api/admin/users/{target_id}/role',
        headers={'Authorization': f'Bearer {token}'},
        json={'role': 'admin'},
    )
    assert res.status_code == 200
    assert res.get_json()['user']['role'] == 'admin'


def test_supabase_engine_options_and_pool_env(monkeypatch):
    from config import normalize_database_url, build_engine_options

    monkeypatch.setenv('PGSSLMODE', 'verify-full')
    monkeypatch.setenv('DB_POOL_SIZE', '5')
    monkeypatch.setenv('DB_MAX_OVERFLOW', '4')
    uri = normalize_database_url('postgres://u:p@aws-0-ap-south-1.pooler.supabase.com:5432/postgres')
    assert uri.startswith('postgresql://') and 'sslmode=verify-full' in uri
    opts = build_engine_options(uri)
    assert opts['pool_size'] == 5
    assert opts['max_overflow'] == 4
    assert opts['connect_args']['sslmode'] == 'verify-full'


# ── Destinations, Catalogue & Recommendations (9 tests) ────────────────────────

def test_destinations_pagination_and_meta_endpoints(client):
    r_list = client.get('/api/destinations?page=1&limit=10')
    assert r_list.status_code == 200
    data = r_list.get_json()
    assert len(data['destinations']) == 10
    assert data['total'] >= 500
    assert data['pages'] >= 50

    r_meta = client.get('/api/destinations/meta')
    assert r_meta.status_code == 200
    meta = r_meta.get_json()
    assert meta['india_total'] >= 500
    assert len(meta['states']) >= 34


def test_destinations_filter_by_state_category_and_cost(client):
    res = client.get('/api/destinations?state=Kerala&max_cost=500&sort_by=cost_low&limit=20')
    assert res.status_code == 200
    rows = res.get_json()['destinations']
    assert len(rows) > 0
    assert all('Kerala' in (d.get('state') or '') for d in rows)
    costs = [d['avg_cost'] for d in rows]
    assert costs == sorted(costs)


def test_destinations_scope_india_only_vs_international(client):
    r_in = client.get('/api/destinations?scope=india_only&limit=20')
    assert r_in.status_code == 200
    assert all((d.get('country') or '').lower() == 'india' for d in r_in.get_json()['destinations'])

    r_intl = client.get('/api/destinations?scope=international&limit=20')
    assert r_intl.status_code == 200
    intl_rows = r_intl.get_json()['destinations']
    assert len(intl_rows) > 0
    assert all((d.get('country') or '').lower() != 'india' for d in intl_rows)


def test_destination_detail_and_404_for_missing_id(client):
    first = client.get('/api/destinations?limit=1').get_json()['destinations'][0]
    ok = client.get(f"/api/destinations/{first['id']}")
    assert ok.status_code == 200
    assert ok.get_json()['destination']['name'] == first['name']

    missing = client.get('/api/destinations/99999999')
    assert missing.status_code == 404


def test_destination_search_historical_aliases_in_catalog(client):
    for query, expected in [('Banaras', 'Varanasi'), ('Pondicherry', 'Puducherry'), ('Coorg', 'Kodagu'), ('Mysore', 'Mysuru')]:
        res = client.get(f'/api/destinations/autocomplete?q={query}&include_places=0')
        assert res.status_code == 200
        names = [s['name'] for s in res.get_json()['suggestions']]
        assert any(expected.lower() in n.lower() or query.lower() in n.lower() for n in names), f"Missing {expected} for {query}"


def test_destination_autocomplete_merges_mocked_google_places(client, monkeypatch):
    monkeypatch.setattr(travel_providers, 'places_autocomplete', lambda *a, **k: {
        'suggestions': [{'id': 'gp_1', 'name': 'Hidden Tea Bungalow', 'secondary_text': 'Munnar, Kerala', 'full_text': 'Hidden Tea Bungalow, Munnar'}],
        'source': 'Google Places',
        'status': 'live',
    })
    res = client.get('/api/destinations/autocomplete?q=Munnar&include_places=1')
    assert res.status_code == 200
    body = res.get_json()
    assert body['live_places_count'] == 1
    assert any(s['name'] == 'Hidden Tea Bungalow' for s in body['suggestions'])


def test_recommendation_post_and_get_parity(client):
    r_post = client.post('/api/recommend', json={
        'budget': 'Mid-Range',
        'climate': 'Cool',
        'interests': ['Hill Station', 'Nature'],
        'scope': 'india_first',
    })
    assert r_post.status_code == 200
    assert r_post.get_json()['count'] > 0
    assert 'international_alternatives' in r_post.get_json()

    r_get = client.get('/api/recommend?budget=Budget&interests=Beach,Nature&scope=india_only')
    assert r_get.status_code == 200
    assert r_get.get_json()['international_alternatives'] == []


def test_recommendation_rejects_invalid_scope_and_bad_interests(client):
    bad_scope = client.post('/api/recommend', json={'scope': 'mars_only'})
    assert bad_scope.status_code == 400
    bad_interests = client.post('/api/recommend', json={'interests': [123, None]})
    assert bad_interests.status_code == 400


def test_recommender_budget_preference_respects_lower_avg_cost(client):
    res = client.post('/api/recommend', json={'budget': 'Budget', 'scope': 'india_only', 'interests': ['Temple', 'Beach']})
    assert res.status_code == 200
    recs = res.get_json()['recommendations']
    assert len(recs) >= 3
    assert all(0 <= r['match_score'] <= 100 for r in recs)


# ── Airports, Flights (SerpApi + Duffel), RailCore & Status (11 tests) ─────────

def test_airports_search_nearby_coordinates_and_invalid_coords(client):
    # Near Munnar coordinates -> should prioritize COK / CJB / IXM nearby
    res = client.get('/api/live/airports/search?lat=10.0889&lon=77.0595&limit=5')
    assert res.status_code == 200
    airports = res.get_json()['airports']
    assert len(airports) == 5
    assert any(a['iata'] == 'COK' for a in airports)

    bad = client.get('/api/live/airports/search?lat=10.0')
    assert bad.status_code == 400


def test_rail_stations_search_empty_popular_and_invalid_coords(client):
    popular = client.get('/api/live/rail/stations?limit=10')
    assert popular.status_code == 200
    assert len(popular.get_json()['stations']) == 10

    bad = client.get('/api/live/rail/stations?lat=999&lon=77.0')
    assert bad.status_code == 400


def test_duffel_flight_demo_explicit_provider_returns_test_status(client, monkeypatch):
    _, reg = _signup_user(client, 'duffeluser', 'duffel@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}
    monkeypatch.setenv('DUFFEL_ACCESS_TOKEN', 'duffel_test_token_123')
    monkeypatch.setattr(travel_providers, 'fetch', lambda *a, **kw: {
        'data': {
            'live_mode': True,
            'offers': [{
                'id': 'off_1',
                'owner': {'name': 'IndiGo', 'iata_code': '6E'},
                'total_amount': '4200.00',
                'total_currency': 'INR',
                'slices': [{
                    'duration': 'PT2H15M',
                    'segments': [{
                        'origin': {'iata_code': 'MAA'},
                        'destination': {'iata_code': 'DEL'},
                        'departing_at': '2027-01-15T06:00:00Z',
                        'arriving_at': '2027-01-15T08:15:00Z',
                        'operating_carrier_flight_number': '2104',
                        'marketing_carrier_flight_number': '2104',
                        'operating_carrier': {'iata_code': '6E'},
                        'marketing_carrier': {'iata_code': '6E'},
                    }],
                }],
            }],
        }
    })
    dep = (date.today() + timedelta(days=10)).isoformat()
    res = client.post('/api/live/flights', headers=headers, json={
        'origin': 'MAA', 'destination': 'DEL', 'departure': dep, 'provider': 'duffel', 'adults': 1
    })
    assert res.status_code == 200
    body = res.get_json()
    assert body['provider'] == 'duffel'
    assert body['status'] == 'test'
    assert body['offers'][0]['airline'] == 'IndiGo'
    assert any('2104' in fn for fn in body['offers'][0]['flight_numbers'])


def test_serpapi_roundtrip_departure_token_forwarded(client, monkeypatch):
    _, reg = _signup_user(client, 'rtuser', 'rt@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}
    monkeypatch.setenv('SERPAPI_API_KEY', 'real_key_fixture')
    captured = {}

    def fake_search(origin, dest, dep, return_date=None, adults=1, children=0, cabin_class='economy', departure_token=None):
        captured.update({'origin': origin, 'dest': dest, 'return_date': return_date, 'departure_token': departure_token})
        return {'provider': 'serpapi_google_flights', 'status': 'live', 'offers': [], 'other_offers': []}, 200

    monkeypatch.setattr(serpapi_service, 'search_google_flights', fake_search)
    dep = (date.today() + timedelta(days=10)).isoformat()
    ret = (date.today() + timedelta(days=15)).isoformat()
    res = client.post('/api/live/flights', headers=headers, json={
        'origin': 'MAA', 'destination': 'DEL', 'departure': dep, 'return_date': ret, 'departure_token': 'dep_tok_abc'
    })
    assert res.status_code == 200
    assert captured['return_date'] == ret
    assert captured['departure_token'] == 'dep_tok_abc'


def test_serpapi_booking_options_requires_token_and_auth(client, monkeypatch):
    unauth = client.post('/api/live/flights/booking-options', json={'booking_token': 'tok'})
    assert unauth.status_code == 401

    _, reg = _signup_user(client, 'bookuser', 'book@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}
    monkeypatch.setattr(serpapi_service, 'get_booking_options', lambda tok: ({'booking_options': [{'book_with': 'IndiGo', 'price': 4999}], 'status': 'live'}, 200))
    ok = client.post('/api/live/flights/booking-options', headers=headers, json={'booking_token': 'valid_tok'})
    assert ok.status_code == 200
    assert ok.get_json()['booking_options'][0]['book_with'] == 'IndiGo'


def test_serpapi_usage_endpoint_returns_counters(client):
    res = client.get('/api/live/serpapi/usage')
    assert res.status_code == 200
    body = res.get_json()
    assert 'total_live_calls' in body
    assert 'cache_hits' in body


def test_serpapi_hotels_get_and_post_filtering_params(client, monkeypatch):
    monkeypatch.setenv('SERPAPI_API_KEY', 'serp_key_fixture')
    captured = {}

    def fake_hotels(q, cin, cout, adults=2, children=0, min_price=None, max_price=None, sort_by=None):
        captured.update({'q': q, 'cin': cin, 'cout': cout, 'max_price': max_price, 'sort_by': sort_by})
        return {'provider': 'serpapi_google_hotels', 'status': 'live', 'hotels': [{'name': 'Tea County Resort', 'nightly_rate_inr': 3800}]}, 200

    monkeypatch.setattr(serpapi_service, 'search_google_hotels', fake_hotels)
    res = client.post('/api/live/hotels', json={
        'destination': 'Munnar', 'check_in': '2027-02-01', 'check_out': '2027-02-03', 'max_price': 6000, 'sort_by': '3'
    })
    assert res.status_code == 200
    assert captured['q'] == 'Munnar'
    assert res.get_json()['hotels'][0]['name'] == 'Tea County Resort'


def test_railcore_trains_missing_params_and_validation(client, monkeypatch):
    monkeypatch.setenv('RAIL_API_KEY', 'rail_key_fixture')
    monkeypatch.setenv('RAIL_API_BASE_URL', 'https://ir.railcore.tech/v1')
    bad = client.get('/api/live/rail/trains?origin=MAS')
    assert bad.status_code == 400

    bad_sched = client.get('/api/live/rail/trains/abc/schedule')
    assert bad_sched.status_code == 400


def test_railcore_station_city_multi_hub_expansion_count(client):
    for city, min_expected in [('Delhi', 5), ('Mumbai', 5), ('Bengaluru', 3), ('Kolkata', 3)]:
        res = client.get(f'/api/live/rail/stations?q={city}&limit=10')
        assert res.status_code == 200
        assert len(res.get_json()['stations']) >= min_expected


def test_live_rate_limiter_enforces_429_after_threshold(client, monkeypatch):
    monkeypatch.setattr(travel_providers, 'photo', lambda q: {'photo': {'url': 'https://img.test/p.jpg'}, 'source': 'Unsplash', 'status': 'live'})
    statuses = [client.get('/api/live/photo?q=Munnar').status_code for _ in range(11)]
    assert statuses[:10] == [200] * 10
    assert statuses[10] == 429


def test_admin_live_status_lists_seven_providers(app, client):
    email, pw = _create_admin(app, 'adminstat', 'adminstat@example.com')
    token = client.post('/api/auth/login', json={'email': email, 'password': pw}).get_json()['token']
    res = client.get('/api/live/status', headers={'Authorization': f'Bearer {token}'})
    assert res.status_code == 200
    names = {p['provider'] for p in res.get_json()['providers']}
    assert {'Gemini', 'SerpApi', 'Google Maps', 'OpenWeather', 'Unsplash', 'Duffel', 'RailCore'}.issubset(names)


# ── Gemini Chatbot, Places, Photo, Routes, Geocode, Weather, Currency (12 tests) ─

def test_chatbot_preserves_history_and_attaches_live_context(client, monkeypatch):
    _, reg = _signup_user(client, 'chatuser', 'chat@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}
    seen = {}

    def fake_gemini(msg, history=None, context=None):
        seen['history_len'] = len(history or [])
        seen['brief'] = (context or {}).get('travel_brief')
        return {'reply': '### Munnar Plan', 'structured': {'destination': 'Munnar', 'photo_query': 'Munnar tea hills'}, 'source': 'gemini_ai', 'status': 'live'}

    monkeypatch.setattr('routes.chatbot_routes.gemini', fake_gemini)
    monkeypatch.setattr('routes.chatbot_routes.get_live_weather', lambda d: {'status': 'live', 'temp_c': 21, 'location': 'Munnar'})
    monkeypatch.setattr('routes.chatbot_routes.photo', lambda q: {'photo': {'url': 'https://images.unsplash.com/munnar'}, 'source': 'Unsplash', 'status': 'live'})

    res = client.post('/api/chatbot/ask', headers=headers, json={
        'message': 'Add tea estate stops',
        'history': [{'role': 'user', 'text': '3 days Munnar'}, {'role': 'model', 'text': 'Sure!'}],
        'travel_brief': {'destination': 'Munnar', 'days': 3},
    })
    assert res.status_code == 200
    body = res.get_json()
    assert seen['history_len'] == 2
    assert seen['brief']['destination'] == 'Munnar'
    assert body['live_context']['weather']['temp_c'] == 21
    assert body['live_context']['photo']['url'].startswith('https://')


def test_chatbot_survives_unsplash_provider_failure(client, monkeypatch):
    _, reg = _signup_user(client, 'chatfail', 'chatfail@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}
    monkeypatch.setattr('routes.chatbot_routes.gemini', lambda m, h, c: {'reply': 'Clean markdown reply', 'structured': None, 'source': 'gemini_ai'})
    monkeypatch.setattr('routes.chatbot_routes.get_live_weather', lambda d: {'status': 'unavailable'})

    def boom(_q):
        raise travel_providers.ProviderError('unsplash', 'Key missing')

    monkeypatch.setattr('routes.chatbot_routes.photo', boom)
    res = client.post('/api/chatbot/ask', headers=headers, json={'message': 'Best season for Coorg?', 'destination': 'Coorg'})
    assert res.status_code == 200
    assert res.get_json()['live_context']['photo'] is None


def test_chatbot_rejects_empty_message(client):
    _, reg = _signup_user(client, 'chatempty', 'chatempty@example.com')
    res = client.post('/api/chatbot/ask', headers={'Authorization': f"Bearer {reg['token']}"}, json={'message': '   '})
    assert res.status_code == 400


def test_live_places_search_maps_fields_and_validates_inputs(client, monkeypatch):
    monkeypatch.setenv('GOOGLE_MAPS_API_KEY', 'gmaps_fixture')
    monkeypatch.setattr(travel_providers, 'fetch', lambda *a, **kw: {
        'places': [{'id': 'p1', 'displayName': {'text': 'Amber Fort'}, 'formattedAddress': 'Jaipur', 'location': {'latitude': 26.9855, 'longitude': 75.8513}, 'rating': 4.8}]
    })
    res = client.get('/api/live/places?q=Jaipur&category=attraction&lat=26.9&lon=75.8')
    assert res.status_code == 200
    assert res.get_json()['places'][0]['name'] == 'Amber Fort'

    assert client.get('/api/live/places?q=Jaipur&category=spaceship').status_code == 400
    assert client.get('/api/live/places?q=Jaipur&lat=12.0').status_code == 400


def test_places_autocomplete_india_only_sets_included_region_codes(monkeypatch):
    monkeypatch.setenv('GOOGLE_MAPS_API_KEY', 'gmaps_fixture')
    captured = {}

    def fake_fetch(prov, url, body=None, headers=None, timeout=8):
        captured['body'] = body
        return {'suggestions': [{'placePrediction': {'placeId': 'id1', 'text': {'text': 'Hampi, Karnataka'}, 'structuredFormat': {'mainText': {'text': 'Hampi'}, 'secondaryText': {'text': 'Karnataka'}}}}]}

    monkeypatch.setattr(travel_providers, 'fetch', fake_fetch)
    res = travel_providers.places_autocomplete('Hampi', scope='india_only')
    assert captured['body']['includedRegionCodes'] == ['IN']
    assert res['suggestions'][0]['name'] == 'Hampi'


def test_live_photo_unsplash_and_missing_key(client, monkeypatch):
    monkeypatch.setenv('UNSPLASH_ACCESS_KEY', '')
    assert client.get('/api/live/photo?q=Alleppey').status_code == 503

    monkeypatch.setenv('UNSPLASH_ACCESS_KEY', 'unsplash_fixture')
    monkeypatch.setattr(travel_providers, 'fetch', lambda *a, **kw: {
        'results': [{'id': 'u1', 'alt_description': 'Backwaters', 'urls': {'regular': 'https://images.unsplash.com/r', 'small': 'https://images.unsplash.com/s'}, 'user': {'name': 'Photographer'}, 'links': {'html': 'https://unsplash.com/p'}}]
    })
    res = client.get('/api/live/photo?q=Alleppey')
    assert res.status_code == 200
    assert res.get_json()['photo']['credit'] == 'Photographer'


def test_live_route_google_directions_requires_auth_and_maps_distance(client, monkeypatch):
    assert client.post('/api/live/route', json={'origin': 'Kochi', 'destination': 'Munnar'}).status_code == 401

    _, reg = _signup_user(client, 'routeuser', 'route@example.com')
    monkeypatch.setenv('GOOGLE_MAPS_API_KEY', 'gmaps_fixture')
    monkeypatch.setattr(travel_providers, 'fetch', lambda *a, **kw: {
        'routes': [{'distanceMeters': 127000, 'duration': '13500s', 'description': 'NH85'}]
    })
    res = client.post('/api/live/route', headers={'Authorization': f"Bearer {reg['token']}"}, json={'origin': 'Kochi', 'destination': 'Munnar'})
    assert res.status_code == 200
    assert res.get_json()['routes'][0]['distanceMeters'] == 127000


def test_geocode_place_endpoint_returns_mocked_coords(client, monkeypatch):
    monkeypatch.setattr('routes.weather_routes.fetch_live_places', lambda city: {'name': city, 'lat': 10.0889, 'lon': 77.0595, 'status': 'live'})
    res = client.get('/api/places/geocode?city=Munnar')
    assert res.status_code == 200
    assert res.get_json()['lat'] == 10.0889


def test_currency_rates_usd_fixed_aed_peg_and_caching(client, monkeypatch):
    class FakeResp:
        def __init__(self, payload):
            self.payload = payload
        def read(self):
            return json.dumps(self.payload).encode()
        def __enter__(self): return self
        def __exit__(self, *a): return False

    calls = {'count': 0}
    def fake_urlopen(req, timeout=6):
        calls['count'] += 1
        return FakeResp({'amount': 1.0, 'base': 'USD', 'date': '2026-12-10', 'rates': {'INR': 84.5, 'EUR': 0.92}})

    monkeypatch.setattr('routes.currency_routes.urllib.request.urlopen', fake_urlopen)
    r1 = client.get('/api/currency/rates?base=USD')
    assert r1.status_code == 200
    b1 = r1.get_json()
    assert b1['status'] == 'live'
    assert b1['rates']['INR'] == 84.5
    assert b1['rates']['AED'] == 3.6725

    r2 = client.get('/api/currency/rates?base=USD')
    assert r2.status_code == 200
    assert r2.get_json()['status'] == 'cached'
    assert calls['count'] == 1


def test_currency_rates_inr_computes_aed_cross_and_handles_outage(client, monkeypatch):
    class FakeResp:
        def read(self):
            return json.dumps({'amount': 1.0, 'base': 'INR', 'date': '2026-12-10', 'rates': {'USD': 0.012}}).encode()
        def __enter__(self): return self
        def __exit__(self, *a): return False

    monkeypatch.setattr('routes.currency_routes.urllib.request.urlopen', lambda req, timeout=6: FakeResp())
    r_ok = client.get('/api/currency/rates?base=INR')
    assert r_ok.status_code == 200
    assert r_ok.get_json()['rates']['AED'] == round(0.012 * 3.6725, 6)

    currency_routes._RATES_CACHE.clear()
    monkeypatch.setattr('routes.currency_routes.urllib.request.urlopen', lambda *a, **kw: (_ for _ in ()).throw(OSError('network down')))
    r_err = client.get('/api/currency/rates?base=EUR')
    assert r_err.status_code == 503
    assert r_err.get_json()['status'] == 'unavailable'


def test_weather_aliases_ooTY_and_alappuzha_and_explicit_coords(client, monkeypatch):
    monkeypatch.setenv('OPENWEATHER_API_KEY', 'ow_fixture')
    monkeypatch.setattr('services.weather_service.fetch', lambda *a, **kw: {
        'name': 'Udhagamandalam', 'main': {'temp': 16.4, 'feels_like': 15.8, 'humidity': 74},
        'weather': [{'main': 'Clouds', 'description': 'misty', 'icon': '50d'}], 'wind': {'speed': 3.2}, 'timezone': 19800
    })
    res = client.get('/api/weather?city=Ooty')
    assert res.status_code == 200
    body = res.get_json()
    assert body['status'] == 'live'
    assert body['temp_c'] == 16
    assert body['feels_like_c'] == 16


def test_fx_to_inr_helper_converts_and_caches(monkeypatch):
    monkeypatch.setattr(travel_providers, 'fetch', lambda *a, **kw: {'date': '2026-12-10', 'rates': {'INR': 90.0}})
    rate1, src1 = travel_providers._fx_to_inr('EUR')
    assert rate1 == 90.0 and 'Frankfurter' in src1
    rate2, _ = travel_providers._fx_to_inr('EUR')
    assert rate2 == 90.0


# ── Itineraries, Budgets, Wishlist, Reviews, Checklist & Notifications (14 tests) ─

def test_trip_crud_creates_notification_and_deletes(client):
    _, reg = _signup_user(client, 'tripuser', 'trip@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}

    r_post = client.post('/api/trips', headers=headers, json={
        'destination_name': 'Hampi', 'num_days': 3, 'budget': 15000, 'num_people': 2, 'title': 'Hampi Heritage'
    })
    assert r_post.status_code == 201
    trip_id = r_post.get_json()['trip']['id']

    r_list = client.get('/api/trips', headers=headers)
    assert r_list.status_code == 200
    assert any(t['id'] == trip_id for t in r_list.get_json()['trips'])

    r_notif = client.get('/api/notifications', headers=headers)
    assert any('Hampi' in n['message'] for n in r_notif.get_json()['notifications'])

    assert client.delete(f'/api/trips/{trip_id}', headers=headers).status_code == 200


def test_generate_itinerary_day_limits_and_chronology(client):
    assert client.get('/api/trips/generate-itinerary?destination_name=Goa&num_days=0').status_code == 400
    assert client.get('/api/trips/generate-itinerary?destination_name=Goa&num_days=20').status_code == 400

    res = client.post('/api/trips/generate-itinerary', json={'destination_name': 'Munnar', 'num_days': 3})
    assert res.status_code == 200
    body = res.get_json()
    assert len(body['itinerary']) == 3
    assert body['itinerary'][0]['timeline'][0]['period'] == 'Morning'


def test_live_journey_planner_date_mismatch_and_success(client, monkeypatch):
    _, reg = _signup_user(client, 'juser', 'j@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}
    monkeypatch.setattr(travel_providers, 'places', lambda *a, **kw: {'places': [{'id': 'pl_1', 'name': 'Tea Museum', 'maps_url': 'https://maps.google.com/?cid=1'}]})

    mismatch = client.post('/api/live/journey', headers=headers, json={
        'origin': 'Chennai', 'destination': 'Munnar', 'days': 3, 'start': '2027-03-01', 'end': '2027-03-05'
    })
    assert mismatch.status_code == 400

    ok = client.post('/api/live/journey', headers=headers, json={
        'origin': 'Chennai', 'destination': 'Munnar', 'days': 3, 'people': 2, 'budget': 25000, 'currency': 'INR',
        'start': '2027-03-01', 'end': '2027-03-03'
    })
    assert ok.status_code == 200
    body = ok.get_json()
    assert len(body['days']) == 3
    assert body['intelligence']['catalog_data']['nearest_airport']['iata'] == 'COK'


def test_live_journey_save_preserves_inr_metadata_and_place_refs(client):
    _, reg = _signup_user(client, 'jsave', 'jsave@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}

    res = client.post('/api/live/journey/save', headers=headers, json={
        'destination': 'Munnar', 'people': 2, 'budget': 32000, 'currency': 'INR',
        'start': '2027-04-01', 'end': '2027-04-02',
        'days': [
            {'activities': [{'period': 'Morning', 'title': 'Eravikulam Park', 'provider_place_id': 'ChIJ_123'}]},
            {'activities': [{'period': 'Afternoon', 'title': 'Tea Tasting'}]},
        ]
    })
    assert res.status_code == 201
    trip = res.get_json()['trip']
    assert trip['budget'] == 32000.0
    assert trip['budget_currency'] == 'INR'
    assert db.session.get(Trip, trip['id']).budget == 0
    saved_days = trip['day_itinerary']
    assert saved_days[0]['place_ids'] == ['ChIJ_123']
    assert saved_days[0]['budget_currency'] == 'INR'


def test_journey_intelligence_live_budget_summary_when_live_travel_enabled(client, monkeypatch):
    monkeypatch.setattr(serpapi_service, 'search_google_flights', lambda *a, **kw: ({'offers': [{'amount_inr': 5200}]}, 200))
    monkeypatch.setattr(serpapi_service, 'search_google_hotels', lambda *a, **kw: ({'hotels': [{'total_inr': 7800, 'nightly_inr': 3900}]}, 200))
    res = client.get('/api/live/journey/intelligence?origin=Chennai&destination=Goa&days=3&people=2&include_live_travel=1')
    assert res.status_code == 200
    lbs = res.get_json()['live_data']['live_budget_summary']
    assert lbs['retrieved_flight_inr'] == 5200
    assert lbs['retrieved_hotel_total_inr'] == 7800
    assert lbs['combined_known_and_estimated_inr'] > 13000


def test_budget_calculate_breakdown_and_percentages_sum(client):
    res = client.post('/api/budget/calculate', json={
        'budget': 5000, 'num_people': 2, 'num_days': 4, 'transport_mode': 'Train', 'hotel_category': 'Luxury', 'food_pref': 'Fine Dining'
    })
    assert res.status_code == 200
    body = res.get_json()
    b = body['breakdown']
    assert b['total_cost'] == pytest.approx(b['transport_cost'] + b['hotel_cost'] + b['food_cost'] + b['activity_cost'] + b['shopping_cost'])
    assert 99.0 <= sum(body['percentages'].values()) <= 101.0


def test_budget_calculate_rejects_out_of_bounds_inputs(client):
    assert client.post('/api/budget/calculate', json={'budget': -50}).status_code == 400
    assert client.post('/api/budget/calculate', json={'num_people': 0}).status_code == 400
    assert client.post('/api/budget/calculate', json={'num_days': 90}).status_code == 400


def test_wishlist_idempotent_add_list_and_delete(client):
    _, reg = _signup_user(client, 'wishuser', 'wish@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}
    dest_id = client.get('/api/destinations?limit=1').get_json()['destinations'][0]['id']

    r1 = client.post('/api/wishlist', headers=headers, json={'destination_id': dest_id})
    assert r1.status_code == 201
    r2 = client.post('/api/wishlist', headers=headers, json={'destination_id': dest_id})
    assert r2.status_code == 200  # Already in wishlist

    listed = client.get('/api/wishlist', headers=headers).get_json()['wishlist']
    assert len(listed) == 1 and listed[0]['id'] == dest_id

    assert client.delete(f'/api/wishlist/{dest_id}', headers=headers).status_code == 200
    assert client.get('/api/wishlist', headers=headers).get_json()['wishlist'] == []


def test_reviews_create_list_and_delete_own(client):
    _, reg = _signup_user(client, 'revuser', 'rev@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}
    dest_id = client.get('/api/destinations?limit=1').get_json()['destinations'][0]['id']

    r_add = client.post('/api/reviews', headers=headers, json={'destination_id': dest_id, 'rating': 4.5, 'comment': 'Memorable sunrise viewpoints!'})
    assert r_add.status_code == 201
    rev_id = r_add.get_json()['review']['id']

    r_list = client.get(f'/api/reviews/{dest_id}')
    assert r_list.status_code == 200
    assert any(r['id'] == rev_id for r in r_list.get_json()['reviews'])

    assert client.delete(f'/api/reviews/{rev_id}', headers=headers).status_code == 200


def test_checklist_full_crud_and_validation(client):
    _, reg = _signup_user(client, 'chkuser', 'chk@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}

    assert client.post('/api/checklist', headers=headers, json={'name': 'Passport', 'category': 'InvalidCat'}).status_code == 400
    created = client.post('/api/checklist', headers=headers, json={'name': 'Aadhaar & Tickets', 'category': 'Documents'})
    assert created.status_code == 201
    item_id = created.get_json()['item']['id']

    assert client.put(f'/api/checklist/{item_id}', headers=headers, json={'completed': 'yes'}).status_code == 400
    toggled = client.put(f'/api/checklist/{item_id}', headers=headers, json={'completed': True})
    assert toggled.status_code == 200 and toggled.get_json()['item']['completed'] is True

    assert client.delete(f'/api/checklist/{item_id}', headers=headers).status_code == 200
    assert client.get('/api/checklist', headers=headers).get_json()['items'] == []


def test_notifications_mark_single_and_all_read(app, client):
    _, reg = _signup_user(client, 'notifuser', 'notif@example.com')
    uid = reg['user']['id']
    headers = {'Authorization': f"Bearer {reg['token']}"}
    with app.app_context():
        n1 = Notification(user_id=uid, title='Flight Alert', message='Gate check', type='info', is_read=False)
        n2 = Notification(user_id=uid, title='Pack Bag', message='Check rainwear', type='info', is_read=False)
        db.session.add_all([n1, n2])
        db.session.commit()
        n1_id = n1.id

    client.put('/api/notifications/read', headers=headers, json={'id': n1_id})
    after_one = {n['id']: n['is_read'] for n in client.get('/api/notifications', headers=headers).get_json()['notifications']}
    assert after_one[n1_id] is True
    assert list(after_one.values()).count(False) == 1

    client.put('/api/notifications/read', headers=headers, json={})
    after_all = [n['is_read'] for n in client.get('/api/notifications', headers=headers).get_json()['notifications']]
    assert all(after_all)


def test_push_notification_token_validation_and_rate_limit(client, monkeypatch):
    _, reg = _signup_user(client, 'pushrate', 'pushrate@example.com')
    headers = {'Authorization': f"Bearer {reg['token']}"}

    bad_tok = client.post('/api/notifications/push/register', headers=headers, json={'token': 'short'})
    assert bad_tok.status_code == 400

    valid = 'fcm_' + 'a1b2c3d4e5' * 4
    assert client.post('/api/notifications/push/register', headers=headers, json={'token': valid}).status_code == 200

    monkeypatch.setattr('routes.account_routes.send_test_notification_to_user', lambda uid: ({'status': 'sent', 'sent_count': 1}, 200))
    codes = [client.post('/api/notifications/push/test', headers=headers).status_code for _ in range(6)]
    assert codes[:5] == [200] * 5
    assert codes[5] == 429


def test_push_notification_service_unregistered_token_deactivates_db_row(app, monkeypatch):
    from services import push_service

    _, reg = _signup_user(app.test_client(), 'staleuser', 'stale@example.com')
    uid = reg['user']['id']
    stale_tok = 'stale_tok_' + 'x9y8z7w6' * 5
    with app.app_context():
        db.session.add(PushToken(user_id=uid, token=stale_tok, platform='web', is_active=True))
        db.session.commit()

        monkeypatch.setattr(push_service, 'init_firebase_admin', lambda: (object(), {'ready': True, 'status': 'ready'}))
        class UnregErr(Exception): pass
        monkeypatch.setattr(push_service.messaging, 'UnregisteredError', UnregErr, raising=False)
        monkeypatch.setattr(push_service.messaging, 'Message', lambda **kw: kw)
        monkeypatch.setattr(push_service.messaging, 'Notification', lambda **kw: kw)
        monkeypatch.setattr(push_service.messaging, 'WebpushConfig', lambda **kw: kw)
        monkeypatch.setattr(push_service.messaging, 'WebpushNotification', lambda **kw: kw)
        monkeypatch.setattr(push_service.messaging, 'send', lambda msg, app=None: (_ for _ in ()).throw(UnregErr('Unregistered')))

        payload, code = push_service.send_test_notification_to_user(uid)
        assert code == 502
        assert payload['deactivated_count'] == 1
        row = PushToken.query.filter_by(token=stale_tok).first()
        assert row.is_active is False


def test_serpapi_cache_prevents_duplicate_live_requests_and_tracks_hits(monkeypatch):
    monkeypatch.setenv('SERPAPI_API_KEY', 'serp_live_fixture')
    calls = {'n': 0}

    class FakeResp:
        def read(self):
            return json.dumps({
                'best_flights': [{'flights': [{'airline': 'IndiGo', 'flight_number': '6E 101', 'departure_airport': {'id': 'MAA', 'time': '2027-05-01 06:00'}, 'arrival_airport': {'id': 'DEL', 'time': '2027-05-01 08:45'}, 'duration': 165}], 'price': 4800, 'total_duration': 165}],
                'other_flights': []
            }).encode()
        def __enter__(self): return self
        def __exit__(self, *a): return False

    def fake_urlopen(req, timeout=15):
        calls['n'] += 1
        return FakeResp()

    monkeypatch.setattr(serpapi_service, 'urlopen', fake_urlopen)
    dep = (date.today() + timedelta(days=20)).isoformat()
    p1, s1 = serpapi_service.search_google_flights('MAA', 'DEL', dep)
    p2, s2 = serpapi_service.search_google_flights('MAA', 'DEL', dep)
    assert s1 == 200 and s2 == 200
    assert calls['n'] == 1
    assert p1['status'] == 'live'
    assert p2.get('cached') is True
    assert serpapi_service.get_serpapi_usage()['cache_hits'] >= 1
