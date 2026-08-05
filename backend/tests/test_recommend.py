import json

def test_recommendation_questionnaire(client):
    payload = {
        "budget": "Luxury",
        "climate": "Tropical",
        "travel_style": "Couple",
        "activities": ["Beach", "Cultural"]
    }
    res = client.post('/api/recommend', data=json.dumps(payload), content_type='application/json')
    assert res.status_code == 200
    data = res.get_json()
    assert 'recommendations' in data
    assert len(data['recommendations']) > 0
    top_dest = data['recommendations'][0]
    assert 'match_score' in top_dest
    assert top_dest['match_score'] >= 50
