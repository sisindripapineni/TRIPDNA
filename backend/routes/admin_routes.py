from flask import Blueprint, request, jsonify
from models import db, User, Destination, Trip, Review
from routes.auth_routes import get_current_user_from_token

admin_bp = Blueprint('admin', __name__)

@admin_bp.route('/admin/analytics', methods=['GET'])
def get_analytics():
    user = get_current_user_from_token()
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin access required.'}), 403

    total_users = User.query.count()
    total_destinations = Destination.query.count()
    total_trips = Trip.query.count()
    total_reviews = Review.query.count()

    monthly_users = [
        {"month": "Jan", "users": 120},
        {"month": "Feb", "users": 190},
        {"month": "Mar", "users": 340},
        {"month": "Apr", "users": 520},
        {"month": "May", "users": 780},
        {"month": "Jun", "users": 1100},
        {"month": "Jul", "users": 1450}
    ]

    revenue_graph = [
        {"month": "Jan", "revenue": 14000},
        {"month": "Feb", "revenue": 21000},
        {"month": "Mar", "revenue": 38000},
        {"month": "Apr", "revenue": 55000},
        {"month": "May", "revenue": 82000},
        {"month": "Jun", "revenue": 115000},
        {"month": "Jul", "revenue": 148000}
    ]

    popular_destinations = [
        {"name": "Bali", "bookings": 480},
        {"name": "Santorini", "bookings": 390},
        {"name": "Kyoto", "bookings": 340},
        {"name": "Swiss Alps", "bookings": 290},
        {"name": "Manali", "bookings": 260}
    ]

    return jsonify({
        'overview': {
            'total_users': total_users,
            'total_destinations': total_destinations,
            'total_trips': total_trips,
            'total_reviews': total_reviews,
            'monthly_revenue': 148000
        },
        'monthly_users': monthly_users,
        'revenue_graph': revenue_graph,
        'popular_destinations': popular_destinations
    }), 200

@admin_bp.route('/admin/users', methods=['GET'])
def get_all_users():
    user = get_current_user_from_token()
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin access required.'}), 403

    users = User.query.order_by(User.created_at.desc()).all()
    return jsonify({'users': [u.to_dict() for u in users]}), 200

@admin_bp.route('/admin/users/<int:user_id>/role', methods=['PUT'])
def update_user_role(user_id):
    current = get_current_user_from_token()
    if not current or current.role != 'admin':
        return jsonify({'error': 'Admin access required.'}), 403

    target = User.query.get(user_id)
    if not target:
        return jsonify({'error': 'User not found.'}), 404

    data = request.get_json() or {}
    new_role = data.get('role', 'user')
    target.role = new_role
    db.session.commit()

    return jsonify({'message': f'User role updated to {new_role}.', 'user': target.to_dict()}), 200
