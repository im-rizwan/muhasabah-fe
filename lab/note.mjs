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

await size(390, 844);
const where = () => run(`(() => { const s = [...document.querySelectorAll('[data-testid=note-strip]')].filter((e) => e.getClientRects().length).at(-1); const m = [...document.querySelectorAll('[aria-label="More ways to use the bar"]')].filter((e) => e.getClientRects().length).at(-1); const c = s?.querySelector('[data-testid=note-close]'); if (!c) return null; const all = [...s.querySelectorAll('*')].map((e) => e.getBoundingClientRect()); return { title: c.getAttribute('aria-label'), top: Math.round(Math.min(...all.map((r) => r.top))), bottom: Math.round(Math.max(...all.map((r) => r.bottom))), day: m ? Math.round(m.getBoundingClientRect().top) : null, height: Math.round(s.getBoundingClientRect().height) }; })()`);
for (const [look, w, h] of [['light', 390, 844], ['dark', 1280, 900]]) await part(look, async () => {
  await size(w, h); await open1(`data=rich&at=15:50&day=2026-12-18&theme=${look}`);
  for (let i = 1; i <= 4; i += 1) {
    let n0 = null; for (const end = Date.now() + 90000; Date.now() < end && !(n0 = await where()); await sleep(1000));
    await sleep(500); n0 = await where(); await shot(`${look}-note-${i}`);
    if (!n0) { check(`${look}: note ${i} comes`, false, (await run('document.body.innerText')).slice(0, 300)); return; }
    check(`${look}: note ${i} has its room`, n0.day >= n0.bottom - 1, JSON.stringify(n0));
    const b = await box(`document.querySelector('[data-testid=note-close]')`); await mouse(b.x, b.y); await sleep(900); check(`${look}: closed`, !(await where()));
  }
});
await part('stays', async () => {
  await size(390, 844); await open1('data=rich&at=15:51&day=2026-12-18&theme=light'); let was = '';
  const date = () => run(`(document.body.innerText.match(/(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \\d+ \\w+/) ?? [''])[0]`);
  for (let i = 1; i <= 6; i += 1) {
    let w = null, d = was; for (const end = Date.now() + 100000; Date.now() < end; await sleep(300)) { d = await date(); w = await where(); if (w && d !== was) break; }
    await sleep(1500); w = await where(); was = d; await shot(`stays-${i}`);
    if (!w) { check(`with nothing closed, note ${i} comes`, false, (await run('document.body.innerText')).slice(0, 300)); return; }
    check(`with nothing closed, note ${i} has its room`, w.day >= w.bottom - 1, `${d} ${JSON.stringify(w)}`);
  }
});
check('no errors', !errors.length, errors.slice(0, 3).join(' ; ')); fs.writeFileSync('shots/results.txt', results.join('\n')); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
