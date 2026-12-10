import json
from datetime import date, timedelta
from unittest.mock import patch


def _auth_headers(client):
    client.post('/api/auth/signup', json={
        'username': 'india_tester',
        'email': 'india_tester@example.com',
        'password': 'Password123!',
    })
    res = client.post('/api/auth/login', json={
        'email': 'india_tester@example.com',
        'password': 'Password123!',
    })
    token = res.get_json()['token']
    return {'Authorization': f'Bearer {token}'}


def test_india_destination_database_coverage(client):
    from database.india_destinations_data import ALL_28_STATES, ALL_8_UTS

    res = client.get('/api/destinations/meta')
    assert res.status_code == 200
    data = res.get_json()
    assert data['india_total'] >= 500
    state_names = {s['name'] for s in data['states']}
    for s in ALL_28_STATES:
        assert s in state_names, f'Missing state: {s}'
    for ut in ALL_8_UTS:
        assert ut in state_names, f'Missing union territory: {ut}'

    # Verify metadata fields & coordinate bounds on Indian destinations
    page_res = client.get('/api/destinations?scope=india_only&limit=50')
    assert page_res.status_code == 200
    rows = page_res.get_json()['destinations']
    assert len(rows) > 0
    for d in rows:
        assert 6.5 <= d['latitude'] <= 37.5
        assert 68.0 <= d['longitude'] <= 97.5
        assert d['district']
        assert d['category']
        assert d['nearest_airport']
        assert isinstance(d['nearby_railway_stations'], list)
        assert d['source_reference']


def test_universal_destination_autocomplete_and_aliases(client):
    # Spelling alias: Bombay -> Mumbai
    res = client.get('/api/destinations/autocomplete?q=Bombay&include_places=0')
    assert res.status_code == 200
    names = [s['name'] for s in res.get_json()['suggestions']]
    assert 'Mumbai' in names

    # Spelling alias: Banaras -> Varanasi
    res2 = client.get('/api/destinations/autocomplete?q=Banaras&include_places=0')
    assert 'Varanasi' in [s['name'] for s in res2.get_json()['suggestions']]

    # Partial + State + Category + Nearby coordinates
    res3 = client.get('/api/destinations/autocomplete?q=Sikkim&lat=27.33&lon=88.61&include_places=0')
    data3 = res3.get_json()
    assert len(data3['suggestions']) >= 5
    assert len(data3['nearby']) == 5
    assert data3['nearby'][0]['distance_km'] is not None


