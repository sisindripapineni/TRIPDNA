from collections import OrderedDict
from flask import Blueprint, request, jsonify, current_app, Response
from sqlalchemy import case, func
from types import SimpleNamespace
from threading import Lock
from time import monotonic
import json
import math
from models import db, Destination, Review
from routes.auth_routes import get_current_user_from_token
from services.search_utils import expand_query_terms, fuzzy_token_score

dest_bp = Blueprint('destinations', __name__)
_AC_CACHE = {'ts': 0.0, 'rows': None}
_AC_RESULT_CACHE = OrderedDict()
_DEST_LIST_CACHE = OrderedDict()
_REVIEW_STATS_CACHE = {'ts': 0.0, 'map': None}
_COST_MAP_CACHE = {'ts': 0.0, 'map': None}
_AC_LOCK = Lock()
_AC_TTL_SECONDS = 15.0
_CACHE_MAX_ENTRIES = 256


def invalidate_autocomplete_cache():
    with _AC_LOCK:
        _AC_CACHE['ts'] = 0.0
        _AC_CACHE['rows'] = None
        _AC_RESULT_CACHE.clear()
        _DEST_LIST_CACHE.clear()
        _COST_MAP_CACHE['ts'] = 0.0
        _COST_MAP_CACHE['map'] = None


def invalidate_review_stats_cache():
    with _AC_LOCK:
        _REVIEW_STATS_CACHE['ts'] = 0.0
        _REVIEW_STATS_CACHE['map'] = None
        _DEST_LIST_CACHE.clear()


def get_destination_cost_by_name(name):
    """Resolve destination (name, avg_cost) quickly using an in-process cache in production."""
    clean = (name or '').strip().lower()
    if not clean:
        return None
    if current_app.config.get('TESTING'):
        dest = Destination.query.filter(Destination.name.ilike(clean)).first()
        return (dest.name, dest.avg_cost) if dest else None

    now = monotonic()
    with _AC_LOCK:
        if _COST_MAP_CACHE['map'] is not None and (now - _COST_MAP_CACHE['ts']) < 30.0:
            return _COST_MAP_CACHE['map'].get(clean)

    rows = db.session.query(Destination.name, Destination.avg_cost).all()
    mapping = {r[0].strip().lower(): (r[0], r[1]) for r in rows if r[0]}
    with _AC_LOCK:
        _COST_MAP_CACHE['ts'] = monotonic()
        _COST_MAP_CACHE['map'] = mapping
    return mapping.get(clean)


def _get_autocomplete_catalog():
    """Return lightweight destination projections cleanly without full-ORM bloat on hot autocomplete traffic."""
    if not current_app.config.get('TESTING'):
        now = monotonic()
        with _AC_LOCK:
            if _AC_CACHE['rows'] is not None and (now - _AC_CACHE['ts']) < _AC_TTL_SECONDS:
                return _AC_CACHE['rows']
    cols = (
        Destination.id, Destination.name, Destination.state, Destination.district,
        Destination.country, Destination.category, Destination.travel_type,
        Destination.climate, Destination.image_url, Destination.latitude,
        Destination.longitude, Destination.nearest_airport,
        Destination.nearby_railway_stations, Destination.tags,
        Destination.nearby_attractions,
    )
    rows = []
    for r in db.session.query(*cols).all():
        stations = json.loads(r[12]) if r[12] else []
        name_l = (r[1] or '').lower()
        state_l = (r[2] or '').lower()
        district_l = (r[3] or '').lower()
        country_l = (r[4] or '').lower()
        cat_l = (r[5] or '').lower()
        tags_l = (r[13] or '').lower()
        attr_l = (r[14] or '').lower()
        rows.append(
            SimpleNamespace(
                id=r[0], name=r[1], state=r[2], district=r[3], country=r[4],
                category=r[5], travel_type=r[6], climate=r[7], image_url=r[8],
                latitude=r[9], longitude=r[10], nearest_airport=r[11],
                nearby_railway_stations=r[12], parsed_stations=stations,
                tags=r[13], nearby_attractions=r[14],
                _name_l=name_l, _state_l=state_l, _district_l=district_l,
                _country_l=country_l, _cat_l=cat_l, _tags_l=tags_l, _attr_l=attr_l,
                _blob='\n'.join((name_l, state_l, district_l, country_l, cat_l, tags_l, attr_l)),
            )
        )
    if not current_app.config.get('TESTING'):
        with _AC_LOCK:
            _AC_CACHE['ts'] = monotonic()
            _AC_CACHE['rows'] = rows
    return rows

