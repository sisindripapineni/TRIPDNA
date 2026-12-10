import io
import json
from datetime import date, timedelta
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlparse


class _MockHTTPResponse(io.BytesIO):
    def __init__(self, body_dict, status=200, headers=None):
        super().__init__(json.dumps(body_dict).encode('utf-8'))
        self.status = status
        self.headers = headers or {}

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


def test_railcore_all_five_endpoints_and_caching(client, monkeypatch):
    import services.rail_service as rs

    rs.clear_rail_cache()
    secret_key = 'rk_live_test_secret_do_not_expose_987654'
    monkeypatch.setenv('RAIL_API_KEY', secret_key)
    monkeypatch.setenv('RAIL_API_BASE_URL', 'https://ir.railcore.tech/v1')

    future_date = (date.today() + timedelta(days=5)).isoformat()
    recorded_calls = []

    def fake_urlopen(req, timeout=18):
        url = req.full_url
        parsed = urlparse(url)
        qs = {k: v[0] for k, v in parse_qs(parsed.query).items()}
        # Headers in urllib Request normalize case cleanly; verify single X-RailCore-Key
        hdrs = {k.lower(): v for k, v in req.header_items()}
        assert hdrs.get('x-railcore-key') == secret_key
        assert 'authorization' not in hdrs
        assert 'x-api-key' not in hdrs

        recorded_calls.append((parsed.path, qs))

        if parsed.path == '/v1/routes/trains':
            assert qs['from'] == 'NDLS'
            assert qs['to'] == 'MMCT'
            assert qs['date'] == future_date
            assert qs['quota'] == 'GN'
            assert qs['match'] == 'city'
            return _MockHTTPResponse(
                {
                    'success': True,
                    'data': {
                        'from_station_code': 'NDLS',
                        'to_station_code': 'MMCT',
                        'journey_date': future_date,
                        'quota': 'GN',
                        'matched_by': 'city',
                        'trains': [
                            {
                                'train_number': '12952',
                                'train_name': 'MUMBAI RAJDHANI',
                                'extended_train_name': 'Mumbai Tejas Rajdhani Express',
                                'from_station_code': 'NDLS',
                                'from_station_name': 'New Delhi',
                                'to_station_code': 'MMCT',
                                'to_station_name': 'Mumbai Central',
                                'departure_time': '16:55',
                                'arrival_time': '08:35',
                                'duration_minutes': 940,
                                'distance_km': 1386,
                                'train_type': 'RAJDHANI',
                                'classes': ['3A', '2A', '1A'],
                                'running_days': ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
                                'has_pantry': True,
                                'availability_summary': [
                                    {
                                        'class_code': '3A',
                                        'status': 'AVAILABLE',
                                        'text': 'AVAILABLE-12',
                                        'fare': 2985,
                                        'last_updated_at': '2026-12-10T10:00:00+05:30',
                                    }
                                ],
                            }
                        ],
                    },
                    'meta': {'api_version': 'v1', 'request_id': 'req_routes_1'},
                },
                headers={'X-RailCore-Credits-Remaining': '498'},
            )

        if parsed.path == '/v1/trains/12952/schedule':
            return _MockHTTPResponse(
                {
                    'success': True,
                    'data': {
                        'train_number': '12952',
                        'train_name': 'Mumbai Tejas Rajdhani Express',
                        'source_station_code': 'NDLS',
                        'destination_station_code': 'MMCT',
                        'running_days': ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
                        'classes': ['1A', '2A', '3A'],
                        'total_duration_minutes': 940,
                        'distance_km': 1386,
                        'rake_type': 'LHB',
                        'stops': [
                            {
                                'sequence': 1,
                                'station_code': 'NDLS',
                                'station_name': 'New Delhi',
                                'departure_time': '16:55',
                                'day': 1,
                            },
                            {
                                'sequence': 7,
                                'station_code': 'MMCT',
                                'station_name': 'Mumbai Central',
                                'arrival_time': '08:35',
                                'day': 2,
                            },
                        ],
                    },
                    'meta': {'api_version': 'v1', 'request_id': 'req_sched_1'},
                }
            )

        if parsed.path == '/v1/fares/estimate':
            assert qs['train_number'] == '12952'
            assert qs['from'] == 'NDLS'
            assert qs['to'] == 'MMCT'
            assert qs['quota'] == 'GN'
            return _MockHTTPResponse(
                {
                    'success': True,
                    'data': {
                        'train_number': '12952',
                        'from_station_code': 'NDLS',
                        'to_station_code': 'MMCT',
                        'quota': 'GN',
                        'fares': [
                            {'class_code': '3A', 'fare': 2985, 'currency': 'INR'},
                            {'class_code': '2A', 'fare': 4120, 'currency': 'INR'},
                        ],
                    },
                    'meta': {'api_version': 'v1', 'request_id': 'req_est_1'},
                }
            )

        if parsed.path == '/v1/fares/search':
            assert qs['from'] == 'NDLS'
            assert qs['to'] == 'MMCT'
            assert qs['date'] == future_date
            return _MockHTTPResponse(
                {
                    'success': True,
                    'data': {
                        'from_station_code': 'NDLS',
                        'to_station_code': 'MMCT',
                        'journey_date': future_date,
                        'quota': 'GN',
                        'trains': [
                            {
                                'train_number': '12952',
                                'fares': [{'class_code': '3A', 'fare': 2985, 'currency': 'INR'}],
                            }
                        ],
                    },
                    'meta': {'api_version': 'v1', 'request_id': 'req_fsearch_1'},
                }
            )

        if parsed.path == '/v1/trains/12952/live':
            return _MockHTTPResponse(
                {
                    'success': True,
                    'data': {
                        'train_number': '12952',
                        'train_name': 'Mumbai Tejas Rajdhani Express',
                        'journey_date': future_date,
                        'source_station_code': 'NDLS',
                        'destination_station_code': 'MMCT',
                        'status': 'RUNNING',
                        'status_text': 'Running 5 minutes late',
                        'delay_minutes': 5,
                        'current_station_code': 'KOTA',
                        'current_station_name': 'Kota Junction',
                        'progress_percent': 34,
                        'next_stop': {'station_code': 'BRC', 'station_name': 'Vadodara Junction'},
                        'cancellation': {'status': 'NOT_CANCELLED', 'fully_cancelled': False},
                    },
                    'meta': {'api_version': 'v1', 'request_id': 'req_live_1'},
                }
            )

        raise AssertionError(f'Unexpected path: {parsed.path}')

    monkeypatch.setattr(rs, 'urlopen', fake_urlopen)

    # 1. GET /routes/trains via POST /api/live/rail/trains
    r1 = client.post(
        '/api/live/rail/trains',
        json={
            'origin': 'NDLS',
            'destination': 'MMCT',
            'journey_date': future_date,
            'quota': 'GN',
            'match': 'city',
        },
    )
    assert r1.status_code == 200
    d1 = r1.get_json()
    assert d1['status'] == 'live'
    assert d1['cached'] is False
    assert d1['meta']['request_id'] == 'req_routes_1'
    assert d1['rate_limits']['credits_remaining'] == '498'
    assert d1['trains'][0]['train_number'] == '12952'
    assert d1['trains'][0]['category'] == 'Rajdhani'
    assert d1['trains'][0]['fares_by_class']['3A'] == 2985
    assert secret_key not in json.dumps(d1)

    # Verify in-memory route cache prevents burning free credits on repeat lookup
    calls_before = len(recorded_calls)
    r1_cached = client.get(
        f'/api/live/rail/trains?from=NDLS&to=MMCT&date={future_date}&quota=GN&match=city'
    ).get_json()
    assert r1_cached['cached'] is True
    assert len(recorded_calls) == calls_before

    # 2. Schedule endpoint
    r2 = client.get('/api/live/rail/trains/12952/schedule')
    assert r2.status_code == 200
    d2 = r2.get_json()
    assert d2['schedule']['rake_type'] == 'LHB'
    assert len(d2['schedule']['stops']) == 2

    # 3. Fare estimate endpoint
    r3 = client.get('/api/live/rail/fares/estimate?train_number=12952&from=NDLS&to=MMCT&class=3A&quota=GN')
    assert r3.status_code == 200
    d3 = r3.get_json()
    assert d3['fares_by_class']['3A'] == 2985
    assert d3['fares_by_class']['2A'] == 4120

    # 4. Route fare search endpoint
    r4 = client.get(f'/api/live/rail/fares/search?from=NDLS&to=MMCT&date={future_date}&quota=GN')
    assert r4.status_code == 200
    assert r4.get_json()['fares_by_train']['12952']['3A'] == 2985

    # 5. Live running status endpoint
    r5 = client.get('/api/live/rail/trains/12952/live')
    assert r5.status_code == 200
    d5 = r5.get_json()
    assert d5['live_status']['run_status'] == 'RUNNING'
    assert d5['live_status']['delay_minutes'] == 5
    assert d5['live_status']['current_station_code'] == 'KOTA'


