import pytest


MANDATORY_SEQUENCE = [
    ('Chennai', 'MAA', 'MAS'),
    ('Bengaluru', 'BLR', 'SBC'),
    ('Mumbai', 'BOM', 'CSMT'),
    ('Hyderabad', 'HYD', 'SC'),
    ('Delhi', 'DEL', 'NDLS'),
    ('Kolkata', 'CCU', 'HWH'),
    ('InvalidCity123', None, None),
    ('Chennai', 'MAA', 'MAS'),
    ('Bengaluru', 'BLR', 'SBC'),
]


def test_mandatory_regression_sequence_airports_and_stations(client):
    """Ensure rapid sequential searches including invalid queries never break subsequent valid searches."""
    # Run the full sequence twice (18+ calls per endpoint) to guarantee zero 429 rate-limit failures
    for _ in range(2):
        for query, expected_iata, expected_rail in MANDATORY_SEQUENCE:
            ap_res = client.get(f'/api/live/airports/search?q={query}')
            assert ap_res.status_code == 200, f'Airport search failed on {query}: {ap_res.status_code}'
            ap_codes = [a['iata'] for a in ap_res.get_json()['airports']]
            if expected_iata:
                assert expected_iata in ap_codes, f'{query} did not return {expected_iata}: {ap_codes}'
            else:
                assert ap_codes == []

            st_res = client.get(f'/api/live/rail/stations?q={query}')
            assert st_res.status_code == 200, f'Station search failed on {query}: {st_res.status_code}'
            st_codes = [s['code'] for s in st_res.get_json()['stations']]
            if expected_rail:
                assert expected_rail in st_codes, f'{query} did not return {expected_rail}: {st_codes}'
            else:
                assert st_codes == []


@pytest.mark.parametrize('query,expected_iata,expected_rail', [
    ('Bangalore', 'BLR', 'SBC'),
    ('Bengaluru', 'BLR', 'SBC'),
    ('Banglore', 'BLR', 'SBC'),
    ('blr', 'BLR', None),
    ('Madras', 'MAA', 'MAS'),
    ('Chennai', 'MAA', 'MAS'),
    ('chennai', 'MAA', 'MAS'),
    ('Bombay', 'BOM', 'CSMT'),
    ('Mumbai', 'BOM', 'CSMT'),
    ('Delhi', 'DEL', 'NDLS'),
    ('New Delhi', 'DEL', 'NDLS'),
    ('New Delhi (DEL)', 'DEL', None),
    ('New Delhi Railway Station (NDLS)', None, 'NDLS'),
    ('Calcutta', 'CCU', 'HWH'),
    ('Kolkata', 'CCU', 'HWH'),
    ('Cochin', 'COK', 'ERS'),
    ('Kochi', 'COK', 'ERS'),
    ('Trivandrum', 'TRV', 'TVC'),
    ('Thiruvananthapuram', 'TRV', 'TVC'),
    ('Vizag', 'VTZ', 'VSKP'),
    ('Visakhapatnam', 'VTZ', 'VSKP'),
    ('hyd', 'HYD', None),
    ('bengal', 'BLR', 'SBC'),
])
def test_alternative_spellings_typos_partial_and_lowercase(client, query, expected_iata, expected_rail):
    if expected_iata:
        res = client.get(f'/api/live/airports/search?q={query}')
        assert res.status_code == 200
        codes = [a['iata'] for a in res.get_json()['airports']]
        assert expected_iata in codes, f'Expected {expected_iata} for {query!r}, got {codes}'

    if expected_rail:
        res = client.get(f'/api/live/rail/stations?q={query}')
        assert res.status_code == 200
        codes = [s['code'] for s in res.get_json()['stations']]
        assert expected_rail in codes, f'Expected {expected_rail} for {query!r}, got {codes}'


def test_multiple_stations_per_metro_city(client):
    expected_clusters = {
        'Delhi': {'NDLS', 'NZM', 'DLI', 'ANVT'},
        'Mumbai': {'CSMT', 'MMCT', 'LTT', 'BDTS'},
        'Kolkata': {'HWH', 'SDAH', 'KOAA', 'SHM'},
        'Chennai': {'MAS', 'MS', 'TBM', 'PER'},
        'Bangalore': {'SBC', 'YPR', 'SMVB', 'KJM', 'BNC'},
        'Hyderabad': {'SC', 'HYB', 'KCG', 'LPI'},
    }
    for city, required_codes in expected_clusters.items():
        res = client.get(f'/api/live/rail/stations?q={city}')
        assert res.status_code == 200
        returned = {s['code'] for s in res.get_json()['stations']}
        assert required_codes.issubset(returned), f'Missing metro stations for {city}: {required_codes - returned}'


def test_destination_autocomplete_mandatory_sequence(client):
    for query, expected_fragment in [
        ('Chennai', 'Chennai'),
        ('Bangalore', 'Bengaluru'),
        ('Banglore', 'Bengaluru'),
        ('Mumbai', 'Mumbai'),
        ('Hyderabad', 'Hyderabad'),
        ('Delhi', 'Delhi'),
        ('Kolkata', 'Kolkata'),
        ('InvalidCity123', None),
        ('Chennai', 'Chennai'),
        ('Bengaluru', 'Bengaluru'),
    ]:
        res = client.get(f'/api/destinations/autocomplete?q={query}&include_places=0')
        assert res.status_code == 200
        names = [s['name'] for s in res.get_json()['suggestions']]
        if expected_fragment:
            assert any(expected_fragment.lower() in n.lower() for n in names), f'{query} -> {names}'
        else:
            assert names == []
