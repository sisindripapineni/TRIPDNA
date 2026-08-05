import json

def test_generate_itinerary(client):
    payload = {
        "destination_name": "Bali",
        "num_days": 3
    }
    res = client.post('/api/trips/generate-itinerary', data=json.dumps(payload), content_type='application/json')
    assert res.status_code == 200
    data = res.get_json()
    assert data['destination_name'] == 'Bali'
    assert len(data['itinerary']) == 3
    assert 'Morning' in data['itinerary'][0]['slots']

def test_weather_endpoint(client):
    res = client.get('/api/weather?city=Bali')
    assert res.status_code == 200
    data = res.get_json()
    assert 'temp_c' in data
    assert 'condition' in data
