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
const Q0 = (q) => `document.querySelector('[data-testid="${q}"]')`;
let n = 0; const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); n += 1; fs.writeFileSync(`shots/${String(n).padStart(2, '0')}-${name}.png`, Buffer.from(r.data, 'base64')); };
const touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const tap = async (x, y) => { await touch('touchStart', x, y); await sleep(50); await touch('touchEnd'); };
const drag = async (pts, ms = 16) => { await touch('touchStart', ...pts[0]); for (const p of pts.slice(1)) { await touch('touchMove', ...p); await sleep(ms); } };
const line = (a, b, k) => Array.from({ length: k + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
const box = (e) => run(`(() => { const r = (${e}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x, t: r.y, w: r.width, h: r.height }; })()`);

const part = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e.stack).slice(0, 300)); await shot('broken').catch(() => {}); } };
const record = async (name, f) => { film = []; await cdp('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * 3, maxHeight: H * 3 }); await sleep(120); await f(); await cdp('Page.stopScreencast'); const l = film; film = null; fs.mkdirSync(`shots/film-${name}`, { recursive: true }); l.forEach(([t, d], i) => fs.writeFileSync(`shots/film-${name}/${String(i).padStart(3, '0')}-${Math.round((t - l[0][0]) * 1000)}.jpg`, Buffer.from(d, 'base64'))); console.log(`film ${name}: ${l.length} frames in ${l.length ? (l.at(-1)[0] - l[0][0]).toFixed(1) : 0} s`); };
await size(390, 844); await cdp('Page.navigate', { url: 'http://localhost:8123/' }); await sleep(2500);
const st = () => run('JSON.stringify(__bar())').then(JSON.parse), read = () => run("document.querySelector('#read').textContent"), said = () => run("document.querySelector('#title').textContent + ' / ' + document.querySelector('#line').textContent");
const b = async () => box("document.querySelector('#bar')"); const at = async (id) => { const s = await st(), r = await b(); return [r.l + s.base[s.day.findIndex((d) => d[0] === id)], r.t + 54]; }; const val = async (id) => (await st()).day.find((d) => d[0] === id)[1];
const hold = async (p, then, { rest = 480, name } = {}) => { await touch('touchStart', ...p); await sleep(rest); let q = p; for (const t of then) { for (const m of line(q, t, 14).slice(1)) { await touch('touchMove', ...m); await sleep(14); } q = t; await sleep(140); } if (name) await shot(name); await touch('touchEnd'); await sleep(900); };
const undo = async () => { await run("document.querySelector('#undo').click(); 1"); await sleep(400); }; const top = () => run('scrollY');
await shot('start');
await part('gestures', async () => {
  let p = await at('water'); await hold(p, [[p[0], p[1] - 60]], { name: 'filling' }); check('hold and up fills', (await val('water')) > 3, `${await val('water')} | ${await read()} | ${await said()}`); check('the page stood still', (await top()) === 0); await undo(); check('undo', (await val('water')) === 3);
  p = await at('phone'); const g = await at('gym'); await hold(p, [[g[0], g[1] + 4]], { name: 'sweeping' }); const s = await st(); check('hold and along does several, no prayers', ['phone', 'quran', 'water', 'istighfar', 'call', 'gym'].every((id) => { const v = s.day.find((d) => d[0] === id)[1]; return v >= 1; }) && s.day.find((d) => d[0] === 'Dhuhr')[1] === 'open' && s.day.find((d) => d[0] === 'Asr')[1] === 'due', `${await read()} ${JSON.stringify(s.day)}`); await shot('swept'); await undo(); check('one undo takes all back', (await val('gym')) === 0 && (await val('quran')) === 1);
  p = await at('gym'); const m = await at('sleep'); await hold(p, [[p[0], p[1] + 34], [m[0], m[1] + 44]], { name: 'carrying' }); check('hold and down moves', (await st()).day.map((d) => d[0]).indexOf('gym') > (await st()).day.map((d) => d[0]).indexOf('Maghrib'), `${await read()} ${(await st()).day.map((d) => d[0]).join(' ')}`); await shot('moved'); await undo();
  p = await at('Asr'); await hold(p, [[p[0], p[1] - 84]], { name: 'prayer' }); check('a prayer is pulled up', (await val('Asr')) === 'done', await read()); await undo();
  p = await at('water'); await tap(...p); await sleep(500); check('a tap opens', (await st()).sheet, await read()); await shot('tapped'); await run("document.querySelector('#close').click(); 1"); await sleep(400);
  p = await at('quran'); await drag(line(p, [p[0] + 150, p[1] + 8], 20)); await touch('touchEnd'); await sleep(300); check('a slide slides', (await read()) === 'Sliding', await said());
  p = await at('quran'); await drag(line(p, [p[0] + 4, p[1] - 200], 14)); await touch('touchEnd'); await sleep(600); check('a scroll scrolls', (await top()) > 60 && !(await st()).sheet, `${await top()} ${await read()}`); await run('scrollTo(0, 0); 1');
});
await part('many', async () => {
  let wrong = { tap: 0, slide: 0, scroll: 0, fill: 0, sweep: 0, move: 0 }; const ids = ['phone', 'quran', 'water', 'call', 'gym', 'learn'];
  await run("document.querySelector('[data-day=full]').click(); 1"); await sleep(300); await shot('full');
  for (let i = 0; i < 25; i += 1) { const id = ids[i % ids.length]; await run('scrollTo(0, 0); 1'); await sleep(60);
    let p = await at(id); const was = JSON.stringify((await st()).day);
    await touch('touchStart', ...p); await sleep(30 + (i * 37) % 260); await touch('touchEnd'); await sleep(120); if (!(await st()).sheet) wrong.tap += 1; await run("document.querySelector('#close').click(); 1"); await sleep(300);
    await drag(line(p, [p[0] + (p[0] > 195 ? -1 : 1) * (20 + (i * 31) % 160), p[1] + (i % 9)], 4 + (i % 12)), 8 + (i % 3) * 8); await touch('touchEnd'); await sleep(80); if ((await st()).sheet || JSON.stringify((await st()).day) !== was) wrong.slide += 1;
    await drag(line(p, [p[0] + (i % 7) - 3, p[1] - 30 - (i * 29) % 200], 4 + (i % 9)), 10); await touch('touchEnd'); await sleep(260); if ((await st()).sheet || JSON.stringify((await st()).day) !== was) wrong.scroll += 1; await run('scrollTo(0, 0); 1'); await sleep(80);
    await hold(p, [[p[0] + (i % 9) - 4, p[1] - 86]], { rest: 390 + (i * 41) % 300 }); if (!/Filled|done/.test(await read())) { wrong.fill += 1; console.log('fill', id, await read()); } await undo(); 
    await hold(p, [[p[0] + (p[0] > 195 ? -90 : 90), p[1] + (i % 11) - 5]], { rest: 390 + (i * 41) % 300 }); if (!/at once/.test(await read())) { wrong.sweep += 1; console.log('sweep', id, await read()); } await undo();
    await hold(p, [[p[0] + (i % 9) - 4, p[1] + 36], [p[0] + (p[0] > 195 ? -120 : 120), p[1] + 40]], { rest: 390 + (i * 41) % 300 }); if ((await read()) !== 'Moved') { wrong.move += 1; console.log('move', id, await read()); } await undo(); if (JSON.stringify((await st()).day) !== was) { console.log('undo left', id, was, JSON.stringify((await st()).day)); break; } }
  check('25 of each on a very full day', Object.values(wrong).every((n) => !n), JSON.stringify(wrong));
});
await part('films', async () => { await run("document.querySelector('[data-day=usual]').click(); scrollTo(0, 0); 1"); await sleep(400);
  let p = await at('water'); await record('fill', () => hold(p, [[p[0], p[1] - 80]])); await undo(); p = await at('phone'); const g = await at('gym'); await record('sweep', () => hold(p, [[g[0], g[1]]])); await undo(); p = await at('gym'); const m = await at('sleep'); await record('move', () => hold(p, [[p[0], p[1] + 34], [m[0], m[1] + 44]])); });
await part('looks', async () => { await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); await sleep(300); await shot('dark'); await size(360, 700); await sleep(500); await shot('small'); check('nothing wider than the page', (await run('document.documentElement.scrollWidth - innerWidth')) <= 0); });
check('no errors', !errors.length, errors.slice(0, 3).join(' ; ')); fs.writeFileSync('shots/results.txt', results.join('\n')); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
