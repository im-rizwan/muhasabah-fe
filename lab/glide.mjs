/* eslint-disable */
/** Gliding along every row of choices, in Chrome under a real finger: touches, films and speed over Chrome's own protocol. */
import fs from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), results = []; fs.mkdirSync('shots', { recursive: true });
const check = (what, ok, extra = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${what}${extra !== '' ? ` (${extra})` : ''}`); console.log(results.at(-1)); };
const s = await (await fetch('http://localhost:9515/session', { method: 'POST', body: JSON.stringify({ capabilities: { alwaysMatch: { 'goog:chromeOptions': { args: ['--headless=new', '--disable-features=BackForwardCache', '--no-sandbox', '--window-size=500,900', '--force-device-scale-factor=2'] } } } }) })).json();
const addr = s.value.capabilities['goog:chromeOptions'].debuggerAddress, page = (await (await fetch(`http://${addr}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let id = 0; const waits = new Map(); let film = null; const errors = [];
const cdp = (method, params = {}) => new Promise((yes, no) => { id += 1; waits.set(id, [yes, no]); ws.send(JSON.stringify({ id, method, params })); });
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const [y, n] = waits.get(d.id); waits.delete(d.id); return d.error ? n(new Error(d.error.message)) : y(d.result); } if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); if (d.method === 'Page.screencastFrame') { cdp('Page.screencastFrameAck', { sessionId: d.params.sessionId }); film?.push([d.params.metadata.timestamp, d.params.data]); } };
await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
const run = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
let W = 390, H = 844; const size = async (w, h, dpr = 2, mobile = true) => { W = w; H = h; await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr === 2 ? 0 : dpr, mobile }); };
const wait = async (what, e, ms = 25000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await run(e).catch(() => false)) return true; check(`wait for ${what}`, false, (await run('document.body.innerText')).slice(0, 200)); return false; };
const Q = (q) => `document.querySelector('[data-testid="${q}"]')`;
/** Some pages opened after another one never hear a touch from Chrome's protocol: nothing counted on such a page means anything. So each is asked first, and opened anew until it hears. */
const hears = async () => { await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }); await run(`window.__heard = 0; addEventListener('pointerdown', () => { __heard += 1; }, true); 1`); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 8, y: 8 }] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); return (await run('__heard')) > 0; };
let deaf = 0; const open = async (q) => { for (let i = 0; i < 8; i += 1) { await open1(q); if (await hears()) return; deaf += 1; await cdp('Page.navigate', { url: 'about:blank' }); await sleep(300); } check('the page hears touches', false); };
let path = '/today'; const open1 = async (q) => { await cdp('Page.navigate', { url: `http://localhost:8123${path}?reset=1&${q}` }); await sleep(500); await wait('the page', `!!document.querySelector('[role=navigation],[role=radiogroup],[role=tablist]')`); await sleep(1300); };
let n = 0; const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); n += 1; fs.writeFileSync(`shots/${String(n).padStart(2, '0')}-${name}.png`, Buffer.from(r.data, 'base64')); };
const touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const tap = async (x, y) => { await touch('touchStart', x, y); await sleep(50); await touch('touchEnd'); };
const drag = async (pts, ms = 16) => { await touch('touchStart', ...pts[0]); for (const p of pts.slice(1)) { await touch('touchMove', ...p); await sleep(ms); } };
const line = (a, b, k) => Array.from({ length: k + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
const box = (e) => run(`(() => { const r = (${e}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x, t: r.y, w: r.width, h: r.height }; })()`);
const record = async (name, f) => { film = []; await cdp('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * 3, maxHeight: H * 3 }); await sleep(120); await f(); await cdp('Page.stopScreencast'); const l = film; film = null; fs.mkdirSync(`shots/film-${name}`, { recursive: true }); l.forEach(([t, d], i) => fs.writeFileSync(`shots/film-${name}/${String(i).padStart(3, '0')}-${Math.round((t - l[0][0]) * 1000)}.jpg`, Buffer.from(d, 'base64'))); console.log(`film ${name}: ${l.length} frames in ${l.length ? (l.at(-1)[0] - l[0][0]).toFixed(1) : 0} s`); };
const only = (process.env.ONLY ?? '').split(',').filter(Boolean); const part = async (name, f) => { if (only.length && !only.includes(name)) return; try { await f(); } catch (e) { check(name, false, String(e.stack).slice(0, 300)); await shot(`broken-${name}`).catch(() => {}); } };
/** How long each drawn frame took while f ran, in ms: middle, 95th, longest. */
const speed = async (f) => { await run('window.__t = []; window.__on = true; (function k(t) { __t.push(t); if (__on) requestAnimationFrame(k); })(performance.now()); 1'); await f(); const t = await run('window.__on = false; __t'); const d = t.slice(2).map((x, i) => x - t[i + 1]).sort((a, b) => a - b); return [0.5, 0.95, 0.999].map((q) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * q))])).join(' / '); };
const sheet = () => run(`(() => { const d = [...document.querySelectorAll('[role=dialog]')].at(-1); return d ? { head: d.querySelector('[role=heading],h1,h2,h3')?.textContent ?? '', words: d.innerText.replace(/\\n+/g, ' | ') } : null; })()`);
const key = async (k, code = k, text) => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, ...(text ? { text } : null), windowsVirtualKeyCode: { Enter: 13, Escape: 27, ' ': 32, ArrowRight: 39, ArrowLeft: 37, Tab: 9 }[k] }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); };
const shut = async () => { for (let i = 0; i < 3 && (await sheet()); i += 1) { await key('Escape'); await sleep(650); } };
const mouse = async (x, y) => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await sleep(40); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); };
const touches = (type, ...ps) => cdp('Input.dispatchTouchEvent', { type, touchPoints: ps.map(([id, x, y]) => ({ id, x, y })) });
const press = async (name) => { const e = `[...document.querySelectorAll('button,[role=button],[role=tab],[role=radio],a')].filter((e) => e.getClientRects().length && ((e.getAttribute('aria-label') ?? e.textContent) === ${JSON.stringify(name)} || (e.getAttribute('aria-label') ?? e.textContent).startsWith(${JSON.stringify(name)}))).at(-1)`; if (!(await run(`!!${e}`))) { check(`${name} is there to press`, false, (await run('document.body.innerText')).slice(0, 300)); await shot('not-there'); return false; } await run(`${e}.scrollIntoView({ block: 'center' }); 1`); await sleep(200); const b = await box(e); await tap(b.x, b.y); await sleep(700); return true; };

