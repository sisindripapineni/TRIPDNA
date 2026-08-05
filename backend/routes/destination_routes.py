from flask import Blueprint, request, jsonify
from models import db, Destination, Hotel, Restaurant
from routes.auth_routes import get_current_user_from_token
import json

dest_bp = Blueprint('destinations', __name__)

@dest_bp.route('/destinations', methods=['GET'])
def get_destinations():
    query = Destination.query

    # Filters
    q = request.args.get('q', '').strip()
    country = request.args.get('country')
    climate = request.args.get('climate')
    budget = request.args.get('budget')
    travel_type = request.args.get('travel_type')
    min_rating = request.args.get('min_rating', type=float)
    max_cost = request.args.get('max_cost', type=int)
    sort_by = request.args.get('sort_by', 'popular') # popular, cost_low, cost_high, rating
    page = request.args.get('page', 1, type=int)
    limit = request.args.get('limit', 12, type=int)

    if q:
        query = query.filter(
            (Destination.name.ilike(f'%{q}%')) |
            (Destination.country.ilike(f'%{q}%')) |
            (Destination.description.ilike(f'%{q}%')) |
            (Destination.tags.ilike(f'%{q}%'))
        )

    if country:
        query = query.filter(Destination.country.ilike(f'%{country}%'))
    if climate:
        query = query.filter(Destination.climate.ilike(f'%{climate}%'))
    if budget:
        query = query.filter(Destination.budget_category.ilike(f'%{budget}%'))
    if travel_type:
        query = query.filter(Destination.travel_type.ilike(f'%{travel_type}%'))
    if min_rating:
        query = query.filter(Destination.avg_rating >= min_rating)
    if max_cost:
        query = query.filter(Destination.avg_cost <= max_cost)

    # Sorting
    if sort_by == 'cost_low':
        query = query.order_by(Destination.avg_cost.asc())
    elif sort_by == 'cost_high':
        query = query.order_by(Destination.avg_cost.desc())
    elif sort_by == 'rating':
        query = query.order_by(Destination.avg_rating.desc())
    else:
        query = query.order_by(Destination.avg_rating.desc())

    total = query.count()
    paginated = query.offset((page - 1) * limit).limit(limit).all()

    return jsonify({
        'destinations': [d.to_dict() for d in paginated],
        'total': total,
        'page': page,
        'pages': (total + limit - 1) // limit
    }), 200

@dest_bp.route('/destinations/<int:dest_id>', methods=['GET'])
def get_destination_detail(dest_id):
    dest = Destination.query.get(dest_id)
    if not dest:
        return jsonify({'error': 'Destination not found.'}), 404
    return jsonify({'destination': dest.to_dict()}), 200

@dest_bp.route('/destinations', methods=['POST'])
def create_destination():
    user = get_current_user_from_token()
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin privileges required.'}), 403

    data = request.get_json() or {}
    dest = Destination(
        name=data.get('name'),
        country=data.get('country'),
        state=data.get('state'),
        latitude=data.get('latitude', 0.0),
        longitude=data.get('longitude', 0.0),
        budget_category=data.get('budget_category', 'Mid-Range'),
        climate=data.get('climate', 'Tropical'),
        travel_type=', '.join(data.get('travel_type', ['General'])),
        activities=json.dumps(data.get('activities', [])),
        hotels_data=json.dumps(data.get('hotels', [])),
        restaurants_data=json.dumps(data.get('restaurants', [])),
        nearby_attractions=json.dumps(data.get('nearby_attractions', [])),
        best_season=data.get('best_season', 'All Year'),
        avg_rating=data.get('avg_rating', 4.5),
        avg_cost=data.get('avg_cost', 100),
        image_url=data.get('image_url', 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80'),
        description=data.get('description', ''),
        tags=data.get('tags', '')
    )
    db.session.add(dest)
    db.session.commit()
    return jsonify({'message': 'Destination created successfully!', 'destination': dest.to_dict()}), 201

@dest_bp.route('/destinations/<int:dest_id>', methods=['PUT'])
def update_destination(dest_id):
    user = get_current_user_from_token()
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin privileges required.'}), 403

    dest = Destination.query.get(dest_id)
    if not dest:
        return jsonify({'error': 'Destination not found.'}), 404

    data = request.get_json() or {}
    for key in ['name', 'country', 'state', 'latitude', 'longitude', 'budget_category', 'climate', 'best_season', 'avg_rating', 'avg_cost', 'image_url', 'description', 'tags']:
        if key in data:
            setattr(dest, key, data[key])

    if 'travel_type' in data:
        dest.travel_type = ', '.join(data['travel_type']) if isinstance(data['travel_type'], list) else data['travel_type']
    if 'activities' in data:
        dest.activities = json.dumps(data['activities'])

    db.session.commit()
    return jsonify({'message': 'Destination updated successfully!', 'destination': dest.to_dict()}), 200

@dest_bp.route('/destinations/<int:dest_id>', methods=['DELETE'])
def delete_destination(dest_id):
    user = get_current_user_from_token()
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin privileges required.'}), 403

    dest = Destination.query.get(dest_id)
    if not dest:
        return jsonify({'error': 'Destination not found.'}), 404

    db.session.delete(dest)
    db.session.commit()
    return jsonify({'message': 'Destination deleted successfully.'}), 200
