from flask import Blueprint, request, jsonify, current_app
from werkzeug.security import generate_password_hash, check_password_hash
import jwt
import datetime
from config import Config
from models import db, User

auth_bp = Blueprint('auth', __name__)

def generate_token(user_id, role):
    payload = {
        'user_id': user_id,
        'role': role,
        'exp': datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7)
    }
    return jwt.encode(payload, current_app.config['JWT_SECRET_KEY'], algorithm='HS256')

def get_current_user_from_token():
    auth_header = request.headers.get('Authorization')
    if not auth_header or not auth_header.startswith('Bearer '):
        return None
    token = auth_header.split(' ')[1]
    try:
        data = jwt.decode(token, current_app.config['JWT_SECRET_KEY'], algorithms=['HS256'])
        return User.query.get(data['user_id'])
    except Exception:
        return None

@auth_bp.route('/register', methods=['POST'])
@auth_bp.route('/signup', methods=['POST'])
@auth_bp.route('/auth/signup', methods=['POST'])
def register():
    data = request.get_json() or {}
    username = data.get('username')
    email = data.get('email')
    password = data.get('password')

    if not all(isinstance(v,str) for v in (username,email,password)) or not username.strip() or '@' not in email or not 8 <= len(password) <= 128 or len(username)>80 or len(email)>120:
        return jsonify({'error': 'Please provide username, email, and password.'}), 400

    if User.query.filter_by(username=username).first():
        return jsonify({'error': 'Username already taken.'}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'Email address already registered.'}), 400

    user = User(
        username=username,
        email=email,
        password_hash=generate_password_hash(password),
        role='user',
        country=data.get('country', 'Global Explorer'),
        budget_pref=data.get('budget_pref', 'Moderate'),
        travel_style=data.get('travel_style', 'Solo Traveler')
    )
    db.session.add(user)
    db.session.commit()

    token = generate_token(user.id, user.role)
    return jsonify({
        'message': 'Registration successful!',
        'token': token,
        'user': user.to_dict()
    }), 201

@auth_bp.route('/login', methods=['POST'])
@auth_bp.route('/auth/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email')
    password = data.get('password')

    if not isinstance(email,str) or not isinstance(password,str): return jsonify(error='Invalid credentials.'),401
    user = User.query.filter((User.email == email) | (User.username == email)).first()

    if not user or not check_password_hash(user.password_hash, password):
        return jsonify({'error': 'Invalid credentials.'}), 401

    token = generate_token(user.id, user.role)
    return jsonify({
        'message': 'Login successful!',
        'token': token,
        'user': user.to_dict()
    }), 200

@auth_bp.route('/logout', methods=['POST'])
def logout():
    return jsonify({'message': 'Logged out successfully.'}), 200

@auth_bp.route('/profile', methods=['GET'])
def get_profile():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized or invalid token.'}), 401
    return jsonify({'user': user.to_dict()}), 200

@auth_bp.route('/profile', methods=['PUT'])
def update_profile():
    user = get_current_user_from_token()
    if not user:
        return jsonify({'error': 'Unauthorized.'}), 401

    data = request.get_json() or {}
    user.username = data.get('username', user.username)
    user.email = data.get('email', user.email)
    user.age = data.get('age', user.age)
    user.gender = data.get('gender', user.gender)
    user.country = data.get('country', user.country)
    user.budget_pref = data.get('budget_pref', user.budget_pref)
    user.travel_style = data.get('travel_style', user.travel_style)
    user.climate_pref = data.get('climate_pref', user.climate_pref)
    if 'profile_pic' in data:
        user.profile_pic = data['profile_pic']

    db.session.commit()
    return jsonify({'message': 'Profile updated successfully!', 'user': user.to_dict()}), 200
