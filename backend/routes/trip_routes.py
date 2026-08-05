from flask import Blueprint, request, jsonify
from models import db, Trip, Destination
from routes.auth_routes import get_current_user_from_token
import json
import random

trip_bp = Blueprint('trips', __name__)

DESTINATION_REAL_ITINERARIES = {
    'munnar': [
        {
            'day': 1,
            'title': 'Day 1: Tea Gardens & Lakes Exploration',
            'slots': {
                'Morning (08:30 AM - 11:30 AM)': 'Eravikulam National Park (Rajamalai Tahr Sanctuary Trail)',
                'Afternoon (01:00 PM - 03:30 PM)': 'KDHP Tea Museum & Kolukkumalai Estate Walk',
                'Evening (04:30 PM - 07:00 PM)': 'Mattupetty Dam Speedboat Ride & Echo Point',
                'Night (08:00 PM - 09:30 PM)': 'Kerala Spice Specialty Dinner at Rapsy Restaurant'
            }
        },
        {
            'day': 2,
            'title': 'Day 2: Peak Viewpoints & Waterfalls',
            'slots': {
                'Morning (08:30 AM - 11:30 AM)': 'Anamudi Peak Viewpoint & Kundala Lake Boating',
                'Afternoon (01:00 PM - 03:30 PM)': 'Attukad Waterfalls Trek & Cardamom Plantation Walk',
                'Evening (04:30 PM - 07:00 PM)': 'Top Station Sunset Viewpoint over Western Ghats',
                'Night (08:00 PM - 09:30 PM)': 'Kathakali Dance & Kalaripayattu Martial Arts Show'
            }
        },
        {
            'day': 3,
            'title': 'Day 3: Wildlife & Spice Gardens',
            'slots': {
                'Morning (08:30 AM - 11:30 AM)': 'Chinnar Wildlife Sanctuary Morning Trek',
                'Afternoon (01:00 PM - 03:30 PM)': 'Blossom Hydel Park & Munnar Rose Garden',
                'Evening (04:30 PM - 07:00 PM)': 'Pothamedu Viewpoint & Munnar Spice Market Shopping',
                'Night (08:00 PM - 09:30 PM)': 'Traditional Kerala Sadya Feast on Banana Leaf'
            }
        }
    ],
    'bali': [
        {
            'day': 1,
            'title': 'Day 1: Cultural Heart of Ubud',
            'slots': {
                'Morning (08:30 AM - 11:30 AM)': 'Tegallalang Rice Terraces & Jungle Swing Photography',
                'Afternoon (01:00 PM - 03:30 PM)': 'Sacred Monkey Forest Sanctuary & Ubud Art Market',
                'Evening (04:30 PM - 07:00 PM)': 'Tanah Lot Sea Temple Sunset Viewpoint',
                'Night (08:00 PM - 09:30 PM)': 'Balinese BBQ Dinner at Naughty Nuri\'s'
            }
        },
        {
            'day': 2,
            'title': 'Day 2: Cliffside Views & Watersports',
            'slots': {
                'Morning (08:30 AM - 11:30 AM)': 'Kuta Beach Surfing Lesson & Waterbom Park',
                'Afternoon (01:00 PM - 03:30 PM)': 'Uluwatu Cliff Temple & Blue Point Beach Walk',
                'Evening (04:30 PM - 07:00 PM)': 'Kecak Fire Dance Performance at Uluwatu Cliff',
                'Night (08:00 PM - 09:30 PM)': 'Jimbaran Bay Candlelight Seafood Dinner on the Beach'
            }
        },
        {
            'day': 3,
            'title': 'Day 3: Volcano & Lakes Adventure',
            'slots': {
                'Morning (08:30 AM - 11:30 AM)': 'Mount Batur Sunrise Trek & Batur Hot Springs',
                'Afternoon (01:00 PM - 03:30 PM)': 'Ulun Danu Beratan Water Temple & Lake Bedugul',
                'Evening (04:30 PM - 07:00 PM)': 'Seminyak Beach Club Sunset Drinks at Potato Head',
                'Night (08:00 PM - 09:30 PM)': 'Organic Balinese Fusion Tasting at Alchemy'
            }
        }
    ]
}

