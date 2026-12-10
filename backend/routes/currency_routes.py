import json
import time
import urllib.request
from flask import Blueprint, request, jsonify

currency_bp = Blueprint('currency', __name__)

# In-memory cache keyed by base currency (TTL 1 hour)
_RATES_CACHE = {}
CACHE_TTL_SECONDS = 3600

# CBUAE maintains an official fixed peg of 3.6725 AED per 1 USD.
# Frankfurter (ECB) does not publish AED, so AED is transparently separated.
AED_USD_PEG = 3.6725


@currency_bp.route('/currency/rates', methods=['GET'])
def get_exchange_rates():
    base = (request.args.get('base') or 'USD').upper().strip()
    now = time.time()

    cached = _RATES_CACHE.get(base)
    if cached and (now - cached['fetched_at']) < CACHE_TTL_SECONDS:
        payload = dict(cached['payload'])
        payload['status'] = 'cached'
        return jsonify(payload), 200

    try:
        url = f"https://api.frankfurter.app/latest?from={base}"
        req = urllib.request.Request(url, headers={'User-Agent': 'TripDNA-Currency/2.0'})
        with urllib.request.urlopen(req, timeout=6) as response:
            raw = json.loads(response.read().decode('utf-8'))

        rates = dict(raw.get('rates', {}))
        rates[base] = 1.0

        # Compute AED via official USD peg when base is USD or when USD rate is present
        aed_info = None
        if base == 'USD':
            rates['AED'] = AED_USD_PEG
            aed_info = {'rate': AED_USD_PEG, 'source': 'CBUAE Fixed USD Peg (3.6725)'}
        elif 'USD' in rates:
            aed_rate = round(rates['USD'] * AED_USD_PEG, 6)
            rates['AED'] = aed_rate
            aed_info = {'rate': aed_rate, 'source': 'Frankfurter USD cross × CBUAE Fixed Peg (3.6725)'}

        payload = {
            'base': base,
            'rates': rates,
            'effective_date': raw.get('date'),
            'source': 'Frankfurter (European Central Bank)',
            'aed_reference': aed_info,
            'status': 'live',
        }
        _RATES_CACHE[base] = {'fetched_at': now, 'payload': payload}
        return jsonify(payload), 200
    except Exception as exc:
        if cached:
            payload = dict(cached['payload'])
            payload['status'] = 'cached'
            return jsonify(payload), 200

        return jsonify({
            'base': base,
            'rates': {base: 1.0},
            'effective_date': None,
            'source': 'Frankfurter API unreachable',
            'status': 'unavailable',
            'error': 'Currency service unavailable',
        }), 503
