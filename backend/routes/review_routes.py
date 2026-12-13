from flask import Blueprint, request, jsonify
from models import db, Review
from routes.auth_routes import get_current_user_from_token
from routes.destination_routes import invalidate_review_stats_cache

review_bp = Blueprint('reviews', __name__)

@review_bp.route('/reviews/<int:dest_id>', methods=['GET'])
def get_destination_reviews(dest_id):
    reviews = Review.query.filter_by(destination_id=dest_id).order_by(Review.created_at.desc()).all()
    return jsonify({'reviews': [r.to_dict() for r in reviews]}), 200

@review_bp.route('/reviews', methods=['POST'])
def add_review():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    data = request.get_json() or {}
    dest_id = data.get('destination_id')
    rating = data.get('rating')
    comment = data.get('comment')

    if not dest_id or not rating or not comment:
        return jsonify({'error': 'Missing required review fields.'}), 400

    review = Review(
        user_id=user.id,
        destination_id=dest_id,
        username=user.username,
        rating=float(rating),
        comment=comment,
        photo_url=data.get('photo_url')
    )
    db.session.add(review)
    db.session.commit()
    invalidate_review_stats_cache()
    return jsonify({'message': 'Review submitted successfully!', 'review': review.to_dict()}), 201

@review_bp.route('/reviews/<int:review_id>', methods=['DELETE'])
def delete_review(review_id):
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    review = Review.query.get(review_id)
    if not review:
        return jsonify({'error': 'Review not found.'}), 404

    if review.user_id != user.id and user.role != 'admin':
        return jsonify({'error': 'Permission denied.'}), 403

    db.session.delete(review)
    db.session.commit()
    invalidate_review_stats_cache()
    return jsonify({'message': 'Review deleted.'}), 200
