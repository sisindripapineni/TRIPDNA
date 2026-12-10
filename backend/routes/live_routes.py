from flask import Blueprint, request, jsonify
from routes.auth_routes import get_current_user_from_token
from services import travel_providers as p
from collections import defaultdict, deque
from threading import Lock
import time, os

live_bp=Blueprint('live',__name__)
_windows=defaultdict(deque); _lock=Lock()

def invoke(fn, auth=False):
    user=get_current_user_from_token() if auth else None
    if auth and not user: return jsonify(error='Sign in to use this service.'),401
    # Basic process-local quota protection; configure gateway limits for public deployment.
    who=str(user.id) if user else request.remote_addr or 'unknown'
    bucket=(request.endpoint,who); now=time.monotonic()
    with _lock:
        q=_windows[bucket]
        while q and q[0]<now-60: q.popleft()
        if len(q)>=10: return jsonify(error='Please try again in a minute.'),429
        q.append(now)
    try: return jsonify(fn())
    except p.ProviderError as e: return jsonify(error=e.message,source=e.provider,status='unavailable'),e.status
    except (ValueError,TypeError,KeyError): return jsonify(error='Check the supplied fields.',status='unavailable'),400

def text(value,maxlen=160):
    if not isinstance(value,str) or not value.strip() or len(value)>maxlen: raise ValueError()
    return value.strip()

@live_bp.get('/live/places')
def search_places():
    def run():
        lat=request.args.get('lat',type=float); lon=request.args.get('lon',type=float)
        if (lat is None)!=(lon is None) or lat is not None and not (-90<=lat<=90 and -180<=lon<=180): raise ValueError()
        return p.places(text(request.args.get('q','')),request.args.get('category','attraction'),lat,lon)
    return invoke(run)

@live_bp.get('/live/photo')
def search_photo(): return invoke(lambda:p.photo(text(request.args.get('q',''))))

@live_bp.post('/live/route')
def get_route():
    d=request.get_json(silent=True) or {}
    return invoke(lambda:p.route(text(d.get('origin')),text(d.get('destination'))),auth=True)

@live_bp.get('/live/airports/search')
def search_airports_api():
    from services.airports_data import search_airports
    q = request.args.get('q', '')
    lat = request.args.get('lat', type=float)
    lon = request.args.get('lon', type=float)
    if (lat is None) != (lon is None) or (lat is not None and not (-90 <= lat <= 90 and -180 <= lon <= 180)):
        return jsonify(error='Invalid coordinates.'), 400
    limit = min(25, max(1, request.args.get('limit', 12, type=int)))
    return jsonify(search_airports(q, lat=lat, lon=lon, limit=limit)), 200

@live_bp.post('/live/flights')
def flight_search():
    from services.serpapi_service import search_google_flights

    user = get_current_user_from_token()
    if not user:
        return jsonify(error='Sign in to use this service.'), 401
    who = str(user.id)
    bucket = (request.endpoint, who)
    now = time.monotonic()
    with _lock:
        q = _windows[bucket]
        while q and q[0] < now - 60:
            q.popleft()
        if len(q) >= 15:
            return jsonify(error='Please try again in a minute.'), 429
        q.append(now)

    d = request.get_json(silent=True) or {}
    requested_provider = str(d.get('provider') or '').strip().lower()
    serp_configured = bool(os.getenv('SERPAPI_API_KEY', '').strip()) and not os.getenv('SERPAPI_API_KEY', '').strip().startswith(('your_', 'your-'))

    # Never silently substitute Duffel test offers for SerpApi live results.
    use_duffel_demo = requested_provider == 'duffel' or (
        requested_provider == '' and not serp_configured and bool(os.getenv('DUFFEL_ACCESS_TOKEN', '').strip())
    )
    if use_duffel_demo:
        try:
            res = p.flights(
                text(d.get('origin'), 3).upper(),
                text(d.get('destination'), 3).upper(),
                text(d.get('departure'), 10),
                d.get('return_date') or None,
                int(d.get('adults', 1)),
                int(d.get('children', 0)),
                str(d.get('cabin_class', 'economy')),
            )
            res['provider'] = 'duffel'
            return jsonify(res), 200
        except p.ProviderError as e:
            return jsonify(error=e.message, source=e.provider, status='unavailable'), e.status
        except (ValueError, TypeError, KeyError):
            return jsonify(error='Check the supplied fields.', status='unavailable'), 400

    payload, status_code = search_google_flights(
        d.get('origin'),
        d.get('destination'),
        d.get('departure'),
        return_date=d.get('return_date') or None,
        adults=d.get('adults', 1),
        children=d.get('children', 0),
        cabin_class=d.get('cabin_class', 'economy'),
        departure_token=d.get('departure_token') or None,
    )
    return jsonify(payload), status_code


