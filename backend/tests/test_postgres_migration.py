import json
import os
import sqlite3
from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash


def test_postgres_url_normalization_and_ssl_options():
    from config import normalize_database_url, build_engine_options

    assert normalize_database_url('') .startswith('sqlite:///')

    legacy = 'postgres://postgres.abc:secret123@aws-0-ap-south-1.pooler.supabase.com:5432/postgres'
    norm = normalize_database_url(legacy)
    assert norm.startswith('postgresql://')
    assert 'sslmode=require' in norm

    with_params = 'postgresql://user:pw@host:5432/postgres?application_name=tripdna'
    norm2 = normalize_database_url(with_params)
    assert norm2.endswith('&sslmode=require')

    opts = build_engine_options(norm)
    assert opts['pool_pre_ping'] is True
    assert opts['pool_recycle'] == 300
    assert opts['connect_args']['sslmode'] == 'require'
    assert build_engine_options('sqlite:///:memory:') == {}


def test_isolated_test_database_and_password_scrubbing(app):
    # Guarantee pytest never touches live SQLite file or live PostgreSQL
    assert app.config['SQLALCHEMY_DATABASE_URI'] == 'sqlite:///:memory:'

    from migrate_sqlite_to_postgres import mask_db_url

    masked = mask_db_url('postgresql://postgres.ref:SuperSecretPw99@aws-0-ap-south-1.pooler.supabase.com:5432/postgres')
    assert 'SuperSecretPw99' not in masked
    assert '[REDACTED]' in masked


def test_migration_script_preserves_users_hashes_trips_and_is_idempotent(tmp_path):
    from migrate_sqlite_to_postgres import migrate_database
    from models import db, User, Destination, Trip, Notification
    from sqlalchemy import create_engine, text

    src_db = str(tmp_path / 'src_test.db')
    dst_db = str(tmp_path / 'dst_test.db')

    # Populate isolated source DB using exact SQLAlchemy models
    src_engine = create_engine(f'sqlite:///{src_db}')
    db.metadata.create_all(bind=src_engine)
    pw_hash = generate_password_hash('PreserveMyHash123!')

    with src_engine.begin() as conn:
        conn.execute(User.__table__.insert(), [{
            'id': 7,
            'username': 'migrated_traveler',
            'email': 'migrated@example.com',
            'password_hash': pw_hash,
            'role': 'user',
            'country': 'India',
            'budget_pref': 'Luxury',
            'travel_style': 'Couple',
            'climate_pref': 'Temperate',
            'travel_history': json.dumps(['Munnar']),
            'created_at': datetime(2026, 12, 10, 12, 0, 0),
        }])
        conn.execute(Destination.__table__.insert(), [{
            'id': 11,
            'name': 'Munnar',
            'country': 'India',
            'state': 'Kerala',
            'district': 'Idukki',
            'category': 'Hill Station',
            'latitude': 10.0889,
            'longitude': 77.0595,
            'budget_category': 'Mid-Range',
            'climate': 'Temperate',
            'travel_type': 'Hill Station, Nature',
            'activities': json.dumps(['Tea Estate Walk']),
            'best_season': 'September - March',
            'avg_cost': 48,
            'image_url': 'https://example.com/munnar.jpg',
            'description': 'Tea gardens in Kerala.',
        }])
        conn.execute(Trip.__table__.insert(), [{
            'id': 3,
            'user_id': 7,
            'destination_name': 'Munnar',
            'title': 'Kerala Escape',
            'start_date': '2026-12-20',
            'end_date': '2026-12-23',
            'budget': 25000.0,
            'num_people': 2,
            'status': 'Upcoming',
            'day_itinerary': json.dumps([{'day': 1, 'title': 'Arrival'}]),
            'created_at': datetime(2026, 12, 10, 12, 5, 0),
        }])
        conn.execute(Notification.__table__.insert(), [{
            'id': 2,
            'user_id': 7,
            'title': 'Trip Ready',
            'message': 'Enjoy Munnar!',
            'type': 'trip_reminder',
            'is_read': False,
            'timestamp': datetime(2026, 12, 10, 12, 6, 0),
        }])
    src_engine.dispose()

    # 1. Dry-run leaves target empty without modifying data
    dry = migrate_database(src_db, f'sqlite:///{dst_db}', dry_run=True)
    assert dry['dry_run'] is True
    assert dry['tables']['users']['source_rows'] == 1
    assert dry['tables']['users']['inserted_rows'] == 0

    # 2. Live run copies all tables cleanly
    rep = migrate_database(src_db, f'sqlite:///{dst_db}', dry_run=False)
    assert rep['tables']['users']['inserted_rows'] == 1
    assert rep['tables']['destinations']['inserted_rows'] == 1
    assert rep['tables']['trips']['inserted_rows'] == 1
    assert rep['tables']['notifications']['inserted_rows'] == 1

    dst_conn = sqlite3.connect(dst_db)
    row_user = dst_conn.execute('SELECT id, email, password_hash, budget_pref FROM users WHERE id=7').fetchone()
    assert row_user is not None
    assert row_user[1] == 'migrated@example.com'
    assert check_password_hash(row_user[2], 'PreserveMyHash123!')
    assert row_user[3] == 'Luxury'
    row_trip = dst_conn.execute('SELECT title, budget FROM trips WHERE id=3').fetchone()
    assert row_trip == ('Kerala Escape', 25000.0)
    dst_conn.close()

    # 3. Idempotent re-run skips existing IDs cleanly without error
    rep2 = migrate_database(src_db, f'sqlite:///{dst_db}', dry_run=False)
    assert rep2['tables']['users']['inserted_rows'] == 0
    assert rep2['tables']['users']['target_rows'] == 1


def test_gitignore_excludes_backups_dbs_and_env():
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    with open(os.path.join(repo_root, '.gitignore'), 'r', encoding='utf-8') as f:
        gi = f.read()
    for pattern in ('*.db', '*.sqlite', 'backend/database/backups/', '.env', '.env.*'):
        assert pattern in gi
