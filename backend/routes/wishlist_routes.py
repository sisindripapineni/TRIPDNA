from flask import Blueprint, request, jsonify
from models import db, Wishlist, Destination
from routes.auth_routes import get_current_user_from_token

wishlist_bp = Blueprint('wishlist', __name__)

@wishlist_bp.route('/wishlist', methods=['GET'])
def get_user_wishlist():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    items = Wishlist.query.filter_by(user_id=user.id).all()
    dest_ids = [w.destination_id for w in items]
    destinations = Destination.query.filter(Destination.id.in_(dest_ids)).all() if dest_ids else []

    return jsonify({'wishlist': [d.to_dict() for d in destinations]}), 200

@wishlist_bp.route('/wishlist', methods=['POST'])
def add_to_wishlist():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    data = request.get_json() or {}
    dest_id = data.get('destination_id')
    if not dest_id:
        return jsonify({'error': 'Destination ID required.'}), 400

    existing = Wishlist.query.filter_by(user_id=user.id, destination_id=dest_id).first()
    if existing:
        return jsonify({'message': 'Already in wishlist.'}), 200

    item = Wishlist(user_id=user.id, destination_id=dest_id)
    db.session.add(item)
    db.session.commit()
    return jsonify({'message': 'Added to wishlist!'}), 201

@wishlist_bp.route('/wishlist/<int:dest_id>', methods=['DELETE'])
def remove_from_wishlist(dest_id):
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    item = Wishlist.query.filter_by(user_id=user.id, destination_id=dest_id).first()
    if item:
        db.session.delete(item)
        db.session.commit()

    return jsonify({'message': 'Removed from wishlist.'}), 200
