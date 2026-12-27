/** Slide on Today, in Chrome under a real finger: touches, films and speed over Chrome's own protocol. */
import fs from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), results = []; fs.mkdirSync('shots', { recursive: true });
const check = (what, ok, extra = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${what}${extra !== '' ? ` (${extra})` : ''}`); console.log(results.at(-1)); };
const s = await (await fetch('http://localhost:9515/session', { method: 'POST', body: JSON.stringify({ capabilities: { alwaysMatch: { 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--window-size=500,900', '--force-device-scale-factor=2'] } } } }) })).json();
const addr = s.value.capabilities['goog:chromeOptions'].debuggerAddress, page = (await (await fetch(`http://${addr}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let id = 0; const waits = new Map(); let film = null; const errors = [];
const cdp = (method, params = {}) => new Promise((yes, no) => { id += 1; waits.set(id, [yes, no]); ws.send(JSON.stringify({ id, method, params })); });
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const [y, n] = waits.get(d.id); waits.delete(d.id); return d.error ? n(new Error(d.error.message)) : y(d.result); } if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); if (d.method === 'Page.screencastFrame') { cdp('Page.screencastFrameAck', { sessionId: d.params.sessionId }); film?.push([d.params.metadata.timestamp, d.params.data]); } };
await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
const run = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
let W = 390, H = 844; const size = async (w, h, dpr = 2, mobile = true) => { W = w; H = h; await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr === 2 ? 0 : dpr, mobile }); };
const wait = async (what, e, ms = 25000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await run(e).catch(() => false)) return true; check(`wait for ${what}`, false, (await run('document.body.innerText')).slice(0, 200)); return false; };
const Q = (q) => `document.querySelector('[data-testid="${q}"]')`;
const open = async (q) => { await cdp('Page.navigate', { url: `http://localhost:8123/today?reset=1&${q}` }); await sleep(500); await wait('the bar', `!!${Q('day-slide-bar')} || !!${Q('day-slide')} && document.querySelectorAll('[data-testid^="day-piece-"]').length > 0`); await sleep(1500); };
let n = 0; const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); n += 1; fs.writeFileSync(`shots/${String(n).padStart(2, '0')}-${name}.png`, Buffer.from(r.data, 'base64')); };
const touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const tap = async (x, y) => { await touch('touchStart', x, y); await sleep(50); await touch('touchEnd'); };
const drag = async (pts, ms = 16) => { await touch('touchStart', ...pts[0]); for (const p of pts.slice(1)) { await touch('touchMove', ...p); await sleep(ms); } };
const line = (a, b, k) => Array.from({ length: k + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
const box = (e) => run(`(() => { const r = (${e}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x, t: r.y, w: r.width, h: r.height }; })()`);
const pieces = () => run(`[...document.querySelectorAll('[data-testid^="day-piece-"]')].map((e) => { const r = e.getBoundingClientRect(); return { s: e.dataset.testid.slice(10), l: r.x, r: r.right, t: r.y, w: r.width, h: r.height }; })`);
const said = () => run(`(${Q('day-slide-bar')}?.getAttribute('aria-valuetext') ?? '') || ${Q('day-slide')}.innerText.replace(/\\n/g, ' | ')`);
const done = async () => (await pieces()).filter((p) => p.s === 'done').length;
const record = async (name, f) => { film = []; await cdp('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * 3, maxHeight: H * 3 }); await sleep(120); await f(); await cdp('Page.stopScreencast'); const l = film; film = null; fs.mkdirSync(`shots/film-${name}`, { recursive: true }); l.forEach(([t, d], i) => fs.writeFileSync(`shots/film-${name}/${String(i).padStart(3, '0')}-${Math.round((t - l[0][0]) * 1000)}.jpg`, Buffer.from(d, 'base64'))); console.log(`film ${name}: ${l.length} frames in ${l.length ? (l.at(-1)[0] - l[0][0]).toFixed(1) : 0} s`); };
const part = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e.stack).slice(0, 300)); await shot(`broken-${name}`).catch(() => {}); } };
/** How long each drawn frame took while f ran, in ms: middle, 95th, longest. */
const speed = async (f) => { await run('window.__t = []; window.__on = true; (function k(t) { __t.push(t); if (__on) requestAnimationFrame(k); })(performance.now()); 1'); await f(); const t = await run('window.__on = false; __t'); const d = t.slice(2).map((x, i) => x - t[i + 1]).sort((a, b) => a - b); return [0.5, 0.95, 0.999].map((q) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * q))])).join(' / '); };
const room = async (name) => { const ps = await pieces(), b = await box(Q('day-slide')); const over = ps.filter((p, i) => i && p.l < ps[i - 1].r + 0.5).length; check(`${name}: ${ps.length} pieces, none over another and none past the edge`, ps.length > 0 && !over && ps.at(-1).r <= W && ps[0].l >= 0, `${over}, narrowest ${Math.min(...ps.map((p) => p.w)).toFixed(1)}, top ${b.t}`); check(`${name}: nothing wider than the page`, (await run('document.documentElement.scrollWidth - innerWidth')) <= 0); };