@live_bp.post('/live/flights/booking-options')
def flight_booking_options():
    from services.serpapi_service import get_booking_options

    user = get_current_user_from_token()
    if not user:
        return jsonify(error='Sign in to retrieve live booking options.'), 401
    d = request.get_json(silent=True) or {}
    payload, status_code = get_booking_options(d.get('booking_token'))
    return jsonify(payload), status_code


@live_bp.route('/live/hotels', methods=['GET', 'POST'])
def search_hotels_api():
    from services.serpapi_service import search_google_hotels

    d = request.get_json(silent=True) if request.method == 'POST' else request.args
    d = d or {}
    payload, status_code = search_google_hotels(
        d.get('q') or d.get('query') or d.get('destination') or '',
        d.get('check_in_date') or d.get('check_in') or '',
        d.get('check_out_date') or d.get('check_out') or '',
        adults=d.get('adults', 2),
        children=d.get('children', 0),
        min_price=d.get('min_price'),
        max_price=d.get('max_price'),
        sort_by=d.get('sort_by'),
    )
    return jsonify(payload), status_code


@live_bp.get('/live/serpapi/usage')
def serpapi_usage():
    from services.serpapi_service import get_serpapi_usage
    return jsonify(get_serpapi_usage()), 200

@live_bp.get('/live/rail/stations')
def search_rail_stations():
    from services.rail_service import search_stations
    q = request.args.get('q', '')
    lat = request.args.get('lat', type=float)
    lon = request.args.get('lon', type=float)
    if (lat is None) != (lon is None) or (lat is not None and not (-90 <= lat <= 90 and -180 <= lon <= 180)):
        return jsonify(error='Invalid coordinates.'), 400
    limit = min(30, max(1, request.args.get('limit', 14, type=int)))
    return jsonify(search_stations(q, lat=lat, lon=lon, limit=limit)), 200

@live_bp.route('/live/rail/trains', methods=['GET', 'POST'])
def rail_trains_search():
    from services.rail_service import search_trains
    d = request.get_json(silent=True) or {}
    origin = d.get('origin') or d.get('from') or request.args.get('origin') or request.args.get('from')
    dest = d.get('destination') or d.get('to') or request.args.get('destination') or request.args.get('to')
    j_date = d.get('journey_date') or d.get('date') or request.args.get('journey_date') or request.args.get('date')
    quota = d.get('quota') or request.args.get('quota', 'GN')
    match = d.get('match') or request.args.get('match', 'city')
    payload, status_code = search_trains(origin, dest, j_date, quota=quota, match=match)
    return jsonify(payload), status_code


@live_bp.get('/live/rail/trains/<train_number>/schedule')
def rail_train_schedule(train_number):
    from services.rail_service import get_train_schedule
    include_inter = request.args.get('include_intermediate', '0') in ('1', 'true', 'yes')
    payload, status_code = get_train_schedule(train_number, include_intermediate=include_inter)
    return jsonify(payload), status_code


