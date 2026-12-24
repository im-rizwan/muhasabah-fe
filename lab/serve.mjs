// The web build with the headers of render.yaml, for a try before the live one.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const DIST = path.resolve('dist'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const csp = /Content-Security-Policy\n\s+value: "(.*)"/.exec(fs.readFileSync('render.yaml', 'utf8'))[1].replace('; upgrade-insecure-requests', '').replace('https://muhasabah-api.onrender.com', 'http://localhost:3611');
http.createServer((req, res) => {
  let file = path.join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'content-security-policy': csp }); fs.createReadStream(file).pipe(res);
}).listen(8123);
