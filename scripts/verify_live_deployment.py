"""Low-volume read/smoke verification of deployed TripDNA production web & API endpoints.

Never performs high-concurrency or abusive load tests against live Render or GitHub Pages.
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
REPORTS_DIR = ROOT / 'reports'
REPORTS_DIR.mkdir(parents=True, exist_ok=True)


def _fetch(url: str, method: str = 'GET', payload: dict | None = None, headers: dict | None = None, timeout: int = 45) -> tuple[int, str]:
    req_headers = {'Accept': 'application/json', **(headers or {})}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode('utf-8')
        req_headers['Content-Type'] = 'application/json'
    req = Request(url, data=data, headers=req_headers, method=method)
    for attempt in range(2):
        try:
            with urlopen(req, timeout=timeout) as resp:
                return resp.status, resp.read().decode('utf-8', errors='replace')
        except HTTPError as exc:
            return exc.code, exc.read().decode('utf-8', errors='replace')
        except TimeoutError:
            if attempt == 0:
                continue
            return 504, 'Request timed out'
    return 504, 'Request timed out'


def main() -> int:
    web_url = os.getenv('TRIPDNA_E2E_WEB_URL', 'https://sisindripapineni.github.io/TRIPDNA/').strip()
    api_base = os.getenv('TRIPDNA_PROD_API_URL', 'https://tripdna-backend-vift.onrender.com/api').strip().rstrip('/')
    email = os.getenv('TRIPDNA_E2E_USER_EMAIL', '').strip()
    password = os.getenv('TRIPDNA_E2E_USER_PASS', '').strip()

    checks = []
    status_web, body_web = _fetch(web_url)
    checks.append({
        'name': 'Live GitHub Pages HTML',
        'url': web_url,
        'status': status_web,
        'ok': status_web == 200 and 'TripDNA' in body_web,
    })

    status_health, body_health = _fetch(f"{api_base}/health", timeout=65)
    health_ok = False
    try:
        health_json = json.loads(body_health)
        health_ok = status_health == 200 and health_json.get('status') == 'healthy' and health_json.get('database') == 'connected'
    except Exception:
        health_json = {}
    checks.append({
        'name': 'Live Render API Health + Supabase DB',
        'url': f"{api_base}/health",
        'status': status_health,
        'ok': health_ok,
    })

    for name, path, token in (
        ('Public Catalog Endpoint', '/destinations?page=1&limit=5&scope=india_first', 'destinations'),
        ('Universal Autocomplete', '/destinations/autocomplete?q=Munnar&include_places=0', 'Munnar'),
        ('Live Airports Search', '/live/airports/search?q=Chennai&limit=3', 'MAA'),
    ):
        st, bd = _fetch(f"{api_base}{path}")
        checks.append({
            'name': name,
            'url': f"{api_base}{path}",
            'status': st,
            'ok': st == 200 and token.lower() in bd.lower(),
        })

    if email and password:
        st_login, bd_login = _fetch(f"{api_base}/auth/login", method='POST', payload={'email': email, 'password': password})
        token_val = ''
        try:
            token_val = json.loads(bd_login).get('token', '')
        except Exception:
            token_val = ''
        checks.append({
            'name': 'Live Auth Login Smoke',
            'url': f"{api_base}/auth/login",
            'status': st_login,
            'ok': st_login == 200 and bool(token_val),
        })
        if token_val:
            st_trips, _ = _fetch(f"{api_base}/trips", headers={'Authorization': f'Bearer {token_val}'})
            st_logout, _ = _fetch(f"{api_base}/logout", method='POST', headers={'Authorization': f'Bearer {token_val}'})
            checks.append({'name': 'Live Authenticated Trips Fetch', 'url': f"{api_base}/trips", 'status': st_trips, 'ok': st_trips == 200})
            checks.append({'name': 'Live Auth Logout Smoke', 'url': f"{api_base}/logout", 'status': st_logout, 'ok': st_logout == 200})

    all_ok = all(c['ok'] for c in checks)
    report = {
        'executed_at_utc': datetime.now(timezone.utc).isoformat(),
        'web_url': web_url,
        'api_base': api_base,
        'checks_count': len(checks),
        'passed_count': sum(1 for c in checks if c['ok']),
        'status': 'PASSED' if all_ok else 'FAILED',
        'checks': checks,
    }
    (REPORTS_DIR / 'live-deployment-verification.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(f"Live smoke verification: {report['status']} ({report['passed_count']}/{report['checks_count']} checks passed)")
    return 0 if all_ok else 1


if __name__ == '__main__':
    sys.exit(main())