const OPEN = 'data=rich&at=15:50&theme=light';
/** A row of choices: where each is, and which one stands. */
const row = (sel) => run(`(() => { const g = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.getClientRects().length).at(-1); if (!g) return null; const r = g.getBoundingClientRect(); const all = [...g.querySelectorAll('[role=tab],[role=radio],[role=button],button')]; return { l: r.x, t: r.y, w: r.width, h: r.height, all: all.map((e) => { const b = e.getBoundingClientRect(); return { name: e.getAttribute('aria-label') ?? e.textContent, l: b.x, t: b.y, w: b.width, h: b.height, on: ['aria-current', 'aria-selected', 'aria-checked', 'aria-pressed'].some((a) => ['true', 'page'].includes(e.getAttribute(a))) }; }) }; })()`);
const mid = (c) => [c.l + c.w / 2, c.t + c.h / 2], on = async (sel) => (await row(sel))?.all.find((c) => c.on)?.name ?? null;
const away = (c, x, y) => Math.max(c.l - x, x - c.l - c.w, 0) + Math.max(c.t - y, y - c.t - c.h, 0);
let seed = 7; const r = (a, z) => { seed = (seed * 16807) % 2147483647; return a + ((seed % 10000) / 10000) * (z - a); };
const BAR = '[role=navigation][aria-label=Main]', where = () => run('location.pathname');
const ROWS = [
  ['the tab bar', '/today', BAR], ['Plan’s sections', '/plan', '[role=tablist][aria-label=Plan]'], ['Worship’s sections', '/worship', '[role=tablist][aria-label=Worship]'], ['Growth’s sections', '/growth', '[role=tablist][aria-label=Growth]'],
  ['the days in Salah', '/worship', '[role=radiogroup][aria-label=Day]'], ['Rhythm’s period', '/rhythm', '[role=radiogroup][aria-label=Period]'], ['what Rhythm shows', '/rhythm', '[role=group][aria-label="What to show"]'],
  ['choosing in the Quran', '/quran/choose', '[role=radiogroup][aria-label="Choose by"]'], ['the kept verses', '/quran/bookmarks', '[role=radiogroup][aria-label=Show]'], ['the earlier days in Salah', '/worship', '[role=radiogroup][aria-label="Earlier days"]'],
];
const opens = (c) => /^Dates|Choose what|Another|Add |Change what/.test(c.name);
await size(390, 844);
await part('counted', async () => {
  for (const [name, at, sel] of ROWS) {
    path = at; const openRow = async () => { await open(OPEN); if (sel.includes('Earlier')) await press('Earlier days'); }; await openRow(); if (!(await row(sel))) { check(`${name} is there`, false, (await run('document.body.innerText')).slice(0, 200)); await shot(`missing-${name}`); continue; }
    await run(`${`[...document.querySelectorAll(${JSON.stringify(sel)})].at(-1)`}.scrollIntoView({ block: 'center' }); 1`); await sleep(300);
    const wrong = [], bar = sel === BAR; let glides = 0, scrolls = 0, offs = 0; const again = async (why) => { wrong.push(why); console.log(`wrong, ${name}: ${why}`); if (wrong.length < 4) await shot(`wrong-${wrong.length}`); await openRow(); };
    const N = bar ? 60 : 24;
    for (let i = 0; i < N; i += 1) {
      const g = await row(sel); if (!g) { await again('the row is gone'); continue; }
      const free = g.all.filter((c) => !opens(c)), was = g.all.find((c) => c.on), a = free[Math.floor(r(0, free.length))], z = free[Math.floor(r(0, free.length))]; const [x, y] = [r(a.l + 6, a.l + a.w - 6), r(a.t + 5, a.t + a.h - 5)]; let [tx, ty] = [r(z.l + 7, z.l + z.w - 7), r(z.t + 5, z.t + z.h - 5)]; if (Math.abs(tx - x) < 12) tx = x + (x < z.l + z.w / 2 ? 14 : -14); if (Math.abs(ty - y) > Math.abs(tx - x)) ty = y;
      const near = free.map((c, k) => [away(c, tx, ty), k]).sort((p, q) => p[0] - q[0])[0]; const land = free[near[1]], edge = g.all.some((c) => c !== land && away(c, tx, ty) < 6);
      await drag([[x, y], ...line([x, y], [tx, ty], Math.round(r(4, 22)))], 10); await touch('touchEnd'); await sleep(bar ? 420 : 380); glides += 1;
      const now = await on(sel), box_ = await sheet(); if (box_) await again(`${i}: a sheet came up: ${box_.head}`); else if (!edge && now !== land.name) await again(`${i}: from ${a.name} to ${land.name} it is ${now}, was ${was?.name}`); else if (bar && !(await where()).startsWith(`/${land.name.toLowerCase()}`) && !edge) await again(`${i}: ${await where()} for ${land.name}`);
    }
    for (let i = 0; i < 12; i += 1) {
      const g = await row(sel), was = await on(sel), c = g.all[Math.floor(r(0, g.all.length))], [x, y] = mid(c); await drag([[x, y], ...line([x, y], [x + r(-12, 12), y + (i % 2 ? 1 : -1) * r(60, 200)], Math.round(r(4, 14)))], 10); await touch('touchEnd'); await sleep(260); scrolls += 1; await run(`document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); scrollTo(0, 0); 1`); if ((await on(sel)) !== was || (await sheet())) await again(`scroll ${i}: ${was} to ${await on(sel)}`);
    }
    for (let i = 0; i < 12; i += 1) {
      const g = await row(sel), was = await on(sel), c = g.all.filter((k) => !opens(k)), a = c[Math.floor(r(0, c.length))], [x, y] = mid(a), z = mid(c[Math.floor(r(0, c.length))])[0], [tx, ty] = [z, y > 420 ? g.t - 90 : g.t + g.h + 90]; await drag([[x, y], [x + 9, y], ...line([x + 9, y], [z, y], 6), ...line([z, y], [tx, ty], 8)], 10); await touch('touchEnd'); await sleep(260); offs += 1; if ((await on(sel)) !== was || (await sheet())) await again(`off ${i}: ${was} to ${await on(sel)}`);
    }
    check(`${name}: ${glides} glides, ${scrolls} scrolls and ${offs} let go off it, ${wrong.length} wrong`, !wrong.length, wrong.slice(0, 3).join(' ; '));
  }
});
await part('quick', async () => {
  path = '/today'; await open(OPEN); const g = await row(BAR), q = await box(`[...document.querySelectorAll('[role=button],button')].find((e) => e.getAttribute('aria-label') === 'Quick')`), wrong = [];
  for (let i = 0; i < 40; i += 1) { const c = g.all[i % 4], [x, y] = mid(c); await drag([[x, y], ...line([x, y], [r(q.l + 18, q.l + q.w - 2), r(q.t + 6, q.t + q.h - 6)], Math.round(r(4, 20)))], 10); await touch('touchEnd'); await sleep(300); const s = await sheet(); if (s || (await where()) !== '/today') { wrong.push(`${s?.head} ${await where()}`); await open(OPEN); } }
  check(`let go on Quick: 40 times, ${wrong.length} wrong`, !wrong.length, wrong.slice(0, 3).join(' ; ')); await tap(q.x, q.y); await sleep(700); check('a tap on Quick still opens it', !!(await sheet())); await shut();
  const bad = []; for (let i = 0; i < 24; i += 1) { const c = (await row(BAR)).all[Math.floor(r(0, 4))]; await tap(r(c.l + 8, c.l + c.w - 8), r(c.t + 6, c.t + c.h - 6)); await sleep(350); if ((await on(BAR)) !== c.name) bad.push(`${c.name}: ${await on(BAR)}`); } check(`taps on the bar: 24 times, ${bad.length} wrong`, !bad.length, bad.slice(0, 3).join(' ; '));
});
await part('films', async () => {
  path = '/today'; await open(OPEN); let g = await row(BAR); const a = mid(g.all[0]), z = mid(g.all[3]), b = mid(g.all[1]);
  await record('bar', async () => { await sleep(400); await drag([a, ...line(a, z, 46)], 16); await sleep(150); for (const p of line(z, b, 26)) { await touch('touchMove', ...p); await sleep(16); } await shot('bar-under-a-finger'); await sleep(250); await touch('touchEnd'); await sleep(900); }); check('the page is where it was let go', (await where()) === '/plan', await where()); await shot('bar-let-go');
  g = await row('[role=tablist][aria-label=Plan]'); await record('sections', async () => { const p = mid(g.all[0]), q = mid(g.all[2]); await sleep(300); await drag([p, ...line(p, q, 34)], 16); await shot('sections-under-a-finger'); await touch('touchEnd'); await sleep(800); });
  path = '/worship'; await open(OPEN); await press('Earlier days'); g = await row('[role=radiogroup][aria-label="Earlier days"]'); await record('days', async () => { const p = mid(g.all.at(-1)), q = mid(g.all[1]); await sleep(300); await drag([p, ...line(p, q, 40)], 16); await shot('days-under-a-finger'); await touch('touchEnd'); await sleep(800); });
  path = '/rhythm'; await open(OPEN); g = await row('[role=radiogroup][aria-label=Period]'); await record('period', async () => { const p = mid(g.all[0]), q = mid(g.all[2]); await sleep(300); await drag([p, ...line(p, q, 40)], 16); await shot('period-under-a-finger'); await touch('touchEnd'); await sleep(800); });
  path = '/today'; await open('data=rich&at=15:50&theme=dark'); g = await row(BAR); await drag([mid(g.all[0]), ...line(mid(g.all[0]), mid(g.all[2]), 20)], 16); await shot('dark-bar'); await touch('touchEnd');
  await open(`${OPEN}&motion=reduce`); g = await row(BAR); await drag([mid(g.all[0]), ...line(mid(g.all[0]), [mid(g.all[2])[0] + 14, mid(g.all[2])[1]], 20)], 16); await shot('still-bar'); const pill = await box(Q('tab-bar-pill')); check('with reduced motion the pill stands on a tab, not between two', Math.abs(pill.x - mid(g.all[2])[0]) < 1.5, `${pill.x} for ${mid(g.all[2])[0]}`); await touch('touchEnd'); await sleep(400); check('and the page opens', (await where()) === '/worship', await where());
});
await part('sheets', async () => {
  path = '/today'; await open(OPEN); await press('Dhuhr'); await sleep(500); await shot('prayer-sheet'); const s = '[role=radiogroup][aria-label^="How present"]'; if (await row(s)) { await run(`document.querySelector('${s}').scrollIntoView({ block: 'center' }); 1`); await sleep(300); const g = await row(s); await drag([mid(g.all[0]), ...line(mid(g.all[0]), mid(g.all[3]), 24)], 16); await shot('rating-under-a-finger'); await touch('touchEnd'); await sleep(400); await shot('rating-let-go'); check('a rating is let go on 4', (await on(s))?.startsWith('4'), await on(s)); check('and its sheet is still there', !!(await sheet())); } else console.log('no rating here', JSON.stringify(await sheet())?.slice(0, 400));
});
await part('mouse', async () => {
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await size(1280, 860, 1, false); path = '/rhythm'; await open1(OPEN); await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); const s = '[role=radiogroup][aria-label=Period]', g = await row(s), a = mid(g.all[0]), z = mid(g.all[2]); const m = (type, p) => cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: 1, clickCount: 1 });
  await m('mousePressed', a); for (const p of line(a, z, 20)) { await m('mouseMoved', p); await sleep(12); } await m('mouseReleased', z); await sleep(400); check('a mouse can drag along a control too', (await on(s)) === g.all[2].name, await on(s)); await mouse(...a); await sleep(400); check('and click', (await on(s)) === g.all[0].name, await on(s)); await run(`document.querySelector('${s} [aria-checked=true]').focus(); 1`); await key('ArrowRight'); await sleep(300); check('and the arrow keys choose', (await on(s)) === g.all[1].name, await on(s)); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }); await size(390, 844);
});
await part('speed', async () => {
  path = '/today'; for (const rate of [1, 6]) { await open(OPEN); const g = await row(BAR), a = mid(g.all[0]), z = mid(g.all[3]); await cdp('Emulation.setCPUThrottlingRate', { rate }); const ms = await speed(async () => { for (let i = 0; i < 3; i += 1) { await drag([a, ...line(a, z, 50), ...line(z, a, 50)], 8); await touch('touchEnd'); await sleep(200); } }); console.log(`gliding along the bar, ${rate} times slower: middle / 95th / longest ms ${ms}`); check(`${rate} times slower it keeps up`, Number(ms.split(' / ')[0]) <= 34, ms); await cdp('Emulation.setCPUThrottlingRate', { rate: 1 }); }
});
console.log('pages that heard no touch, and were opened anew:', deaf); check('no errors on the page', !errors.length, errors.slice(0, 4).join(' ; '));
fs.writeFileSync('shots/results.txt', results.join('\n') + '\n'); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
