/** Quick and Find in a real browser, by the browser's own WebDriver. */
import fs from 'node:fs'; import http from 'node:http';
const DRIVER = 'http://localhost:9515', BASE = 'http://localhost:8123', B = process.env.BROWSER, results = []; let at = '', n = 0, look = 'light';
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

const text = () => run('return document.body.innerText').then((t) => t.slice(0, 300).replace(/\n/g, ' | '));
await part('quick', async () => {
  await go('/today?data=rich'); check('Quick stands beside the tabs', await has('Quick', 25000)); await sleep(1200); await shot('today');
  await press('Quick', 900); await shot('quick'); check('its sheet opens', await has('Find anything'));
  await press('Qibla', 1800); await shot('qibla'); check('two presses to the Qibla', (await url()).startsWith('/qibla'), await url()); await press('Close', 900); check('Close is Today', (await url()).startsWith('/today'), await url());
  await press('Quick', 900); await press('Growth', 1500); await shot('growth'); check('Growth opens', (await url()).startsWith('/growth'), await url()); await run('history.back()'); await sleep(1000); check('the browser’s Back is Today', (await url()).startsWith('/today'), await url());
  await press('Quick', 900); await press('Find anything', 1500); await type('Find', 'kaaba'); await shot('find-kaaba'); check('kaaba finds the Qibla', await has('Qibla')); check('the address says no words', !(await url()).includes('kaaba'), await url());
});
await part('without an account', async () => {
  await go('/sign-in?account=signedOut'); check('both are on Sign in', await has('Qibla', 25000)); await sleep(900); await shot('sign-in');
  await press('Qibla', 1500); await shot('open-qibla'); check('the Qibla opens', (await url()).startsWith('/open/qibla'), await text()); await press('Close', 1000); check('Close is Sign in', (await url()).startsWith('/sign-in'), await url());
  await press('Quran', 1500); await shot('open-quran'); await press('1, Al-Fatihah', 0); check('it reads', await has('Al-Fatihah, verse 1', 15000)); await sleep(900); await shot('open-reader'); check('its address says no verse', (await url()) === '/open/read', await url());
  await press('More for verse 1'); await shot('open-verse'); check('copy, and no bookmark', (await has('Copy')) && !(await has('Bookmark', 500)));
});
await part('sizes', async () => {
  await size(500, 900); await go('/today?account=signedIn&data=rich'); await has('Quick', 25000);
  await size(1280, 900); await sleep(1500); await shot('wide-today'); check('the side menu has Growth and Find', (await has('Growth')) && (await has('Find')));
  await press('Find', 1500); await shot('wide-find'); await size(1280, 560); await sleep(800); await shot('short-window'); await size(820, 900); await sleep(800); await shot('tablet');
});
if (B === 'chrome') { const log = await wd('POST', `${at}/se/log`, { type: 'browser' }).catch(() => []); const e = log.filter((l) => l.level === 'SEVERE'); check('no errors in the browser’s console', !e.length, e.slice(0, 4).map((l) => l.message.slice(0, 250)).join(' ; ')); }
await wd('DELETE', at).catch(() => {}); fs.writeFileSync('shots/results.txt', results.join('\n') + '\n'); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
