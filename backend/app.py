import os
from flask import Flask, jsonify, g, request
from sqlalchemy import text
from time import monotonic
from collections import Counter
from threading import Lock
from flask_cors import CORS
from config import Config
from models import db
from database.seed_data import seed_database

# Import Blueprints
from routes.auth_routes import auth_bp
from routes.destination_routes import dest_bp
from routes.recommend_routes import recommend_bp
from routes.trip_routes import trip_bp
from routes.budget_routes import budget_bp
from routes.wishlist_routes import wishlist_bp
from routes.review_routes import review_bp
from routes.admin_routes import admin_bp
from routes.chatbot_routes import chatbot_bp
from routes.weather_routes import weather_bp
from routes.currency_routes import currency_bp
from routes.live_routes import live_bp
from routes.account_routes import account_bp

app = Flask(__name__)
app.config.from_object(Config)
app.json.sort_keys = False

# Enable CORS for API routes
CORS(app, resources={r"/api/*": {"origins": Config.CORS_ORIGINS}})

# Initialize Database & Migrations
db.init_app(app)

try:
    from flask_migrate import Migrate
    migrate = Migrate(app, db)
except ImportError:
    migrate = None

# Register Blueprints
app.register_blueprint(auth_bp, url_prefix='/api')
app.register_blueprint(dest_bp, url_prefix='/api')
app.register_blueprint(recommend_bp, url_prefix='/api')
app.register_blueprint(trip_bp, url_prefix='/api')
app.register_blueprint(budget_bp, url_prefix='/api')
app.register_blueprint(wishlist_bp, url_prefix='/api')
app.register_blueprint(review_bp, url_prefix='/api')
app.register_blueprint(admin_bp, url_prefix='/api')
app.register_blueprint(chatbot_bp, url_prefix='/api')
app.register_blueprint(weather_bp, url_prefix='/api')
app.register_blueprint(currency_bp, url_prefix='/api')
app.register_blueprint(live_bp, url_prefix='/api')
app.register_blueprint(account_bp, url_prefix='/api')

app.extensions['trip_metrics']={'started':monotonic(),'requests':0,'errors':0,'ms':0.0,'endpoints':Counter(),'lock':Lock()}

@app.before_request
def request_start():
    g.request_started=monotonic()

@app.after_request
def request_end(response):
    response.headers.setdefault('X-Content-Type-Options', 'nosniff')
    response.headers.setdefault('X-Frame-Options', 'DENY')
    response.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')
    response.headers.setdefault('Permissions-Policy', 'geolocation=(self)')
    if request.path.startswith('/api/') and hasattr(g,'request_started'):
        m=app.extensions['trip_metrics']
        with m['lock']:
            m['requests']+=1
            m['errors']+=int(response.status_code>=400)
            m['ms']+=(monotonic()-g.request_started)*1000
            m['endpoints'][request.endpoint or 'unknown']+=1
    return response

@app.route('/')
def root():
    return jsonify({
        'app': 'TripDNA AI Travel Platform API',
        'status': 'online',
        'version': '1.1.0',
        'documentation': '/api/destinations'
    }), 200

@app.route('/api/health')
def health():
    try:
        db.session.execute(text('SELECT 1'))
        return jsonify(status='healthy', database='connected'),200
    except Exception:
        db.session.rollback()
        return jsonify(status='unavailable',database='disconnected'),503

@app.errorhandler(404)
def not_found_error(error):
    return jsonify({'error': 'Resource not found', 'status_code': 404}), 404

@app.errorhandler(500)
def internal_error(error):
    db.session.rollback()
    return jsonify({'error': 'Internal server error', 'status_code': 500}), 500

@app.errorhandler(400)
def bad_request_error(error):
    return jsonify({'error': 'Bad request', 'status_code': 400}), 400

# Seed Database automatically when started
with app.app_context():
    os.makedirs(os.path.join(os.path.dirname(__file__), 'database'), exist_ok=True)
    seed_database()

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    host = os.environ.get('FLASK_RUN_HOST', '127.0.0.1')
    app.run(host=host, port=port, debug=False)
