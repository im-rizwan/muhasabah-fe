/** Quick and Find in a real browser, by the browser's own WebDriver. */
import fs from 'node:fs'; import http from 'node:http';
const DRIVER = 'http://localhost:9515', BASE = 'http://localhost:3611', B = process.env.BROWSER, results = []; let at = '', n = 0, look = 'light';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (what, ok, extra = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); console.log(results.at(-1)); };
const wd = (method, to, body) => new Promise((yes, no) => { const t = body && JSON.stringify(body); const q = http.request(DRIVER + to, { method, headers: t ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(t) } : {} }, (r) => { let s = ''; r.setEncoding('utf8').on('data', (d) => (s += d)).on('end', () => { const v = JSON.parse(s).value; r.statusCode === 200 ? yes(v) : no(new Error(`${to}: ${v?.error} ${String(v?.message).slice(0, 300)}`)); }); }); q.on('error', no).end(t); });
const run = (script, ...args) => wd('POST', `${at}/execute/sync`, { script, args });
const go = (p) => wd('POST', `${at}/url`, { url: BASE + p });
const shot = async (name) => fs.writeFileSync(`shots/${look}-${String(++n).padStart(2, '0')}-${name}.png`, Buffer.from(await wd('GET', `${at}/screenshot`), 'base64'));
const SEEN = `const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false && !e.closest('[aria-hidden=true],[inert]'); };`;
const FIND = `${SEEN} const w = arguments[0].toLowerCase(); const over = [...document.querySelectorAll('[role=dialog],[aria-modal=true]')].filter(seen).at(-1) ?? document; const all = [...over.querySelectorAll('[aria-label],button,a,[role],input,textarea,[dir=auto]')].filter(seen); const t = (e) => (e.getAttribute('aria-label') ?? e.placeholder ?? e.textContent ?? '').trim().toLowerCase(); return all.find((e) => t(e) === w) ?? all.find((e) => t(e).startsWith(w)) ?? null;`;
const find = async (words, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { const e = await run(FIND, words).catch(() => null); if (e) return Object.values(e)[0]; } return null; };
const press = async (words, wait = 700) => { const e = await find(words); if (!e) return check(`press "${words}"`, false, (await run('return document.body.innerText')).slice(0, 300).replace(/\n/g, ' | ')); await wd('POST', `${at}/element/${e}/click`, {}); await sleep(wait); return true; };
const type = async (words, text) => { const e = await find(words); if (!e) return check(`type in "${words}"`, false); await wd('POST', `${at}/element/${e}/value`, { text }); await sleep(700); };
const has = async (words, ms = 4000) => !!(await find(words, ms));
const url = () => run('return location.pathname + location.search + location.hash');
const refs = () => run(`${SEEN} return [...document.querySelectorAll('[aria-label]')].filter((e) => /, verse \\d+(, bookmarked)?$/.test(e.getAttribute('aria-label')) && seen(e)).map((e) => [e.getAttribute('aria-label'), Math.round(e.getBoundingClientRect().top)]).filter(([, y]) => y >= 0 && y < innerHeight)`);
const LIST = `document.querySelector('[data-testid=verses]')`;
const scroll = async (by, wait = 400) => { await run(`${LIST}.scrollBy(0, arguments[0])`, by); await sleep(wait); };
const size = (width, height) => wd('POST', `${at}/window/rect`, { width, height });
const open = async (typed) => { await go('/quran/choose?data=rich'); await has('A surah', 25000); await type('A surah', typed); const [e] = [await wd('GET', `${at}/element/active`)]; await wd('POST', `${at}/element/${Object.values(e)[0]}/value`, { text: '\uE007' }); await sleep(1500); };
const part = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e).slice(0, 400)); await shot(`broken-${name}`).catch(() => {}); } };
const caps = { chrome: { browserName: 'chrome', 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--window-size=500,900'] }, 'goog:loggingPrefs': { browser: 'ALL' } }, firefox: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'] } }, safari: { browserName: 'safari' } }[B];
at = `/session/${(await wd('POST', '/session', { capabilities: { alwaysMatch: caps } })).sessionId}`; fs.mkdirSync('shots', { recursive: true }); await size(500, 900);


const text = () => run('return document.body.innerText').then((t) => t.slice(0, 400).replace(/\n/g, ' | '));
const server = (what) => fetch(`http://localhost:3611/${what}`).then((r) => r.json());
const lab = async (what, wait = 5000) => { await go(`/?lab=${what}`); await sleep(wait); };
const part_ = async () => {
  await lab('in', 12000); check('Today', await has('Fajr', 15000)); await shot('today');
  await server('wait'); await go('/today'); check('the browser with the entries asks', await has('Your entries will be erased on', 20000)); await sleep(800); await shot('waits'); await press('Keep my entries', 1500); check('stopped', (await server('about')).waits.removalDue === null);
  await lab('out'); await lab('login', 7000); check('locked', await has('Open your entries', 15000)); await shot('locked');
  await press('I don’t have a code', 1200); await shot('without'); check('the phone first', await has('Use my phone')); await press('Erase my earlier entries', 1000); await shot('sure'); check('asked twice', (await has('Erase your earlier entries?')) && (await server('about')).waits.removalDue === null);
  await press('Erase them on', 3000); check('now it waits', !!(await server('about')).waits.removalDue); await lab('onboard', 6000); check('Today says the day', await has('Your earlier entries are erased on', 15000)); await shot('today-after');
  await run('document.querySelector("[data-testid=note-close]").click()'); await sleep(900); check('closes for the day', !(await has('Your earlier entries are erased on', 1500))); await shot('closed'); await go('/settings'); check('Settings says the day', await has('Recovery code', 15000)); await sleep(800); await shot('settings'); await press('Recovery code', 1500); await shot('settings-code');
  await press('Get them back', 1500); check('back to the lock', (await url()) === '/unlock', await url()); await shot('back'); await press('Use my phone instead', 3000); check('the scan opens there too', (await url()) === '/with-your-phone', await url()); await shot('scan');
  await server('stop'); for (const n of ['first', 'second', 'third']) { await go('/today'); await sleep(2500); check(`stopped: still open at the ${n} start`, await has('Your earlier entries are still there', 15000)); } await shot('stopped');
};
await part('web', part_);
fs.writeFileSync('shots/results.txt', results.join('\n')); await wd('DELETE', at); process.exit(0);
