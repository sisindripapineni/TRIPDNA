"""Coordinate-first OpenWeather integration with catalog/Google Places/OpenWeather geocoding,
per-location caching, and explicit error classification."""
import os
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import json

from services.travel_providers import key, fetch, stamp, ProviderError
from services.search_utils import expand_query_terms

# Location-specific caches (TTL: 10 minutes for weather, 24 hours for resolved coordinates)
_WEATHER_CACHE = {}
_GEO_CACHE = {}
WEATHER_CACHE_TTL_SECONDS = 600
GEO_CACHE_TTL_SECONDS = 86400


def clear_weather_cache():
    _WEATHER_CACHE.clear()
    _GEO_CACHE.clear()


def _valid_coords(lat, lon):
    try:
        la = float(lat)
        lo = float(lon)
    except (TypeError, ValueError):
        return False
    if not (-90.0 <= la <= 90.0 and -180.0 <= lo <= 180.0):
        return False
    if la == 0.0 and lo == 0.0:
        return False
    return True


def _extract_candidate_names(raw_name):
    raw = (raw_name or '').strip()
    if not raw:
        return []
    candidates = [raw]
    # Extract parenthetical names e.g. "Kerala Backwaters (Alleppey)" -> "Alleppey"
    parens = re.findall(r'\(([^)]+)\)', raw)
    for p_txt in parens:
        p_clean = p_txt.strip()
        if p_clean:
            candidates.append(p_clean)
    # Strip parenthetical e.g. "Ooty (Udhagamandalam)" -> "Ooty"
    stripped = re.sub(r'\s*\([^)]*\)\s*', ' ', raw).strip()
    if stripped and stripped not in candidates:
        candidates.append(stripped)
    # First comma segment e.g. "Munnar, Kerala, India" -> "Munnar"
    first_seg = raw.split(',')[0].strip()
    if first_seg and first_seg not in candidates:
        candidates.append(first_seg)
    first_stripped = stripped.split(',')[0].strip()
    if first_stripped and first_stripped not in candidates:
        candidates.append(first_stripped)

    expanded = []
    for c in candidates:
        for t in expand_query_terms(c):
            if t not in expanded:
                expanded.append(t)
    return expanded


def _lookup_catalog_coords(city_name):
    """Resolve verified coordinates from the local 553-destination catalog without network calls."""
    try:
        from models import Destination
        from sqlalchemy import or_

        terms = _extract_candidate_names(city_name)
        if not terms:
            return None

        # Prefer exact/prefix destination name matches first, then state match (e.g. "Ladakh" -> "Leh")
        for term in terms:
            exact = Destination.query.filter(Destination.name.ilike(term)).first()
            if exact and _valid_coords(exact.latitude, exact.longitude):
                return exact.latitude, exact.longitude, exact.name, 'catalog'

        for term in terms:
            like = f'%{term}%'
            partial = Destination.query.filter(
                or_(Destination.name.ilike(like), Destination.tags.ilike(like))
            ).first()
            if partial and _valid_coords(partial.latitude, partial.longitude):
                return partial.latitude, partial.longitude, partial.name, 'catalog'

        for term in terms:
            by_state = Destination.query.filter(Destination.state.ilike(f'%{term}%')).first()
            if by_state and _valid_coords(by_state.latitude, by_state.longitude):
                return by_state.latitude, by_state.longitude, by_state.name, 'catalog'
    except Exception:
        # Outside Flask app context (e.g. offline unit tests)
        return None
    return None


def _lookup_google_places_coords(city_name):
    """Fallback coordinate lookup via Google Places when not in local catalog."""
    try:
        from services import travel_providers as p
        res = p.places(city_name, category='destination')
        for pl in res.get('places') or []:
            if _valid_coords(pl.get('lat'), pl.get('lon')):
                return float(pl['lat']), float(pl['lon']), pl.get('name') or city_name, 'google_places'
    except Exception:
        return None
    return None


