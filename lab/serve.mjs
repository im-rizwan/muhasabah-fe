/** The website as Render serves it (every other address opens the app), old or new as /tmp/now says, with the lab's server behind /api. */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), now = fs.readFileSync('/tmp/now', 'utf8').trim();
  if (u.pathname.startsWith('/api/')) {
    if (fs.existsSync('/tmp/offline')) return q.socket.destroy();
    const to = http.request({ host: '127.0.0.1', port: 3611, path: q.url, method: q.method, headers: q.headers }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); });
    to.on('error', () => { r.writeHead(502); r.end(); }); return q.pipe(to);
  }
  const dist = path.resolve(now); let f = path.join(dist, decodeURIComponent(u.pathname));
  if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
  r.writeHead(200, { 'content-type': T[path.extname(f)] ?? 'application/octet-stream', 'cache-control': u.pathname.startsWith('/_expo/static/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate' }); fs.createReadStream(f).pipe(r);
}).listen(8123);
