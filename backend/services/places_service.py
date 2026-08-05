import os
import json
import urllib.request
import urllib.parse

def fetch_live_places(destination_name, category='attraction'):
    """
    Simulates / fetches live location points of interest.
    """
    # OpenStreetMap Nominatim Geocoding API (Free Public API)
    try:
        encoded = urllib.parse.quote(destination_name)
        url = f"https://nominatim.openstreetmap.org/search?q={encoded}&format=json&limit=1"
        req = urllib.request.Request(url, headers={'User-Agent': 'TripDNA-TravelApp/1.0'})
        with urllib.request.urlopen(req, timeout=3) as response:
            if response.status == 200:
                data = json.loads(response.read().decode('utf-8'))
                if data:
                    lat = float(data[0]['lat'])
                    lon = float(data[0]['lon'])
                    display_name = data[0]['display_name']
                    return {
                        'name': destination_name,
                        'display_name': display_name,
                        'lat': lat,
                        'lon': lon,
                        'source': 'openstreetmap_live'
                    }
    except Exception as e:
        print(f"Places geocoding exception: {e}")

    return {
        'name': destination_name,
        'lat': 0.0,
        'lon': 0.0,
        'source': 'fallback'
    }