@live_bp.get('/live/rail/trains/<train_number>/live')
def rail_train_live_status(train_number):
    from services.rail_service import get_live_train_status
    payload, status_code = get_live_train_status(
        train_number,
        journey_date=request.args.get('date'),
        from_code=request.args.get('from'),
        to_code=request.args.get('to'),
    )
    return jsonify(payload), status_code


@live_bp.get('/live/rail/fares/estimate')
def rail_fare_estimate():
    from services.rail_service import get_fare_estimate
    payload, status_code = get_fare_estimate(
        request.args.get('train_number'),
        request.args.get('from') or request.args.get('origin'),
        request.args.get('to') or request.args.get('destination'),
        travel_class=request.args.get('class'),
        quota=request.args.get('quota', 'GN'),
    )
    return jsonify(payload), status_code


@live_bp.get('/live/rail/fares/search')
def rail_fare_search():
    from services.rail_service import search_route_fares
    payload, status_code = search_route_fares(
        request.args.get('from') or request.args.get('origin'),
        request.args.get('to') or request.args.get('destination'),
        request.args.get('date') or request.args.get('journey_date'),
        quota=request.args.get('quota', 'GN'),
    )
    return jsonify(payload), status_code


@live_bp.get('/live/status')
def status():
    user=get_current_user_from_token()
    if not user or user.role!='admin': return jsonify(error='Admin access required.'),403
    return jsonify(providers=[{'provider':name,'configured':bool(os.getenv(var)),'note':note} for name,var,note in [
       ('Gemini','GEMINI_API_KEY','Model resolved at request time'),('SerpApi','SERPAPI_API_KEY','Google Flights & Hotels (free-tier tracked)'),('Google Maps','GOOGLE_MAPS_API_KEY','Demo key limitations apply'),('OpenWeather','OPENWEATHER_API_KEY','Current weather'),('Unsplash','UNSPLASH_ACCESS_KEY','Photo search'),('Duffel','DUFFEL_ACCESS_TOKEN','Demo sandbox only; clearly labelled'),('RailCore','RAIL_API_KEY','Indian Railways free-tier integration')]])

def _resolve_place_coords(name):
    from models import Destination
    from routes.destination_routes import normalize_search_terms
    from services.places_service import fetch_live_places

    clean = (name or '').split(',')[0].strip()
    if not clean:
        return None
    terms = normalize_search_terms(clean) or [clean.lower()]
    for term in terms:
        dest = Destination.query.filter(Destination.name.ilike(f'%{term}%')).first()
        if dest:
            return {
                'record': dest.to_dict(),
                'lat': dest.latitude,
                'lon': dest.longitude,
                'name': dest.name,
                'state': dest.state,
                'country': dest.country,
            }
    geo = fetch_live_places(clean)
    if geo and (geo.get('lat') or geo.get('lon')):
        return {
            'record': None,
            'lat': geo['lat'],
            'lon': geo['lon'],
            'name': clean,
            'state': None,
            'country': None,
        }
    return None


