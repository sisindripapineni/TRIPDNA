"""SerpApi Google Flights & Google Hotels client with strict key isolation,
shared free-tier quota tracking, and in-memory TTL caching."""
from datetime import date, datetime, timezone
import json
import os
import re
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SERPAPI_ENDPOINT = 'https://serpapi.com/search.json'
SERP_CACHE_TTL_SECONDS = 600  # 10 minutes per identical search

_LOCK = threading.Lock()
_SERP_CACHE = {}
_USAGE_STATS = {
    'total_live_calls': 0,
    'flight_calls': 0,
    'hotel_calls': 0,
    'token_calls': 0,
    'cache_hits': 0,
    'quota_exhausted': False,
    'last_call_at': None,
}

TRAVEL_CLASS_MAP = {
    'economy': 1,
    'premium_economy': 2,
    'business': 3,
    'first': 4,
}


def clear_serpapi_cache():
    with _LOCK:
        _SERP_CACHE.clear()
        _USAGE_STATS.update({
            'total_live_calls': 0,
            'flight_calls': 0,
            'hotel_calls': 0,
            'token_calls': 0,
            'cache_hits': 0,
            'quota_exhausted': False,
            'last_call_at': None,
        })


def _get_serpapi_key():
    val = os.getenv('SERPAPI_API_KEY', '').strip()
    if not val or val.startswith(('your_', 'your-')):
        return None
    return val


def _scrub_secret(text_val, secret):
    txt = str(text_val or '')
    if secret:
        txt = txt.replace(secret, '[REDACTED]')
    txt = re.sub(r'api_key=[^&\s"\']+', 'api_key=[REDACTED]', txt)
    return txt


def get_serpapi_usage():
    monthly_limit = max(1, int(os.getenv('SERPAPI_MONTHLY_LIMIT', '100') or '100'))
    with _LOCK:
        used = _USAGE_STATS['total_live_calls']
        return {
            'configured': bool(_get_serpapi_key()),
            'total_live_calls': used,
            'flight_calls': _USAGE_STATS['flight_calls'],
            'hotel_calls': _USAGE_STATS['hotel_calls'],
            'token_calls': _USAGE_STATS['token_calls'],
            'cache_hits': _USAGE_STATS['cache_hits'],
            'monthly_limit': monthly_limit,
            'session_remaining': max(0, monthly_limit - used),
            'quota_exhausted': _USAGE_STATS['quota_exhausted'],
            'last_call_at': _USAGE_STATS['last_call_at'],
        }


def _stamp():
    return datetime.now(timezone.utc).isoformat()


def _normalize_serpapi_dt(raw_time_str):
    """Convert Google Flights time strings like '2026-12-20 06:30' to ISO-8601."""
    s = str(raw_time_str or '').strip()
    if not s:
        return None
    if re.match(r'^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$', s):
        s = s.replace(' ', 'T')
        if len(s) == 16:
            s += ':00'
    return s


def _parse_int(val):
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return int(round(val))
    m = re.search(r'[\d,]+', str(val))
    if not m:
        return None
    try:
        return int(m.group(0).replace(',', ''))
    except ValueError:
        return None


