/** Slide on Today, in Chrome under a real finger: touches, films and speed over Chrome's own protocol. */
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
const open1 = async (q) => { await cdp('Page.navigate', { url: `http://localhost:8123/today?reset=1&${q}` }); await sleep(500); await wait('the bar', `!!${Q('day-slide-bar')} || !!${Q('day-slide')} && document.querySelectorAll('[data-testid^="day-piece-"]').length > 0`); await sleep(1500); };
let n = 0; const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); n += 1; fs.writeFileSync(`shots/${String(n).padStart(2, '0')}-${name}.png`, Buffer.from(r.data, 'base64')); };
const touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const tap = async (x, y) => { await touch('touchStart', x, y); await sleep(50); await touch('touchEnd'); };
const drag = async (pts, ms = 16) => { await touch('touchStart', ...pts[0]); for (const p of pts.slice(1)) { await touch('touchMove', ...p); await sleep(ms); } };
const line = (a, b, k) => Array.from({ length: k + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
const box = (e) => run(`(() => { const r = (${e}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x, t: r.y, w: r.width, h: r.height }; })()`);
const pieces = () => run(`[...document.querySelectorAll('[data-testid^="day-piece-"]')].filter((e) => { for (let p = e; p && p.dataset?.testid !== 'day-slide-bar'; p = p.parentElement) if (p.style.opacity === '0') return false; return true; }).map((e) => { const r = e.getBoundingClientRect(); return { s: e.dataset.testid.slice(10), l: r.x, r: r.right, t: r.y, w: r.width, h: r.height }; })`);
const said = () => run(`(${Q('day-slide-bar')}?.getAttribute('aria-valuetext') ?? '') || ${Q('day-slide')}.innerText.replace(/\\n/g, ' | ')`);
const done = async () => (await pieces()).filter((p) => p.s === 'done').length;
const record = async (name, f) => { film = []; await cdp('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * 3, maxHeight: H * 3 }); await sleep(120); await f(); await cdp('Page.stopScreencast'); const l = film; film = null; fs.mkdirSync(`shots/film-${name}`, { recursive: true }); l.forEach(([t, d], i) => fs.writeFileSync(`shots/film-${name}/${String(i).padStart(3, '0')}-${Math.round((t - l[0][0]) * 1000)}.jpg`, Buffer.from(d, 'base64'))); console.log(`film ${name}: ${l.length} frames in ${l.length ? (l.at(-1)[0] - l[0][0]).toFixed(1) : 0} s`); };
const only = (process.env.ONLY ?? '').split(',').filter(Boolean); const part = async (name, f) => { if (only.length && !only.includes(name)) return; try { await f(); } catch (e) { check(name, false, String(e.stack).slice(0, 300)); await shot(`broken-${name}`).catch(() => {}); } };
/** How long each drawn frame took while f ran, in ms: middle, 95th, longest. */
const speed = async (f) => { await run('window.__t = []; window.__on = true; (function k(t) { __t.push(t); if (__on) requestAnimationFrame(k); })(performance.now()); 1'); await f(); const t = await run('window.__on = false; __t'); const d = t.slice(2).map((x, i) => x - t[i + 1]).sort((a, b) => a - b); return [0.5, 0.95, 0.999].map((q) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * q))])).join(' / '); };
const room = async (name) => { const ps = await pieces(), b = await box(Q('day-slide')); const over = ps.filter((p, i) => i && p.l < ps[i - 1].r + 0.5).length; check(`${name}: ${ps.length} pieces, none over another and none past the edge`, ps.length > 0 && !over && ps.at(-1).r <= W && ps[0].l >= 0, `${over}, narrowest ${Math.min(...ps.map((p) => p.w)).toFixed(1)}, top ${b.t}`); check(`${name}: nothing wider than the page`, (await run('document.documentElement.scrollWidth - innerWidth')) <= 0); };

