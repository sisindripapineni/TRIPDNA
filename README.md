# TripDNA — India-First AI Travel Discovery, Transport & Itinerary Platform

TripDNA is a full-stack React + Vite and Flask travel planning platform combining curated destination intelligence (553 verified destinations covering all 28 Indian states and 8 union territories plus international highlights), live transportation comparison, interactive day-by-day visual itineraries, and real-time environmental and media enrichment.

---

## Core Features

- **Universal Smart Search & 553-Destination Catalog:** Autocomplete supporting partial queries, alternative city names/spellings (`Bombay`/`Mumbai`, `Bengaluru`/`Bangalore`, `Alappuzha`/`Alleppey`, `Banaras`/`Varanasi`), district/category filters, nearby coordinates, and Google Places enrichment.
- **Flight Search & Fare Comparison (`/flights`):**
  - Searchable autocomplete over 4,058+ OurAirports airports.
  - Primary live flight search via **SerpApi Google Flights** (`best_flights` and `other_flights` in INR), on-demand `departure_token` round-trip selection, on-demand `booking_token` partner options, official airline fallback redirects, and free-tier quota caching.
  - Explicitly separated **Duffel Sandbox** demo mode (`TEST DEMO` labelled; never silently substituted for live flights).
- **Indian Railways Search (`/trains`):**
  - Multi-station metro cluster autocomplete (Delhi NCR, Mumbai, Chennai, Bengaluru, Kolkata, Hyderabad) with zero API consumption while typing.
  - **RailCore v1 API** integration for routes between stations (`/routes/trains`), schedules (`/trains/{num}/schedule`), on-demand fare estimates & route comparisons (`/fares/estimate`, `/fares/search`), and live running status (`/trains/{num}/live`), alongside official IRCTC/NTES/IndianRail enquiry redirects.
- **Real Accommodation Search (`/stays` & `/studio`):**
  - **SerpApi Google Hotels** integration with check-in/check-out validation, INR nightly/total pricing, guest ratings, amenities, property types, client-side filtering, and opt-in budget linking into the AI journey planner.
- **Gemini AI Travel Studio & Concierge (`/studio`, Widget):**
  - Validated structured JSON itinerary cards (budget breakdown charts, day-by-day timelines, Unsplash photography, Save Trip, Map links, Edit Itinerary) with safe GFM Markdown fallback (`react-markdown` + `remark-gfm`, no raw HTML execution).
  - Separates retrieved live quotes and OpenWeather / Google Maps data from AI-generated estimates.
- **Coordinate-First Live Weather:**
  - OpenWeather integration resolving destination coordinates from catalog, Google Places, or OpenWeather Geocoding (`/geo/1.0/direct`) with per-location caching and classified error states (`not_configured`, `invalid_location`, `quota_exceeded`, `network_error`).
- **Database & Auth:**
  - Flask JWT authentication with Werkzeug password hashing (`scrypt`/`pbkdf2`).
  - **Supabase PostgreSQL** Session Pooler backend (`sslmode=require`, `psycopg`/`psycopg2`) with SQLite fallback when `DATABASE_URL` is unset, plus transactional SQLite-to-PostgreSQL migration (`backend/migrate_sqlite_to_postgres.py`).
- **Firebase Client & Admin Integration (Spark Plan):**
  - Consent-gated **Firebase Analytics** (non-PII telemetry only after explicit consent) and **Firebase Performance Monitoring**.
  - **Firebase Cloud Messaging (FCM HTTP v1)** via `firebase-admin` + VAPID web push permission controls, unsubscribe, automatic expired-token deactivation in Supabase, and GitHub Pages–compatible service worker (`frontend/public/firebase-messaging-sw.js`).

---

## Architecture Overview

```
TripDNA/
├── backend/
│   ├── app.py                      # Flask entry point & blueprint registration (port 5001)
│   ├── config.py                   # Env config, PostgreSQL URI/SSL & Supabase pooling
│   ├── models.py                   # SQLAlchemy models (users, destinations, trips, push_tokens, ...)
│   ├── migrate_sqlite_to_postgres.py
│   ├── database/                   # Destination registries & seeding logic
│   ├── routes/                     # REST endpoints (/api/*)
│   ├── services/                   # SerpApi, RailCore, OpenWeather, Push HTTP v1, Travel Providers
│   └── tests/                      # Isolated pytest suites (in-memory SQLite)
├── frontend/
│   ├── vite.config.js              # Vite config (port 3001, /api -> 127.0.0.1:5001, ./ base for GH Pages)
│   ├── public/firebase-messaging-sw.js
│   └── src/
│       ├── components/             # Reusable UI cards, autocompletes, Markdown/Plan renderers, FCM UI
│       ├── pages/                  # Explorer, Flights, Trains, Stays, Studio, Dashboard, Admin, etc.
│       ├── services/               # Axios API client & consent-gated Firebase SDK module
│       └── tests/runTests.mjs      # Vite SSR unit & integration test runner
├── .env.example                    # Sanitized backend environment template (no secrets)
└── frontend/.env.example           # Sanitized frontend Firebase template (no secrets)
```

---

## Local Setup & Running

### 1. Environment Configuration
1. Copy `.env.example` to `.env` in the project root and populate your server-side API keys and `DATABASE_URL` (Supabase Session Pooler URL) privately.
2. Store any Firebase Admin SDK service account JSON **outside** the repository directory and point `GOOGLE_APPLICATION_CREDENTIALS` to it.
3. Copy `frontend/.env.example` to `frontend/.env` and set public `VITE_FIREBASE_*` and `VITE_FIREBASE_VAPID_KEY` values.

### 2. Backend Setup (`127.0.0.1:5001`)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -c "from app import app; app.run(host='127.0.0.1', port=5001)"
```

### 3. Frontend Setup (`127.0.0.1:3001`)
```powershell
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 3001 --strictPort
```

Open `http://127.0.0.1:3001` in your browser. Vite proxies `/api/*` requests directly to `http://127.0.0.1:5001`.

---

## Testing & Build Verification

### Backend Tests (Isolated In-Memory Database)
```powershell
cd backend
.\.venv\Scripts\python.exe test_provider_offline.py
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend Unit Tests & Production Build
```powershell
cd frontend
npm test
npm run build
```

---

## GitHub Pages Deployment Notes

- [frontend/vite.config.js](frontend/vite.config.js) defaults `base` to `./` on production builds (or accepts `VITE_BASE_PATH=/TRIPDNA/`), keeping all asset references repository-relative.
- Configure `VITE_API_BASE_URL` to your HTTPS Flask backend URL and include your GitHub Pages origin in `CORS_ORIGINS` before building `dist/`.
- [frontend/public/firebase-messaging-sw.js](frontend/public/firebase-messaging-sw.js) uses `import.meta.env.BASE_URL` and `self.registration.scope` so push registration works cleanly under repository subpaths.

---

## Security Practices

- Private API keys, `.env` files, Firebase Admin JSON files, SQLite `.db` files, backups (`backend/database/backups/`), `node_modules/`, and `.venv/` are excluded via `.gitignore`.
- Never commit credentials, service-account keys, or connection strings to version control.
