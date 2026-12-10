import io
import json
from datetime import date, timedelta
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlparse


class _MockSerpResponse(io.BytesIO):
    def __init__(self, body, status=200):
        super().__init__(json.dumps(body).encode('utf-8'))
        self.status = status

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


def _auth_headers(client):
    client.post('/api/auth/signup', json={
        'username': 'serp_tester',
        'email': 'serp_tester@example.com',
        'password': 'Password123!',
    })
    res = client.post('/api/auth/login', json={
        'email': 'serp_tester@example.com',
        'password': 'Password123!',
    })
    return {'Authorization': f"Bearer {res.get_json()['token']}"}


def test_serpapi_flights_tokens_hotels_caching_and_usage(client, monkeypatch):
    import services.serpapi_service as ss

    ss.clear_serpapi_cache()
    secret = 'serpapi_secret_key_never_expose_123456'
    monkeypatch.setenv('SERPAPI_API_KEY', secret)
    monkeypatch.setenv('SERPAPI_MONTHLY_LIMIT', '100')

    headers = _auth_headers(client)
    dep = (date.today() + timedelta(days=7)).isoformat()
    ret = (date.today() + timedelta(days=11)).isoformat()
    http_calls = []

    def fake_urlopen(req, timeout=25):
        parsed = urlparse(req.full_url)
        qs = {k: v[0] for k, v in parse_qs(parsed.query).items()}
        assert qs.get('api_key') == secret
        http_calls.append(qs)

        engine = qs.get('engine')
        if engine == 'google_flights' and qs.get('booking_token'):
            assert 'outbound_date' not in qs  # SerpApi spec: omit dates with booking_token
            return _MockSerpResponse({
                'booking_options': [
                    {
                        'together': {
                            'book_with': 'IndiGo',
                            'airline': True,
                            'price': 5450,
                            'option_title': 'Saver Fare',
                            'extensions': ['Cabin baggage 7kg', 'Check-in 15kg'],
                            'booking_request': {'url': 'https://www.goindigo.in/booking'},
                        }
                    },
                    {
                        'together': {
                            'book_with': 'XSSPartner',
                            'airline': False,
                            'price': 5390,
                            'booking_request': {'url': 'javascript:alert(1)'},
                        }
                    },
                ],
                'search_metadata': {'google_flights_url': 'https://www.google.com/travel/flights?hl=en'},
            })

        if engine == 'google_flights' and qs.get('departure_token'):
            return _MockSerpResponse({
                'best_flights': [
                    {
                        'flights': [
                            {
                                'airline': 'Air India',
                                'airline_logo': 'https://www.gstatic.com/flights/airline_logos/70px/AI.png',
                                'flight_number': 'AI 539',
                                'departure_airport': {'id': 'DEL', 'name': 'Indira Gandhi Intl', 'time': f'{ret} 18:10'},
                                'arrival_airport': {'id': 'MAA', 'name': 'Chennai Intl', 'time': f'{ret} 21:05'},
                                'duration': 175,
                                'extensions': ['15 kg checked bag included'],
                            }
                        ],
                        'total_duration': 175,
                        'price': 11200,
                        'booking_token': 'bk_roundtrip_123',
                    }
                ],
                'other_flights': [],
            })

        if engine == 'google_flights':
            assert qs['departure_id'] == 'MAA'
            assert qs['arrival_id'] in ('DEL', 'COK')
            assert qs['outbound_date'] == dep
            assert qs['currency'] == 'INR'
            assert qs['gl'] == 'in'
            assert qs['hl'] == 'en'
            return _MockSerpResponse({
                'best_flights': [
                    {
                        'flights': [
                            {
                                'airline': 'IndiGo',
                                'airline_logo': 'https://www.gstatic.com/flights/airline_logos/70px/6E.png',
                                'flight_number': '6E 204',
                                'departure_airport': {'id': 'MAA', 'name': 'Chennai Intl', 'time': f'{dep} 06:30'},
                                'arrival_airport': {'id': 'DEL', 'name': 'Indira Gandhi Intl', 'time': f'{dep} 09:20'},
                                'duration': 170,
                                'extensions': ['7kg carry-on'],
                            }
                        ],
                        'total_duration': 170,
                        'price': 5450,
                        'departure_token': 'dep_tok_1' if qs.get('type') == '1' else None,
                        'booking_token': None if qs.get('type') == '1' else 'bk_oneway_6e',
                    }
                ],
                'other_flights': [
                    {
                        'flights': [
                            {
                                'airline': 'Akasa Air',
                                'flight_number': 'QP 1341',
                                'departure_airport': {'id': 'MAA', 'time': f'{dep} 13:00'},
                                'arrival_airport': {'id': 'BLR', 'time': f'{dep} 14:00'},
                                'duration': 60,
                            },
                            {
                                'airline': 'Akasa Air',
                                'flight_number': 'QP 1355',
                                'departure_airport': {'id': 'BLR', 'time': f'{dep} 15:10'},
                                'arrival_airport': {'id': 'DEL', 'time': f'{dep} 18:00'},
                                'duration': 170,
                            },
                        ],
                        'layovers': [{'id': 'BLR', 'name': 'Kempegowda Intl', 'duration': 70}],
                        'total_duration': 300,
                        'price': 6190,
                        'booking_token': 'bk_oneway_qp',
                    }
                ],
                'price_insights': {'lowest_price': 5450, 'price_level': 'typical'},
                'search_metadata': {'google_flights_url': 'https://www.google.com/travel/flights?hl=en'},
            })

        if engine == 'google_hotels':
            assert qs['currency'] == 'INR'
            assert qs['gl'] == 'in'
            assert qs['hl'] == 'en'
            return _MockSerpResponse({
                'properties': [
                    {
                        'property_token': 'prop_munnar_1',
                        'name': 'Tea Valley Resort Munnar',
                        'type': 'Resort',
                        'overall_rating': 4.6,
                        'reviews': 820,
                        'rate_per_night': {'lowest': '₹4,500', 'extracted_lowest': 4500},
                        'total_rate': {'lowest': '₹13,500', 'extracted_lowest': 13500},
                        'amenities': ['Free Wi-Fi', 'Breakfast included', 'Mountain view'],
                        'images': [{'original_image': 'https://example.com/tea-valley.jpg'}],
                        'gps_coordinates': {'latitude': 10.09, 'longitude': 77.06},
                        'nearby_places': [{'name': 'Munnar Tea Museum', 'transportations': [{'duration': '12 min'}]}],
                        'link': 'https://example.com/book-tea-valley',
                    }
                ],
                'search_metadata': {'google_hotels_url': 'https://www.google.com/travel/hotels'},
            })

        raise AssertionError(f'Unexpected engine call: {qs}')

    monkeypatch.setattr(ss, 'urlopen', fake_urlopen)

    # 1. One-way SerpApi flight search (best_flights + other_flights)
    r_ow = client.post('/api/live/flights', json={
        'origin': 'MAA', 'destination': 'DEL', 'departure': dep, 'adults': 1, 'cabin_class': 'economy'
    }, headers=headers)
    assert r_ow.status_code == 200
    d_ow = r_ow.get_json()
    assert d_ow['status'] == 'live'
    assert d_ow['provider'] == 'serpapi'
    assert len(d_ow['offers']) == 2
    assert d_ow['offers'][0]['is_best_flight'] is True
    assert d_ow['offers'][0]['airline'] == 'IndiGo'
    assert d_ow['offers'][0]['amount_inr'] == 5450
    assert d_ow['offers'][1]['stops'] == 1
    assert d_ow['offers'][1]['layovers'][0]['airport'] == 'BLR'
    assert secret not in json.dumps(d_ow)

    # 2. Duplicate identical flight search must hit TTL cache (0 extra SerpApi calls)
    calls_before = len(http_calls)
    r_ow_cached = client.post('/api/live/flights', json={
        'origin': 'MAA', 'destination': 'DEL', 'departure': dep, 'adults': 1, 'cabin_class': 'economy'
    }, headers=headers).get_json()
    assert r_ow_cached['cached'] is True
    assert len(http_calls) == calls_before

    # 3. Booking options via booking_token (filters javascript: URL safely)
    r_bk = client.post('/api/live/flights/booking-options', json={'booking_token': 'bk_oneway_6e'}, headers=headers)
    assert r_bk.status_code == 200
    opts = r_bk.get_json()['booking_options']
    assert opts[0]['book_with'] == 'IndiGo'
    assert opts[0]['booking_url'] == 'https://www.goindigo.in/booking'
    assert opts[1]['booking_url'] is None  # XSS link stripped

    # 4. Round-trip outbound -> departure_token return selection
    r_rt_out = client.post('/api/live/flights', json={
        'origin': 'MAA', 'destination': 'DEL', 'departure': dep, 'return_date': ret, 'adults': 1
    }, headers=headers).get_json()
    dep_tok = r_rt_out['offers'][0]['departure_token']
    assert dep_tok == 'dep_tok_1'
    r_rt_ret = client.post('/api/live/flights', json={
        'origin': 'MAA', 'destination': 'DEL', 'departure': dep, 'return_date': ret, 'adults': 1, 'departure_token': dep_tok
    }, headers=headers).get_json()
    assert r_rt_ret['is_return_selection'] is True
    assert r_rt_ret['offers'][0]['airline'] == 'Air India'

    # 5. Hotel search via SerpApi Google Hotels
    r_hot = client.post('/api/live/hotels', json={
        'q': 'Munnar', 'check_in_date': dep, 'check_out_date': ret, 'adults': 2
    })
    assert r_hot.status_code == 200
    d_hot = r_hot.get_json()
    assert d_hot['status'] == 'live'
    assert d_hot['hotels'][0]['name'] == 'Tea Valley Resort Munnar'
    assert d_hot['hotels'][0]['nightly_inr'] == 4500
    assert d_hot['hotels'][0]['total_inr'] == 13500
    assert secret not in json.dumps(d_hot)

    # 6. Smart Journey AI + Live SerpApi integration (hits cache cleanly)
    r_j = client.post('/api/live/journey', json={
        'origin': 'Chennai',
        'destination': 'Munnar',
        'days': 5,
        'people': 2,
        'budget': 25000,
        'currency': 'INR',
        'start': dep,
        'end': ret,
        'include_live_travel': True,
    }, headers=headers)
    assert r_j.status_code == 200
    j_data = r_j.get_json()
    live_summary = j_data['intelligence']['live_data']['live_budget_summary']
    assert live_summary['retrieved_hotel_total_inr'] == 13500
    assert live_summary['estimated_local_transport_inr'] > 0

    # 7. Shared usage endpoint verifies combined tracking without key leak
    usage = client.get('/api/live/serpapi/usage').get_json()
    assert usage['flight_calls'] >= 2
    assert usage['hotel_calls'] == 1
    assert usage['token_calls'] == 2
    assert usage['cache_hits'] >= 1
    assert secret not in json.dumps(usage)