const sheet = () => run(`(() => { const d = [...document.querySelectorAll('[role=dialog]')].at(-1); return d ? { head: d.querySelector('[role=heading],h1,h2,h3')?.textContent ?? '', words: d.innerText.replace(/\\n+/g, ' | ') } : null; })()`);
const key = async (k, code = k, text) => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, ...(text ? { text } : null), windowsVirtualKeyCode: { Enter: 13, Escape: 27, ' ': 32, ArrowRight: 39, ArrowLeft: 37, Tab: 9 }[k] }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); };
const shut = async () => { for (let i = 0; i < 3 && (await sheet()); i += 1) { await key('Escape'); await sleep(650); } };
const mouse = async (x, y) => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await sleep(40); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); };
const touches = (type, ...ps) => cdp('Input.dispatchTouchEvent', { type, touchPoints: ps.map(([id, x, y]) => ({ id, x, y })) });
const label = () => run(`${Q('day-slide-bar')}?.getAttribute('aria-label')`), top = () => run(`${Q('day-slide')}.innerText.split('\\n')[0]`);
const press = async (name) => { const e = `[...document.querySelectorAll('button,[role=button]')].filter((e) => e.getClientRects().length && ((e.getAttribute('aria-label') ?? e.textContent) === ${JSON.stringify(name)} || (e.getAttribute('aria-label') ?? e.textContent).startsWith(${JSON.stringify(name)}))).at(-1)`; if (!(await run(`!!${e}`))) { check(`${name} is there to press`, false, `${await top()} / ${await label()} / ${await said()} / ${await seen()}`.slice(0, 700)); await shot('not-there'); return; } const b = await box(e); await tap(b.x, b.y); await sleep(700); };
const undo = () => press('Undo');
/** Where each thing stands, by sliding over all of them. */
const where = async () => { const b = await box(Q('day-slide-bar')), at = {}; await touch('touchStart', b.l + 3, b.t + 54); for (let x = 14; x < b.w; x += 4) { await touch('touchMove', b.l + x, b.t + 54); await sleep(24); (at[(await said()).split(',')[0]] ??= []).push(b.l + x); } await touch('touchEnd'); await sleep(500); return Object.fromEntries(Object.entries(at).map(([n, xs]) => [n, xs[Math.floor(xs.length / 2)]])); };
const hold = async (x, y) => { await touch('touchStart', x, y); await sleep(520); };
const move = async (a, b, k = 16, ms = 16) => { for (const p of line(a, b, k)) { await touch('touchMove', ...p); await sleep(ms); } };
/** Two fingers round (x, y), from a apart to b. */
const pinch = async (a, b, x, y, k = 18, ms = 16) => { const at = (d) => [[0, x - d / 2, y], [1, x + d / 2, y]]; await touches('touchStart', at(a)[0]); await touches('touchStart', ...at(a)); for (let i = 1; i <= k; i += 1) { await touches('touchMove', ...at(a + ((b - a) * i) / k)); await sleep(ms); } await touches('touchEnd'); };
/** What the page was told, for finding out why. */
const spy = () => run(`if (!window.__ev) { window.__ev = []; for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'wheel', 'gesturestart']) addEventListener(t, (e) => __ev.push([t.slice(0, 12), e.pointerId, e.pointerType, Math.round(e.clientX ?? 0), Math.round(performance.now())].join(':')), true); } __ev.length = 0; 1`), seen = () => run(`(window.__ev ?? []).join(' ')`);
const Y = 54, OPEN = 'data=rich&at=15:50&theme=light';
await part('stills', async () => {
  for (const [name, w, q] of [['day', 390, OPEN], ['day-dark-360', 360, 'data=rich&at=15:50&theme=dark'], ['long', 390, 'data=long&at=15:50&theme=light']]) { await size(w, w === 360 ? 740 : 844); await open(q); await sleep(900); await shot(name); await room(name); }
});
await part('fill', async () => {
  await size(390, 844); await open(OPEN); await sleep(900); const at = await where(), b = await box(Q('day-slide-bar')); console.log(JSON.stringify(at)); const x = at['Drink water'];
  await record('fill', async () => { await sleep(300); await hold(x, b.t + Y); await move([x, b.t + Y], [x, b.t + Y - 70], 34, 18); await sleep(250); }); await shot('filling'); const shown = await run(`${Q('day-slide')}.innerText.match(/\\d+ of 8 glasses/)?.[0]`); await touch('touchEnd'); await sleep(900); await shot('filled');
  check('what is logged is what it showed', !!shown && (await run(`document.body.innerText.includes(${JSON.stringify(shown ?? 'x')})`)), shown); await undo(); check('Undo empties it', !(await run(`document.body.innerText.includes(${JSON.stringify(shown ?? 'x')})`)));
});
const prayed = () => run(`[...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).filter((t) => /^(Fajr|Dhuhr|Asr|Maghrib|Isha): (Prayed|Made up|Not prayed|Prayed later)/.test(t)).join(', ')`);
const has = (t) => run(`document.body.innerText.includes(${JSON.stringify(t)})`);
await part('sweep', async () => {
  await size(390, 844); await open(OPEN); await sleep(900); const at = await where(), b = await box(Q('day-slide-bar')), d = await done(), x = at['No phone before Fajr'], p0 = await prayed();
  const sweep = async () => { await hold(x, b.t + Y); await move([x, b.t + Y], [at.Asr, b.t + Y], 40, 18); await sleep(200); };
  await record('sweep', async () => { await sleep(300); await sweep(); await shot('sweeping'); await touch('touchEnd'); await sleep(900); }); await shot('asked'); check('it asks how the prayers were prayed', await has('How did you pray these?')); check('and none is logged before the answer', (await prayed()) === p0, `${p0} / ${await prayed()}`);
  await record('answer', async () => { await sleep(200); await press('Prayed later'); await sleep(1500); }); await shot('answered'); const now = await done(); check('several are done at once, with the prayers', now >= d + 6, `${d} to ${now}, ${await prayed()}`); await undo(); await sleep(700); check('one Undo takes them all back', (await done()) === d && (await prayed()) === p0, `${await done()} ${await prayed()}`);
  await sweep(); await touch('touchEnd'); await sleep(700); await press('Not now'); await sleep(900); await shot('not-now'); check('closed without an answer no prayer is logged', (await prayed()) === p0 && (await done()) > d, `${await done()} ${await prayed()}`); await undo(); await sleep(600);
});
await part('carry', async () => {
  await open(OPEN); await sleep(900); const at = await where(), b = await box(Q('day-slide-bar')), x = at['No phone before Fajr'];
  await record('carry', async () => { await sleep(300); await hold(x, b.t + Y); await move([x, b.t + Y], [x, b.t + Y + 60], 14, 18); await move([x, b.t + Y + 60], [at.Maghrib + 14, b.t + Y + 64], 40, 18); await sleep(250); }); await shot('carrying'); await touch('touchEnd'); await sleep(1000); await shot('carried'); const then = await where(); check('it stands after Maghrib now', then['No phone before Fajr'] > then.Maghrib, JSON.stringify(then)); await undo(); await sleep(500); const back = await where(); check('Undo puts it back', back['No phone before Fajr'] < back.Dhuhr);
});
await part('yesterday', async () => {
  await size(390, 844);
  for (const theme of ['light', 'dark']) {
    await open(`data=rich&at=15:50&theme=${theme}`); await sleep(1500); const b = await box(Q('day-slide-bar')), y = b.t + Y; await shot(`${theme}-today`);
    const go = async (from, to, k = 20) => { await touch('touchStart', from, y); await move([from, y], [to, y], k, 16); };
    await record(`${theme}-days`, async () => {
      await sleep(500); await go(170, 24, 26); await sleep(350); await shot(`${theme}-coming`); await move([24, y], [120, y], 16, 16); await sleep(250); await touch('touchEnd'); await sleep(500);
      await go(170, 24, 20); await sleep(120); await touch('touchEnd'); await sleep(1000); await shot(`${theme}-yesterday`);
      await go(200, 24, 18); await sleep(120); await touch('touchEnd'); await sleep(1000);
      await go(200, 366, 18); await sleep(250); await shot(`${theme}-back`); await touch('touchEnd'); await sleep(900); await go(200, 366, 14); await touch('touchEnd'); await sleep(1100);
    });
    check(`${theme}: there, on, and back to today`, /^Maghrib at/.test(await top()), await top());
    await tap(24, y); await sleep(900); check(`${theme}: a tap on the sign goes there`, (await top()) === 'Yesterday', await top()); await room(`${theme} yesterday`); await tap(367, y); await sleep(900); check(`${theme}: and back`, /^Maghrib at/.test(await top()), await top());
    check(`${theme}: today has no sign on the right`, !(await run(`!!${Q('day-slide-after')}`)));
  }
});
/** For people to watch: at a hand's own pace, with the finger drawn. */
await part('clip', async () => {
  await size(390, 844); await open(OPEN); await sleep(1500);
  await run(`(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px;border-radius:22px;background:rgba(40,40,40,.28);border:1.5px solid rgba(255,255,255,.75);box-sizing:border-box;pointer-events:none;z-index:99999;opacity:0;transition:opacity .15s'; document.body.append(d); const at = (e) => { const t = e.touches[0]; if (t) { d.style.transform = 'translate(' + t.clientX + 'px,' + t.clientY + 'px)'; d.style.opacity = 1; } else d.style.opacity = 0; }; for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) addEventListener(n, at, { capture: true, passive: true }); return 1; })()`);
  const b = await box(Q('day-slide-bar')), y = b.t + 66;
  /** Slower at both ends, as a hand goes. */
  const glide = async (from, to, ms) => { const t0 = Date.now(); for (;;) { const u = Math.min(1, (Date.now() - t0) / ms), e = u * u * (3 - 2 * u); await touch('touchMove', from + (to - from) * e, y + Math.sin(u * 3) * 2); if (u === 1) return; await sleep(12); } };
  const go = async (from, to, ms) => { await touch('touchStart', from, y); await sleep(90); await glide(from, to, ms); };
  await record('clip-there', async () => { await sleep(900); await go(210, 24, 750); await sleep(450); await touch('touchEnd'); await sleep(1500); });
  await record('clip-back', async () => { await sleep(300); await go(190, 366, 600); await sleep(300); await touch('touchEnd'); await sleep(1500); });
  await record('clip-turn', async () => { await sleep(300); await go(210, 24, 750); await sleep(500); await glide(24, 150, 650); await sleep(250); await touch('touchEnd'); await sleep(900); });
  await record('clip-quick', async () => { await sleep(300); await go(200, 22, 240); await touch('touchEnd'); await sleep(1200); await go(180, 368, 240); await touch('touchEnd'); await sleep(1300); });
  await record('clip-tap', async () => { await sleep(300); await touch('touchStart', 24, y); await sleep(90); await touch('touchEnd'); await sleep(1400); await touch('touchStart', 367, y); await sleep(90); await touch('touchEnd'); await sleep(1300); });
  const at = await where(), x = at['No phone before Fajr'];
  await record('clip-sweep', async () => { await sleep(500); await touch('touchStart', x, y); await sleep(560); await glide(x, at.Asr, 1300); await sleep(500); await touch('touchEnd'); await sleep(1700); await run(`document.activeElement?.blur?.()`); await press('Prayed'); await sleep(2200); });
  await shot('clip-end');
});
await part('zoom', async () => {
  await open(OPEN); await sleep(1500); const b = await box(Q('day-slide-bar')), y = b.t + Y;
  await record('week', async () => { await sleep(300); await pinch(260, 150, 195, y, 26); await sleep(900); }); await shot('week'); check('a pinch is the week', (await label()) === 'Seven days', await label());
  await record('weeks', async () => { await sleep(300); await pinch(260, 150, 195, y, 26); await sleep(900); }); await shot('weeks'); check('another is the weeks', (await label()) === 'The last five weeks', await label()); check('nothing wider than the page', (await run('document.documentElement.scrollWidth - innerWidth')) <= 0);
  await touch('touchStart', 60, y - 40); await move([60, y - 40], [190, y - 40], 14, 16); await sleep(200); await shot('weeks-named'); await touch('touchEnd'); await sleep(300); const named = await said();
  await record('into', async () => { await sleep(300); await tap(190, y - 40); await sleep(1300); }); await shot('into-a-day'); check('a tap goes into the day that was named', named.startsWith(await top()), `${named} / ${await top()}`); await room('that day'); await press('Back to today'); check('and back', (await said()).includes('Asr'), await said());
  await record('all-at-once', async () => { await sleep(200); await pinch(320, 96, 195, y, 40); await sleep(900); await pinch(80, 330, 195, y + 34, 40); await sleep(1100); }); await shot('out-and-in'); check('out and in again in two moves', (await label()) === 'Your day', await label());
});
await part('ways', async () => {
  await open(OPEN); await sleep(1500); await press('More ways to use the bar'); await shot('ways'); await press('How the bar works'); await sleep(300); await shot('how'); await shut(); await press('More ways to use the bar'); await press('Mark several as done'); await sleep(300); await shot('several'); await shut(); await press('More ways to use the bar'); await press('The last five weeks'); await sleep(600); await shot('weeks-by-button'); check('the button goes to the weeks', (await label()) === 'The last five weeks');
  await open('data=rich&at=15:50&theme=dark'); await sleep(1500); await press('More ways to use the bar'); await press('Seven days'); await sleep(600); await shot('week-dark'); await press('More ways to use the bar'); await press('The last five weeks'); await sleep(600); await shot('weeks-dark');
  await open('data=rich&at=15:50&theme=light&motion=reduce'); await sleep(1500); const b = await box(Q('day-slide-bar')); await spy(); await pinch(260, 150, 195, b.t + Y, 10); await sleep(300); console.log('still', await label(), await seen()); check('with reduced motion the week is there at once', (await label()) === 'Seven days'); await shot('week-still');
});
await part('wide', async () => {
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await size(1280, 860, 1, false); await open1(OPEN); await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await sleep(1500); const b = await box(Q('day-slide-bar'));
  for (let i = 0; i < 9; i += 1) { await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: b.x, y: b.y, deltaX: 0, deltaY: 6, modifiers: 2 }); await sleep(16); } await sleep(1200); await shot('wide-week'); check('two fingers on a trackpad: the week', (await label()) === 'Seven days', await label()); check('and the page itself is not zoomed', (await run('visualViewport.scale')) === 1);
  await press('Back to today'); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: b.x, y: b.t + Y, button: 'right', clickCount: 1 }); await sleep(600); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.t + Y, button: 'right', clickCount: 1 }); await sleep(300); check('the other mouse button does nothing', !(await sheet()), JSON.stringify(await sheet())); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
});
await part('counted', async () => {
  await size(390, 844); await open(OPEN); await sleep(1500); const b = await box(Q('day-slide-bar')), y = b.t + Y, d = await done(); let seed = 7; const r = (a, z) => { seed = (seed * 16807) % 2147483647; return a + ((seed % 10000) / 10000) * (z - a); };
  const count = async (name, n, f) => { let bad = 0, unheard = 0; const how = []; for (let i = 0; i < n; i += 1) { await spy(); const h0 = await run('window.__heard ?? 0'); let w = await f(i); if ((await run('window.__heard ?? 0')) <= h0) { unheard += 1; w ||= 'the page never heard it'; } if (w) { bad += 1; console.log(`wrong ${name} ${i}: ${w} | ${await seen()} | ${await run('JSON.stringify([location.search, history.length, visualViewport.scale, performance.now()])')} | ${JSON.stringify((await cdp('Page.getNavigationHistory')))}`.slice(0, 2500)); await shot(`wrong-${bad}`); if (how.length < 4) how.push(w); await open(OPEN); await sleep(1300); } } check(`${name}: ${n} times, all heard but ${unheard}, ${bad} wrong`, !bad, how.join(' ; ')); };
  const still = async () => ((await sheet()) ? `a sheet: ${(await sheet()).head}` : (await done()) !== d ? `${await done()} done` : (await label()) !== 'Your day' ? await label() : /Yesterday/.test(await top()) ? 'yesterday' : '');
  await count('slides do nothing', 60, async () => { const x = r(60, 330); let to = r(30, 360); if (Math.abs(to - x) < 14) to = x + 14; await drag([[x, y], ...line([x, y], [to, y + r(-9, 9)], Math.round(r(4, 24)))], 14); await touch('touchEnd'); await sleep(220); return still(); });
  const land = async (x, to, k) => { await drag([[x, y], ...line([x, y], [to, y + r(-6, 6)], k)], 12); await touch('touchEnd'); await sleep(650); const t = await top(); if (await run(`!!${Q('day-slide-today')}`)) { await press('Back to today'); await sleep(900); } return t; };
  await count('slid to the end and let go at once goes to yesterday', 40, async () => { const a = r(80, 330), b = r(12, 24), k = Math.round(r(4, 20)), t = await land(a, b, k); return /^Yesterday/.test(t) ? '' : `${t} from ${Math.round(a)} to ${Math.round(b)} in ${k}`; });
  await count('slid to the first piece stays', 40, async () => (/^Yesterday/.test(await land(r(90, 330), r(37, 60), Math.round(r(4, 20)))) ? 'went' : still()));
  await count('scrolls are the page’s', 40, async () => { const x = r(40, 350); await drag([[x, y], ...line([x, y], [x + r(-12, 12), y - r(60, 260)], Math.round(r(4, 14)))], 14); await touch('touchEnd'); await sleep(260); const s = await still(); await run('document.querySelectorAll("*").forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); scrollTo(0, 0); 1'); await sleep(120); return s; });
  await count('small slips of two fingers are nothing', 40, async () => { await pinch(200, 200 * r(0.93, 1.09), r(150, 240), y, 6); await sleep(420); return still(); });
  await count('pinches are one step', 40, async () => { await pinch(260, 260 * r(0.5, 0.72), r(160, 230), y, Math.round(r(6, 24))); await sleep(650); const w = (await label()) === 'Seven days' && !(await sheet()) && (await done()) === d ? '' : await label(); if (!w) { await press('Back to today'); } return w; });
  await count('holding and letting go off the bar is nothing', 20, async () => { const x = r(60, 330); await hold(x, y); await move([x, y], [x + r(40, 90), y], 10, 14); await move([x + 60, y], [x + 60, y - 150], 8, 14); await touch('touchEnd'); await sleep(300); return still(); });
});
await part('speed', async () => {
  for (const [name, q] of [['14', 'data=rich'], ['22', 'data=long']]) { await size(390, 844); await open(`${q}&at=15:50&theme=light`); await sleep(1500); const b = await box(Q('day-slide-bar')), y = b.t + Y;
    const all = { slide: async () => { for (let i = 0; i < 2; i += 1) { await drag([...line([b.l + 30, y], [b.l + b.w - 20, y], 50), ...line([b.l + b.w - 20, y], [b.l + 30, y], 50)], 8); await touch('touchEnd'); } }, zoom: async () => { for (let i = 0; i < 2; i += 1) { await pinch(320, 96, 195, y, 40, 8); await sleep(500); await pinch(80, 330, 195, y + 34, 40, 8); await sleep(500); } }, yesterday: async () => { await spy(); await touch('touchStart', 150, y); await move([150, y], [22, y], 26, 12); await sleep(300); await touch('touchEnd'); await sleep(500); await press('Back to today'); }, sweep: async () => { await hold(b.l + 60, y); await move([b.l + 60, y], [b.l + b.w - 60, y], 40, 12); await move([b.l + b.w - 60, y], [b.l + 60, y], 40, 12); await move([b.l + 60, y], [b.l + 60, y - 160], 10, 12); await touch('touchEnd'); await sleep(400); } };
    for (const rate of [1, 6]) { await cdp('Emulation.setCPUThrottlingRate', { rate }); for (const [what, f] of Object.entries(all)) { const ms = await speed(f); console.log(`${name} things, ${rate} times slower, ${what}: middle / 95th / longest ms ${ms}`); if (rate === 6) check(`${name} things: ${what} keeps up on a slow machine`, Number(ms.split(' / ')[0]) <= 34, ms); } } await cdp('Emulation.setCPUThrottlingRate', { rate: 1 }); }
});
console.log('pages that heard no touch, and were opened anew:', deaf); check('no errors on the page', !errors.length, errors.slice(0, 4).join(' ; '));
fs.writeFileSync('shots/results.txt', results.join('\n') + '\n'); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
