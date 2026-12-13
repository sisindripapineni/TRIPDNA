"""Passive Security Header & Response Audit for Isolated Local/CI TripDNA Staging Server.

Safety Guard:
- Refuses any non-loopback host (`127.0.0.1`, `localhost`, `::1`) so it can never probe production Render or third parties.
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
from urllib.error import HTTPError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
REPORTS_DIR = ROOT / 'reports'
REPORTS_DIR.mkdir(parents=True, exist_ok=True)


def _assert_loopback(base_url: str) -> None:
    parsed = urlparse(base_url)
    host = (parsed.hostname or '').lower()
    if host not in {'127.0.0.1', 'localhost', '::1'}:
        raise RuntimeError(f"Refusing passive security scan against non-loopback host: {host!r}")


def _probe(url: str, headers: dict[str, str] | None = None) -> tuple[int, dict[str, str], str]:
    req = Request(url, headers=headers or {}, method='GET')
    try:
        with urlopen(req, timeout=10) as resp:
            body = resp.read().decode('utf-8', errors='replace')
            return resp.status, {k.lower(): v for k, v in resp.headers.items()}, body
    except HTTPError as exc:
        body = exc.read().decode('utf-8', errors='replace')
        return exc.code, {k.lower(): v for k, v in exc.headers.items()}, body


def run_passive_audit(base_url: str) -> dict:
    _assert_loopback(base_url)
    base = base_url.rstrip('/')
    endpoints = [
        ('/api/health', 200),
        ('/api/destinations?page=1&limit=10&scope=india_first', 200),
        ('/api/destinations/autocomplete?q=Munnar', 200),
        ('/api/live/airports/search?q=Delhi&limit=8', 200),
        ('/api/live/rail/stations?q=Mumbai&limit=8', 200),
        ('/api/trips', 401),
        ('/api/does-not-exist-404-probe', 404),
    ]
    checks = []
    high_findings = []
    medium_warnings = []

    for path, expected_status in endpoints:
        status, hdrs, body = _probe(f"{base}{path}", headers={'Origin': 'https://evil.example.com'})
        lower_body = body.lower()
        leaks = [
            tok for tok in ('traceback (most recent call last)', 'werkzeug debugger', 'password_hash', 'postgresql://')
            if tok in lower_body
        ]
        acao = hdrs.get('access-control-allow-origin', '')
        acac = hdrs.get('access-control-allow-credentials', '').lower()
        cors_wildcard_cred = (acao == '*' and acac == 'true') or acao == 'https://evil.example.com'

        xcto = hdrs.get('x-content-type-options', '').lower()
        xfo = hdrs.get('x-frame-options', '').lower()
        server_hdr = hdrs.get('server', '')

        if leaks:
            high_findings.append(f"{path}: leaked sensitive/debug token {leaks}")
        if cors_wildcard_cred:
            high_findings.append(f"{path}: unsafe CORS reflection/wildcard with credentials (ACAO={acao!r}, ACAC={acac!r})")
        if xcto != 'nosniff':
            medium_warnings.append(f"{path}: missing X-Content-Type-Options: nosniff")
        if xfo not in {'deny', 'sameorigin'}:
            medium_warnings.append(f"{path}: missing X-Frame-Options header")

        checks.append({
            'path': path,
            'expected_status': expected_status,
            'actual_status': status,
            'x_content_type_options': xcto or None,
            'x_frame_options': xfo or None,
            'referrer_policy': hdrs.get('referrer-policy'),
            'cors_origin': acao or None,
            'server': server_hdr or None,
            'body_leaks': leaks,
        })

    return {
        'tool': 'TripDNA Passive HTTP Staging Security Check',
        'base_url': base,
        'executed_at_utc': datetime.now(timezone.utc).isoformat(),
        'endpoints_checked': len(checks),
        'high_findings_count': len(high_findings),
        'medium_warnings_count': len(medium_warnings),
        'high_findings': high_findings,
        'medium_warnings': medium_warnings,
        'checks': checks,
        'status': 'PASSED' if not high_findings else 'FAILED',
    }


def main() -> int:
    if '--isolated-wsgi' in sys.argv:
        import threading
        from werkzeug.serving import make_server

        os.environ['DATABASE_URL'] = 'sqlite:///' + str((REPORTS_DIR / '_passive_sec_tmp.db').as_posix())
        os.environ['JWT_SECRET'] = 'local-passive-sec-only-32-bytes-minimum'
        os.environ['TRIPDNA_DEMO_ACCOUNTS'] = '0'
        os.environ['FLASK_ENV'] = 'testing'
        sys.path.insert(0, str(ROOT / 'backend'))
        from app import app as flask_app, db as flask_db  # noqa: WPS433

        srv = make_server('127.0.0.1', 5002, flask_app, threaded=True)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            report = run_passive_audit('http://127.0.0.1:5002')
        finally:
            srv.shutdown()
            with flask_app.app_context():
                flask_db.session.remove()
                flask_db.engine.dispose()
            for tmp_f in REPORTS_DIR.glob('_passive_sec_tmp.db*'):
                tmp_f.unlink(missing_ok=True)
    else:
        base_url = os.getenv('TRIPDNA_PASSIVE_SEC_BASE_URL', 'http://127.0.0.1:5001').strip()
        report = run_passive_audit(base_url)

    out_file = REPORTS_DIR / 'passive-staging-security.json'
    out_file.write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(f"Passive staging audit: {report['status']} ({report['endpoints_checked']} endpoints, {report['high_findings_count']} high, {report['medium_warnings_count']} header warnings)")
    return 0 if report['status'] == 'PASSED' else 1


if __name__ == '__main__':
    sys.exit(main())
