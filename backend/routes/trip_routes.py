from flask import Blueprint, request, jsonify
from models import db, Trip, Destination, Notification
from datetime import date, timedelta
from routes.auth_routes import get_current_user_from_token
import json

trip_bp = Blueprint('trips', __name__)

CHRONOLOGICAL_PERIODS = [
    ('Morning', '08:30 AM - 11:30 AM'),
    ('Afternoon', '01:00 PM - 03:30 PM'),
    ('Evening', '04:30 PM - 07:00 PM'),
    ('Night', '08:00 PM - 09:30 PM'),
]

DESTINATION_REAL_ITINERARIES = {
    'munnar': [
        {
            'day': 1,
            'title': 'Day 1: Tea Gardens & Lakes Exploration',
            'slots': {
                'Morning': 'Eravikulam National Park (Rajamalai Nilgiri Tahr Trail)',
                'Afternoon': 'KDHP Tea Museum & Estate Tasting Walk',
                'Evening': 'Mattupetty Dam Boat Ride & Echo Point Overlook',
                'Night': 'Traditional Kerala Dinner at Rapsy Restaurant'
            }
        },
        {
            'day': 2,
            'title': 'Day 2: High Ridge Viewpoints & Waterfalls',
            'slots': {
                'Morning': 'Top Station Western Ghats Morning Overlook',
                'Afternoon': 'Kundala Lake & Cardamom Plantation Walk',
                'Evening': 'Attukad Waterfalls & Pothamedu Sunset Ridge',
                'Night': 'South Indian Sadya & Cultural Performance'
            }
        },
        {
            'day': 3,
            'title': 'Day 3: Wildlife & Spice Markets',
            'slots': {
                'Morning': 'Chinnar Wildlife Sanctuary Guided Nature Walk',
                'Afternoon': 'Blossom Hydel Park & Botanical Stroll',
                'Evening': 'Munnar Town Spice & Tea Market Browsing',
                'Night': 'Quiet Hillside Dinner & Departure Prep'
            }
        }
    ],
    'bali': [
        {
            'day': 1,
            'title': 'Day 1: Cultural Heart of Ubud',
            'slots': {
                'Morning': 'Tegallalang Rice Terraces Early Walk',
                'Afternoon': 'Sacred Monkey Forest Sanctuary & Ubud Art Market',
                'Evening': 'Campuhan Ridge Sunset Trail',
                'Night': "Balinese Dinner at Naughty Nuri's Ubud"
            }
        },
        {
            'day': 2,
            'title': 'Day 2: Cliffside Temples & Coast',
            'slots': {
                'Morning': 'Kuta or Canggu Morning Surf Lesson',
                'Afternoon': 'Padang Padang Cove & Cliffside Coastal Walk',
                'Evening': 'Uluwatu Temple & Kecak Fire Dance at Sunset',
                'Night': 'Jimbaran Bay Seafood Dinner by the Shore'
            }
        },
        {
            'day': 3,
            'title': 'Day 3: Highland Volcano & Water Temples',
            'slots': {
                'Morning': 'Kintamani Caldera & Mount Batur Overlook',
                'Afternoon': 'Ulun Danu Beratan Temple at Lake Bedugul',
                'Evening': 'Seminyak Beachfront Sunset Stroll',
                'Night': 'Plant-Based Tasting Dinner at Alchemy Ubud'
            }
        }
    ]
}


def _to_ordered_timeline(slots_dict):
    """Build an explicitly ordered Morning -> Afternoon -> Evening -> Night list."""
    timeline = []
    ordered_slots = {}
    for period, default_time in CHRONOLOGICAL_PERIODS:
        # Match either exact key ('Morning') or legacy timed key ('Morning (...)')
        matched_key = next(
            (k for k in slots_dict.keys() if k.lower().startswith(period.lower())),
            None
        )
        if matched_key is not None:
            activity = slots_dict[matched_key]
            ordered_slots[period] = activity
            timeline.append({
                'period': period,
                'time': default_time,
                'activity': activity,
            })
    return ordered_slots, timeline


def build_ai_itinerary(dest_name, num_days=3, interests=None, user=None):
    key = dest_name.lower().strip()

    if key in DESTINATION_REAL_ITINERARIES:
        base_days = DESTINATION_REAL_ITINERARIES[key]
        raw_days = list(base_days[:num_days])
        for d in range(len(base_days) + 1, num_days + 1):
            raw_days.append({
                'day': d,
                'title': f'Day {d}: {dest_name} Local Discovery',
                'slots': {
                    'Morning': f'Guided Morning Walk in {dest_name}',
                    'Afternoon': f'Regional Lunch & Artisan Quarter Visit',
                    'Evening': f'Scenic Overlook at Sunset',
                    'Night': f'Local Specialty Dinner in {dest_name}'
                }
            })
        formatted = []
        for item in raw_days:
            ordered_slots, timeline = _to_ordered_timeline(item['slots'])
            formatted.append({
                'day': item['day'],
                'title': item['title'],
                'slots': ordered_slots,
                'timeline': timeline,
            })
        return formatted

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
            "an attraction you choose (verify availability)",
            "a second verified activity or free time"
        ]

    itinerary = []
    for day in range(1, num_days + 1):
        idx1 = ((day - 1) * 2) % len(attraction_list)
        idx2 = (idx1 + 1) % len(attraction_list)
        place1 = attraction_list[idx1]
        place2 = attraction_list[idx2]

        raw_slots = {
            'Morning': f'Visit & Morning Walk at {place1}',
            'Afternoon': f'Explore {place2} & Regional Lunch',
            'Evening': f'Sunset Promenade & Local Craft Browsing',
            'Night': f'Regional Dinner in {dest_name}'
        }
        ordered_slots, timeline = _to_ordered_timeline(raw_slots)
        itinerary.append({
            'day': day,
            'title': f'Day {day}: Exploring {dest_name}',
            'slots': ordered_slots,
            'timeline': timeline,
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
    try:
        num_days = int(data.get('num_days', 3))
        if not 1 <= num_days <= 14: raise ValueError()
    except (ValueError, TypeError):
        return jsonify(error='Choose 1 to 14 days.'), 400
    interests = data.get('interests', [])

    itinerary = build_ai_itinerary(dest_name, num_days, interests, user=user)
    return jsonify({
        'destination_name': dest_name,
        'num_days': num_days,
        'itinerary': itinerary,
        'personalized_for': user.username if user else 'Guest',
        'source': 'curated_suggestion', 'status': 'estimated'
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

    try:
        num_days = int(data.get('num_days', 3))
        if not 1 <= num_days <= 14: raise ValueError()
    except (ValueError, TypeError):
        return jsonify(error='Choose 1 to 14 days.'), 400
    custom_itinerary = data.get('itinerary') or build_ai_itinerary(dest_name, num_days, user=user)

    trip = Trip(
        user_id=user.id,
        destination_name=dest_name,
        title=data.get('title', f"Trip to {dest_name}"),
        start_date=data.get('start_date', date.today().isoformat()),
        end_date=data.get('end_date', (date.today()+timedelta(days=num_days-1)).isoformat()),
        budget=data.get('budget', 0.0),
        num_people=data.get('num_people', 1),
        day_itinerary=json.dumps(custom_itinerary)
    )
    db.session.add(trip)
    db.session.add(Notification(user_id=user.id,title='Journey saved',message=f'Your trip to {dest_name} is ready to review.',type='trip_reminder'))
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