def build_journey_intelligence(origin, destination, days=3, people=2, budget=0, currency='INR', include_live_travel=False, check_in=None, check_out=None):
    from datetime import date, timedelta
    from services.airports_data import search_airports
    from services.rail_service import search_stations, OFFICIAL_RAIL_LINKS
    from services.weather_service import get_live_weather
    from routes.destination_routes import haversine_km

    dest_info = _resolve_place_coords(destination)
    origin_info = _resolve_place_coords(origin) if origin else None

    dest_lat = dest_info['lat'] if dest_info else None
    dest_lon = dest_info['lon'] if dest_info else None
    orig_lat = origin_info['lat'] if origin_info else None
    orig_lon = origin_info['lon'] if origin_info else None

    route_distance_km = (
        haversine_km(orig_lat, orig_lon, dest_lat, dest_lon)
        if all(v is not None for v in (orig_lat, orig_lon, dest_lat, dest_lon))
        else None
    )

    dest_airport = None
    origin_airport = None
    dest_stations = []
    origin_station = None

    if dest_lat is not None and dest_lon is not None:
        ap_res = search_airports('', lat=dest_lat, lon=dest_lon, limit=1)
        if ap_res['nearby']:
            dest_airport = ap_res['nearby'][0]
        elif ap_res['airports']:
            dest_airport = ap_res['airports'][0]
        st_res = search_stations('', lat=dest_lat, lon=dest_lon, limit=3)
        dest_stations = st_res['stations']

    if orig_lat is not None and orig_lon is not None:
        ap_o = search_airports('', lat=orig_lat, lon=orig_lon, limit=1)
        if ap_o['nearby']:
            origin_airport = ap_o['nearby'][0]
        elif ap_o['airports']:
            origin_airport = ap_o['airports'][0]
        st_o = search_stations('', lat=orig_lat, lon=orig_lon, limit=1)
        if st_o['stations']:
            origin_station = st_o['stations'][0]

    has_direct_airport = bool(dest_airport and (dest_airport.get('distance_km') or 999) <= 35)
    nearest_rail = dest_stations[0] if dest_stations else None
    has_direct_rail = bool(nearest_rail and (nearest_rail.get('distance_km') or 999) <= 25)

    onward_road_notes = []
    if dest_airport and not has_direct_airport:
        d_km = dest_airport.get('distance_km')
        hrs = round(d_km / 38.0, 1) if d_km else None
        onward_road_notes.append(
            f"No direct airport in {destination.split(',')[0]}. Nearest airport is {dest_airport['city']} ({dest_airport['iata']}, ~{d_km} km / ~{hrs} hrs onward road drive)."
        )
    if nearest_rail and not has_direct_rail:
        r_km = nearest_rail.get('distance_km')
        hrs = round(r_km / 38.0, 1) if r_km else None
        onward_road_notes.append(
            f"No direct mainline railway station inside {destination.split(',')[0]}. Nearest railhead is {nearest_rail['name']} ({nearest_rail['code']}, ~{r_km} km / ~{hrs} hrs onward taxi/bus)."
        )

    # Flight vs Train duration & comparison estimates (never fabricated live fares)
    comparison = []
    if route_distance_km:
        flight_hrs = round(1.2 + route_distance_km / 680.0 + ((dest_airport.get('distance_km', 0) / 38.0) if (dest_airport and not has_direct_airport) else 0), 1)
        train_hrs = round(route_distance_km / 62.0 + ((nearest_rail.get('distance_km', 0) / 38.0) if (nearest_rail and not has_direct_rail) else 0), 1)
        road_hrs = round(route_distance_km / 45.0, 1)
        comparison = [
            {
                'mode': 'Flight + Road Transfer' if (dest_airport and not has_direct_airport) else 'Flight',
                'recommended': route_distance_km >= 550,
                'estimated_duration_hrs': flight_hrs,
                'hub_summary': f"{origin_airport['iata'] if origin_airport else 'Origin'} → {dest_airport['iata'] if dest_airport else 'Nearest Airport'}",
                'note': 'Fastest for long distances; check live fares via Flights.',
                'status': 'estimated',
            },
            {
                'mode': 'Train + Road Transfer' if (nearest_rail and not has_direct_rail) else 'Train',
                'recommended': 150 <= route_distance_km < 850,
                'estimated_duration_hrs': train_hrs,
                'hub_summary': f"{origin_station['code'] if origin_station else 'Origin'} → {nearest_rail['code'] if nearest_rail else 'Nearest Railhead'}",
                'note': 'Scenic & economical; check live trains via IRCTC/Trains.',
                'status': 'estimated',
            },
            {
                'mode': 'Intercity Road / Cab',
                'recommended': route_distance_km < 250,
                'estimated_duration_hrs': road_hrs,
                'hub_summary': f'Direct road (~{route_distance_km} km)',
                'note': 'Flexible door-to-door travel for regional routes.',
                'status': 'estimated',
            },
        ]

    # Live weather + Unsplash photo + optional Google Places hotels/attractions
    weather = get_live_weather(destination, lat=dest_lat, lon=dest_lon)
    photo_data = None
    try:
        pr = p.photo(f"{destination.split(',')[0]} travel landscape")
        if pr.get('photo'):
            photo_data = {**pr['photo'], 'source': pr.get('source', 'Unsplash'), 'status': 'live'}
    except p.ProviderError:
        photo_data = None

    live_hotels = []
    live_attractions = []
    live_route = None
    try:
        live_hotels = (p.places(destination, category='hotel', lat=dest_lat, lon=dest_lon).get('places') or [])[:4]
    except p.ProviderError:
        live_hotels = []
    try:
        live_attractions = (p.places(destination, category='attraction', lat=dest_lat, lon=dest_lon).get('places') or [])[:6]
    except p.ProviderError:
        live_attractions = []
    if origin and destination and origin.lower() != destination.lower():
        try:
            rt = p.route(origin, destination)
            r0 = (rt.get('routes') or [None])[0]
            if r0 and r0.get('distanceMeters'):
                live_route = {
                    'distance_km': round(float(r0['distanceMeters']) / 1000.0, 1),
                    'duration_minutes': round(float(str(r0.get('duration', '0s')).rstrip('s')) / 60.0),
                    'source': 'Google Maps Routes',
                    'status': 'live',
                }
        except (p.ProviderError, ValueError, TypeError):
            live_route = None

    rec = dest_info['record'] if dest_info else None
    local_daily_inr = 1200 if (rec and (rec.get('category') or '').lower() in ('hill station', 'adventure', 'wildlife & national park')) else 900
    local_total_inr = local_daily_inr * max(1, int(days))

    serpapi_flights = []
    serpapi_hotels = []
    min_flight_inr = None
    min_hotel_total_inr = None
    live_quote_note = None

    if include_live_travel:
        from services.serpapi_service import search_google_flights, search_google_hotels
        try:
            cin = date.fromisoformat(check_in) if check_in else (date.today() + timedelta(days=7))
        except (ValueError, TypeError):
            cin = date.today() + timedelta(days=7)
        try:
            cout = date.fromisoformat(check_out) if check_out else (cin + timedelta(days=max(1, int(days))))
        except (ValueError, TypeError):
            cout = cin + timedelta(days=max(1, int(days)))
        if cout <= cin:
            cout = cin + timedelta(days=max(1, int(days)))

        pax = min(9, max(1, int(people or 2)))
        if origin_airport and dest_airport and origin_airport.get('iata') != dest_airport.get('iata'):
            f_payload, f_status = search_google_flights(
                origin_airport['iata'],
                dest_airport['iata'],
                cin.isoformat(),
                adults=pax,
                cabin_class='economy',
            )
            if f_status == 200 and f_payload.get('offers'):
                serpapi_flights = sorted(
                    f_payload['offers'],
                    key=lambda x: x.get('amount_inr') if x.get('amount_inr') is not None else 10**9,
                )[:3]
                prices = [o['amount_inr'] for o in serpapi_flights if o.get('amount_inr') is not None]
                if prices:
                    min_flight_inr = min(prices)

        h_payload, h_status = search_google_hotels(
            (rec['name'] if rec else destination.split(',')[0]),
            cin.isoformat(),
            cout.isoformat(),
            adults=pax,
        )
        if h_status == 200 and h_payload.get('hotels'):
            serpapi_hotels = h_payload['hotels'][:4]
            totals = [h['total_inr'] for h in serpapi_hotels if h.get('total_inr') is not None]
            if totals:
                min_hotel_total_inr = min(totals)

        if min_flight_inr is not None or min_hotel_total_inr is not None:
            live_quote_note = 'Flight/hotel costs reflect live SerpApi INR quotes; local transfers remain AI/heuristic estimates.'

    live_budget_summary = None
    if min_flight_inr is not None or min_hotel_total_inr is not None:
        known_live_total = (min_flight_inr or 0) + (min_hotel_total_inr or 0)
        live_budget_summary = {
            'currency': 'INR',
            'retrieved_flight_inr': min_flight_inr,
            'retrieved_hotel_total_inr': min_hotel_total_inr,
            'estimated_local_transport_inr': local_total_inr,
            'combined_known_and_estimated_inr': known_live_total + local_total_inr,
            'note': live_quote_note,
        }

    return {
        'destination': rec['name'] if rec else destination,
        'coordinates': {'lat': dest_lat, 'lon': dest_lon} if dest_lat is not None else None,
        'route_distance_km': route_distance_km,
        'live_data': {
            'weather': weather if weather.get('status') == 'live' else None,
            'photo': photo_data,
            'hotels': live_hotels,
            'serpapi_hotels': serpapi_hotels,
            'serpapi_flights': serpapi_flights,
            'live_budget_summary': live_budget_summary,
            'attractions': live_attractions,
            'route': live_route,
        },
        'catalog_data': {
            'destination_record': rec,
            'nearby_attractions': (rec.get('nearby_attractions') if rec else []) or [],
            'hotels': (rec.get('hotels') if rec else []) or [],
            'nearest_airport': dest_airport,
            'origin_airport': origin_airport,
            'nearby_railway_stations': dest_stations,
            'origin_station': origin_station,
            'has_direct_airport': has_direct_airport,
            'has_direct_rail': has_direct_rail,
            'official_rail_links': OFFICIAL_RAIL_LINKS,
        },
        'estimates': {
            'onward_road_notes': onward_road_notes,
            'flight_vs_train': comparison,
            'local_transport_daily_inr': local_daily_inr,
            'local_transport_total_inr': local_total_inr,
            'local_transport_note': 'AI/heuristic estimate for local auto/taxi/bus transfers; verify local rates.',
        },
    }


