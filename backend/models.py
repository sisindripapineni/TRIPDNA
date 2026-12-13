from flask_sqlalchemy import SQLAlchemy
from datetime import datetime, timezone
import json

db = SQLAlchemy()

def get_utc_now():
    return datetime.now(timezone.utc)

class User(db.Model):
    __tablename__ = 'users'
    
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(20), default='user') # 'user' or 'admin'
    age = db.Column(db.Integer, nullable=True)
    gender = db.Column(db.String(20), nullable=True)
    country = db.Column(db.String(100), default='Global Explorer')
    budget_pref = db.Column(db.String(50), default='Moderate') # Budget, Moderate, Luxury
    travel_style = db.Column(db.String(50), default='Solo Traveler') # Solo, Couple, Family, Friends
    climate_pref = db.Column(db.String(50), default='Tropical')
    travel_history = db.Column(db.Text, default='[]') # JSON array of visited places
    profile_pic = db.Column(db.String(500), default='https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80')
    full_name = db.Column(db.String(120), nullable=True)
    email_verified = db.Column(db.Boolean, default=False)
    firebase_uid = db.Column(db.String(128), unique=True, nullable=True, index=True)
    auth_provider = db.Column(db.String(32), default='password')
    terms_accepted_at = db.Column(db.DateTime, nullable=True)
    privacy_accepted_at = db.Column(db.DateTime, nullable=True)
    last_login_at = db.Column(db.DateTime, nullable=True)
    token_version = db.Column(db.Integer, default=1)
    created_at = db.Column(db.DateTime, default=get_utc_now)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'full_name': self.full_name or self.username,
            'email': self.email,
            'role': self.role,
            'age': self.age,
            'gender': self.gender,
            'country': self.country,
            'budget_pref': self.budget_pref,
            'travel_style': self.travel_style,
            'climate_pref': self.climate_pref,
            'travel_history': json.loads(self.travel_history) if self.travel_history else [],
            'profile_pic': self.profile_pic,
            'email_verified': bool(self.email_verified),
            'auth_provider': self.auth_provider or 'password',
            'google_linked': bool(self.firebase_uid),
            'has_password': bool(self.password_hash and not str(self.password_hash).startswith('!oauth_only:')),
            'last_login_at': self.last_login_at.isoformat() if self.last_login_at else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }

