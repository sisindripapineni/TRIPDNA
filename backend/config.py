import os
import secrets
from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(BASE_DIR, '..', '.env'))
load_dotenv(os.path.join(BASE_DIR, '.env'))

DEFAULT_SQLITE_URI = f"sqlite:///{os.path.join(BASE_DIR, 'database', 'tripdna.db')}"


def normalize_database_url(raw_url):
    """Normalize SQLAlchemy URI (convert legacy postgres:// and ensure Supabase SSL for PostgreSQL)."""
    url = (raw_url or '').strip()
    if not url:
        return DEFAULT_SQLITE_URI
    if url.startswith('postgres://'):
        url = 'postgresql://' + url[len('postgres://'):]
    if url.startswith('postgresql://') and 'sslmode=' not in url.lower():
        ssl_mode = (os.getenv('PGSSLMODE', 'require') or 'require').strip()
        sep = '&' if '?' in url else '?'
        url = f"{url}{sep}sslmode={ssl_mode}"
    return url


def build_engine_options(db_uri):
    """Configure SSL and Supabase Session Pooler resilience options for PostgreSQL."""
    if not (db_uri or '').startswith('postgresql'):
        if (db_uri or '').startswith('sqlite:///') and ':memory:' not in db_uri:
            return {'pool_size': 20, 'max_overflow': 30, 'pool_timeout': 15}
        return {}
    ssl_mode = (os.getenv('PGSSLMODE', 'require') or 'require').strip()
    return {
        'pool_pre_ping': True,
        'pool_recycle': 300,
        'pool_timeout': 15,
        'pool_size': int(os.getenv('DB_POOL_SIZE', '3')),
        'max_overflow': int(os.getenv('DB_MAX_OVERFLOW', '2')),
        'connect_args': {'sslmode': ssl_mode},
    }


_DB_URI = normalize_database_url(os.getenv('DATABASE_URL'))


class Config:
    SECRET_KEY = os.getenv('SECRET_KEY') or secrets.token_hex(32)
    SQLALCHEMY_DATABASE_URI = _DB_URI
    SQLALCHEMY_ENGINE_OPTIONS = build_engine_options(_DB_URI)
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY') or SECRET_KEY
    GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
    _RAW_CORS_ORIGINS = [
        origin.strip().rstrip('/')
        for origin in os.getenv(
            'CORS_ORIGINS',
            'http://localhost:3001,http://127.0.0.1:3001,http://localhost:3000,http://127.0.0.1:3000,https://sisindripapineni.github.io',
        ).split(',')
        if origin.strip()
    ]
    _CAPACITOR_ORIGINS = ('https://localhost', 'http://localhost', 'capacitor://localhost')
    CORS_ORIGINS = _RAW_CORS_ORIGINS if '*' in _RAW_CORS_ORIGINS else list(
        dict.fromkeys([*_RAW_CORS_ORIGINS, *_CAPACITOR_ORIGINS])
    )
