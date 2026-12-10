from urllib.parse import parse_qs, urlparse
import io
import json


def test_weather_coordinate_validation(client):
    res_partial = client.get('/api/weather?lat=10.08')
    assert res_partial.status_code == 400
    assert res_partial.get_json()['error_type'] == 'invalid_location'

    res_nan = client.get('/api/weather?lat=abc&lon=76.3')
    assert res_nan.status_code == 400
    assert res_nan.get_json()['error_type'] == 'invalid_location'

    res_bounds = client.get('/api/weather?lat=120.5&lon=76.3')
    assert res_bounds.status_code == 400
    assert res_bounds.get_json()['error_type'] == 'invalid_location'

    res_lon_bounds = client.get('/api/weather?lat=10.5&lon=-200.0')
    assert res_lon_bounds.status_code == 400
    assert res_lon_bounds.get_json()['error_type'] == 'invalid_location'

    res_empty = client.get('/api/weather?city=')
    assert res_empty.status_code == 400
    assert res_empty.get_json()['error_type'] == 'invalid_location'


def test_weather_not_configured(client, monkeypatch):
    from services.weather_service import clear_weather_cache

    clear_weather_cache()
    monkeypatch.setenv('OPENWEATHER_API_KEY', '')
    res = client.get('/api/weather?city=Munnar')
    assert res.status_code == 200
    data = res.get_json()
    assert data['status'] == 'unavailable'
    assert data['error_type'] == 'not_configured'