class Destination(db.Model):
    __tablename__ = 'destinations'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False, index=True)
    country = db.Column(db.String(100), nullable=False, index=True)
    state = db.Column(db.String(100), nullable=True)
    district = db.Column(db.String(120), nullable=True)
    category = db.Column(db.String(100), nullable=True, index=True)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    budget_category = db.Column(db.String(50), nullable=False) # Budget, Mid-Range, Luxury
    climate = db.Column(db.String(50), nullable=False) # Tropical, Cold, Temperate, Desert, Mediterranean
    travel_type = db.Column(db.String(255), nullable=False) # Beach, Mountain, Cultural, Adventure, Historical, Luxury, Family
    activities = db.Column(db.Text, nullable=False) # JSON or comma-separated list
    hotels_data = db.Column(db.Text, nullable=True) # JSON array of hotels
    restaurants_data = db.Column(db.Text, nullable=True) # JSON array of restaurants
    nearby_attractions = db.Column(db.Text, nullable=True) # JSON array of nearby attractions
    nearest_airport = db.Column(db.String(200), nullable=True)
    nearby_railway_stations = db.Column(db.Text, nullable=True) # JSON array of nearby stations
    best_season = db.Column(db.String(100), nullable=False)
    avg_rating = db.Column(db.Float, nullable=True, default=None)
    avg_cost = db.Column(db.Integer, nullable=False) # per day cost in USD
    image_url = db.Column(db.String(500), nullable=False)
    description = db.Column(db.Text, nullable=False)
    tags = db.Column(db.Text, nullable=True) # Search tags
    source_reference = db.Column(db.String(255), nullable=True)

    def to_dict(self, review_stats=None):
        if review_stats is not None:
            review_count, computed_rating = review_stats.get(self.id, (0, None))
        else:
            reviews = Review.query.filter_by(destination_id=self.id).all()
            review_count = len(reviews)
            computed_rating = round(sum(r.rating for r in reviews) / review_count, 1) if review_count > 0 else None

        stations = []
        if self.nearby_railway_stations:
            try:
                stations = json.loads(self.nearby_railway_stations)
            except Exception:
                stations = [s.strip() for s in self.nearby_railway_stations.split(',') if s.strip()]

        return {
            'id': self.id,
            'name': self.name,
            'country': self.country,
            'state': self.state,
            'district': self.district,
            'category': self.category or (self.travel_type.split(', ')[0] if self.travel_type else 'Destination'),
            'latitude': self.latitude,
            'longitude': self.longitude,
            'budget_category': self.budget_category,
            'climate': self.climate,
            'travel_type': self.travel_type.split(', ') if ',' in self.travel_type else [self.travel_type],
            'activities': json.loads(self.activities) if self.activities and self.activities.startswith('[') else self.activities.split(', '),
            'hotels': json.loads(self.hotels_data) if self.hotels_data else [],
            'restaurants': json.loads(self.restaurants_data) if self.restaurants_data else [],
            'nearby_attractions': json.loads(self.nearby_attractions) if self.nearby_attractions else [],
            'nearest_airport': self.nearest_airport,
            'nearby_railway_stations': stations,
            'best_season': self.best_season,
            'avg_rating': computed_rating,
            'review_count': review_count,
            'rating_source': 'user_reviews' if review_count > 0 else 'unavailable',
            'avg_cost': self.avg_cost,
            'base_currency': 'USD',
            'image_url': self.image_url,
            'description': self.description,
            'tags': self.tags.split(',') if self.tags else [],
            'source_reference': self.source_reference or 'TripDNA Curated Geographic Registry',
            'verification_status': 'curated_open_catalog',
        }

class Hotel(db.Model):
    __tablename__ = 'hotels'
    
    id = db.Column(db.Integer, primary_key=True)
    destination_id = db.Column(db.Integer, db.ForeignKey('destinations.id'), nullable=False)
    name = db.Column(db.String(150), nullable=False)
    price_per_night = db.Column(db.Float, nullable=False)
    rating = db.Column(db.Float, default=4.5)
    image_url = db.Column(db.String(500), nullable=False)
    facilities = db.Column(db.Text, default='WiFi, Pool, Breakfast, AC')
    luxury_flag = db.Column(db.Boolean, default=False)

    def to_dict(self):
        return {
            'id': self.id,
            'destination_id': self.destination_id,
            'name': self.name,
            'price_per_night': self.price_per_night,
            'rating': self.rating,
            'image_url': self.image_url,
            'facilities': self.facilities.split(','),
            'luxury_flag': self.luxury_flag
        }

class Restaurant(db.Model):
    __tablename__ = 'restaurants'
    
    id = db.Column(db.Integer, primary_key=True)
    destination_id = db.Column(db.Integer, db.ForeignKey('destinations.id'), nullable=False)
    name = db.Column(db.String(150), nullable=False)
    cuisine = db.Column(db.String(100), nullable=False)
    is_veg = db.Column(db.Boolean, default=True)
    rating = db.Column(db.Float, default=4.6)
    price_range = db.Column(db.String(20), default='$$')
    distance_km = db.Column(db.Float, default=1.2)
    image_url = db.Column(db.String(500), nullable=True)

    def to_dict(self):
        return {
            'id': self.id,
            'destination_id': self.destination_id,
            'name': self.name,
            'cuisine': self.cuisine,
            'is_veg': self.is_veg,
            'rating': self.rating,
            'price_range': self.price_range,
            'distance_km': self.distance_km,
            'image_url': self.image_url or 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=400&q=80'
        }

