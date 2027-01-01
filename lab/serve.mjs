/** The test copy as its website serves it, writing down every address it is asked for. */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const DIST = path.resolve(process.argv[2] ?? "dist-demo"), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml' };
http.createServer((q, r) => {
  fs.appendFileSync('/tmp/asked.txt', `${q.method} ${q.url} ${q.headers.referer ?? ''}\n`);
  let f = path.join(DIST, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html');
  r.writeHead(200, { 'content-type': T[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(Number(process.argv[3] ?? 8123));