SPELLING_ALIASES = {
    'bombay': 'mumbai',
    'madras': 'chennai',
    'calcutta': 'kolkata',
    'banaras': 'varanasi',
    'benaras': 'varanasi',
    'benares': 'varanasi',
    'kashi': 'varanasi',
    'trivandrum': 'thiruvananthapuram',
    'cochin': 'kochi',
    'pondicherry': 'puducherry',
    'pondy': 'puducherry',
    'bangalore': 'bengaluru',
    'blr': 'bengaluru',
    'simla': 'shimla',
    'gurgaon': 'gurugram',
    'allahabad': 'prayagraj',
    'mysore': 'mysuru',
    'calicut': 'kozhikode',
    'mangalore': 'mangaluru',
    'coorg': 'kodagu',
    'alleppey': 'alappuzha',
    'vizag': 'visakhapatnam',
    'aurangabad': 'chhatrapati sambhajinagar',
    'baroda': 'vadodara',
    'poona': 'pune',
    'ooty': 'udhagamandalam',
    'kanyakumari': 'kanniyakumari',
    'cape comorin': 'kanniyakumari',
    'trichy': 'tiruchirappalli',
    'tanjore': 'thanjavur',
    'mahabs': 'mahabalipuram',
    'mamallapuram': 'mahabalipuram',
    'sri vijaya puram': 'port blair',
    'andaman': 'port blair',
    'andamans': 'andaman and nicobar',
    'kashmir': 'srinagar',
    'leh ladakh': 'leh',
    'cherrapunjee': 'cherrapunji',
    'sohra': 'cherrapunji',
    'ahmednagar': 'ahilyanagar',
    'hoshangabad': 'narmadapuram',
    'shantiniketan': 'shantiniketan',
    'santiniketan': 'shantiniketan',
    'rann': 'rann of kutch',
    'kutch': 'kachchh',
    'kaziranga': 'kaziranga',
    'jim corbett': 'jim corbett',
    'corbett': 'jim corbett',
    'darjiling': 'darjeeling',
    'mcleodganj': 'mcleod ganj',
    'dharamsala': 'dharamshala',
    'hrishikesh': 'rishikesh',
    'tirupati balaji': 'tirupati',
    'vaishnodevi': 'vaishno devi',
    'rameshwaram': 'rameswaram',
}


def normalize_search_terms(raw_q):
    return expand_query_terms(raw_q)


def haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(min(1.0, a))), 1)


def get_review_stats_map():
    if not current_app.config.get('TESTING'):
        now = monotonic()
        with _AC_LOCK:
            if _REVIEW_STATS_CACHE['map'] is not None and (now - _REVIEW_STATS_CACHE['ts']) < _AC_TTL_SECONDS:
                return _REVIEW_STATS_CACHE['map']
    rows = (
        db.session.query(Review.destination_id, func.count(Review.id), func.avg(Review.rating))
        .group_by(Review.destination_id)
        .all()
    )
    mapping = {
        dest_id: (cnt, round(avg_val, 1) if cnt > 0 and avg_val is not None else None)
        for dest_id, cnt, avg_val in rows
    }
    if not current_app.config.get('TESTING'):
        with _AC_LOCK:
            _REVIEW_STATS_CACHE['ts'] = monotonic()
            _REVIEW_STATS_CACHE['map'] = mapping
    return mapping