def test_serpapi_quota_exhaustion_never_silently_falls_back_to_duffel(client, monkeypatch):
    import services.serpapi_service as ss

    ss.clear_serpapi_cache()
    secret = 'serp_quota_secret_never_show'
    monkeypatch.setenv('SERPAPI_API_KEY', secret)
    monkeypatch.setenv('DUFFEL_ACCESS_TOKEN', 'duffel_test_should_not_auto_substitute')

    headers = _auth_headers(client)
    dep = (date.today() + timedelta(days=5)).isoformat()

    def raise_quota(req, timeout=25):
        payload = json.dumps({'error': f'Your account has run out of searches (key {secret}).'}).encode()
        raise HTTPError(req.full_url, 429, 'Too Many Requests', {}, io.BytesIO(payload))

    monkeypatch.setattr(ss, 'urlopen', raise_quota)

    r = client.post('/api/live/flights', json={
        'origin': 'MAA', 'destination': 'DEL', 'departure': dep, 'adults': 1
    }, headers=headers)
    assert r.status_code == 429
    body = r.get_json()
    assert body['status'] == 'unavailable'
    assert body['error_type'] == 'quota_exceeded'
    assert body['provider'] == 'serpapi'
    assert body['offers'] == []
    assert secret not in json.dumps(body)  # Scrubbed!

    # Network failure test
    ss.clear_serpapi_cache()
    monkeypatch.setattr(ss, 'urlopen', lambda req, timeout=25: (_ for _ in ()).throw(URLError('DNS down')))
    r_net = client.post('/api/live/hotels', json={
        'q': 'Munnar',
        'check_in_date': dep,
        'check_out_date': (date.today() + timedelta(days=8)).isoformat(),
    })
    assert r_net.status_code == 503
    assert r_net.get_json()['error_type'] == 'network_error'
    assert secret not in json.dumps(r_net.get_json())
