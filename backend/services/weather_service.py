import os
import json
import urllib.request
import urllib.parse
from config import Config

OPENWEATHER_API_KEY = os.environ.get('OPENWEATHER_API_KEY', None)

def get_live_weather(city_name, lat=None, lon=None):
    """
    Fetches real-time weather using OpenWeather API if API key is available.
    Otherwise returns fallback realistic weather data based on city/lat.
    """
    if OPENWEATHER_API_KEY:
        try:
            if lat is not None and lon is not None:
                url = f"https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={OPENWEATHER_API_KEY}&units=metric"
            else:
                encoded_city = urllib.parse.quote(city_name)
                url = f"https://api.openweathermap.org/data/2.5/weather?q={encoded_city}&appid={OPENWEATHER_API_KEY}&units=metric"
            
            req = urllib.request.Request(url, headers={'User-Agent': 'TripDNA/1.0'})
            with urllib.request.urlopen(req, timeout=4) as response:
                if response.status == 200:
                    data = json.loads(response.read().decode('utf-8'))
                    return {
                        'temp_c': round(data['main']['temp']),
                        'condition': data['weather'][0]['main'],
                        'description': data['weather'][0]['description'].capitalize(),
                        'humidity': data['main']['humidity'],
                        'wind_kmh': round(data['wind']['speed'] * 3.6),
                        'icon': f"https://openweathermap.org/img/wn/{data['weather'][0]['icon']}@2x.png",
                        'source': 'open_weather_live'
                    }
        except Exception as e:
            print(f"OpenWeather API exception: {e}")

    # Realistic Fallback Engine based on destination names
    city_lower = (city_name or '').lower()
    if any(k in city_lower for k in ['bali', 'maldives', 'goa', 'phuket', 'miami', 'hawaii']):
        temp, condition, desc, humidity, icon_code = 29, 'Tropical Sun', 'Warm & Sunny Sea Breeze', 78, '01d'
    elif any(k in city_lower for k in ['swiss', 'zermatt', 'manali', 'aspen', 'kyoto']):
        temp, condition, desc, humidity, icon_code = 14, 'Pleasant Alpine', 'Cool mountain breeze', 55, '02d'
    elif any(k in city_lower for k in ['paris', 'rome', 'santorini', 'tokyo', 'barcelona']):
        temp, condition, desc, humidity, icon_code = 22, 'Clear Sky', 'Perfect sightseeing weather', 60, '01d'
    else:
        temp, condition, desc, humidity, icon_code = 25, 'Sunny', 'Great day for exploring', 65, '01d'

    return {
        'temp_c': temp,
        'condition': condition,
        'description': desc,
        'humidity': humidity,
        'wind_kmh': 12,
        'icon': f"https://openweathermap.org/img/wn/{icon_code}@2x.png",
        'source': 'simulated_fallback'
    }
