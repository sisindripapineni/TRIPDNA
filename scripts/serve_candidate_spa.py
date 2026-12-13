"""Serve built frontend/dist SPA bundle on 127.0.0.1:3000 with React Router fallback and /api proxy."""
from __future__ import annotations

import http.server
import os
from pathlib import Path
import socketserver
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'frontend' / 'dist'
UPSTREAM = (os.getenv('TRIPDNA_CANDIDATE_API_UPSTREAM', 'https://tripdna-backend-vift.onrender.com') or '').rstrip('/')
HOP_BY_HOP = {'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailers', 'transfer-encoding', 'upgrade', 'content-encoding'}


class SpaHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def _proxy_api(self, method: str) -> None:
        if not UPSTREAM.startswith('https://') and not UPSTREAM.startswith('http://127.0.0.1'):
            self.send_error(400, 'Invalid upstream API URL')
            return
        length = int(self.headers.get('Content-Length') or 0)
        body = self.rfile.read(length) if length > 0 else None
        fwd_headers = {'Accept-Encoding': 'identity'}
        for h in ('Content-Type', 'Authorization', 'Accept'):
            v = self.headers.get(h)
            if v:
                fwd_headers[h] = v
        req = Request(f"{UPSTREAM}{self.path}", data=body, headers=fwd_headers, method=method)
        try:
            with urlopen(req, timeout=35) as resp:
                status = resp.status
                resp_headers = list(resp.headers.items())
                payload = resp.read()
        except HTTPError as he:
            status = he.code
            resp_headers = list(he.headers.items()) if he.headers else []
            payload = he.read()

        try:
            self.send_response(status)
            for k, v in resp_headers:
                kl = k.lower()
                if kl in HOP_BY_HOP or kl == 'content-length':
                    continue
                self.send_header(k, v)
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            if payload:
                self.wfile.write(payload)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def do_GET(self):
        if self.path.startswith('/api/') or self.path == '/api':
            return self._proxy_api('GET')
        return super().do_GET()

    def do_POST(self):
        if self.path.startswith('/api/') or self.path == '/api':
            return self._proxy_api('POST')
        self.send_error(405)

    def do_PUT(self):
        if self.path.startswith('/api/') or self.path == '/api':
            return self._proxy_api('PUT')
        self.send_error(405)

    def do_PATCH(self):
        if self.path.startswith('/api/') or self.path == '/api':
            return self._proxy_api('PATCH')
        self.send_error(405)

    def do_DELETE(self):
        if self.path.startswith('/api/') or self.path == '/api':
            return self._proxy_api('DELETE')
        self.send_error(405)

    def do_OPTIONS(self):
        if self.path.startswith('/api/') or self.path == '/api':
            return self._proxy_api('OPTIONS')
        self.send_response(204)
        self.end_headers()

    def send_head(self):
        path = self.translate_path(self.path)
        if not os.path.exists(path) or (os.path.isdir(path) and not os.path.exists(os.path.join(path, 'index.html'))):
            self.path = '/index.html'
        return super().send_head()

    def log_message(self, format, *args):
        return


class ReusableThreadingServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


def main() -> int:
    if not (DIST / 'index.html').is_file():
        print(f"Missing candidate dist/index.html at {DIST}", file=sys.stderr)
        return 1
    port = int(os.getenv('TRIPDNA_CANDIDATE_PORT', '3000'))
    with ReusableThreadingServer(('127.0.0.1', port), SpaHandler) as httpd:
        httpd.serve_forever()
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
