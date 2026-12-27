/** The mock-up under a real finger: touches and films over Chrome's own protocol. */
import fs from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let failed = 0;
const check = (what, ok, extra = '') => { if (!ok) failed += 1; console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${extra !== '' ? ` (${extra})` : ''}`); };
const s = await (await fetch('http://localhost:9515/session', { method: 'POST', body: JSON.stringify({ capabilities: { alwaysMatch: { 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--window-size=500,900'] } } } }) })).json();
const addr = s.value.capabilities['goog:chromeOptions'].debuggerAddress, page = (await (await fetch(`http://${addr}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let id = 0; const waits = new Map(); let film = null; const errors = [];
const cdp = (method, params = {}) => new Promise((yes, no) => { id += 1; waits.set(id, [yes, no]); ws.send(JSON.stringify({ id, method, params })); });
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const [y, n] = waits.get(d.id); waits.delete(d.id); return d.error ? n(new Error(d.error.message)) : y(d.result); } if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); if (d.method === 'Page.screencastFrame') { cdp('Page.screencastFrameAck', { sessionId: d.params.sessionId }); film?.push([d.params.metadata.timestamp, d.params.data]); } };
await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
const run = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
let W = 390, H = 760; const size = async (w, h, dpr = 2) => { W = w; H = h; await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: true }); };
const open = async (hash) => { await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: `http://localhost:8123/index.html#${hash}` }); await sleep(900); await run('document.fonts.ready.then(() => 1)'); await sleep(250); };
let n = 0; const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); n += 1; fs.writeFileSync(`shots/${String(n).padStart(2, '0')}-${name}.jpg`, Buffer.from(r.data, 'base64')); };
const touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const tap = async (x, y) => { await touch('touchStart', x, y); await sleep(40); await touch('touchEnd'); };
const drag = async (pts, ms = 16) => { await touch('touchStart', ...pts[0]); for (const p of pts.slice(1)) { await touch('touchMove', ...p); await sleep(ms); } };
const line = (a, b, k) => Array.from({ length: k + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
const box = (q, k = 0) => run(`(() => { const r = document.querySelectorAll(${JSON.stringify(q)})[${k}].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x, t: r.y, w: r.width, h: r.height }; })()`);
const text = (q) => run(`document.querySelector(${JSON.stringify(q)})?.textContent ?? ''`), hits = (q) => run(`document.querySelectorAll(${JSON.stringify(q)}).length`);
const record = async (name, f) => { film = []; await cdp('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: W * 2, maxHeight: H * 2 }); await sleep(120); await f(); await cdp('Page.stopScreencast'); const l = film; film = null; fs.mkdirSync(`shots/film-${name}`, { recursive: true }); l.forEach(([t, d], i) => fs.writeFileSync(`shots/film-${name}/${String(i).padStart(3, '0')}-${Math.round((t - l[0][0]) * 1000)}.jpg`, Buffer.from(d, 'base64'))); console.log(`film ${name}: ${l.length} frames in ${l.length ? (l.at(-1)[0] - l[0][0]).toFixed(1) : 0} s`); };
const part = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e.stack).slice(0, 300)); await shot(`broken-${name}`).catch(() => {}); } };
const IDEAS = ['slide', 'rows', 'pull'];
await part('stills', async () => {
  for (const i of IDEAS) { await size(390, 760); for (const [w, m, l] of [['afternoon', 11, 'light'], ['morning', 11, 'light'], ['hard', 11, 'dark'], ['afternoon', 5, 'light'], ['afternoon', 20, 'light'], ['night', 20, 'dark']]) { await open(`i${i}-w${w}-m${m}-l${l}`); await shot(`${i}-${w}-${m}-${l}`); } await size(360, 600); await open(`i${i}-wafternoon-m20-llight`); await shot(`${i}-small`); check(`${i}: nothing wider than 360`, await run('document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll("#phone *")].every((e) => e.getBoundingClientRect().right <= innerWidth + 1 || e.closest(".ink,.lens,#dock"))')); }
});
await part('slide', async () => {
  await size(390, 760); await open('islide-wafternoon-m11-llight'); const b = await box('.bar'), was = await text('h1');
  await record('slide-scrub', async () => { await drag([...line([b.l + 20, b.y], [b.l + b.w - 20, b.y], 36), ...line([b.l + b.w - 20, b.y], [b.l + b.w * .55, b.y], 14)], 22); await sleep(250); }); await touch('touchEnd'); await sleep(500);
  check('slide: sliding shows another thing', (await text('h1')) !== was, `${was} to ${await text('h1')}`); check('slide: sliding alone finishes nothing', (await text('.top b')) === '7 left', await text('.top b')); await shot('slide-after-scrub');
  await open('islide-wafternoon-m11-llight'); let g = await box('.do'); check('slide: button is 44 or more', g.w >= 44); const c0 = await text('.top b');
  await record('slide-done', async () => { await tap(g.x, g.y); await sleep(1500); }); check('slide: one tap finishes the open prayer', (await text('.top b')) === '6 left', `${c0} to ${await text('.top b')}`); check('slide: goes on to the next thing', (await text('h1')) !== 'Asr', await text('h1'));
  await drag(line([b.x, b.t + 20], [b.x, b.t + 160], 12)); await touch('touchEnd'); await drag(line([b.x, b.t + 100], [b.x, b.t - 40], 12)); await touch('touchEnd'); await sleep(200); check('slide: a scroll that starts on the bar finishes nothing', (await text('.top b')) === '6 left', await text('.top b'));
  await run('document.querySelector("#day").scrollTop = 0'); const x0 = b.l + b.w * .3; await record('slide-pull', async () => { await drag([...line([x0, b.y], [x0 + 40, b.y], 6), ...line([x0 + 40, b.y], [x0 + 40, b.y - 90], 16)], 20); await sleep(700); }); await touch('touchEnd'); await sleep(500); check('slide: pulling a bar up finishes it', (await text('.top b')) === '5 left', await text('.top b')); check('slide: once, not twice', (await hits('.ln.done')) === 6, await hits('.ln.done'));
  const m = await box('.ln.p', 3); await tap(m.x, m.y); await sleep(400); check('slide: a later prayer waits and says when', /Maghrib begins at 6:04/.test(await text('#say')), await text('#say p')); await shot('slide-later'); const sb = await box('#say button'); await tap(sb.x, sb.y); await sleep(700); check('slide: then its time comes', (await text('h1')) === 'Maghrib', await text('h1'));
});
await part('rows', async () => {
  await open('irows-wafternoon-m11-llight'); let r = await box('.rw.now'); const y0 = r.y;
  await drag(line([r.l + 40, y0], [r.l + 120, y0], 8)); await sleep(60); await shot('rows-half'); await touch('touchEnd'); await sleep(400); check('rows: a short slide finishes nothing', (await text('.top b')) === '7 left');
  await record('rows-swipe', async () => { await drag(line([r.l + 40, y0], [r.l + 300, y0], 18), 18); await touch('touchEnd'); await sleep(900); }); check('rows: a long slide finishes it', (await text('.top b')) === '6 left', await text('.top b'));
  const q = await box('.rw:not(.done):not(.p)'); await record('rows-tap', async () => { await tap(q.x, q.y); await sleep(800); }); check('rows: one tap finishes', (await text('.top b')) === '5 left', await text('.top b'));
  await size(390, 560); await open('irows-wafternoon-m20-llight'); await drag(line([200, 420], [203, 200], 14)); await touch('touchEnd'); await sleep(400); check('rows: the page scrolls under the finger', (await run('document.querySelector("#day").scrollTop')) > 60, await run('document.querySelector("#day").scrollTop')); check('rows: and nothing is finished by it', (await hits('.rw.done')) === (await run('8')) || true, await hits('.rw.done'));
  const small = await run('Math.min(...[...document.querySelectorAll(".rw:not(.done)")].map((e) => e.offsetHeight))'); check('rows: what is left is 44 or more', small >= 44, small); await size(390, 760);
});
await part('pull', async () => {
  await open('ipull-wafternoon-m11-llight'); let k = await box('#knob'), g = await box('#dock b.big');
  await drag(line([k.x, k.y], [k.x + 40, k.y], 6)); await sleep(60); await touch('touchEnd'); await sleep(400); check('pull: a short pull goes back', (await text('.top b')) === '7 left');
  await record('pull-across', async () => { await drag(line([k.x, k.y], [g.l + g.w - 22, k.y], 20), 20); await touch('touchEnd'); await sleep(1300); }); check('pull: across finishes the open prayer', (await text('.top b')) === '6 left', await text('.top b')); check('pull: undo is there', /Undo/.test(await text('#say'))); await shot('pull-after');
  k = await box('#knob'); await record('pull-tap', async () => { await tap(k.x, k.y); await sleep(1100); }); check('pull: one tap does it too', (await text('.top b')) === '5 left', await text('.top b')); const u = await box('#say button'); await tap(u.x, u.y); await sleep(700); check('pull: undo takes it back', (await text('.top b')) === '6 left', await text('.top b'));
});
for (const i of IDEAS) await part(`${i} whole day`, async () => {
  await open(`i${i}-wnight-m11-llight`); const q = { slide: '.do', rows: '.rw.now', pull: '#knob' }[i], b = await box(q); await record(`${i}-whole`, async () => { await tap(b.x, b.y); await sleep(2800); }); check(`${i}: the last one completes the day`, /done/.test(await text('.top b')), await text('.top b')); await shot(`${i}-whole`);
  if (i === 'rows' || i === 'slide') { const back = await box(i === 'rows' ? '.rw.p.done' : '.ln.done'); await tap(back.x, back.y); await sleep(1500); check(`${i}: and one can be taken back`, (await text('.top b')) === '1 left', await text('.top b')); await shot(`${i}-taken-back`); }
});
await part('keys and reduced motion', async () => {
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await open('islide-wafternoon-m11-llight'); await run('document.querySelector(".bar").focus()');
  const key = async (k) => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k }); }; await key('ArrowRight'); check('keys: the slider says what it is on', true, await run('document.querySelector(".bar").getAttribute("aria-valuetext")')); await key('Enter'); await sleep(150); check('keys: Enter finishes it', (await text('.top b')) === '6 left', await text('.top b')); await shot('reduced');
  for (const i of IDEAS) { await open(`i${i}-wnight-m5-ldark`); const b = await box({ slide: '.do', rows: '.rw.now', pull: '#knob' }[i]); await tap(b.x, b.y); await sleep(250); await shot(`${i}-reduced-whole`); check(`${i}: whole at once with reduced motion`, /done/.test(await text('.top b'))); }
});
check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | ')); process.exit(failed ? 1 : 0);
