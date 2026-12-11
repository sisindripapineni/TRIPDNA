import sys
import os
import pytest

# Add backend root and tests directory to sys.path
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

os.environ['DATABASE_URL']='sqlite:///:memory:'
os.environ['TRIPDNA_DEMO_ACCOUNTS']='0'
for name in ('GEMINI_API_KEY','GOOGLE_MAPS_API_KEY','OPENWEATHER_API_KEY','UNSPLASH_ACCESS_KEY','DUFFEL_ACCESS_TOKEN','SERPAPI_API_KEY','RAIL_API_KEY','RAIL_API_BASE_URL','ADMIN_EMAIL','ADMIN_PASSWORD'):
    os.environ[name]=''
from app import app as flask_app
from models import db
from database.seed_data import seed_database

@pytest.fixture
def app():
    flask_app.config.update({
        'TESTING': True,
        'SQLALCHEMY_DATABASE_URI': 'sqlite:///:memory:',
        'JWT_SECRET_KEY': 'test-secret-key-12345'
    })

    with flask_app.app_context():
        db.create_all()
        seed_database()
        yield flask_app
        db.session.remove()
        db.drop_all()

@pytest.fixture
def client(app):
    return app.test_client()