@live_bp.get('/live/journey/intelligence')
def journey_intelligence():
    def run():
        destination = text(request.args.get('destination', ''))
        origin = (request.args.get('origin') or '').strip()[:160]
        days = max(1, min(14, request.args.get('days', 3, type=int)))
        people = max(1, min(30, request.args.get('people', 2, type=int)))
        include_live_travel = request.args.get('include_live_travel', '0') in ('1', 'true', 'yes')
        return build_journey_intelligence(
            origin, destination, days=days, people=people, include_live_travel=include_live_travel
        )
    return invoke(run)


@live_bp.post('/live/journey')
def journey():
    from datetime import date
    from routes.trip_routes import build_ai_itinerary
    d=request.get_json(silent=True) or {}
    def run():
        destination=text(d.get('destination')); origin=text(d.get('origin')); days=int(d.get('days',3)); people=int(d.get('people',1)); budget=float(d.get('budget',0)); currency=text(d.get('currency','INR'),3).upper()
        if not 1<=days<=14 or not 1<=people<=30 or not 0<=budget<=1e9:raise ValueError()
        start=d.get('start') or None; end=d.get('end') or None
        if start: date.fromisoformat(start)
        if end: date.fromisoformat(end)
        if start and end and (date.fromisoformat(end)-date.fromisoformat(start)).days+1!=days:
            raise p.ProviderError('tripdna','Dates and trip length must agree (inclusive days).',400)
        try: live=p.places(destination); options=live['places']
        except p.ProviderError: options=[]
        pace=d.get('pace','Balanced'); per_day=1 if pace=='Relaxed' else 2
        suggestions=build_ai_itinerary(destination.split(',')[0],days)
        result=[]
        for i in range(days):
            activities=[]
            if i==0: activities.append({'period':'Arrival','title':f'Travel from {origin} to {destination}','note':'Choose transport and confirm your accommodation check-in.','maps_url':None})
            if options:
                for j,period in enumerate(('Morning','Afternoon')[:per_day]):
                    idx=i*per_day+j
                    if idx>=len(options):break
                    item=options[idx]
                    activities.append({'period':period,'title':item['name'],'note':'Google Maps place suggestion; verify hours, cost and travel time.','maps_url':item['maps_url'],'provider_place_id':item['id']})
                if len(activities)==0 or all(a['period']=='Arrival' for a in activities):activities.append({'period':'Daytime','title':'Choose another local activity','note':'Use Discover places for fresh options.'})
            else:
                for s in suggestions[i]['timeline'][:per_day]:activities.append({'period':s['period'],'title':s['activity'],'note':'Curated suggestion; not live-verified.'})
            activities.append({'period':'Evening','title':'Dinner and flexible time','note':'Choose a restaurant from the live place explorer.'})
            if i==days-1:activities.append({'period':'Departure','title':f'Return to {origin}','note':'Confirm checkout and return transport.'})
            result.append({'day':i+1,'activities':activities})
        intelligence = build_journey_intelligence(
            origin,
            destination,
            days=days,
            people=people,
            budget=budget,
            currency=currency,
            include_live_travel=bool(d.get('include_live_travel')),
            check_in=start,
            check_out=end,
        )
        return {'origin':origin,'destination':destination,'people':people,'budget':budget,'currency':currency,'start':start,'end':end,'days':result,'intelligence':intelligence,'status':'estimated','source':'Suggested journey using Google Maps listings' if options else 'Curated suggestions; live listings unavailable'}
    return invoke(run,auth=True)