def test_railcore_error_handling_matrix(client, monkeypatch):
    import services.rail_service as rs

    secret_key = 'rk_live_secret_must_never_leak'
    monkeypatch.setenv('RAIL_API_KEY', secret_key)
    future_date = (date.today() + timedelta(days=4)).isoformat()

    def _http_err(status_code, code, message, category):
        payload = json.dumps({
            'success': False,
            'error': {'code': code, 'message': message, 'category': category, 'retryable': False},
            'meta': {'request_id': 'req_err_1'},
        }).encode('utf-8')
        return HTTPError(
            'https://ir.railcore.tech/v1/routes/trains',
            status_code,
            message,
            {},
            io.BytesIO(payload),
        )

    # 401 Invalid credentials
    rs.clear_rail_cache()
    monkeypatch.setattr(rs, 'urlopen', lambda req, timeout=18: (_ for _ in ()).throw(
        _http_err(401, 'INVALID_API_KEY', f'Invalid key {secret_key}', 'AUTH')
    ))
    r_auth = client.post('/api/live/rail/trains', json={'origin': 'NDLS', 'destination': 'MMCT', 'journey_date': future_date})
    assert r_auth.status_code == 401
    assert r_auth.get_json()['error_type'] == 'invalid_credentials'
    assert secret_key not in json.dumps(r_auth.get_json())

    # 402 Quota exhausted
    rs.clear_rail_cache()
    monkeypatch.setattr(rs, 'urlopen', lambda req, timeout=18: (_ for _ in ()).throw(
        _http_err(402, 'CREDITS_EXHAUSTED', 'Monthly quota exhausted', 'QUOTA')
    ))
    r_quota = client.post('/api/live/rail/trains', json={'origin': 'NDLS', 'destination': 'MMCT', 'journey_date': future_date})
    assert r_quota.status_code == 402
    assert r_quota.get_json()['error_type'] == 'quota_exceeded'

    # 403 Scope/Plan missing
    rs.clear_rail_cache()
    monkeypatch.setattr(rs, 'urlopen', lambda req, timeout=18: (_ for _ in ()).throw(
        _http_err(403, 'SCOPE_MISSING', 'Requires higher plan', 'FORBIDDEN')
    ))
    r_scope = client.get('/api/live/rail/trains/12952/schedule')
    assert r_scope.status_code == 403
    assert r_scope.get_json()['error_type'] == 'plan_or_scope_restricted'

    # 429 Rate limited
    rs.clear_rail_cache()
    monkeypatch.setattr(rs, 'urlopen', lambda req, timeout=18: (_ for _ in ()).throw(
        _http_err(429, 'RATE_LIMITED', 'Daily rate limit exceeded', 'RATE_LIMIT')
    ))
    r_rate = client.get('/api/live/rail/fares/estimate?train_number=12952&from=NDLS&to=MMCT')
    assert r_rate.status_code == 429
    assert r_rate.get_json()['error_type'] == 'rate_limited'

    # 404 NO_TRAINS_FOUND -> clean 200 empty state
    rs.clear_rail_cache()
    monkeypatch.setattr(rs, 'urlopen', lambda req, timeout=18: (_ for _ in ()).throw(
        _http_err(404, 'NO_TRAINS_FOUND', 'No train found between these stations.', 'NOT_FOUND')
    ))
    r_empty = client.post('/api/live/rail/trains', json={'origin': 'NDLS', 'destination': 'SML', 'journey_date': future_date})
    assert r_empty.status_code == 200
    assert r_empty.get_json()['status'] == 'empty'

    # 404 TRAIN_NOT_FOUND on schedule -> 404 not_found
    rs.clear_rail_cache()
    monkeypatch.setattr(rs, 'urlopen', lambda req, timeout=18: (_ for _ in ()).throw(
        _http_err(404, 'TRAIN_NOT_FOUND', 'Train 99999 not found.', 'NOT_FOUND')
    ))
    r_404 = client.get('/api/live/rail/trains/99999/schedule')
    assert r_404.status_code == 404
    assert r_404.get_json()['error_type'] == 'not_found'

    # Network failure -> 503 network_error
    rs.clear_rail_cache()
    monkeypatch.setattr(rs, 'urlopen', lambda req, timeout=18: (_ for _ in ()).throw(
        URLError('Temporary DNS error')
    ))
    r_net = client.get('/api/live/rail/trains/12952/live')
    assert r_net.status_code == 503
    assert r_net.get_json()['error_type'] == 'network_error'
