/** Visuals and motion in a real browser, by the browser's own WebDriver. */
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
const type = async (words, text) => { const r = await run(`return [...document.querySelectorAll('input,textarea')].find((e) => (e.getAttribute('aria-label') ?? '').startsWith(arguments[0]) || e.labels?.[0]?.innerText?.startsWith(arguments[0])) ?? [...document.querySelectorAll('input')].filter((e) => e.offsetParent).pop()`, words); const e = r && Object.values(r)[0]; if (!e) return check(`type in "${words}"`, false); await wd('POST', `${at}/element/${e}/value`, { text }); await sleep(700); };
const has = async (words, ms = 4000) => !!(await find(words, ms));
const url = () => run('return location.pathname + location.search + location.hash');
const size = (width, height) => wd('POST', `${at}/window/rect`, { width, height });
const part = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e).slice(0, 400)); await shot(`broken-${name}`).catch(() => {}); } };
const caps = { chrome: { browserName: 'chrome', 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--window-size=500,900'] }, 'goog:loggingPrefs': { browser: 'ALL' } }, firefox: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'] } }, safari: { browserName: 'safari' } }[B];
at = `/session/${(await wd('POST', '/session', { capabilities: { alwaysMatch: caps } })).sessionId}`; fs.mkdirSync('shots', { recursive: true }); await size(500, 900);

const phone = (width, height, dpr = 2) => wd('POST', `${at}/goog/cdp/execute`, { cmd: 'Emulation.setDeviceMetricsOverride', params: { width, height, deviceScaleFactor: dpr, mobile: false } });
const wide = () => run('return document.documentElement.scrollWidth - innerWidth');
const count = (n) => run(`const b = [...document.querySelectorAll('[role=button],button')].find((e) => (e.getAttribute('aria-label') ?? '').startsWith('Count one more')); for (let i = 0; i < ${n}; i++) b.click();`);
await part('dhikr', async () => {
  for (const theme of ['dark', 'light']) {
    look = theme; await phone(390, 844); await go(`/worship?section=dhikr&data=rich&theme=${theme}&reset=1`); await has('Count one more', 25000); await sleep(1200); await shot('33');
    await count(21); await sleep(600); await shot('33-at-21'); await press('Count to 100', 700); await count(47); await sleep(600); await shot('100-at-68');
    await press('Count to 1,000', 700); await count(182); await sleep(600); await shot('1000-at-250'); await press('Count to another number', 900); await type('Your number', '313'); await shot('sheet'); await press('Count to 313', 1200); await shot('313-at-250');
    await count(55); await sleep(600); await shot('313-at-305'); check('nothing is wider than the page', (await wide()) <= 0, `${await wide()}`);
  }
  await press('Count to 313', 900); await run(`document.activeElement?.blur()`); await shot('again');
});
await part('tabs', async () => {
  look = 'light'; await go('/today?data=rich&theme=light&reset=1'); await has('Plan', 25000); await sleep(1500); await shot('today');
  for (const t of ['Plan', 'Worship', 'Growth', 'Rhythm', 'Today']) { await press(t, 1500); check(`${t} opens`, (await url()).startsWith(`/${t.toLowerCase()}`), await url()); }
  // Mid-way, held: the page's own animations slowed down
  await wd('POST', `${at}/goog/cdp/execute`, { cmd: 'Animation.enable', params: {} }).catch(() => {});
  for (const [t, ms] of [['Worship', 70], ['Rhythm', 130], ['Today', 60]]) { await press(t, ms); await shot(`to-${t.toLowerCase()}`); await sleep(700); }
  await press('Dhuhr:', 160); await shot('mark'); await sleep(900); await shot('marked');
  await go('/worship?section=salah&data=rich'); await has('Quran', 20000); await sleep(900); await press('Dhikr', 900); await shot('sections'); check('Dhikr opens', await has('Count one more', 4000));
  look = 'dark'; await go('/today?data=rich&theme=dark&motion=reduce&reset=1'); await has('Plan', 20000); await sleep(1200); await press('Rhythm', 60); await shot('still-rhythm'); check('reduced motion: the page is there at once', await has('Month', 1500));
});
await part('wide', async () => { look = 'large-text'; await phone(1280, 860, 1); for (const p of ['/today', '/worship?section=dhikr']) { await go(`${p}${p.includes('?') ? '&' : '?'}data=rich&theme=light&motion=normal`); await sleep(3500); await shot('wide' + p.split('?')[0].replaceAll('/', '-')); } });
if (B === 'chrome') { const log = await wd('POST', `${at}/se/log`, { type: 'browser' }).catch(() => []); const e = log.filter((l) => l.level === 'SEVERE'); check('no errors in the browser’s console', !e.length, e.slice(0, 4).map((l) => l.message.slice(0, 250)).join(' ; ')); }
await wd('DELETE', at).catch(() => {}); fs.writeFileSync('shots/results.txt', results.join('\n') + '\n'); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
