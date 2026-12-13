"""Safe, transactional, idempotent SQLite -> Supabase PostgreSQL migration utility.

Usage examples (run from backend/ directory):
  1) Dry-run verification without committing writes:
     python migrate_sqlite_to_postgres.py --dry-run --target "$env:TARGET_DATABASE_URL"

  2) Live migration (preserves all users, password hashes, trips, wishlist, notifications, destinations):
     python migrate_sqlite_to_postgres.py --target "$env:TARGET_DATABASE_URL"
"""
import argparse
from datetime import datetime, timezone
import os
import re
import sqlite3
import sys

from sqlalchemy import create_engine, func, inspect, select, text

# Ensure backend root is importable
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from config import normalize_database_url, build_engine_options  # noqa: E402
from models import (  # noqa: E402
    db,
    User,
    Destination,
    Hotel,
    Restaurant,
    Trip,
    Wishlist,
    Review,
    Checklist,
    Notification,
    PushToken,
)

# Foreign-key safe insertion order (parents before children)
MODEL_ORDER = [
    User,
    Destination,
    Hotel,
    Restaurant,
    Trip,
    Wishlist,
    Review,
    Checklist,
    Notification,
    PushToken,
]


def mask_db_url(url):
    return re.sub(r'://([^:@\s]+):([^@\s]+)@', r'://\1:[REDACTED]@', str(url or ''))


def _coerce_value(val, col_type_str):
    if val is None:
        return None
    t_upper = str(col_type_str).upper()
    if 'BOOL' in t_upper:
        return bool(int(val)) if isinstance(val, (int, str)) and str(val).isdigit() else bool(val)
    if 'DATETIME' in t_upper or 'TIMESTAMP' in t_upper:
        if isinstance(val, datetime):
            return val.replace(tzinfo=None)
        if isinstance(val, str):
            raw = val.strip().replace('Z', '+00:00')
            try:
                dt = datetime.fromisoformat(raw)
                return dt.replace(tzinfo=None)
            except ValueError:
                for fmt in ('%Y-%m-%d %H:%M:%S.%f', '%Y-%m-%d %H:%M:%S', '%Y-%m-%d'):
                    try:
                        return datetime.strptime(raw, fmt)
                    except ValueError:
                        continue
        return val
    return val


