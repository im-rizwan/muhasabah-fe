"""The website as it was built, on :8082, and what lab.ts says, on :3612 (kept in /tmp/lab/said.txt)."""
import mimetypes, threading; from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer; from pathlib import Path
ROOT = Path('dist')
class Site(BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?')[0].strip('/')
        file = next((f for f in (ROOT / path, ROOT / f'{path}.html', ROOT / path / 'index.html') if f.is_file()), ROOT / 'index.html')
        body = file.read_bytes(); self.send_response(200); self.send_header('content-type', mimetypes.guess_type(file)[0] or 'application/octet-stream'); self.send_header('content-length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
class Said(BaseHTTPRequestHandler):
    def do_POST(self):
        with open('/tmp/lab/said.txt', 'ab') as f: f.write(self.rfile.read(int(self.headers.get('content-length', 0))) + b'\n')
        self.send_response(200); self.end_headers()
    def log_message(self, *a): pass
threading.Thread(target=ThreadingHTTPServer(('0.0.0.0', 8082), Site).serve_forever, daemon=True).start()
ThreadingHTTPServer(('0.0.0.0', 3612), Said).serve_forever()