def build_ai_itinerary(dest_name, num_days=3, interests=None, user=None):
    key = dest_name.lower().strip()
    
    # Check if exact real place itinerary exists
    if key in DESTINATION_REAL_ITINERARIES:
        real_days = DESTINATION_REAL_ITINERARIES[key]
        if num_days <= len(real_days):
            return real_days[:num_days]
        
        # Extend days if num_days > len(real_days)
        extended = list(real_days)
        for d in range(len(real_days) + 1, num_days + 1):
            extended.append({
                'day': d,
                'title': f'Day {d}: {dest_name} Local Discovery & Hidden Gems',
                'slots': {
                    'Morning (08:30 AM - 11:30 AM)': f'Guided Morning Heritage Walk in {dest_name}',
                    'Afternoon (01:00 PM - 03:30 PM)': f'Traditional Lunch & Artisan Craft Shopping',
                    'Evening (04:30 PM - 07:00 PM)': f'Panoramic Sunset Viewpoint & Cultural Show',
                    'Night (08:00 PM - 09:30 PM)': f'Gourmet Specialty Dinner & Atmosphere Stroll'
                }
            })
        return extended

    # Dynamic Attraction & Timings lookup for any other destination
    dest = Destination.query.filter(Destination.name.ilike(f"%{dest_name}%")).first()
    attraction_list = []
    if dest:
        if dest.nearby_attractions:
            try:
                attraction_list = json.loads(dest.nearby_attractions)
            except Exception:
                pass
        if not attraction_list and dest.activities:
            try:
                attraction_list = json.loads(dest.activities) if isinstance(dest.activities, str) else dest.activities
            except Exception:
                attraction_list = [dest.activities]

    if not attraction_list:
        attraction_list = [
            f"{dest_name} Central Historic Quarter",
            f"{dest_name} Botanical Gardens & Lake",
            f"{dest_name} Panoramic Sunset Viewpoint",
            f"{dest_name} Local Heritage Museum",
            f"{dest_name} Traditional Market Crawl"
        ]

    itinerary = []
    for day in range(1, num_days + 1):
        idx1 = ((day - 1) * 2) % len(attraction_list)
        idx2 = (idx1 + 1) % len(attraction_list)
        place1 = attraction_list[idx1]
        place2 = attraction_list[idx2]

        itinerary.append({
            'day': day,
            'title': f'Day {day}: Exploring {dest_name} Highlights',
            'slots': {
                'Morning (08:30 AM - 11:30 AM)': f'Sightseeing & Tour of {place1}',
                'Afternoon (01:00 PM - 03:30 PM)': f'Guided Excursion to {place2} & Local Cuisine Lunch',
                'Evening (04:30 PM - 07:00 PM)': f'Scenic Sunset Viewpoint & Local Crafts Market',
                'Night (08:00 PM - 09:30 PM)': f'Regional Culinary Tasting & Atmosphere Evening Stroll'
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
    dest_name = data.get('destination_name', 'Munnar')
    num_days = int(data.get('num_days', 3))
    interests = data.get('interests', [])

    itinerary = build_ai_itinerary(dest_name, num_days, interests, user=user)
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
        return jsonify({'error': 'Unauthorized'}), 401
    trips = Trip.query.filter_by(user_id=user.id).all()
    return jsonify({'trips': [t.to_dict() for t in trips]}), 200

@trip_bp.route('/trips', methods=['POST'])
def create_trip():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.get_json() or {}
    dest_name = data.get('destination_name')
    if not dest_name:
        return jsonify({'error': 'destination_name is required'}), 400

    num_days = int(data.get('num_days', 3))
    custom_itinerary = data.get('itinerary') or build_ai_itinerary(dest_name, num_days, user=user)

    trip = Trip(
        user_id=user.id,
        destination_name=dest_name,
        title=data.get('title', f"Trip to {dest_name}"),
        start_date=data.get('start_date', '2026-09-01'),
        end_date=data.get('end_date', '2026-09-04'),
        budget=data.get('budget', 500.0),
        num_people=data.get('num_people', 1),
        day_itinerary=json.dumps(custom_itinerary)
    )
    db.session.add(trip)
    db.session.commit()

    return jsonify({'message': 'Trip saved successfully!', 'trip': trip.to_dict()}), 201

@trip_bp.route('/trips/<int:trip_id>', methods=['DELETE'])
def delete_trip(trip_id):
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized'}), 401
    trip = Trip.query.get(trip_id)
    if not trip or trip.user_id != user.id:
        return jsonify({'error': 'Trip not found'}), 404
    db.session.delete(trip)
    db.session.commit()
    return jsonify({'message': 'Trip deleted successfully'}), 200