def _serpapi_request(params, usage_bucket='flight_calls'):
    api_key = _get_serpapi_key()
    if not api_key:
        return {
            'ok': False,
            'configured': False,
            'error_type': 'not_configured',
            'error': 'SerpApi key (SERPAPI_API_KEY) is not configured on this server.',
            'http_status': 503,
            'data': None,
            'cached': False,
        }

    clean_params = {
        k: v for k, v in (params or {}).items()
        if v is not None and str(v).strip() != ''
    }
    cache_key = urlencode(sorted(clean_params.items()))
    now = time.time()

    with _LOCK:
        cached = _SERP_CACHE.get(cache_key)
        if cached and (now - cached['ts']) < SERP_CACHE_TTL_SECONDS:
            _USAGE_STATS['cache_hits'] += 1
            return {**cached['result'], 'cached': True}

    request_params = {**clean_params, 'api_key': api_key}
    full_url = f"{SERPAPI_ENDPOINT}?{urlencode(request_params)}"
    req = Request(
        full_url,
        headers={'Accept': 'application/json', 'User-Agent': 'TripDNA-SerpApi/1.0'},
        method='GET',
    )

    try:
        with urlopen(req, timeout=25) as resp:
            raw = json.load(resp)
    except HTTPError as exc:
        http_code = exc.code
        try:
            err_json = json.loads(exc.read().decode('utf-8', 'ignore'))
        except Exception:
            err_json = {}
        raw_err = _scrub_secret(err_json.get('error') or f'HTTP {http_code}', api_key)
        low = raw_err.lower()
        if http_code == 401 or 'invalid api key' in low or 'unauthorized' in low:
            err_type, status_out = 'invalid_credentials', 401
            msg = 'SerpApi API key was rejected.'
        elif http_code == 429 or 'run out of searches' in low or 'quota' in low or 'limit' in low:
            with _LOCK:
                _USAGE_STATS['quota_exhausted'] = True
            err_type, status_out = 'quota_exceeded', 429
            msg = raw_err or 'SerpApi free search quota exceeded.'
        elif http_code == 400:
            err_type, status_out = 'validation_error', 400
            msg = raw_err or 'Invalid SerpApi search parameters.'
        else:
            err_type, status_out = 'provider_error', http_code or 503
            msg = raw_err or 'SerpApi search failed.'
        return {
            'ok': False,
            'configured': True,
            'error_type': err_type,
            'error': msg,
            'http_status': status_out,
            'data': None,
            'cached': False,
        }
    except (URLError, TimeoutError, ValueError, OSError) as exc:
        return {
            'ok': False,
            'configured': True,
            'error_type': 'network_error',
            'error': f'Unable to reach SerpApi: {_scrub_secret(exc, api_key)}',
            'http_status': 503,
            'data': None,
            'cached': False,
        }

    with _LOCK:
        _USAGE_STATS['total_live_calls'] += 1
        if usage_bucket in _USAGE_STATS:
            _USAGE_STATS[usage_bucket] += 1
        _USAGE_STATS['last_call_at'] = _stamp()

    if not isinstance(raw, dict):
        return {
            'ok': False,
            'configured': True,
            'error_type': 'provider_error',
            'error': 'Unexpected SerpApi response format.',
            'http_status': 502,
            'data': None,
            'cached': False,
        }

    if raw.get('error'):
        err_msg = _scrub_secret(raw.get('error'), api_key)
        low = err_msg.lower()
        if 'run out of searches' in low or 'quota' in low or 'rate limit' in low:
            with _LOCK:
                _USAGE_STATS['quota_exhausted'] = True
            return {
                'ok': False,
                'configured': True,
                'error_type': 'quota_exceeded',
                'error': err_msg,
                'http_status': 429,
                'data': None,
                'cached': False,
            }
        if "hasn't returned any results" in low or 'no results' in low:
            return {
                'ok': True,
                'configured': True,
                'error_type': None,
                'error': None,
                'http_status': 200,
                'data': {'best_flights': [], 'other_flights': [], 'properties': []},
                'cached': False,
            }
        return {
            'ok': False,
            'configured': True,
            'error_type': 'provider_error',
            'error': err_msg,
            'http_status': 400 if 'invalid' in low else 502,
            'data': None,
            'cached': False,
        }

    res = {
        'ok': True,
        'configured': True,
        'error_type': None,
        'error': None,
        'http_status': 200,
        'data': raw,
        'cached': False,
    }
    with _LOCK:
        _SERP_CACHE[cache_key] = {'ts': now, 'result': res}
    return res


