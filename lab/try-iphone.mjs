/** The mock-up in Safari on a simulated iPhone, with real touches. */
import fs from 'node:fs';
const D = 'http://localhost:9515', sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let failed = 0, n = 0;
const check = (w, ok, x = '') => { if (!ok) failed += 1; console.log(`${ok ? 'PASS' : 'FAIL'} ${w}${x !== '' ? ` (${x})` : ''}`); };
const wd = async (m, p, b) => { const r = await fetch(D + p, { method: m, headers: { 'content-type': 'application/json' }, body: b && JSON.stringify(b) }); const v = (await r.json()).value; if (!r.ok) throw new Error(JSON.stringify(v).slice(0, 400)); return v; };
let at = ''; for (let i = 0; i < 6 && !at; i += 1) { try { at = `/session/${(await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceType': 'iPhone' } } })).sessionId}`; } catch (e) { console.log('waiting', String(e).slice(0, 200)); await sleep(10000); } }
const run = (script, ...args) => wd('POST', `${at}/execute/sync`, { script, args });
const shot = async (k) => { n += 1; fs.writeFileSync(`shots/${String(n).padStart(2, '0')}-${k}.png`, Buffer.from(await wd('GET', `${at}/screenshot`), 'base64')); };
const box = (q, k = 0) => run('const r = document.querySelectorAll(arguments[0])[arguments[1]].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x, t: r.y, w: r.width, h: r.height }', q, k);
const text = (q) => run('return document.querySelector(arguments[0])?.textContent ?? ""', q);
const finger = (steps) => wd('POST', `${at}/actions`, { actions: [{ type: 'pointer', id: 'f', parameters: { pointerType: 'touch' }, actions: steps }] });
const to = (x, y, duration = 0) => ({ type: 'pointerMove', duration, x: Math.round(x), y: Math.round(y), origin: 'viewport' }), down = { type: 'pointerDown', button: 0 }, up = { type: 'pointerUp', button: 0 };
const open = async (hash) => { await wd('POST', `${at}/url`, { url: `http://localhost:8123/index.html?${hash}#${hash}` }); await sleep(1800); await run('window.E = []; addEventListener("error", (e) => E.push(e.message))'); };
const part = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e).slice(0, 300)); await shot(`broken-${name}`).catch(() => {}); } };
await part('slide', async () => {
  await open('islide-wafternoon-m11-llight'); console.log(await run('return innerWidth + " x " + innerHeight + " " + navigator.userAgent')); await shot('slide'); const b = await box('.bar'), was = await text('h1');
  await finger([to(b.l + 30, b.y), down, to(b.l + b.w * .4, b.y, 300), to(b.l + b.w * .85, b.y, 500), up]); await sleep(500); check('sliding shows another thing', (await text('h1')) !== was, await text('h1')); check('sliding alone finishes nothing', (await text('.top b')) === '7 left', await text('.top b')); await shot('slide-after');
  await open('islide-wafternoon-m11-llight'); const g = await box('.do'); await finger([to(g.x, g.y), down, { type: 'pause', duration: 50 }, up]); await sleep(1500); check('one tap finishes the open prayer', (await text('.top b')) === '6 left', await text('.top b'));
  await finger([to(b.x, b.y), down, to(b.x, b.y - 100, 300), up]); await sleep(600); check('a scroll over the bar finishes nothing', (await text('.top b')) === '6 left', await text('.top b')); await run('document.querySelector("#day").scrollTop = 0'); await sleep(300);
  const x = b.l + b.w * .3; await finger([to(x, b.y), down, to(x + 40, b.y, 250), to(x + 40, b.y - 90, 400), up]); await sleep(900); check('pulling a piece up finishes it', (await text('.top b')) === '5 left', await text('.top b')); await shot('slide-pulled'); check('no errors', (await run('return E.join()')) === '');
});
await part('rows', async () => {
  await open('irows-wafternoon-m11-llight'); await shot('rows'); const r = await box('.rw.now'); await finger([to(r.l + 40, r.y), down, to(r.l + r.w * .85, r.y, 450), up]); await sleep(900); check('rows: sliding across finishes', (await text('.top b')) === '6 left', await text('.top b')); const q = await box('.rw:not(.done):not(.p)'); await finger([to(q.x, q.y), down, { type: 'pause', duration: 50 }, up]); await sleep(900); check('rows: one tap finishes', (await text('.top b')) === '5 left', await text('.top b')); await shot('rows-after'); check('rows: no errors', (await run('return E.join()')) === '');
});
await part('pull', async () => {
  await open('ipull-wafternoon-m11-llight'); await shot('pull'); const k = await box('#knob'), g = await box('#dock b.big'); await finger([to(k.x, k.y), down, to(g.l + g.w - 20, k.y, 450), up]); await sleep(1300); check('pull: across finishes', (await text('.top b')) === '6 left', await text('.top b')); const j = await box('#knob'); await finger([to(j.x, j.y), down, { type: 'pause', duration: 50 }, up]); await sleep(1300); check('pull: one tap finishes', (await text('.top b')) === '5 left', await text('.top b')); await shot('pull-after'); check('pull: no errors', (await run('return E.join()')) === '');
});
for (const i of ['slide', 'rows', 'pull']) await part(`${i} whole`, async () => { await open(`i${i}-wnight-m11-ldark`); const b = await box({ slide: '.do', rows: '.rw.now', pull: '#knob' }[i]); await finger([to(b.x, b.y), down, { type: 'pause', duration: 50 }, up]); await sleep(3200); check(`${i}: the last one completes the day`, /All done/.test(await text('.top b')), await text('.top b')); await shot(`${i}-whole`); });
await wd('DELETE', at).catch(() => {}); process.exit(failed ? 1 : 0);