def _lookup_openweather_geocode(city_name, appid):
    """Fallback coordinate lookup via OpenWeather Geocoding API (zero extra keys)."""
    if not appid or appid == 'fixture':
        return None
    candidates = []
    raw = (city_name or '').strip()
    if raw:
        candidates.append(raw)
    stripped = re.sub(r'\s*\([^)]*\)\s*', ' ', raw).strip()
    if stripped and stripped not in candidates:
        candidates.append(stripped)
    for parens in re.findall(r'\(([^)]+)\)', raw):
        if parens.strip() and parens.strip() not in candidates:
            candidates.append(parens.strip())

    for cand in candidates:
        try:
            url = 'https://api.openweathermap.org/geo/1.0/direct?' + urlencode({
                'q': cand,
                'limit': 1,
                'appid': appid,
            })
            req = Request(url, headers={'Accept': 'application/json', 'User-Agent': 'TripDNA/2.0'})
            with urlopen(req, timeout=6) as resp:
                rows = json.load(resp)
            if isinstance(rows, list) and rows:
                r0 = rows[0]
                if _valid_coords(r0.get('lat'), r0.get('lon')):
                    return float(r0['lat']), float(r0['lon']), r0.get('name') or cand, 'openweather_geocoding'
        except HTTPError as exc:
            if exc.code == 429:
                raise ProviderError('openweather', 'API quota exceeded.', 429) from None
            if exc.code in (401, 403):
                raise ProviderError('openweather', 'API credential rejected.', exc.code) from None
        except (URLError, TimeoutError, ValueError, OSError):
            raise ProviderError('openweather', 'Weather geocoding network error.', 503) from None
    return None


def _error_payload(error_type, description, city_name=None):
    return {
        'temp_c': None,
        'feels_like_c': None,
        'condition': None,
        'description': description,
        'humidity': None,
        'wind_kmh': None,
        'icon': None,
        'location_name': city_name,
        'resolved_coords': None,
        'coord_source': None,
        'source': 'unavailable',
        'status': 'unavailable',
        'error_type': error_type,
        'error': description,
        'fetched_at': stamp(),
    }


def _classify_provider_error(exc):
    msg = (getattr(exc, 'message', '') or str(exc)).lower()
    code = getattr(exc, 'status', None)
    if 'credential not configured' in msg or 'not configured' in msg:
        return 'not_configured', 'OpenWeather API key is not configured.'
    if 'credential rejected' in msg or code in (401, 403):
        return 'not_configured', 'OpenWeather API credential was rejected.'
    if 'quota' in msg or '429' in msg or code == 429:
        return 'quota_exceeded', 'OpenWeather API quota exceeded. Please retry shortly.'
    if 'connection' in msg or 'timeout' in msg or 'network' in msg:
        return 'network_error', 'Unable to reach OpenWeather service. Check network connection.'
    if 'provider rejected' in msg or 'not found' in msg or '404' in msg or code == 404:
        return 'invalid_location', 'Location could not be found by weather provider.'
    return 'unavailable', getattr(exc, 'message', 'Weather service unavailable.')


