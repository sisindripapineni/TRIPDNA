from flask import Blueprint, request, jsonify
from models import Destination
from ai.recommender import recommender

recommend_bp = Blueprint('recommend', __name__)

@recommend_bp.route('/recommend', methods=['GET', 'POST'])
def get_recommendations():
    if request.method == 'POST':
        survey_data = request.get_json() or {}
    else:
        survey_data = request.args.to_dict()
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
    survey_data = request.get_json() or {}
    all_destinations = Destination.query.all()

    if not all_destinations:
        return jsonify({'recommendations': []}), 200

    results = recommender.generate_recommendations(survey_data, all_destinations, top_n=12)

    return jsonify({
        'survey_summary': survey_data,
        'count': len(results),
        'recommendations': results
    }), 200