def _map_serpapi_flight_group(group, origin, destination, departure, cabin_class, is_best, idx):
    from services.airports_data import get_official_booking_info

    segs = group.get('flights') if isinstance(group.get('flights'), list) else []
    if not segs:
        return None

    first_seg = segs[0] or {}
    last_seg = segs[-1] or {}
    dep_ap = first_seg.get('departure_airport') or {}
    arr_ap = last_seg.get('arrival_airport') or {}

    airlines = []
    flight_numbers = []
    baggage_notes = []
    for sg in segs:
        an = (sg.get('airline') or '').strip()
        if an and an not in airlines:
            airlines.append(an)
        fn = (sg.get('flight_number') or '').strip()
        if fn:
            flight_numbers.append(fn)
        for ext in sg.get('extensions') or []:
            if isinstance(ext, str) and any(k in ext.lower() for k in ('bag', 'carry-on', 'checked', 'luggage')):
                if ext not in baggage_notes:
                    baggage_notes.append(ext)

    primary_airline = airlines[0] if airlines else 'Airline'
    airline_label = primary_airline if len(airlines) == 1 else f"{primary_airline} + {len(airlines) - 1}"
    carrier_iata = ''
    if flight_numbers:
        m_iata = re.match(r'^([A-Z0-9]{2})\b', flight_numbers[0].upper())
        if m_iata:
            carrier_iata = m_iata.group(1)

    layovers = []
    for ly in group.get('layovers') or []:
        if not isinstance(ly, dict):
            continue
        layovers.append({
            'airport': ly.get('id') or ly.get('name') or '',
            'name': ly.get('name') or '',
            'wait_minutes': _parse_int(ly.get('duration')),
            'overnight': bool(ly.get('overnight')),
        })

    stops_count = max(len(layovers), max(0, len(segs) - 1))
    total_dur = _parse_int(group.get('total_duration')) or sum(
        _parse_int(sg.get('duration')) or 0 for sg in segs
    )

    price_inr = _parse_int(group.get('price'))
    group_exts = [e for e in (group.get('extensions') or []) if isinstance(e, str)]
    for ext in group_exts:
        if any(k in ext.lower() for k in ('bag', 'carry-on', 'checked', 'luggage')) and ext not in baggage_notes:
            baggage_notes.append(ext)

    origin_code = dep_ap.get('id') or origin
    dest_code = arr_ap.get('id') or destination
    booking_info = get_official_booking_info(carrier_iata, primary_airline, origin_code, dest_code, departure)

    leg_obj = {
        'origin': origin_code,
        'origin_name': dep_ap.get('name') or origin_code,
        'destination': dest_code,
        'destination_name': arr_ap.get('name') or dest_code,
        'departing_at': _normalize_serpapi_dt(dep_ap.get('time')),
        'arriving_at': _normalize_serpapi_dt(arr_ap.get('time')),
        'duration_minutes': total_dur,
        'stops': stops_count,
        'layovers': layovers,
        'segments': [
            {
                'airline': sg.get('airline'),
                'airline_logo': sg.get('airline_logo'),
                'flight_number': sg.get('flight_number'),
                'airplane': sg.get('airplane'),
                'travel_class': sg.get('travel_class'),
                'legroom': sg.get('legroom'),
                'origin': (sg.get('departure_airport') or {}).get('id'),
                'origin_name': (sg.get('departure_airport') or {}).get('name'),
                'departing_at': _normalize_serpapi_dt((sg.get('departure_airport') or {}).get('time')),
                'destination': (sg.get('arrival_airport') or {}).get('id'),
                'destination_name': (sg.get('arrival_airport') or {}).get('name'),
                'arriving_at': _normalize_serpapi_dt((sg.get('arrival_airport') or {}).get('time')),
                'duration_minutes': _parse_int(sg.get('duration')),
            }
            for sg in segs
        ],
    }

    return {
        'id': f"serp_{'best' if is_best else 'other'}_{idx}_{'_'.join(flight_numbers) or origin_code}",
        'provider': 'serpapi',
        'is_best_flight': bool(is_best),
        'airline': airline_label,
        'airlines': airlines,
        'airline_iata': carrier_iata,
        'airline_logo': group.get('airline_logo') or first_seg.get('airline_logo'),
        'flight_numbers': flight_numbers,
        'cabin_class': cabin_class,
        'amount': price_inr,
        'currency': 'INR',
        'amount_inr': price_inr,
        'fx_source': 'INR Direct · SerpApi Google Flights',
        'duration_minutes': total_dur,
        'stops': stops_count,
        'layovers': layovers,
        'baggage': ' · '.join(baggage_notes) if baggage_notes else 'Verify baggage rules with airline',
        'extensions': group_exts[:4],
        'legs': [leg_obj],
        'departure_token': group.get('departure_token'),
        'booking_token': group.get('booking_token'),
        'booking_url': booking_info['url'],
        'booking_label': booking_info['airline_label'],
        'is_official_airline': booking_info['is_official_airline'],
        'fare_disclaimer': 'Use Booking Options for live partner links, or visit official airline site (fare not guaranteed on external site).',
    }