@live_bp.post('/live/journey/save')
def save_journey():
    from models import db,Trip,Notification
    from datetime import date,timedelta
    from routes.trip_routes import _to_ordered_timeline
    import json
    u=get_current_user_from_token()
    if not u:return jsonify(error='Unauthorized'),401
    d=request.get_json(silent=True) or {}
    try:
        dest=text(d.get('destination')); people=int(d['people']); days=d['days']; amount=float(d['budget']); currency=text(d['currency'],3)
        if not isinstance(days,list) or not 1<=len(days)<=14 or not 1<=people<=30 or not 0<=amount<=1e9:raise ValueError()
        start=date.fromisoformat(d['start']) if d.get('start') else date.today(); end=date.fromisoformat(d['end']) if d.get('end') else start+timedelta(days=len(days)-1)
        if end<start:raise ValueError()
        # Keep only user itinerary structure and permitted Google place IDs, not the provider's place payload.
        safe_days=[]
        for i,day in enumerate(days):
            slots={}; ids=[]
            for a in day.get('activities',[])[:8]:
                period=text(a.get('period'),30)
                if a.get('provider_place_id'):
                    ids.append(text(a['provider_place_id'],250));slots[period]='Saved place reference (open live explorer for details)'
                else:slots[period]=text(a.get('title'),300)
            timeline=[{'period':period,'time':'Flexible','activity':title} for period,title in slots.items()]
            safe_days.append({'day':i+1,'title':f'Day {i+1}','slots':slots,'timeline':timeline,'place_ids':ids,'budget_original':amount,'budget_currency':currency})
        # Legacy Trip budget stored in USD. Do not mislabel a foreign amount; original budget remains in itinerary metadata.
        trip=Trip(user_id=u.id,destination_name=dest,title=f'Journey to {dest}',start_date=start.isoformat(),end_date=end.isoformat(),budget=amount if currency=='USD' else 0,num_people=people,day_itinerary=json.dumps(safe_days))
        db.session.add(trip);db.session.add(Notification(user_id=u.id,title='Journey saved',message=f'Your trip to {dest} is ready to review.',type='trip_reminder'));db.session.commit()
        return jsonify(trip=trip.to_dict()),201
    except (ValueError,KeyError,TypeError,AttributeError):return jsonify(error='Invalid journey data.'),400