def get_live_weather(city_name=None, lat=None, lon=None):
    try:
        appid = key('OPENWEATHER_API_KEY', 'openweather')
    except ProviderError as exc:
        err_type, err_msg = _classify_provider_error(exc)
        return _error_payload(err_type, err_msg, city_name)

    use_cache = appid != 'fixture'
    now = time.time()

    # Validate explicit coordinates if supplied
    if (lat is None) != (lon is None):
        return _error_payload('invalid_location', 'Both latitude and longitude are required.', city_name)
    if lat is not None and lon is not None and not _valid_coords(lat, lon):
        return _error_payload('invalid_location', 'Invalid latitude or longitude coordinates.', city_name)

    resolved_lat = float(lat) if lat is not None else None
    resolved_lon = float(lon) if lon is not None else None
    resolved_label = (city_name or '').strip() or None
    coord_source = 'request_coords' if resolved_lat is not None else None

    if resolved_lat is None:
        if not resolved_label:
            return _error_payload('invalid_location', 'Destination name or coordinates are required.')
        geo_key = resolved_label.lower()
        cached_geo = _GEO_CACHE.get(geo_key) if use_cache else None
        if cached_geo and (now - cached_geo['ts']) < GEO_CACHE_TTL_SECONDS:
            resolved_lat, resolved_lon, resolved_label, coord_source = cached_geo['val']
        else:
            found = _lookup_catalog_coords(resolved_label)
            if not found and appid != 'fixture':
                found = _lookup_google_places_coords(resolved_label)
            if not found and appid != 'fixture':
                try:
                    found = _lookup_openweather_geocode(resolved_label, appid)
                except ProviderError as exc:
                    err_type, err_msg = _classify_provider_error(exc)
                    return _error_payload(err_type, err_msg, resolved_label)
            if found:
                resolved_lat, resolved_lon, resolved_label, coord_source = found
                if use_cache:
                    _GEO_CACHE[geo_key] = {'val': found, 'ts': now}

    # Check coordinate-keyed weather cache (prevents cross-destination contamination)
    if use_cache and resolved_lat is not None and resolved_lon is not None:
        w_key = f'coord:{round(resolved_lat, 3)}:{round(resolved_lon, 3)}'
        cached_w = _WEATHER_CACHE.get(w_key)
        if cached_w and (now - cached_w['ts']) < WEATHER_CACHE_TTL_SECONDS:
            return {**cached_w['payload'], 'cached': True}

    args = {'units': 'metric', 'appid': appid}
    if resolved_lat is not None and resolved_lon is not None:
        args.update(lat=resolved_lat, lon=resolved_lon)
    elif resolved_label and appid == 'fixture':
        # Offline fixture bypass only (live traffic always resolves coordinates first)
        args['q'] = resolved_label
    else:
        return _error_payload('invalid_location', f'Could not resolve coordinates for "{resolved_label or city_name}".', city_name)

    try:
        data = fetch(
            'openweather',
            'https://api.openweathermap.org/data/2.5/weather?' + urlencode(args),
            timeout=8,
        )
        w = data['weather'][0]
        main = data['main']
        wind = data.get('wind') or {}
        feels = main.get('feels_like') if main.get('feels_like') is not None else main['temp']
        coord_out = data.get('coord') or {}
        final_lat = resolved_lat if resolved_lat is not None else coord_out.get('lat')
        final_lon = resolved_lon if resolved_lon is not None else coord_out.get('lon')

        payload = {
            'temp_c': round(main['temp']),
            'feels_like_c': round(feels),
            'condition': w['main'],
            'description': w['description'].capitalize(),
            'humidity': main['humidity'],
            'wind_kmh': round((wind.get('speed') or 0) * 3.6),
            'icon': f"https://openweathermap.org/img/wn/{w['icon']}@2x.png",
            'location_name': data.get('name') or resolved_label,
            'resolved_coords': (
                {'lat': round(float(final_lat), 4), 'lon': round(float(final_lon), 4)}
                if final_lat is not None and final_lon is not None
                else None
            ),
            'coord_source': coord_source or 'openweather',
            'source': 'open_weather_live',
            'status': 'live',
            'cached': False,
            'fetched_at': stamp(),
            'observed_at': data.get('dt'),
            'timezone_offset': data.get('timezone'),
        }

        if use_cache and final_lat is not None and final_lon is not None:
            w_key = f'coord:{round(float(final_lat), 3)}:{round(float(final_lon), 3)}'
            _WEATHER_CACHE[w_key] = {'payload': payload, 'ts': now}
        return payload
    except ProviderError as exc:
        err_type, err_msg = _classify_provider_error(exc)
        return _error_payload(err_type, err_msg, resolved_label or city_name)
    except (KeyError, IndexError, TypeError, ValueError):
        return _error_payload('invalid_location', 'Location weather data unavailable.', resolved_label or city_name)