@dest_bp.route('/destinations', methods=['GET'])
def get_destinations():
    q = request.args.get('q', '').strip()
    country = request.args.get('country')
    state = request.args.get('state')
    category = request.args.get('category')
    climate = request.args.get('climate')
    budget = request.args.get('budget')
    travel_type = request.args.get('travel_type')
    scope = request.args.get('scope', '')
    min_rating = request.args.get('min_rating', type=float)
    max_cost = request.args.get('max_cost', type=int)
    sort_by = request.args.get('sort_by', 'popular')
    page = max(1, request.args.get('page', 1, type=int))
    limit = min(100, max(1, request.args.get('limit', 12, type=int)))

    is_testing = bool(current_app.config.get('TESTING'))
    cache_key = (
        q.lower(), country or '', state or '', category or '',
        climate or '', budget or '', travel_type or '', scope,
        min_rating, max_cost, sort_by, page, limit,
    )
    if not is_testing:
        now = monotonic()
        with _AC_LOCK:
            cached = _DEST_LIST_CACHE.get(cache_key)
            if cached is not None and (now - cached[0]) < _AC_TTL_SECONDS:
                _DEST_LIST_CACHE.move_to_end(cache_key)
                return Response(cached[1], status=200, mimetype='application/json')

    query = Destination.query

    terms = normalize_search_terms(q)
    if terms:
        from sqlalchemy import or_
        clauses = []
        for term in terms:
            like = f'%{term}%'
            clauses.extend([
                Destination.name.ilike(like),
                Destination.state.ilike(like),
                Destination.district.ilike(like),
                Destination.category.ilike(like),
                Destination.country.ilike(like),
                Destination.description.ilike(like),
                Destination.tags.ilike(like),
                Destination.nearby_attractions.ilike(like),
            ])
        query = query.filter(or_(*clauses))

    if country:
        query = query.filter(Destination.country.ilike(f'%{country}%'))
    if state:
        query = query.filter(Destination.state.ilike(f'%{state}%'))
    if category:
        query = query.filter(
            (Destination.category.ilike(f'%{category}%')) |
            (Destination.travel_type.ilike(f'%{category}%'))
        )
    if climate:
        query = query.filter(Destination.climate.ilike(f'%{climate}%'))
    if budget:
        query = query.filter(Destination.budget_category.ilike(f'%{budget}%'))
    if travel_type:
        query = query.filter(Destination.travel_type.ilike(f'%{travel_type}%'))
    if scope == 'india_only':
        query = query.filter(func.lower(Destination.country) == 'india')
    elif scope == 'international':
        query = query.filter(func.lower(Destination.country) != 'india')
    if min_rating:
        query = query.filter(Destination.avg_rating >= min_rating)
    if max_cost:
        query = query.filter(Destination.avg_cost <= max_cost)

    if sort_by == 'cost_low':
        query = query.order_by(Destination.avg_cost.asc(), Destination.id.asc())
    elif sort_by == 'cost_high':
        query = query.order_by(Destination.avg_cost.desc(), Destination.id.asc())
    elif sort_by == 'rating':
        query = query.order_by(Destination.avg_rating.desc().nullslast(), Destination.id.asc())
    elif sort_by == 'name':
        query = query.order_by(Destination.name.asc())
    elif sort_by == 'india_first' or scope == 'india_first':
        query = query.order_by(
            case((func.lower(Destination.country) == 'india', 0), else_=1),
            Destination.id.asc(),
        )
    else:
        query = query.order_by(Destination.id.asc())

    total = query.count()
    paginated = query.offset((page - 1) * limit).limit(limit).all()
    stats = get_review_stats_map()

    payload = {
        'destinations': [d.to_dict(review_stats=stats) for d in paginated],
        'total': total,
        'page': page,
        'pages': max(1, (total + limit - 1) // limit),
    }
    if not is_testing:
        serialized = json.dumps(payload, separators=(',', ':'))
        with _AC_LOCK:
            _DEST_LIST_CACHE[cache_key] = (monotonic(), serialized)
            _DEST_LIST_CACHE.move_to_end(cache_key)
            if len(_DEST_LIST_CACHE) > _CACHE_MAX_ENTRIES:
                _DEST_LIST_CACHE.popitem(last=False)
        return Response(serialized, status=200, mimetype='application/json')

    return jsonify(payload), 200


@dest_bp.route('/destinations/meta', methods=['GET'])
def get_destination_meta():
    total = Destination.query.count()
    india_total = Destination.query.filter(func.lower(Destination.country) == 'india').count()
    state_rows = (
        db.session.query(Destination.state, func.count(Destination.id))
        .filter(func.lower(Destination.country) == 'india', Destination.state.isnot(None))
        .group_by(Destination.state)
        .order_by(Destination.state.asc())
        .all()
    )
    cat_rows = (
        db.session.query(Destination.category, func.count(Destination.id))
        .filter(Destination.category.isnot(None))
        .group_by(Destination.category)
        .order_by(func.count(Destination.id).desc())
        .all()
    )
    return jsonify({
        'total': total,
        'india_total': india_total,
        'states': [{'name': s, 'count': c} for s, c in state_rows if s],
        'categories': [{'name': cat, 'count': c} for cat, c in cat_rows if cat],
    }), 200


@dest_bp.route('/destinations/autocomplete', methods=['GET'])
def autocomplete_destinations():
    from services import travel_providers as p

    q = (request.args.get('q') or '').strip()
    scope = request.args.get('scope', 'india_first')
    category = (request.args.get('category') or '').strip()
    limit = min(20, max(1, request.args.get('limit', 10, type=int)))
    lat = request.args.get('lat', type=float)
    lon = request.args.get('lon', type=float)
    include_places = request.args.get('include_places', '1') == '1'
    is_testing = bool(current_app.config.get('TESTING'))
    ac_cache_key = (q.lower(), scope, category.lower(), limit)
    if not is_testing and lat is None and lon is None and not include_places:
        now = monotonic()
        with _AC_LOCK:
            cached = _AC_RESULT_CACHE.get(ac_cache_key)
            if cached is not None and (now - cached[0]) < _AC_TTL_SECONDS:
                _AC_RESULT_CACHE.move_to_end(ac_cache_key)
                return Response(cached[1], status=200, mimetype='application/json')

    all_dests = _get_autocomplete_catalog()
    terms = normalize_search_terms(q)

    def matches_scope(d):
        is_in = (d.country or '').lower() == 'india'
        if scope == 'india_only':
            return is_in
        if scope == 'international':
            return not is_in
        return True

    def to_item(d, score=0, match_reason='Destination'):
        dist = (
            haversine_km(lat, lon, d.latitude, d.longitude)
            if lat is not None and lon is not None
            else None
        )
        return {
            'id': d.id,
            'name': d.name,
            'state': d.state,
            'district': d.district,
            'country': d.country,
            'category': d.category or 'Destination',
            'climate': d.climate,
            'image_url': d.image_url,
            'latitude': d.latitude,
            'longitude': d.longitude,
            'nearest_airport': d.nearest_airport,
            'nearby_railway_stations': d.parsed_stations,
            'distance_km': dist,
            'match_reason': match_reason,
            'source': 'catalog',
            'status': 'cached',
            '_score': score,
        }

    suggestions = []
    if not terms:
        # Popular India-first defaults
        popular_names = [
            'Munnar', 'Jaipur', 'Goa', 'Manali', 'Udaipur', 'Varanasi',
            'Leh', 'Kochi', 'Rishikesh', 'Darjeeling', 'Hampi', 'Andaman',
        ]
        by_lower = {d.name.lower(): d for d in all_dests if matches_scope(d)}
        seen = set()
        for pname in popular_names:
            for key_name, d in by_lower.items():
                if pname in key_name and d.id not in seen:
                    if not category or category.lower() in (d.category or '').lower():
                        suggestions.append(to_item(d, 100, 'Popular Destination'))
                        seen.add(d.id)
                        break
        for d in all_dests:
            if len(suggestions) >= limit:
                break
            if d.id not in seen and matches_scope(d):
                if not category or category.lower() in (d.category or '').lower():
                    suggestions.append(to_item(d, 50, 'Featured'))
                    seen.add(d.id)
    else:
        scored = []
        for d in all_dests:
            if not matches_scope(d):
                continue
            if category and category.lower() not in (d.category or '').lower() and category.lower() not in (d.travel_type or '').lower():
                continue

            if not any(t in d._blob for t in terms):
                continue

            name_l = d._name_l
            state_l = d._state_l
            district_l = d._district_l
            cat_l = d._cat_l
            country_l = d._country_l
            tags_l = d._tags_l
            attr_l = d._attr_l

            best_score = 0
            reason = ''
            for t in terms:
                s = 0
                r = ''
                if name_l == t:
                    s, r = 120, 'Exact match'
                elif name_l.startswith(t):
                    s, r = 100, 'Destination'
                elif t in name_l:
                    s, r = 82, 'Destination'
                elif state_l.startswith(t) or t in state_l:
                    s, r = 70, f'State · {d.state}'
                elif district_l and t in district_l:
                    s, r = 66, f'District · {d.district}'
                elif t in attr_l:
                    s, r = 62, 'Nearby attraction'
                elif t in cat_l or t in tags_l:
                    s, r = 56, d.category or 'Category'
                elif t in country_l:
                    s, r = 45, d.country
                if s > best_score:
                    best_score = s
                    reason = r
            if best_score > 0:
                if scope == 'india_first' and (d.country or '').lower() == 'india':
                    best_score += 8
                scored.append(to_item(d, best_score, reason))

        # Two-pass fuzzy fallback: only compute SequenceMatcher when exact/substring yields zero matches
        if not scored and len(q) >= 4:
            for d in all_dests:
                if not matches_scope(d):
                    continue
                if category and category.lower() not in (d.category or '').lower() and category.lower() not in (d.travel_type or '').lower():
                    continue
                fz = fuzzy_token_score(q, [d.name, d.state, d.district, d.country])
                if fz > 0:
                    if scope == 'india_first' and (d.country or '').lower() == 'india':
                        fz += 8
                    scored.append(to_item(d, fz, 'Fuzzy match'))

        scored.sort(key=lambda x: (-x['_score'], x['distance_km'] if x['distance_km'] is not None else 99999, x['name']))
        suggestions = scored[:limit]

    nearby = []
    if lat is not None and lon is not None:
        with_dist = [
            to_item(d, 0, f"{haversine_km(lat, lon, d.latitude, d.longitude)} km away")
            for d in all_dests
            if matches_scope(d)
        ]
        with_dist.sort(key=lambda x: x['distance_km'] if x['distance_km'] is not None else 99999)
        nearby = with_dist[:5]

    for item in suggestions:
        item.pop('_score', None)
    for item in nearby:
        item.pop('_score', None)

    google_suggestions = []
    if include_places and q and len(q) >= 3:
        try:
            gp = p.places_autocomplete(q, lat=lat, lon=lon, scope=scope)
            for pl in (gp.get('suggestions') or [])[:4]:
                if pl.get('name') and not any(s['name'].lower() == pl['name'].lower() for s in suggestions):
                    google_suggestions.append({
                        'id': f"gp-{pl.get('id')}",
                        'name': pl['name'],
                        'state': None,
                        'district': None,
                        'country': None,
                        'category': 'Google Place',
                        'latitude': None,
                        'longitude': None,
                        'address': pl.get('secondary_text') or pl.get('full_text'),
                        'maps_url': f"https://www.google.com/maps/search/?api=1&query={pl.get('full_text', pl['name'])}",
                        'match_reason': pl.get('secondary_text') or 'Google Places Autocomplete',
                        'source': 'google_places',
                        'status': 'live',
                    })
        except p.ProviderError:
            google_suggestions = []

    payload = {
        'query': q,
        'suggestions': suggestions + google_suggestions,
        'nearby': nearby,
        'catalog_count': len(suggestions),
        'live_places_count': len(google_suggestions),
    }
    if not is_testing and lat is None and lon is None and not include_places:
        serialized = json.dumps(payload, separators=(',', ':'))
        with _AC_LOCK:
            _AC_RESULT_CACHE[ac_cache_key] = (monotonic(), serialized)
            _AC_RESULT_CACHE.move_to_end(ac_cache_key)
            if len(_AC_RESULT_CACHE) > _CACHE_MAX_ENTRIES:
                _AC_RESULT_CACHE.popitem(last=False)
        return Response(serialized, status=200, mimetype='application/json')

    return jsonify(payload), 200


@dest_bp.route('/destinations/<int:dest_id>', methods=['GET'])
def get_destination_detail(dest_id):
    dest = Destination.query.get(dest_id)
    if not dest:
        return jsonify({'error': 'Destination not found.'}), 404
    return jsonify({'destination': dest.to_dict()}), 200


@dest_bp.route('/destinations', methods=['POST'])
def create_destination():
    user = get_current_user_from_token()
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin privileges required.'}), 403

    data = request.get_json() or {}
    dest = Destination(
        name=data.get('name'),
        country=data.get('country'),
        state=data.get('state'),
        district=data.get('district'),
        category=data.get('category'),
        latitude=data.get('latitude', 0.0),
        longitude=data.get('longitude', 0.0),
        budget_category=data.get('budget_category', 'Mid-Range'),
        climate=data.get('climate', 'Tropical'),
        travel_type=', '.join(data.get('travel_type', ['General'])),
        activities=json.dumps(data.get('activities', [])),
        hotels_data=json.dumps(data.get('hotels', [])),
        restaurants_data=json.dumps(data.get('restaurants', [])),
        nearby_attractions=json.dumps(data.get('nearby_attractions', [])),
        nearest_airport=data.get('nearest_airport'),
        nearby_railway_stations=json.dumps(data.get('nearby_railway_stations', [])),
        best_season=data.get('best_season', 'All Year'),
        avg_rating=data.get('avg_rating', None),
        avg_cost=data.get('avg_cost', 100),
        image_url=data.get('image_url', 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80'),
        description=data.get('description', ''),
        tags=data.get('tags', ''),
        source_reference=data.get('source_reference')
    )
    db.session.add(dest)
    db.session.commit()
    invalidate_autocomplete_cache()
    return jsonify({'message': 'Destination created successfully!', 'destination': dest.to_dict()}), 201


@dest_bp.route('/destinations/<int:dest_id>', methods=['PUT'])
def update_destination(dest_id):
    user = get_current_user_from_token()
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin privileges required.'}), 403

    dest = Destination.query.get(dest_id)
    if not dest:
        return jsonify({'error': 'Destination not found.'}), 404

    data = request.get_json() or {}
    for key in ['name', 'country', 'state', 'district', 'category', 'latitude', 'longitude', 'budget_category', 'climate', 'best_season', 'avg_rating', 'avg_cost', 'image_url', 'description', 'tags', 'nearest_airport', 'source_reference']:
        if key in data:
            setattr(dest, key, data[key])

    if 'travel_type' in data:
        dest.travel_type = ', '.join(data['travel_type']) if isinstance(data['travel_type'], list) else data['travel_type']
    if 'activities' in data:
        dest.activities = json.dumps(data['activities'])
    if 'nearby_railway_stations' in data:
        dest.nearby_railway_stations = json.dumps(data['nearby_railway_stations'])

    db.session.commit()
    invalidate_autocomplete_cache()
    return jsonify({'message': 'Destination updated successfully!', 'destination': dest.to_dict()}), 200


@dest_bp.route('/destinations/<int:dest_id>', methods=['DELETE'])
def delete_destination(dest_id):
    user = get_current_user_from_token()
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin privileges required.'}), 403

    dest = Destination.query.get(dest_id)
    if not dest:
        return jsonify({'error': 'Destination not found.'}), 404

    db.session.delete(dest)
    db.session.commit()
    invalidate_autocomplete_cache()
    return jsonify({'message': 'Destination deleted successfully.'}), 200
