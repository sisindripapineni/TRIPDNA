from flask import Blueprint, request, jsonify
from services.weather_service import get_live_weather
from services.places_service import fetch_live_places

weather_bp = Blueprint('weather', __name__)


@weather_bp.route('/weather', methods=['GET'])
def get_weather():
    city = request.args.get('city', '').strip() or None
    lat_raw = request.args.get('lat')
    lon_raw = request.args.get('lon')
    lat = request.args.get('lat', type=float)
    lon = request.args.get('lon', type=float)

    if (lat_raw is not None and lat is None) or (lon_raw is not None and lon is None):
        return jsonify({
            'status': 'unavailable',
            'error_type': 'invalid_location',
            'error': 'Invalid coordinate format.',
            'temp_c': None,
        }), 400
    if (lat is None) != (lon is None):
        return jsonify({
            'status': 'unavailable',
            'error_type': 'invalid_location',
            'error': 'Provide both lat and lon coordinates.',
            'temp_c': None,
        }), 400
    if lat is not None and not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return jsonify({
            'status': 'unavailable',
            'error_type': 'invalid_location',
            'error': 'Coordinates out of range.',
            'temp_c': None,
        }), 400
    if 'city' in request.args and not city and lat is None:
        return jsonify({
            'status': 'unavailable',
            'error_type': 'invalid_location',
            'error': 'Destination name or coordinates are required.',
            'temp_c': None,
        }), 400

    weather_data = get_live_weather(city_name=city or ('Bali' if lat is None else None), lat=lat, lon=lon)
    return jsonify(weather_data), 200


@weather_bp.route('/places/geocode', methods=['GET'])
def geocode_place():
    city = request.args.get('city', 'Bali')
    place_data = fetch_live_places(city)
    return jsonify(place_data), 200