def _validate_flight_inputs(origin, destination, departure, return_date, adults, children, cabin_class):
    src = (origin or '').upper().strip()
    dst = (destination or '').upper().strip()
    if not re.fullmatch(r'[A-Z]{3}', src) or not re.fullmatch(r'[A-Z]{3}', dst) or src == dst:
        return None, 'Enter different 3-letter airport IATA codes (e.g. MAA, DEL, BOM).'
    cabin = (cabin_class or 'economy').strip().lower()
    if cabin not in TRAVEL_CLASS_MAP:
        return None, 'Unsupported travel class.'
    try:
        adults_i = int(adults or 1)
        children_i = int(children or 0)
        dep = date.fromisoformat(str(departure))
        ret = date.fromisoformat(str(return_date)) if return_date else None
        if dep < date.today() or (ret and ret < dep) or not (1 <= adults_i <= 9) or not (0 <= children_i <= 8) or (adults_i + children_i) > 9:
            raise ValueError()
    except (ValueError, TypeError):
        return None, 'Check travel dates and passenger counts (1–9 total).'

    return {
        'origin': src,
        'destination': dst,
        'departure': dep.isoformat(),
        'return_date': ret.isoformat() if ret else None,
        'adults': adults_i,
        'children': children_i,
        'cabin': cabin,
    }, None


def search_google_flights(origin, destination, departure, return_date=None, adults=1, children=0, cabin_class='economy', departure_token=None):
    """Primary live flight search using SerpApi Google Flights API."""
    clean, err = _validate_flight_inputs(origin, destination, departure, return_date, adults, children, cabin_class)
    if err:
        return {'status': 'invalid', 'error': err, 'offers': [], 'usage': get_serpapi_usage()}, 400

    trip_type = 1 if clean['return_date'] else 2
    params = {
        'engine': 'google_flights',
        'departure_id': clean['origin'],
        'arrival_id': clean['destination'],
        'outbound_date': clean['departure'],
        'type': trip_type,
        'adults': clean['adults'],
        'travel_class': TRAVEL_CLASS_MAP[clean['cabin']],
        'currency': 'INR',
        'gl': 'in',
        'hl': 'en',
    }
    if clean['return_date']:
        params['return_date'] = clean['return_date']
    if clean['children'] > 0:
        params['children'] = clean['children']
    if departure_token:
        params['departure_token'] = departure_token

    res = _serpapi_request(params, usage_bucket='token_calls' if departure_token else 'flight_calls')
    fetched_at = _stamp()
    if not res['ok']:
        return {
            'status': 'unavailable',
            'provider': 'serpapi',
            'configured': res['configured'],
            'error_type': res['error_type'],
            'error': res['error'],
            'source': 'SerpApi Google Flights',
            'offers': [],
            'usage': get_serpapi_usage(),
            'fetched_at': fetched_at,
        }, res['http_status']

    raw = res['data'] or {}
    best_raw = raw.get('best_flights') if isinstance(raw.get('best_flights'), list) else []
    other_raw = raw.get('other_flights') if isinstance(raw.get('other_flights'), list) else []

    offers = []
    for idx, grp in enumerate(best_raw):
        mapped = _map_serpapi_flight_group(
            grp,
            clean['destination'] if departure_token else clean['origin'],
            clean['origin'] if departure_token else clean['destination'],
            clean['return_date'] if departure_token else clean['departure'],
            clean['cabin'],
            True,
            idx,
        )
        if mapped:
            offers.append(mapped)

    for idx, grp in enumerate(other_raw):
        mapped = _map_serpapi_flight_group(
            grp,
            clean['destination'] if departure_token else clean['origin'],
            clean['origin'] if departure_token else clean['destination'],
            clean['return_date'] if departure_token else clean['departure'],
            clean['cabin'],
            False,
            idx,
        )
        if mapped:
            offers.append(mapped)

    search_meta = raw.get('search_metadata') or {}
    return {
        'status': 'live',
        'provider': 'serpapi',
        'configured': True,
        'cached': res['cached'],
        'source': 'SerpApi Google Flights',
        'trip_type': 'round_trip' if clean['return_date'] else 'one_way',
        'is_return_selection': bool(departure_token),
        'offers': offers,
        'best_count': len(best_raw),
        'other_count': len(other_raw),
        'price_insights': raw.get('price_insights'),
        'google_flights_url': search_meta.get('google_flights_url'),
        'usage': get_serpapi_usage(),
        'fetched_at': fetched_at,
    }, 200


