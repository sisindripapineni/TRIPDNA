import json
import urllib.request
from flask import Blueprint, request, jsonify
from config import Config

chatbot_bp = Blueprint('chatbot', __name__)

def ask_gemini_api(user_message):
    if not Config.GEMINI_API_KEY:
        return None
    try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={Config.GEMINI_API_KEY}"
        payload = {
            "contents": [{
                "parts": [{
                    "text": f"You are DNA Bot, an expert AI travel concierge for TripDNA. Keep responses helpful, concise, well-formatted with markdown and bullet points. User query: {user_message}"
                }]
            }]
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'}
        )
        with urllib.request.urlopen(req, timeout=5) as response:
            res_data = json.loads(response.read().decode('utf-8'))
            candidates = res_data.get('candidates', [])
            if candidates:
                parts = candidates[0].get('content', {}).get('parts', [])
                if parts:
                    return parts[0].get('text')
    except Exception as e:
        print(f"Gemini API Exception: {e}")
    return None

@chatbot_bp.route('/chatbot/ask', methods=['GET', 'POST'])
def chatbot_ask():
    if request.method == 'POST':
        data = request.get_json() or {}
        message = data.get('message', '').strip()
    else:
        message = request.args.get('message', '').strip()

    if not message:
        return jsonify({'reply': 'Hello! I am DNA Bot, your AI travel concierge. Ask me anything about destinations, budget planning, itineraries, packing, or local tips!'}), 200

    # Try live Gemini AI response if API key is provided
    gemini_reply = ask_gemini_api(message)
    if gemini_reply:
        return jsonify({'user_message': message, 'reply': gemini_reply, 'source': 'gemini_ai'}), 200

    msg_lower = message.lower()

    # Rule-based intelligent travel concierge response engine
    if 'budget' in msg_lower or 'cheap' in msg_lower or 'cost' in msg_lower:
        reply = "💡 **TripDNA Budget Tip**: For a budget-friendly trip under $500, consider Bali (Indonesia) or Manali (India). Accommodation averages $35-$45/day and local street food is under $10/day!"
    elif 'pack' in msg_lower or 'checklist' in msg_lower or 'luggage' in msg_lower:
        reply = "🧳 **TripDNA Packing Guide**: Essential packing items include Passport & Visa copies, Universal Adapter & Power Bank, Sunscreen & UV Sunglasses, First Aid Kit, and comfortable walking shoes."
    elif 'beach' in msg_lower or 'sea' in msg_lower or 'island' in msg_lower:
        reply = "🏖️ **Top Beach Recommendations**: Santorini (Greece) for scenic sunsets & luxury villas, Bali (Indonesia) for surfing & tropical vibes, or Maui (Hawaii) for pristine volcanic coastlines."
    elif 'mountain' in msg_lower or 'snow' in msg_lower or 'hill' in msg_lower:
        reply = "🏔️ **Top Alpine Destinations**: Swiss Alps (Zermatt) for world-class skiing under the Matterhorn, Kyoto for serene mountain temples, or Manali (Himachal) for snowy adventure trails."
    elif 'emergency' in msg_lower or 'help' in msg_lower or 'safety' in msg_lower:
        reply = "🚨 **Travel Emergency Advice**: Always keep digital copies of your passport and travel insurance on your phone. Save local embassy emergency numbers and activate international roaming or a local eSIM immediately."
    elif 'food' in msg_lower or 'eat' in msg_lower or 'cuisine' in msg_lower:
        reply = "🍜 **Foodie Destinations**: Kyoto (Japan) for traditional Kaiseki & Fire Ramen, Amalfi Coast (Italy) for fresh Mediterranean seafood, and Bali for organic raw vegan cafes!"
    elif 'hotel' in msg_lower or 'stay' in msg_lower or 'resort' in msg_lower:
        reply = "🏨 **Stay Finder Tip**: Head over to our **Stays & Dining** section on TripDNA to filter top-rated luxury resorts, boutique villas, and budget-friendly eco-lodges!"
    elif 'itinerary' in msg_lower or 'plan' in msg_lower or 'schedule' in msg_lower:
        reply = "🗺️ **Smart Itinerary Generation**: TripDNA dynamically constructs 3-day to 14-day daily schedules complete with morning, afternoon, and evening activities tailored to your pace."
    else:
        reply = f"✈️ I analyzed your request about '{message}'. TripDNA recommends running our **AI Match Questionnaire** (`/recommend`) to generate a personalized 99% match itinerary tailored to your travel style!"

    return jsonify({
        'user_message': message,
        'reply': reply,
        'source': 'knowledge_engine'
    }), 200

