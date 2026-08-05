from flask import Blueprint, request, jsonify
from services.weather_service import get_live_weather
from services.places_service import fetch_live_places

weather_bp = Blueprint('weather', __name__)

@weather_bp.route('/weather', methods=['GET'])
def get_weather():
    city = request.args.get('city', 'Bali')
    lat = request.args.get('lat', type=float)
    lon = request.args.get('lon', type=float)
    weather_data = get_live_weather(city_name=city, lat=lat, lon=lon)
    return jsonify(weather_data), 200

@weather_bp.route('/places/geocode', methods=['GET'])
def geocode_place():
    city = request.args.get('city', 'Bali')
    place_data = fetch_live_places(city)
    return jsonify(place_data), 200
