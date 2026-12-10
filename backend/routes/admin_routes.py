from flask import Blueprint, request, jsonify, current_app
from collections import Counter
from time import monotonic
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

    counts = Counter(u.created_at.strftime('%Y-%m') for u in User.query.all() if u.created_at)
    monthly_users = [{'month':m,'users':counts[m]} for m in sorted(counts)]
    popular = Counter(t.destination_name for t in Trip.query.all())
    popular_destinations = [{'name':n,'bookings':c} for n,c in popular.most_common(10)]
    m=current_app.extensions['trip_metrics']
    with m['lock']:
        metrics={'requests':m['requests'],'errors':m['errors'],'mean_ms':round(m['ms']/max(m['requests'],1),1),'uptime_seconds':round(monotonic()-m['started']),'endpoints':dict(m['endpoints']),'scope':'current backend worker since startup'}
    revenue_graph = None  # No booking/payment system; revenue is unknown.

    return jsonify({
        'overview': {
            'total_users': total_users,
            'total_destinations': total_destinations,
            'total_trips': total_trips,
            'total_reviews': total_reviews,
            'monthly_revenue': None
        },
        'monthly_users': monthly_users,
        'metrics': metrics,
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
    if new_role not in ('user','admin') or target.id == current.id:
        return jsonify(error='Invalid role change.'),400
    target.role = new_role
    db.session.commit()

    return jsonify({'message': f'User role updated to {new_role}.', 'user': target.to_dict()}), 200
