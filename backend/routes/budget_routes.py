from flask import Blueprint, request, jsonify
from routes.destination_routes import get_destination_cost_by_name
from math import ceil, isfinite

budget_bp = Blueprint('budget', __name__)

@budget_bp.route('/budget/calculate', methods=['POST'])
def calculate_budget():
    data = request.get_json() or {}
    try:
        total_budget=float(data.get('budget',1500));num_people=int(data.get('num_people',2));num_days=int(data.get('num_days',5))
        if not isfinite(total_budget) or not 0<=total_budget<=1e9 or not 1<=num_people<=30 or not 1<=num_days<=60:raise ValueError()
    except (TypeError,ValueError):return jsonify(error='Invalid budget or trip length.'),400

    transport_mode = data.get('transport_mode', 'Flight')
    hotel_category = data.get('hotel_category', 'Standard')
    food_pref = data.get('food_pref', 'Mid-Range Diners')

    # Multipliers
    t_rate = 250 if transport_mode == 'Flight' else (120 if transport_mode == 'Train' else 80)
    h_rate = 180 if hotel_category == 'Luxury' else (90 if hotel_category == 'Standard' else 45)
    f_rate = 70 if food_pref == 'Fine Dining' else (40 if food_pref == 'Mid-Range Diners' else 20)

    destination=str(data.get('destination','')).strip()
    dest_info = get_destination_cost_by_name(destination) if destination else None
    # Approximation using independently curated daily cost, not live fare/room inventory.
    factor=max(.2,min(5,dest_info[1]/100)) if dest_info else 1
    transport_cost = t_rate * num_people
    hotel_cost = round(h_rate * max(0,num_days-1) * ceil(num_people/2) * factor,2)
    food_cost = round(f_rate * num_people * num_days * factor,2)
    activity_cost = round(35 * num_people * num_days * factor,2)
    shopping_cost = round(25 * num_people * num_days * factor,2)

    total_cost = transport_cost + hotel_cost + food_cost + activity_cost + shopping_cost
    remaining_budget = total_budget - total_cost

    return jsonify({
        'status':'estimated', 'source':'Catalog-based planning estimate' if dest_info else 'Generic planning estimate', 'destination':dest_info[0] if dest_info else None, 'currency':'USD',
        'input': {
            'total_budget': total_budget,
            'num_people': num_people,
            'num_days': num_days,
            'transport_mode': transport_mode,
            'hotel_category': hotel_category,
            'food_pref': food_pref
        },
        'breakdown': {
            'transport_cost': transport_cost,
            'hotel_cost': hotel_cost,
            'food_cost': food_cost,
            'activity_cost': activity_cost,
            'shopping_cost': shopping_cost,
            'total_cost': total_cost,
            'remaining_budget': remaining_budget,
            'is_over_budget': remaining_budget < 0
        },
        'percentages': {
            'Transport': round((transport_cost / total_cost) * 100, 1) if total_cost > 0 else 0,
            'Hotel': round((hotel_cost / total_cost) * 100, 1) if total_cost > 0 else 0,
            'Food': round((food_cost / total_cost) * 100, 1) if total_cost > 0 else 0,
            'Activities': round((activity_cost / total_cost) * 100, 1) if total_cost > 0 else 0,
            'Shopping': round((shopping_cost / total_cost) * 100, 1) if total_cost > 0 else 0
        }
    }), 200
