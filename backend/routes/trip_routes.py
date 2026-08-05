from flask import Blueprint, request, jsonify
from models import db, Trip, Destination
from routes.auth_routes import get_current_user_from_token
import json
import random

trip_bp = Blueprint('trips', __name__)

def build_ai_itinerary(dest_name, num_days=3, interests=None, user=None):
    dest = Destination.query.filter_by(name=dest_name).first()
    activities = []
    if dest:
        try:
            activities = json.loads(dest.activities) if isinstance(dest.activities, str) else dest.activities
        except Exception:
            activities = [dest.activities]

    if not activities:
        activities = ["Local Landmarks Walk", "Regional Food Tasting", "Cultural Museum Tour", "Scenic Sunset Point", "Handicrafts Shopping", "Nature Trail Trek"]

    # Personalize sample activities based on User DNA preferences
    user_style = (user.travel_style if user else '') or 'Explorer'
    user_budget = (user.budget_pref if user else '') or 'Moderate'

    sample_mornings = [
        f"Sunrise Breakfast & {user_style} Walking Tour",
        "Guided Heritage Landmark Tour",
        "Morning Nature Trail & Scenic Viewpoint Photography"
    ]
    sample_afternoons = [
        f"{user_budget}-friendly Local Food Crawl",
        "Adventure & Cultural Activity Exploration",
        "Museum & Local Market Discovery"
    ]
    sample_evenings = [
        "Sunset Panoramic View & Lounge Drinks",
        "Traditional Cultural Performance & Handcrafted Goods",
        "Scenic Coastal or Mountain Cruise"
    ]
    sample_nights = [
        "Stargazing & Culinary Tasting Experience",
        "Gourmet Local Specialties Dinner",
        "Night Market & Atmosphere Stroll"
    ]

    itinerary = []
    for day in range(1, num_days + 1):
        act_for_day = random.sample(activities, k=min(2, len(activities))) if len(activities) >= 2 else activities
        m = random.choice(sample_mornings)
        a = act_for_day[0] if act_for_day else random.choice(sample_afternoons)
        e = act_for_day[1] if len(act_for_day) > 1 else random.choice(sample_evenings)
        n = random.choice(sample_nights)

        itinerary.append({
            'day': day,
            'title': f'Day {day}: {dest_name} {user_style} Journey',
            'slots': {
                'Morning': m,
                'Afternoon': a,
                'Evening': e,
                'Night': n
            }
        })
    return itinerary

@trip_bp.route('/trips/generate-itinerary', methods=['GET', 'POST'])
def generate_itinerary_api():
    user = get_current_user_from_token()
    if request.method == 'POST':
        data = request.get_json() or {}
    else:
        data = request.args
    dest_name = data.get('destination_name', 'Bali')
    num_days = data.get('num_days', 3)
    interests = data.get('interests', [])

    itinerary = build_ai_itinerary(dest_name, int(num_days), interests, user=user)
    return jsonify({
        'destination_name': dest_name,
        'num_days': num_days,
        'itinerary': itinerary,
        'personalized_for': user.username if user else 'Guest'
    }), 200

@trip_bp.route('/trips', methods=['GET'])
def get_user_trips():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401
    trips = Trip.query.filter_by(user_id=user.id).order_by(Trip.created_at.desc()).all()
    return jsonify({'trips': [t.to_dict() for t in trips]}), 200

@trip_bp.route('/trips', methods=['POST'])
def create_trip():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    data = request.get_json() or {}
    dest_name = data.get('destination_name', 'Custom Trip')
    num_days = data.get('num_days', 3)

    day_itin = data.get('day_itinerary')
    if not day_itin:
        day_itin = build_ai_itinerary(dest_name, int(num_days))

    trip = Trip(
        user_id=user.id,
        destination_name=dest_name,
        title=data.get('title', f"Dream Trip to {dest_name}"),
        start_date=data.get('start_date', '2026-08-01'),
        end_date=data.get('end_date', '2026-08-05'),
        budget=data.get('budget', 1200.0),
        num_people=data.get('num_people', 2),
        status=data.get('status', 'Upcoming'),
        day_itinerary=json.dumps(day_itin) if isinstance(day_itin, list) else day_itin
    )
    db.session.add(trip)
    db.session.commit()
    return jsonify({'message': 'Trip saved successfully!', 'trip': trip.to_dict()}), 201

@trip_bp.route('/trips/<int:trip_id>', methods=['PUT'])
def update_trip(trip_id):
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    trip = Trip.query.filter_by(id=trip_id, user_id=user.id).first()
    if not trip:
        return jsonify({'error': 'Trip not found.'}), 404

    data = request.get_json() or {}
    if 'title' in data: trip.title = data['title']
    if 'status' in data: trip.status = data['status']
    if 'budget' in data: trip.budget = data['budget']
    if 'day_itinerary' in data:
        trip.day_itinerary = json.dumps(data['day_itinerary']) if isinstance(data['day_itinerary'], list) else data['day_itinerary']

    db.session.commit()
    return jsonify({'message': 'Trip updated successfully!', 'trip': trip.to_dict()}), 200

@trip_bp.route('/trips/<int:trip_id>', methods=['DELETE'])
def delete_trip(trip_id):
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    trip = Trip.query.filter_by(id=trip_id, user_id=user.id).first()
    if not trip:
        return jsonify({'error': 'Trip not found.'}), 404

    db.session.delete(trip)
    db.session.commit()
    return jsonify({'message': 'Trip deleted successfully.'}), 200