def get_booking_options(booking_token):
    """Fetch SerpApi booking_options on explicit user request using booking_token."""
    tok = (booking_token or '').strip()
    if not tok:
        return {'status': 'invalid', 'error': 'booking_token is required.', 'booking_options': []}, 400

    res = _serpapi_request(
        {
            'engine': 'google_flights',
            'booking_token': tok,
            'currency': 'INR',
            'gl': 'in',
            'hl': 'en',
        },
        usage_bucket='token_calls',
    )
    fetched_at = _stamp()
    if not res['ok']:
        return {
            'status': 'unavailable',
            'configured': res['configured'],
            'error_type': res['error_type'],
            'error': res['error'],
            'booking_options': [],
            'usage': get_serpapi_usage(),
            'fetched_at': fetched_at,
        }, res['http_status']

    raw = res['data'] or {}
    raw_opts = raw.get('booking_options') if isinstance(raw.get('booking_options'), list) else []
    options = []

    def _safe_http(u):
        s = str(u or '').strip()
        return s if s.startswith(('https://', 'http://')) else None

    for item in raw_opts:
        if not isinstance(item, dict):
            continue
        tgt = item.get('together') or item
        if not isinstance(tgt, dict):
            continue
        br = tgt.get('booking_request') or {}
        url = _safe_http(br.get('url'))
        options.append({
            'book_with': tgt.get('book_with') or 'Booking Partner',
            'is_airline': bool(tgt.get('airline')),
            'airline_logos': tgt.get('airline_logos') or [],
            'price_inr': _parse_int(tgt.get('price')),
            'option_title': tgt.get('option_title') or '',
            'extensions': [e for e in (tgt.get('extensions') or []) if isinstance(e, str)][:4],
            'baggage_prices': tgt.get('baggage_prices') or [],
            'booking_url': url,
            'booking_post_data': br.get('post_data'),
            'booking_phone': tgt.get('booking_phone'),
        })

    return {
        'status': 'live',
        'provider': 'serpapi',
        'cached': res['cached'],
        'source': 'SerpApi Google Flights Booking Options',
        'booking_options': options,
        'selected_flights': raw.get('selected_flights') or [],
        'google_flights_url': (raw.get('search_metadata') or {}).get('google_flights_url'),
        'usage': get_serpapi_usage(),
        'fetched_at': fetched_at,
    }, 200


