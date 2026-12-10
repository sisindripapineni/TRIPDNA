# TripDNA SQLite to Supabase PostgreSQL Migration Guide

## Pre-Migration Checklist (Completed)
1. **Verified SQLite backup:** `backend/database/backups/tripdna_backup_20261211_002340.db` (created via SQLite online backup API, `PRAGMA integrity_check = ok`).
2. **PostgreSQL driver & SSL:** `psycopg2-binary>=2.9.0` installed in `backend/.venv`; `backend/config.py` normalizes `postgres://` to `postgresql://`, enforces `sslmode=require`, and sets `pool_pre_ping=True` / `pool_recycle=300` for Supabase Session Pooler.
3. **Model & seed compatibility:** `_ensure_destination_columns()` in `backend/database/seed_data.py` uses SQLAlchemy `inspect(db.engine)` instead of SQLite-only `PRAGMA`.
4. **Secret protection:** `.env`, `.env.*`, `*.db`, `*.sqlite*`, and `backend/database/backups/` are excluded in `.gitignore`.

---

## Step-by-Step Migration (When Ready)

Run from `backend/` using the virtual environment without touching `.env` first:

1. **Set the Supabase Session Pooler URI temporarily in your shell** (never commit credentials):
   ```powershell
   $env:TARGET_DATABASE_URL = "postgresql://postgres.<project-ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require"
   ```

2. **Dry-run verification** (checks SQLite integrity, SSL connectivity, and row counts without writing):
   ```powershell
   .\.venv\Scripts\python.exe migrate_sqlite_to_postgres.py --dry-run
   ```

3. **Execute the transactional migration**:
   ```powershell
   .\.venv\Scripts\python.exe migrate_sqlite_to_postgres.py
   ```
   - Migrates all tables in foreign-key order (`users` -> `destinations` -> `hotels` -> `restaurants` -> `trips` -> `wishlist` -> `reviews` -> `checklists` -> `notifications`).
   - Preserves primary key IDs, Werkzeug password hashes (`scrypt`/`pbkdf2`), user preferences, saved trips, and timestamps.
   - Resets PostgreSQL `SERIAL` sequences (`setval`) so subsequent inserts never collide.
   - Rolls back cleanly if any table fails verification.

4. **Switch `DATABASE_URL` in root `.env`** once verified, restart the Flask server on port `5001`, and test `/api/health` + login with an existing user account.

---

## Rollback Instructions (If Migration Fails or Post-Cutover Issues Occur)

Because the original SQLite file (`backend/database/tripdna.db`) and timestamped backup remain intact and unmodified:

1. **Revert `.env`:** Remove or comment out `DATABASE_URL` in the root `.env` file (Flask automatically falls back to `backend/database/tripdna.db`).
2. **Restart Flask on port `5001`** and confirm `GET http://127.0.0.1:5001/api/health` returns `{"database":"connected","status":"healthy"}`.
3. **Restore SQLite from backup (if local SQLite was altered later):**
   ```powershell
   Copy-Item backend\database\backups\tripdna_backup_20261211_002340.db backend\database\tripdna.db -Force
   ```
4. **Reset Supabase target tables (if retrying a partial/aborted external test):**
   Drop or truncate the tables in Supabase SQL Editor (`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`) and re-run `migrate_sqlite_to_postgres.py` cleanly.