def test_airport_search_and_flight_enrichment(client):
    ap_res = client.get('/api/live/airports/search?q=Bombay')
    assert ap_res.status_code == 200
    ap_data = ap_res.get_json()
    assert ap_data['airports'][0]['iata'] == 'BOM'
    assert ap_data['source'] == 'OurAirports (Public Domain)'
    assert ap_data['total_catalog'] >= 4000
    assert len(ap_data['nearby']) > 0

    # Verify Google Places autocomplete graceful fallback when key is unavailable
    gp_fallback = client.get('/api/destinations/autocomplete?q=Munnar&include_places=1')
    assert gp_fallback.status_code == 200
    assert len(gp_fallback.get_json()['suggestions']) >= 1

    from services.airports_data import get_official_booking_info
    indigo = get_official_booking_info('6E', 'IndiGo', 'DEL', 'BOM', '2027-01-15')
    assert 'goindigo.in' in indigo['url']
    assert indigo['is_official_airline'] is True

    headers = _auth_headers(client)
    dep = (date.today() + timedelta(days=5)).isoformat()
    mock_duffel = {
        'data': {
            'live_mode': False,
            'offers': [{
                'id': 'off_test_1',
                'owner': {'name': 'IndiGo', 'iata_code': '6E', 'logo_symbol_url': 'https://example.com/6e.svg'},
                'total_amount': '100.00',
                'total_currency': 'USD',
                'expires_at': '2027-01-01T12:00:00Z',
                'slices': [{
                    'duration': 'PT2H15M',
                    'segments': [{
                        'origin': {'iata_code': 'DEL', 'name': 'Indira Gandhi Intl'},
                        'destination': {'iata_code': 'BOM', 'name': 'CSMIA Mumbai'},
                        'departing_at': f'{dep}T06:30:00',
                        'arriving_at': f'{dep}T08:45:00',
                        'marketing_carrier': {'iata_code': '6E'},
                        'marketing_carrier_flight_number': '204',
                        'passengers': [{'baggages': [{'type': 'checked', 'quantity': 1}, {'type': 'carry_on', 'quantity': 1}]}],
                    }],
                }],
            }],
        }
    }

    with patch.dict('os.environ', {'DUFFEL_ACCESS_TOKEN': 'duffel_test_fixture', 'SERPAPI_API_KEY': ''}), \
         patch('services.travel_providers.fetch', side_effect=[mock_duffel, {'rates': {'INR': 84.0}, 'date': '2026-12-10'}]):
        f_res = client.post('/api/live/flights', json={
            'origin': 'DEL',
            'destination': 'BOM',
            'departure': dep,
            'adults': 1,
            'children': 1,
            'cabin_class': 'economy',
            'provider': 'duffel',
        }, headers=headers)
        assert f_res.status_code == 200
        f_data = f_res.get_json()
        assert f_data['status'] == 'test'
        offer = f_data['offers'][0]
        assert offer['airline'] == 'IndiGo'
        assert offer['flight_numbers'] == ['6E 204']
        assert offer['duration_minutes'] == 135
        assert offer['amount_inr'] == 8400
        assert '1 checked bag' in offer['baggage']
        assert 'goindigo.in' in offer['booking_url']


def test_flight_validation_rejects_excess_passengers_and_past_dates(client):
    headers = _auth_headers(client)
    past = (date.today() - timedelta(days=2)).isoformat()
    with patch.dict('os.environ', {'DUFFEL_ACCESS_TOKEN': 'duffel_test_fixture'}):
        r1 = client.post('/api/live/flights', json={
            'origin': 'DEL', 'destination': 'BOM', 'departure': past, 'adults': 1
        }, headers=headers)
        assert r1.status_code == 400

        future = (date.today() + timedelta(days=4)).isoformat()
        r2 = client.post('/api/live/flights', json={
            'origin': 'DEL', 'destination': 'BOM', 'departure': future, 'adults': 6, 'children': 4
        }, headers=headers)
        assert r2.status_code == 400


def test_indian_railways_stations_and_honest_unconfigured_adapter(client):
    st_res = client.get('/api/live/rail/stations?q=Mumbai')
    assert st_res.status_code == 200
    codes = {s['code'] for s in st_res.get_json()['stations']}
    assert {'CSMT', 'MMCT', 'LTT', 'BDTS'}.issubset(codes)

    future = (date.today() + timedelta(days=3)).isoformat()
    with patch.dict('os.environ', {'RAIL_API_KEY': '', 'RAIL_API_BASE_URL': ''}):
        tr_res = client.post('/api/live/rail/trains', json={
            'origin': 'NDLS', 'destination': 'MMCT', 'journey_date': future
        })
        assert tr_res.status_code == 200
        data = tr_res.get_json()
        assert data['configured'] is False
        assert data['status'] == 'unavailable'
        assert data['trains'] == []
        assert 'irctc.co.in' in data['official_links']['irctc_booking']
        assert 'indianrail.gov.in' in data['official_links']['ntes_live']


def test_journey_intelligence_handles_onward_road_for_hill_station(client):
    res = client.get('/api/live/journey/intelligence?destination=Munnar&origin=Chennai&days=4&people=2')
    assert res.status_code == 200
    data = res.get_json()
    assert data['destination'] == 'Munnar'
    assert data['catalog_data']['nearest_airport']['iata'] == 'COK'
    assert data['catalog_data']['has_direct_airport'] is False
    assert any('No direct airport' in note for note in data['estimates']['onward_road_notes'])
    assert len(data['estimates']['flight_vs_train']) == 3
    assert data['estimates']['local_transport_total_inr'] > 0