def search_google_hotels(
    query,
    check_in_date,
    check_out_date,
    adults=2,
    children=0,
    min_price=None,
    max_price=None,
    sort_by=None,
):
    """Search real accommodations using SerpApi Google Hotels API (engine=google_hotels)."""
    q = (query or '').strip()
    if len(q) < 2 or len(q) > 160:
        return {'status': 'invalid', 'error': 'Enter a valid destination or hotel query.', 'hotels': [], 'usage': get_serpapi_usage()}, 400
    try:
        cin = date.fromisoformat(str(check_in_date))
        cout = date.fromisoformat(str(check_out_date))
        adults_i = int(adults or 2)
        children_i = int(children or 0)
        if cin < date.today() or cout <= cin or not (1 <= adults_i <= 9) or not (0 <= children_i <= 6):
            raise ValueError()
    except (ValueError, TypeError):
        return {
            'status': 'invalid',
            'error': 'Check-in must be today or later and check-out must be after check-in.',
            'hotels': [],
            'usage': get_serpapi_usage(),
        }, 400

    nights = max(1, (cout - cin).days)
    params = {
        'engine': 'google_hotels',
        'q': q if 'hotel' in q.lower() or 'stay' in q.lower() or 'resort' in q.lower() else f'{q} hotels',
        'check_in_date': cin.isoformat(),
        'check_out_date': cout.isoformat(),
        'adults': adults_i,
        'currency': 'INR',
        'gl': 'in',
        'hl': 'en',
    }
    if children_i > 0:
        params['children'] = children_i
    if min_price is not None and _parse_int(min_price):
        params['min_price'] = _parse_int(min_price)
    if max_price is not None and _parse_int(max_price):
        params['max_price'] = _parse_int(max_price)
    if sort_by in ('3', '8', '13', 3, 8, 13):
        params['sort_by'] = int(sort_by)

    res = _serpapi_request(params, usage_bucket='hotel_calls')
    fetched_at = _stamp()
    if not res['ok']:
        return {
            'status': 'unavailable',
            'provider': 'serpapi',
            'configured': res['configured'],
            'error_type': res['error_type'],
            'error': res['error'],
            'source': 'SerpApi Google Hotels',
            'hotels': [],
            'usage': get_serpapi_usage(),
            'fetched_at': fetched_at,
        }, res['http_status']

    raw = res['data'] or {}
    props = raw.get('properties') if isinstance(raw.get('properties'), list) else []
    hotels = []

    for idx, prop in enumerate(props[:24]):
        if not isinstance(prop, dict) or not prop.get('name'):
            continue
        rpn = prop.get('rate_per_night') or {}
        tr = prop.get('total_rate') or {}

        nightly_inr = (
            _parse_int(rpn.get('extracted_lowest'))
            or _parse_int(rpn.get('extracted_display_price'))
            or _parse_int(rpn.get('lowest'))
        )
        total_inr = (
            _parse_int(tr.get('extracted_lowest'))
            or _parse_int(tr.get('extracted_after_taxes_fees'))
            or _parse_int(tr.get('extracted_display_price'))
            or _parse_int(tr.get('lowest'))
        )
        if total_inr is None and nightly_inr is not None:
            total_inr = nightly_inr * nights

        images = []
        for im in prop.get('images') or []:
            if isinstance(im, dict):
                u = im.get('original_image') or im.get('thumbnail')
                if isinstance(u, str) and u.startswith(('https://', 'http://')):
                    images.append(u)
        primary_photo = images[0] if images else (
            prop.get('thumbnail') if isinstance(prop.get('thumbnail'), str) and prop.get('thumbnail', '').startswith(('https://', 'http://')) else None
        )

        gps = prop.get('gps_coordinates') or {}
        raw_link = prop.get('link') or ''
        safe_link = raw_link if isinstance(raw_link, str) and raw_link.startswith(('https://', 'http://')) else None

        nearby_places = [
            f"{np.get('name')} ({np.get('transportations', [{}])[0].get('duration', '')})".strip(' ()')
            for np in (prop.get('nearby_places') or [])[:3]
            if isinstance(np, dict) and np.get('name')
        ]

        hotels.append({
            'id': prop.get('property_token') or f'hotel_{idx}_{prop["name"][:18]}',
            'name': prop['name'],
            'accommodation_type': prop.get('type') or 'Hotel',
            'hotel_class': prop.get('extracted_hotel_class') or _parse_int(prop.get('hotel_class')),
            'description': prop.get('description') or '',
            'location': ', '.join(nearby_places[:2]) if nearby_places else q,
            'nearby_places': nearby_places,
            'latitude': gps.get('latitude'),
            'longitude': gps.get('longitude'),
            'photo': primary_photo,
            'images': images[:4],
            'nightly_inr': nightly_inr,
            'total_inr': total_inr,
            'nightly_display': rpn.get('lowest') or rpn.get('display_price') or (f'₹{nightly_inr:,}' if nightly_inr else None),
            'total_display': tr.get('lowest') or tr.get('display_price') or (f'₹{total_inr:,}' if total_inr else None),
            'currency': 'INR',
            'nights': nights,
            'check_in_date': cin.isoformat(),
            'check_out_date': cout.isoformat(),
            'rating': prop.get('overall_rating'),
            'reviews': prop.get('reviews'),
            'amenities': [a for a in (prop.get('amenities') or []) if isinstance(a, str)][:14],
            'check_in_time': prop.get('check_in_time'),
            'check_out_time': prop.get('check_out_time'),
            'booking_url': safe_link,
            'source': 'SerpApi Google Hotels',
            'status': 'live',
        })

    return {
        'status': 'live',
        'provider': 'serpapi',
        'configured': True,
        'cached': res['cached'],
        'source': 'SerpApi Google Hotels',
        'query': q,
        'check_in_date': cin.isoformat(),
        'check_out_date': cout.isoformat(),
        'nights': nights,
        'hotels': hotels,
        'search_url': (raw.get('search_metadata') or {}).get('google_hotels_url'),
        'usage': get_serpapi_usage(),
        'fetched_at': fetched_at,
    }, 200
