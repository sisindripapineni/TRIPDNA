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
    assert 0 <= top_dest['match_score'] <= 100


def test_india_first_scope():
    from ai.recommender import RecommendationEngine
    places = [
        {'name': 'Bali', 'country': 'Indonesia', 'travel_type': ['Beach'], 'climate': 'Tropical'},
        {'name': 'Goa', 'country': 'India', 'travel_type': ['Beach'], 'climate': 'Tropical'},
        {'name': 'Jaipur', 'country': 'India', 'travel_type': ['Culture'], 'climate': 'Desert'},
    ]
    engine = RecommendationEngine()
    for scope, expected in [('india_first', ['India', 'India', 'Indonesia']), ('india_only', ['India', 'India']), ('international', ['Indonesia'])]:
        results = engine.generate_recommendations({'scope': scope, 'interests': ['Beach']}, places)
        assert [d['country'] for d in results] == expected
