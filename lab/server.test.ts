/** The new server as the tests know it, for the app on an emulator, a simulator or in a browser: http://localhost:3611. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { FakeBackend } from '../src/vault/__testutils__/backend';
const DIST = path.resolve('dist'), T: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml' };
let did = '', code = '';
const APP = 'com.muhasabah.app', BUILT = path.resolve('ios/build/Build/Products/Release-iphonesimulator/Muhasabah.app');
const run = (cmd: string, ...a: string[]) => execFileSync(cmd, a, { encoding: 'utf8' }).trim();
/** Only for the simulator: a new phone, what the app planned, and the Mac's clock. */
const mac: Record<string, (q: string) => unknown> = {
  '/new-phone': () => { run('xcrun', 'simctl', 'uninstall', 'booted', APP); run('xcrun', 'simctl', 'keychain', 'booted', 'reset'); run('xcrun', 'simctl', 'install', 'booted', BUILT); return 'ok'; },
  '/plan': () => { const f = path.join(run('xcrun', 'simctl', 'get_app_container', 'booted', APP, 'data'), 'Library/Application Support/lab/plan.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { items: [] }; },
  // "2026-12-31T10:05": two and a half minutes before it, since the simulator's scheduler has to be told anew
  '/before': (q) => { const d = new Date(new Date(`${q}:00+05:30`).getTime() - 150_000 + 5.5 * 3_600_000).toISOString(); return run('sudo', '-n', 'date', `${d.slice(5, 7)}${d.slice(8, 10)}${d.slice(11, 13)}${d.slice(14, 16)}${d.slice(0, 4)}.${d.slice(17, 19)}`); },
};
let backend = new FakeBackend('lab@example.org', 'Correct-horse-9');
it('serves', async () => {
  const server = http.createServer((req, res) => {
    const parts: Buffer[] = [];
    req.on('data', (p: Buffer) => parts.push(p));
    req.on('end', async () => {
      const say = (status: number, body: unknown) => (res.writeHead(status, { 'content-type': 'application/json' }), res.end(JSON.stringify(body)));
      const at = req.url!.split('?')[0]!;
      if (at === '/did') return req.url!.includes('?') ? (did += ` ${req.url!.split('?')[1]}`) : null, say(200, { did });
      if (at === '/broke') return process.stderr.write(`SCREEN ${decodeURIComponent(req.url!.split('?')[1] ?? '')}\n`), say(200, {});
      if (at === '/code') return req.url!.includes('?') ? (code = req.url!.split('?')[1]!) : null, say(200, { code });
      if (mac[at]) { try { return say(200, mac[at]!(req.url!.split('?')[1] ?? '')); } catch (e) { return say(500, String(e).slice(0, 400)); } }
      if (at === '/did-nothing') return (did = ''), say(200, {});
      if (at === '/reset') return (backend = new FakeBackend('lab@example.org', 'Correct-horse-9')), say(200, {});
      // Somebody without the key asks
      if (at === '/wait') return say(200, await backend.account.api.remove());
      // The first phone keeps the entries
      if (at === '/stop') return (backend.account.waits = { removalDue: null, emailChangeDue: null }), say(200, {});
      if (at === '/about') return say(200, { vault: !!backend.account.vault, waits: backend.account.waits, records: backend.account.records.rows.size });
      if (/health/.test(at)) return say(200, { status: 'ok', database: 'connected' });
      if (!at.startsWith('/api')) {
        let f = path.join(DIST, decodeURIComponent(at));
        if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html');
        if (!fs.existsSync(f)) return say(404, {});
        res.writeHead(200, { 'content-type': T[path.extname(f)] ?? 'application/octet-stream' });
        return void fs.createReadStream(f).pipe(res);
      }
      try {
        const answer = await backend.adapter({ url: `http://localhost:3611${req.url}`, method: req.method!, headers: req.headers as never, data: Buffer.concat(parts).toString() } as never);
        say(answer.status, answer.data);
      } catch (e) {
        const { response, message } = e as { response?: { status: number; data: unknown }; message: string };
        process.stderr.write(`${req.method} ${at}: ${message}\n`);
        say(response?.status ?? 500, response?.data ?? { success: false, error: { code: 'LAB', message } });
      }
    });
  });
  await new Promise<void>((r) => server.listen(3611, r));
  await new Promise((r) => setTimeout(r, Number(process.env.LAB_MS ?? 40 * 60_000)));
  server.close();
}, 45 * 60_000);