def read_sqlite_snapshot(sqlite_path):
    """Read all rows from SQLite in read-only mode without mutating source data."""
    if not os.path.exists(sqlite_path):
        raise FileNotFoundError(f'Source SQLite database not found: {sqlite_path}')
    conn = sqlite3.connect(f'file:{sqlite_path}?mode=ro', uri=True)
    conn.row_factory = sqlite3.Row
    try:
        integrity = conn.execute('PRAGMA integrity_check').fetchone()[0]
        if integrity != 'ok':
            raise RuntimeError(f'Source SQLite integrity check failed: {integrity}')
        existing_tables = {
            r[0]
            for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        snapshot = {}
        for model in MODEL_ORDER:
            table_name = model.__tablename__
            if table_name not in existing_tables:
                snapshot[table_name] = []
                continue
            rows = [dict(r) for r in conn.execute(f'SELECT * FROM "{table_name}"').fetchall()]
            snapshot[table_name] = rows
        return snapshot
    finally:
        conn.close()


def migrate_database(sqlite_path, target_url, dry_run=False, skip_existing=True):
    """Migrate schema & rows cleanly into target PostgreSQL (or compatible SQLAlchemy DB)."""
    norm_url = normalize_database_url(target_url)
    if not norm_url or norm_url.endswith('tripdna.db') and os.path.abspath(sqlite_path) == os.path.abspath(
        norm_url.replace('sqlite:///', '')
    ):
        raise ValueError('Target DATABASE_URL must be different from the source SQLite file.')

    snapshot = read_sqlite_snapshot(sqlite_path)
    engine_opts = build_engine_options(norm_url)
    engine = create_engine(norm_url, **engine_opts)
    is_postgres = norm_url.startswith('postgresql')

    # Verify connectivity cleanly before schema/data steps
    with engine.connect() as conn:
        conn.execute(text('SELECT 1'))

    # Create tables defined in SQLAlchemy metadata (idempotent IF NOT EXISTS)
    if not dry_run:
        db.metadata.create_all(bind=engine)

    report = {
        'source_sqlite': sqlite_path,
        'target_uri_masked': mask_db_url(norm_url),
        'dialect': engine.dialect.name,
        'dry_run': dry_run,
        'tables': {},
    }

    if dry_run:
        inspector = inspect(engine)
        target_tables = set(inspector.get_table_names())
        for model in MODEL_ORDER:
            tname = model.__tablename__
            report['tables'][tname] = {
                'source_rows': len(snapshot[tname]),
                'target_table_exists': tname in target_tables,
                'inserted_rows': 0,
                'status': 'dry_run_ready',
            }
        engine.dispose()
        return report

    with engine.begin() as conn:
        for model in MODEL_ORDER:
            table = model.__table__
            tname = model.__tablename__
            src_rows = snapshot[tname]
            model_cols = {c.name: c.type for c in table.columns}

            existing_ids = set()
            if skip_existing:
                existing_ids = {
                    row[0]
                    for row in conn.execute(select(table.c.id)).fetchall()
                }

            rows_to_insert = []
            for raw_row in src_rows:
                if skip_existing and raw_row.get('id') in existing_ids:
                    continue
                cleaned = {}
                for col_name, col_type in model_cols.items():
                    if col_name in raw_row:
                        cleaned[col_name] = _coerce_value(raw_row[col_name], col_type)
                rows_to_insert.append(cleaned)

            if rows_to_insert:
                conn.execute(table.insert(), rows_to_insert)

            # Verify target row count matches at least source row count
            target_count = conn.execute(select(func.count()).select_from(table)).scalar()
            if target_count < len(src_rows):
                raise RuntimeError(
                    f'Row count mismatch on "{tname}": expected >= {len(src_rows)}, got {target_count}'
                )

            # Sync PostgreSQL SERIAL sequence so subsequent inserts never collide on `id`
            if is_postgres:
                max_id = conn.execute(select(func.max(table.c.id))).scalar()
                if max_id is not None:
                    conn.execute(
                        text("SELECT setval(pg_get_serial_sequence(:tbl, 'id'), :max_id, true)"),
                        {'tbl': tname, 'max_id': int(max_id)},
                    )

            report['tables'][tname] = {
                'source_rows': len(src_rows),
                'inserted_rows': len(rows_to_insert),
                'target_rows': int(target_count),
                'status': 'verified',
            }

    engine.dispose()
    return report


def main():
    parser = argparse.ArgumentParser(description='Migrate TripDNA SQLite data to Supabase PostgreSQL.')
    parser.add_argument(
        '--source',
        default=os.path.join(BASE_DIR, 'database', 'tripdna.db'),
        help='Path to source SQLite database file.',
    )
    parser.add_argument(
        '--target',
        default=os.getenv('TARGET_DATABASE_URL') or os.getenv('DATABASE_URL', ''),
        help='Target PostgreSQL connection string (defaults to TARGET_DATABASE_URL or DATABASE_URL).',
    )
    parser.add_argument(
        '--dry-run',
        action='store_true',
        help='Validate source integrity, SSL connection, and row counts without modifying target.',
    )
    parser.add_argument(
        '--fail-on-existing',
        action='store_true',
        help='Abort instead of skipping rows whose ID already exists in target.',
    )
    args = parser.parse_args()

    if not args.target:
        print('ERROR: Provide --target or set TARGET_DATABASE_URL environment variable.', file=sys.stderr)
        sys.exit(2)

    try:
        report = migrate_database(
            sqlite_path=os.path.abspath(args.source),
            target_url=args.target,
            dry_run=args.dry_run,
            skip_existing=not args.fail_on_existing,
        )
    except Exception as exc:
        print(f'MIGRATION FAILED: {exc}', file=sys.stderr)
        sys.exit(1)

    print(f"Source SQLite : {report['source_sqlite']}")
    print(f"Target DB     : {report['target_uri_masked']} (dialect={report['dialect']})")
    print(f"Mode          : {'DRY-RUN' if report['dry_run'] else 'COMMITTED'}")
    for tname, stats in report['tables'].items():
        print(f"  - {tname:15s} | src={stats['source_rows']} | inserted={stats['inserted_rows']} | status={stats['status']}")


if __name__ == '__main__':
    main()
