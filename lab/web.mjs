/** The time ahead in a real browser, by the browser's own WebDriver. */
import fs from 'node:fs'; import http from 'node:http';
const DRIVER = 'http://localhost:9515', BASE = 'http://localhost:8123', B = process.env.BROWSER, results = []; let at = '', n = 0, look = 'light';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (what, ok, extra = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); console.log(results.at(-1)); };
const wd = (method, to, body) => new Promise((yes, no) => { const t = body && JSON.stringify(body); const q = http.request(DRIVER + to, { method, headers: t ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(t) } : {} }, (r) => { let s = ''; r.setEncoding('utf8').on('data', (d) => (s += d)).on('end', () => { const v = JSON.parse(s).value; r.statusCode === 200 ? yes(v) : no(new Error(`${to}: ${v?.error} ${String(v?.message).slice(0, 300)}`)); }); }); q.on('error', no).end(t); });
const run = (script, ...args) => wd('POST', `${at}/execute/sync`, { script, args });
const go = (p) => wd('POST', `${at}/url`, { url: BASE + p });
const shot = async (name) => fs.writeFileSync(`shots/${look}-${String(++n).padStart(2, '0')}-${name}.png`, Buffer.from(await wd('GET', `${at}/screenshot`), 'base64'));
const SEEN = `const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false && !e.closest('[aria-hidden=true],[inert]'); };`;
const FIND = `${SEEN} const w = arguments[0].toLowerCase(); const all = [...document.querySelectorAll('[aria-label],button,a,[role],input,textarea,[dir=auto]')].filter(seen); const t = (e) => (e.getAttribute('aria-label') ?? e.placeholder ?? e.textContent ?? '').trim().toLowerCase(); return all.find((e) => t(e) === w) ?? all.find((e) => t(e).startsWith(w)) ?? null;`;
const find = async (words, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { const e = await run(FIND, words).catch(() => null); if (e) return Object.values(e)[0]; } return null; };
const press = async (words, wait = 700) => { const e = await find(words); if (!e) return check(`press "${words}"`, false, (await run('return document.body.innerText')).slice(0, 300).replace(/\n/g, ' | ')); await wd('POST', `${at}/element/${e}/click`, {}); await sleep(wait); return true; };
const type = async (words, text) => { const e = await find(words); if (!e) return check(`type in "${words}"`, false); await wd('POST', `${at}/element/${e}/value`, { text }); await sleep(700); };
const has = async (words, ms = 4000) => !!(await find(words, ms));
const url = () => run('return location.pathname + location.search + location.hash');
const size = (width, height) => wd('POST', `${at}/window/rect`, { width, height });
const part = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e).slice(0, 400)); await shot(`broken-${name}`).catch(() => {}); } };
const caps = { chrome: { browserName: 'chrome', 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--window-size=500,900'] }, 'goog:loggingPrefs': { browser: 'ALL' } }, firefox: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'] } }, safari: { browserName: 'safari' } }[B];
at = `/session/${(await wd('POST', '/session', { capabilities: { alwaysMatch: caps } })).sessionId}`; fs.mkdirSync('shots', { recursive: true }); await size(500, 900);
const Q = 'data=rich&born=1996-03-14'; const phone = (width, height, dpr = 2) => B === 'chrome' ? wd('POST', `${at}/goog/cdp/execute`, { cmd: 'Emulation.setDeviceMetricsOverride', params: { width, height, deviceScaleFactor: dpr, mobile: false } }) : size(Math.max(500, width), height);
const life = () => run(`return document.querySelector('[role=img][aria-label*="Each box is"]')?.getAttribute('aria-label') ?? ''`);
const DAYS = `document.querySelector('[data-testid=life-days]')`;
const inSight = () => run(`const w = ${DAYS}.getBoundingClientRect(); return [...${DAYS}.querySelectorAll('[role=img][aria-label^="Lunar year"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > w.top && r.top < w.bottom; }).map((e) => e.getAttribute('aria-label'))`);
const wide = () => run('return document.documentElement.scrollWidth - innerWidth');
await part('phone', async () => {
  for (const theme of ['dark', 'light']) {
    look = theme; await phone(390, 844); await go(`/rhythm/ahead?${Q}&theme=${theme}`); await has('Months', 25000); await sleep(1500); await shot('opens'); check('opens on months', (await life()).includes('one month'), await life());
    for (const [z, b] of [['Years', 'year'], ['Weeks', 'week']]) { await press(z, 900); await shot(z.toLowerCase()); check(`${z} is said`, (await life()).endsWith(`Each box is one ${b}.`), await life()); }
    await press('Days', 1200); await shot('days'); check('days opens at today', (await inSight()).some((l) => l.includes('today, and')), JSON.stringify(await inSight())); check('nothing is wider than the page', (await wide()) <= 0, `${await wide()}`);
  }
  await run(`${DAYS}.scrollBy(0, -900)`); await sleep(600); await shot('days-up'); check('years before', (await inSight()).some((l) => l.endsWith('days lived')), JSON.stringify(await inSight()));
  await run(`${DAYS}.scrollTo(0, 1e6)`); await sleep(600); await shot('days-end'); check('the last year', (await inSight()).some((l) => l.startsWith('Lunar year 63 ')), JSON.stringify(await inSight()));
  await press('Go to today', 1200); check('back to today', (await inSight()).some((l) => l.includes('today, and')), JSON.stringify(await inSight()));
});
await part('keys', async () => {
  await go(`/rhythm/ahead?${Q}&theme=light`); await has('Months', 20000); await sleep(800); await run(`document.querySelector('[role=radio][aria-checked=true]').focus()`);
  const key = async (k) => { await wd('POST', `${at}/actions`, { actions: [{ type: 'key', id: 'k', actions: [{ type: 'keyDown', value: k }, { type: 'keyUp', value: k }] }] }); await sleep(700); };
  await key('\uE014'); check('the arrow keys choose the next size', (await life()).includes('one week'), await life()); await key('\uE014'); check('and days', await has('Go to today', 2000)); await shot('by-keys');
  const was = await run(`return ${DAYS}.scrollTop`); await run(`${DAYS}.focus()`); check('the days can be reached by key', await run(`return document.activeElement === ${DAYS}`)); await key('\uE00F'); check('and scrolled by key', (await run(`return ${DAYS}.scrollTop`)) > was);
});
await part('ages', async () => { for (const [n, b] of [['near', '1966-03-14'], ['past', '1956-03-14']]) { await go(`/rhythm/ahead?data=rich&born=${b}`); await has('Months', 20000); await sleep(1000); await shot(n); console.log(n, await life()); await press('Days', 1000); await shot(`${n}-days`); } });
await part('small and wide', async () => {
  look = 'small-large-text'; await phone(320, 568); for (const p of ['/rhythm/ahead', '/rhythm']) { await go(`${p}?${Q}`); await sleep(4000); await shot('320' + p.replaceAll('/', '-')); check(`320 wide: ${p} is not wider than the page`, (await wide()) <= 0, `${await wide()}`); } await go(`/rhythm/ahead?${Q}`); await press('Days', 1000); await shot('320-days');
  look = 'large-text'; await phone(1440, 900, 1); for (const p of ['/rhythm/ahead', '/rhythm', '/today']) { await go(`${p}?${Q}`); await sleep(4000); await shot('wide' + p.replaceAll('/', '-')); }
  await go(`/rhythm/ahead?${Q}`); for (const z of ['Years', 'Weeks', 'Days']) { await press(z, 1000); await shot('wide-' + z.toLowerCase()); }
});
if (B === 'chrome') { const log = await wd('POST', `${at}/se/log`, { type: 'browser' }).catch(() => []); const e = log.filter((l) => l.level === 'SEVERE'); check('no errors in the browser’s console', !e.length, e.slice(0, 4).map((l) => l.message.slice(0, 250)).join(' ; ')); }
await wd('DELETE', at).catch(() => {}); fs.writeFileSync('shots/results.txt', results.join('\n') + '\n'); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