await part('stills', async () => {
  for (const [name, w, q] of [['asr', 390, 'data=rich&at=15:50&theme=light'], ['asr-dark', 390, 'data=rich&at=15:50&theme=dark'], ['morning', 390, 'data=rich&at=05:45&theme=light'], ['evening', 390, 'data=rich&at=21:12&theme=dark'], ['after-midnight', 390, 'data=rich&at=00:30&theme=light'], ['long', 390, 'data=long&at=15:50&theme=light'], ['long-360', 360, 'data=long&at=15:50&theme=light'], ['first-day', 390, 'data=fresh&at=15:50&theme=light'], ['returning', 390, 'data=returning&at=15:50&theme=light'], ['week', 360, 'data=week&at=15:50&theme=light']]) {
    await size(w, w === 360 ? 740 : 844); await open(q); await shot(name); await room(name); console.log(name, '|', await said(), '|', (await pieces()).map((p) => p.s[0]).join(''));
  }
});
await part('sliding', async () => {
  await size(390, 844); await open('data=rich&at=15:50&theme=light'); const b = await box(Q('day-slide-bar')), was = await said(), d0 = await done();
  await record('scrub', async () => { await drag([...line([b.l + 20, b.y], [b.l + b.w - 12, b.y], 40), ...line([b.l + b.w - 12, b.y], [b.l + b.w * 0.3, b.y], 24)], 20); await sleep(250); }); await shot('sliding'); await touch('touchEnd'); await sleep(600);
  check('sliding names another thing', (await said()) !== was, `${was} to ${await said()}`); check('sliding alone finishes nothing', (await done()) === d0); check('the page keeps its place while sliding', (await run('scrollY')) === 0);
  const names = []; for (const p of await pieces()) { await tap((p.l + p.r) / 2, b.t + 54); await sleep(320); names.push(await run(`${Q('day-slide-bar')}.getAttribute('aria-valuenow')`)); } check('a tap reaches every piece', names.join() === names.map((_, i) => i + 1).join(), names.join()); check('and does nothing to it', (await done()) === d0);
});
await part('doing', async () => {
  await open('data=rich&at=15:50&theme=light'); let d = await done(), g = await box(Q('day-slide-do')); check('the button is 44 or more', g.w >= 44, g.w); const at = await said();
  await record('done', async () => { await sleep(250); await tap(g.x, g.y); await sleep(1700); }); check('one tap does the one whose time it is', (await done()) === d + 1, `${at} to ${await said()}`); await shot('done');
  const undo = await run(`!![...document.querySelectorAll('button,[role=button]')].find((e) => e.textContent === 'Undo')`); check('Undo is offered', undo);
  if (undo) { const u = await box(`[...document.querySelectorAll('button,[role=button]')].find((e) => e.textContent === 'Undo')`); await tap(u.x, u.y); await sleep(1100); check('Undo takes it back, on the bar too', (await done()) === d, await said()); }
  const b = await box(Q('day-slide-bar')); const free = (await pieces()).findIndex((p) => p.s === 'open'), p = (await pieces())[free], x = (p.l + p.r) / 2; d = await done();
  await record('pull', async () => { await drag([...line([x - 40, b.y], [x, b.y], 8), ...line([x, b.y], [x, b.y - 95], 20)], 20); await sleep(900); }); await touch('touchEnd'); await sleep(900); check('pulling a piece up does it, once', (await done()) === d + 1, await said());
  // Down first, or up first: the page's
  const y0 = await run('(document.scrollingElement.scrollTop) + [...document.querySelectorAll("div")].reduce((a, e) => a + e.scrollTop, 0)'); await drag(line([x, b.t + 110], [x + 3, b.t - 150], 16)); await touch('touchEnd'); await sleep(700); const y1 = await run('(document.scrollingElement.scrollTop) + [...document.querySelectorAll("div")].reduce((a, e) => a + e.scrollTop, 0)'); check('a scroll that starts on the bar scrolls the page', y1 > y0 + 60, `${y0} to ${y1}`); check('and does nothing', (await done()) === d + 1);
});
await part('from the list', async () => {
  await open('data=rich&at=15:50&theme=light'); const d = await done(); const row = `[...document.querySelectorAll('[role=checkbox]')].find((e) => /^Asr:/.test(e.getAttribute('aria-label')))`; const r = await box(row); await tap(r.x, r.y); await sleep(260); await shot('from-the-list'); await sleep(200); check('a tick in the list shows on the bar', (await done()) === d + 1, await said());
  const later = (await pieces()).findIndex((p) => p.s === 'later'), p = (await pieces())[later]; const b = await box(Q('day-slide-bar')); await tap((p.l + p.r) / 2, b.t + 54); await sleep(400); await shot('a-later-prayer'); check('a prayer to come only says when', /Begins at/.test(await said()) && (await run(`${Q('day-slide-do')}.getAttribute('aria-disabled')`)) === 'true', await said());
});
await part('the whole day', async () => {
  for (const [name, theme, motion] of [['whole', 'light', 'normal'], ['whole-still', 'dark', 'reduce']]) {
    await open(`data=rich&at=21:12&theme=${theme}&motion=${motion}`); let turns = 0;
    const go = () => run(`(() => { const b = ${Q('day-slide-do')}; if (!b) return false; b.click(); return true; })()`);
    while (turns++ < 40) { const l = (await pieces()).filter((p) => p.s !== 'done'); if (l.length <= 1) break; const before = await done(); await go(); await sleep(1250); if ((await done()) === before) { const i = (await pieces()).findIndex((p) => p.s === 'open' || p.s === 'due'); const p = (await pieces())[i]; const b = await box(Q('day-slide-bar')); if (!p) break; await tap((p.l + p.r) / 2, b.t + 54); await sleep(400); } const sheet = await run(`document.querySelectorAll('[role=dialog]').length`); if (sheet) { console.log('a sheet opened', await said()); await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' }); await sleep(600); } }
    console.log(name, 'before the last', await said(), (await pieces()).map((p) => p.s[0]).join('')); await sleep(900); await shot(`${name}-nearly`);
    if (motion === 'reduce') { await go(); await sleep(150); await shot(name); } else await record('whole', async () => { await sleep(300); await go(); await sleep(2800); });
    await shot(`${name}-after`); const ps = await pieces(); check(`${name}: the day closes up into one`, ps.every((p) => p.s === 'done') && ps.every((p, i) => !i || p.l <= ps[i - 1].r + 0.5), await said());
  }
});
await part('week', async () => {
  const gym = `[...document.querySelectorAll('[role=checkbox]')].find((e) => /^Gym:/.test(e.getAttribute('aria-label')))`, count = (k) => run(`document.querySelectorAll('[data-testid="week-piece-${k}"]').length`);
  for (const [name, w, theme] of [['week-light', 390, 'light'], ['week-dark-360', 360, 'dark']]) {
    await size(w, 844); await open(`data=rich&at=15:50&theme=${theme}`); await run(`(${gym}).scrollIntoView({ block: 'center' }); 1`); await sleep(600); await shot(name); const a = await count('done'), g = await box(gym);
    await record(name, async () => { await sleep(300); await tap(g.x, g.y); await sleep(1500); }); await shot(`${name}-done`); check(`${name}: a piece fills`, (await count('done')) === a + 1, `${a} to ${await count('done')} of ${a + (await count('open')) + 1}`); check(`${name}: nothing wider than the page`, (await run('document.documentElement.scrollWidth - innerWidth')) <= 0);
  }
});
await part('speed', async () => {
  for (const [name, q] of [['11', 'data=rich'], ['long', 'data=long']]) { await size(390, 844); await open(`${q}&at=15:50&theme=light`); const b = await box(Q('day-slide-bar')); const scrub = async () => { for (let i = 0; i < 3; i += 1) { await drag([...line([b.l + 10, b.y], [b.l + b.w - 10, b.y], 50), ...line([b.l + b.w - 10, b.y], [b.l + 10, b.y], 50)], 8); await touch('touchEnd'); } };
    console.log(`${name} (${(await pieces()).length}) at full speed, ms a frame, middle / 95th / longest:`, await speed(scrub)); await cdp('Emulation.setCPUThrottlingRate', { rate: 6 }); const slow = await speed(scrub); console.log(`${name} on a machine six times slower:`, slow); check(`${name}: keeps up on a slow machine`, Number(slow.split(' / ')[0]) <= 34, slow); await cdp('Emulation.setCPUThrottlingRate', { rate: 1 }); }
});
await part('wide', async () => { await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await size(1280, 860, 1, false); await open('data=rich&at=15:50&theme=light'); await shot('wide'); await size(820, 1100, 1, false); await open('data=rich&at=15:50&theme=light'); await shot('tablet'); });
check('no errors on the page', !errors.length, errors.slice(0, 4).join(' ; '));
fs.writeFileSync('shots/results.txt', results.join('\n') + '\n'); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
