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
await part('web', async () => {
  await go('/register'); check('the website makes no accounts', await has('Start on your phone', 25000)); await shot('register');
  await go('/sign-in'); await has('Email', 25000); await run('document.querySelector("input").focus()'); await wd('POST', `${at}/element/${Object.values(await wd('GET', `${at}/element/active`))[0]}/value`, { text: 'has@lab.example' }); await sleep(500); await shot('sign-in');
  await press('Forgot password?', 1500); check('Forgot has the address', (await run('return document.querySelector("input").value')) === 'has@lab.example'); await shot('forgot');
  await press('Sign in', 1500); check('and Sign in leads back with it', (await url()) === '/sign-in' && (await run('return document.querySelector("input").value')) === 'has@lab.example', await url());
  await press('Forgot password?', 1500); await press('Send reset code', 2500); await shot('reset-code'); check('the code page', (await url()) === '/reset-code', await url()); check('says nothing of signing up again', !(await text()).includes('Never typed the code'));
});
fs.writeFileSync('shots/results.txt', results.join('\n')); await wd('DELETE', at); process.exit(0);