class Trip(db.Model):
    __tablename__ = 'trips'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    destination_name = db.Column(db.String(150), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    start_date = db.Column(db.String(50), nullable=False)
    end_date = db.Column(db.String(50), nullable=False)
    budget = db.Column(db.Float, nullable=False)
    num_people = db.Column(db.Integer, default=1)
    status = db.Column(db.String(50), default='Upcoming') # Upcoming, Completed, Wishlist
    day_itinerary = db.Column(db.Text, nullable=False) # JSON array of day plans
    created_at = db.Column(db.DateTime, default=get_utc_now)

    def to_dict(self):
        days=json.loads(self.day_itinerary) if self.day_itinerary else []
        meta=days[0] if isinstance(days,list) and days and isinstance(days[0],dict) else {}
        return {
            'id': self.id,
            'user_id': self.user_id,
            'destination_name': self.destination_name,
            'title': self.title,
            'start_date': self.start_date,
            'end_date': self.end_date,
            'budget': meta.get('budget_original',self.budget),
            'budget_currency':meta.get('budget_currency','USD'),
            'num_people': self.num_people,
            'status': self.status,
            'day_itinerary': days,
            'created_at': self.created_at.isoformat()
        }

class Wishlist(db.Model):
    __tablename__ = 'wishlist'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    destination_id = db.Column(db.Integer, db.ForeignKey('destinations.id'), nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=get_utc_now)

class Review(db.Model):
    __tablename__ = 'reviews'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    destination_id = db.Column(db.Integer, db.ForeignKey('destinations.id'), nullable=False, index=True)
    username = db.Column(db.String(80), nullable=False)
    rating = db.Column(db.Float, nullable=False)
    comment = db.Column(db.Text, nullable=False)
    photo_url = db.Column(db.String(500), nullable=True)
    created_at = db.Column(db.DateTime, default=get_utc_now)

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'destination_id': self.destination_id,
            'username': self.username,
            'rating': self.rating,
            'comment': self.comment,
            'photo_url': self.photo_url,
            'created_at': self.created_at.strftime('%Y-%m-%d')
        }

class Checklist(db.Model):
    __tablename__ = 'checklists'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    item_name = db.Column(db.String(150), nullable=False)
    category = db.Column(db.String(50), default='Essentials')
    completed = db.Column(db.Boolean, default=False)

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'item_name': self.item_name,
            'category': self.category,
            'completed': self.completed
        }

class Notification(db.Model):
    __tablename__ = 'notifications'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    title = db.Column(db.String(150), nullable=False)
    message = db.Column(db.Text, nullable=False)
    type = db.Column(db.String(50), default='info') # trip_reminder, weather_alert, booking, festival
    is_read = db.Column(db.Boolean, default=False)
    timestamp = db.Column(db.DateTime, default=get_utc_now)

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'title': self.title,
            'message': self.message,
            'type': self.type,
            'is_read': self.is_read,
            'timestamp': self.timestamp.strftime('%b %d, %H:%M')
        }


class PushToken(db.Model):
    __tablename__ = 'push_tokens'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False, index=True)
    token = db.Column(db.String(512), unique=True, nullable=False)
    platform = db.Column(db.String(40), default='web')
    user_agent = db.Column(db.String(255), nullable=True)
    is_active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=get_utc_now)
    updated_at = db.Column(db.DateTime, default=get_utc_now, onupdate=get_utc_now)

    def to_safe_dict(self):
        tok = self.token or ''
        preview = f'...{tok[-8:]}' if len(tok) > 8 else 'configured'
        return {
            'id': self.id,
            'platform': self.platform,
            'is_active': bool(self.is_active),
            'token_preview': preview,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }


class EmailOtpChallenge(db.Model):
    __tablename__ = 'email_otp_challenges'

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), nullable=False, index=True)
    purpose = db.Column(db.String(32), nullable=False, index=True)
    nonce = db.Column(db.String(64), nullable=False)
    code_hash = db.Column(db.String(128), nullable=False)
    payload_json = db.Column(db.Text, nullable=True)
    attempts = db.Column(db.Integer, default=0, nullable=False)
    max_attempts = db.Column(db.Integer, default=5, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    used_at = db.Column(db.DateTime, nullable=True)
    invalidated = db.Column(db.Boolean, default=False, nullable=False)
    request_ip = db.Column(db.String(64), nullable=True)
    created_at = db.Column(db.DateTime, default=get_utc_now, nullable=False)