def test_weather_destination_switching_no_munnar_leakage_and_caching(client, monkeypatch):
    import services.weather_service as ws

    ws.clear_weather_cache()
    monkeypatch.setenv('OPENWEATHER_API_KEY', 'test-owm-key')

    fetch_calls = []

    class _FakeHttpResp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(req, timeout=6):
        url = req.full_url if hasattr(req, 'full_url') else str(req)
        qs = parse_qs(urlparse(url).query)
        q = (qs.get('q') or [''])[0].lower()
        if 'invalidxyz' in q:
            return _FakeHttpResp(b'[]')
        if 'athirappilly' in q or 'kutralam' in q:
            return _FakeHttpResp(
                json.dumps([{'name': 'Kutralam Falls', 'lat': 8.93, 'lon': 77.27, 'country': 'IN'}]).encode()
            )
        return _FakeHttpResp(b'[]')

    def fake_fetch(provider, url, timeout=8):
        qs = parse_qs(urlparse(url).query)
        params = {k: v[0] for k, v in qs.items()}
        fetch_calls.append((provider, url, params))

        lat = params.get('lat')
        lon = params.get('lon')
        if lat is None or lon is None:
            raise ws.ProviderError('openweather', 'Rejected city query without coords', 404)

        lat_f = round(float(lat), 1)
        if abs(lat_f - 10.1) <= 0.2:  # Munnar ~10.09
            return {
                'name': 'Munnar',
                'coord': {'lat': float(lat), 'lon': float(lon)},
                'main': {'temp': 19.2, 'feels_like': 18.4, 'humidity': 82},
                'weather': [{'main': 'Mist', 'description': 'mist', 'icon': '50d'}],
                'wind': {'speed': 2.5},
                'dt': 1700000000,
                'timezone': 19800,
            }
        if abs(lat_f - 9.5) <= 0.2:  # Alleppey ~9.49
            return {
                'name': 'Alappuzha',
                'coord': {'lat': float(lat), 'lon': float(lon)},
                'main': {'temp': 30.8, 'feels_like': 34.1, 'humidity': 74},
                'weather': [{'main': 'Clouds', 'description': 'scattered clouds', 'icon': '03d'}],
                'wind': {'speed': 4.0},
                'dt': 1700000100,
                'timezone': 19800,
            }
        if abs(lat_f - 11.4) <= 0.2:  # Ooty ~11.41
            return {
                'name': 'Udhagamandalam',
                'coord': {'lat': float(lat), 'lon': float(lon)},
                'main': {'temp': 16.5, 'feels_like': 15.9, 'humidity': 79},
                'weather': [{'main': 'Clear', 'description': 'clear sky', 'icon': '01d'}],
                'wind': {'speed': 3.0},
                'dt': 1700000200,
                'timezone': 19800,
            }
        if abs(lat_f - 8.9) <= 0.2:  # Geocoded waterfall
            return {
                'name': 'Courtallam',
                'coord': {'lat': float(lat), 'lon': float(lon)},
                'main': {'temp': 25.4, 'feels_like': 26.2, 'humidity': 70},
                'weather': [{'main': 'Rain', 'description': 'light rain', 'icon': '10d'}],
                'wind': {'speed': 3.2},
                'dt': 1700000250,
                'timezone': 19800,
            }
        return {
            'name': 'Generic City',
            'coord': {'lat': float(lat), 'lon': float(lon)},
            'main': {'temp': 27.0, 'feels_like': 28.0, 'humidity': 65},
            'weather': [{'main': 'Clear', 'description': 'clear sky', 'icon': '01d'}],
            'wind': {'speed': 3.5},
            'dt': 1700000300,
            'timezone': 19800,
        }

    monkeypatch.setattr(ws, 'urlopen', fake_urlopen)
    monkeypatch.setattr(ws, 'fetch', fake_fetch)

    # 1. Fetch Munnar
    r1 = client.get('/api/weather?city=Munnar').get_json()
    assert r1['status'] == 'live'
    assert r1['temp_c'] == 19
    assert r1['feels_like_c'] == 18
    assert r1['cached'] is False
    assert r1['resolved_coords'] is not None
    assert 'fetched_at' in r1

    # 2. Switch to "Kerala Backwaters (Alleppey)" — must NEVER reuse Munnar weather
    r2 = client.get('/api/weather?city=Kerala%20Backwaters%20(Alleppey)').get_json()
    assert r2['status'] == 'live'
    assert r2['temp_c'] == 31
    assert r2['feels_like_c'] == 34
    assert r2['temp_c'] != r1['temp_c']
    assert r2['resolved_coords'] != r1['resolved_coords']
    assert r2['cached'] is False

    # 3. Verify coordinate-keyed cache hit when querying Alleppey again
    calls_before = len(fetch_calls)
    r2_cached = client.get('/api/weather?city=Alleppey').get_json()
    assert r2_cached['status'] == 'live'
    assert r2_cached['temp_c'] == 31
    assert r2_cached['cached'] is True
    assert len(fetch_calls) == calls_before

    # 4. Parenthetical Ooty alias
    r3 = client.get('/api/weather?city=Ooty%20(Udhagamandalam)').get_json()
    assert r3['status'] == 'live'
    assert r3['temp_c'] == 16

    # 5. OpenWeather Geocoding fallback for an uncatalogued waterfall
    r_geo = client.get('/api/weather?city=Kutralam%20Secret%20Falls').get_json()
    assert r_geo['status'] == 'live'
    assert r_geo['temp_c'] == 25
    assert r_geo['coord_source'] == 'openweather_geocoding'

    # 6. Invalid city produces invalid_location and does not corrupt subsequent lookups
    r_bad = client.get('/api/weather?city=InvalidXYZ999').get_json()
    assert r_bad['status'] == 'unavailable'
    assert r_bad['error_type'] == 'invalid_location'

    # 7. Subsequent Alleppey lookup still returns Alleppey weather (31C), never Munnar (19C)
    r4 = client.get('/api/weather?city=Alleppey').get_json()
    assert r4['status'] == 'live'
    assert r4['temp_c'] == 31


def test_weather_error_classification(client, monkeypatch):
    import services.weather_service as ws

    ws.clear_weather_cache()
    monkeypatch.setenv('OPENWEATHER_API_KEY', 'test-owm-key')

    def raise_quota(provider, url, timeout=8):
        raise ws.ProviderError('openweather', 'API quota exceeded (429).', 429)

    monkeypatch.setattr(ws, 'fetch', raise_quota)
    res_quota = client.get('/api/weather?lat=13.0827&lon=80.2707').get_json()
    assert res_quota['status'] == 'unavailable'
    assert res_quota['error_type'] == 'quota_exceeded'

    ws.clear_weather_cache()

    def raise_network(provider, url, timeout=8):
        raise ws.ProviderError('openweather', 'Network connection timeout.', 503)

    monkeypatch.setattr(ws, 'fetch', raise_network)
    res_net = client.get('/api/weather?lat=13.0827&lon=80.2707').get_json()
    assert res_net['status'] == 'unavailable'
    assert res_net['error_type'] == 'network_error'
