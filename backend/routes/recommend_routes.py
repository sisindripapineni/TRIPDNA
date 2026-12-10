from flask import Blueprint, request, jsonify
from models import Destination
from routes.destination_routes import get_review_stats_map
from ai.recommender import recommender

recommend_bp = Blueprint('recommend', __name__)

@recommend_bp.route('/recommend', methods=['GET', 'POST'])
def get_recommendations():
    if request.method == 'POST':
        survey_data = request.get_json(silent=True) or {}
    else:
        survey_data = request.args.to_dict()
        survey_data["interests"] = request.args.getlist("interests")
    """
    Accepts questionnaire payload:
    {
      "budget": "Budget" | "Mid-Range" | "Luxury",
      "travel_month": "October",
      "num_days": 7,
      "companion": "Couple",
      "climate": "Tropical",
      "interests": ["Beach", "Cultural", "Food", "Adventure", "Photography"],
      "food_pref": "Veg" | "Non Veg" | "Any",
      "transport": "Flight" | "Train" | "Car"
    }
    """
    if not isinstance(survey_data, dict):
        return jsonify({'error': 'Expected an object'}), 400
    if isinstance(survey_data.get('interests'), str):
        survey_data['interests'] = [x.strip() for x in survey_data['interests'].split(',') if x.strip()]
    if survey_data.get('scope', 'india_first') not in ('india_first', 'india_only', 'international', 'worldwide'):
        return jsonify({'error': 'Invalid destination scope'}), 400
    interests=survey_data.get('interests',[])
    if not isinstance(interests,list) or any(not isinstance(x,str) for x in interests):return jsonify(error='Invalid interests'),400
    all_destinations = Destination.query.all()

    if not all_destinations:
        return jsonify({'recommendations': []}), 200

    stats = get_review_stats_map()
    dest_dicts = [d.to_dict(review_stats=stats) for d in all_destinations]
    results = recommender.generate_recommendations(survey_data, dest_dicts, top_n=12)

    return jsonify({
        'survey_summary': survey_data,
        'count': len(results),
        'recommendations': results,
        'international_alternatives': recommender.generate_recommendations({**survey_data,'scope':'international'},dest_dicts,top_n=3) if survey_data.get('scope','india_first')=='india_first' else []
    }), 200
