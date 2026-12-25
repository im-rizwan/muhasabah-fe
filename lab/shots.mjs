// Reads lab/shots.txt and photographs each line with the runner's own Chrome, through its WebDriver.
//   app  <name> <width> <height> <page|steps> [§ page|steps …]     several pages side by side
//   file <name> <width> <height> <file under lab/>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const DRIVER = 'http://localhost:9515', PORT = 8123;
fs.mkdirSync('shots', { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  const { pathname } = new URL(req.url, `http://localhost:${PORT}`);
  let file = pathname.startsWith('/lab/') || pathname.startsWith('/node_modules/') ? path.join('.', decodeURIComponent(pathname)) : path.join('dist-demo', decodeURIComponent(pathname));
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = 'dist-demo/index.html';
  if (!fs.existsSync(file)) return void res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT);
const wd = (method, at, body) => new Promise((resolve, reject) => {
  const text = body ? JSON.stringify(body) : undefined;
  const asked = http.request(DRIVER + at, { method, headers: { 'content-type': 'application/json', ...(text ? { 'content-length': Buffer.byteLength(text) } : {}) } }, (res) => {
    let all = ''; res.setEncoding('utf8').on('data', (d) => (all += d)).on('end', () => (res.statusCode === 200 ? resolve(JSON.parse(all).value) : reject(new Error(all.slice(0, 400)))));
  });
  asked.on('error', reject).end(text);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lines = fs.readFileSync('lab/shots.txt', 'utf8').split('\n').filter((l) => /^(app|file) /.test(l));
const notes = [];
async function one(line) {
  const [, kind, name, w, h, rest] = /^(\w+) (\S+) (\d+) (\d+) (.*)$/.exec(line);
  const pages = rest.split(' § ');
  const across = kind === 'app' ? pages.length * (Number(w) + 14) + 24 : Number(w);
  const tall = kind === 'app' ? Number(h) + 60 : Number(h);
  const { sessionId } = await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'chrome', 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1.5', `--window-size=${across},${tall}`] } } } });
  const s = `/session/${sessionId}`;
  try {
    const q = new URLSearchParams([...pages.map((p) => ['p', p]), ['w', w], ['h', h], ['settle', '1800']]);
    await wd('POST', `${s}/url`, { url: kind === 'app' ? `http://localhost:${PORT}/viewport.html?${q}` : `http://localhost:${PORT}/lab/${rest}` });
    const steps = Math.max(...pages.map((p) => p.split('|').length - 1));
    const waits = Math.max(...pages.map((p) => [...p.matchAll(/wait:(\d+)/g)].reduce((n, m) => n + Number(m[1]), 0)));
    await sleep(kind === 'app' ? 6500 + pages.length * 700 + steps * 1100 + waits : 1500);
    fs.writeFileSync(`shots/${name}.png`, Buffer.from(await wd('GET', `${s}/screenshot`), 'base64'));
    const report = await wd('POST', `${s}/execute/sync`, { script: 'return (document.getElementById("report")||{}).textContent||""', args: [] });
    notes.push(`${name}: ok ${report}`);
  } catch (e) { notes.push(`${name}: ${e.message}`); } finally { await wd('DELETE', s).catch(() => {}); }
}
// Three at a time: the runner has four cores
const queue = [...lines];
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await one(queue.shift()); }));
fs.writeFileSync('shots/notes.txt', notes.join('\n'));
console.log(notes.join('\n'));
process.exit(0);
