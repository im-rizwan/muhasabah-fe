/** The Quran reader in a real browser, by the browser's own WebDriver. */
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
const refs = () => run(`${SEEN} return [...document.querySelectorAll('[aria-label]')].filter((e) => /, verse \\d+(, bookmarked)?(, read)?$/.test(e.getAttribute('aria-label')) && seen(e)).map((e) => [e.getAttribute('aria-label').replace(/, read$/, ''), Math.round(e.getBoundingClientRect().top)]).filter(([, y]) => y >= 0 && y < innerHeight)`);
const LIST = `document.querySelector('[data-testid=verses]')`;
const scroll = async (by, wait = 400) => { await run(`${LIST}.scrollBy(0, arguments[0])`, by); await sleep(wait); };
const size = (width, height) => wd('POST', `${at}/window/rect`, { width, height });
const open = async (typed) => { await go('/quran/choose?data=rich'); await has('A surah', 25000); await type('A surah', typed); const [e] = [await wd('GET', `${at}/element/active`)]; await wd('POST', `${at}/element/${Object.values(e)[0]}/value`, { text: '\uE007' }); await sleep(1500); };
const part = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e).slice(0, 400)); await shot(`broken-${name}`).catch(() => {}); } };
const caps = { chrome: { browserName: 'chrome', 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--window-size=500,900'] }, 'goog:loggingPrefs': { browser: 'ALL' } }, firefox: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'] } }, safari: { browserName: 'safari' } }[B];
at = `/session/${(await wd('POST', '/session', { capabilities: { alwaysMatch: caps } })).sessionId}`; fs.mkdirSync('shots', { recursive: true }); await size(500, 900);

await part('doors', async () => {
  await go('/worship?data=rich&section=quran'); check('the doors are there', await has('Start reading', 25000)); await shot('worship-quran');
  const t = Date.now(); await press('Start reading', 0); check('Al-Fatihah opens', await has('Al-Fatihah, verse 1', 15000), `${Date.now() - t} ms with the Quran's file`); await sleep(800); await shot('fatihah'); check('its address says no verse', (await url()) === '/quran/read', await url());
  await scroll(2500); await sleep(4000); check('reading on', (await refs()).length > 0, JSON.stringify(await refs())); await shot('scrolled');
});
await part('reload', async () => {
  await sleep(4000); const was = await refs(); await wd('POST', `${at}/refresh`, {}); await has('How it looks', 20000); await sleep(1500); const now = await refs(); await shot('reloaded');
  console.log('before', JSON.stringify(was), 'after', JSON.stringify(now)); check('a reload shows verses', now.length > 0, JSON.stringify(now));
});
await part('a verse', async () => {
  await open('67:13'); check('67:13 opens', await has('Al-Mulk, verse 13', 25000)); await sleep(800); await shot('mulk-13'); const r = await refs(); check('it is the first verse in sight', r[0]?.[0] === 'Al-Mulk, verse 13', JSON.stringify(r.slice(0, 2))); check('the address was tidied', !(await url()).includes('67'), await url());
  // Up in small steps: what is looked at must move by exactly as much as was scrolled, while verses are added above
  let worst = 0, steps = 0;
  for (let i = 0; i < 40; i++) {
    const a = await refs(); if (!a.length) { await scroll(-120, 120); continue; }
    const mark = a[0]; const can = await run(`return ${LIST}.scrollTop`); await scroll(-60, 130); const b = (await refs()).find((x) => x[0] === mark[0]); if (b && can > 60) { worst = Math.max(worst, Math.abs(b[1] - mark[1] - 60)); steps++; }
  }
  check('nothing jumps while verses are added above', steps > 15 && worst <= 2, `${steps} steps, at most ${worst} px off`); await shot('above');
});
await part('the end', async () => {
  for (const [typed, name] of [['114:1', 'An-Nas, verse 1'], ['112:1', 'Al-Ikhlas, verse 1'], ['114:6', 'An-Nas, verse 6']]) { await open(typed); await has(name, 20000); await sleep(900); const r = await refs(); check(`${typed} opens at the top`, r[0]?.[0] === name, JSON.stringify(r.slice(0, 2))); console.log(await run(`const b = ${LIST}, c = b.firstElementChild; const s = (e) => [e.tagName, e.offsetTop, e.offsetHeight, e.scrollHeight, getComputedStyle(e).height, getComputedStyle(e).flexShrink, getComputedStyle(e).paddingBottom]; return JSON.stringify([b.scrollTop, b.clientHeight, s(b), s(c), ...[...c.children].map(s)])`)); } await shot('an-nas');
});
await part('sheets', async () => {
  await open('67:13'); await press('More for verse 13'); await shot('verse-sheet'); await press('Bookmark'); check('it says bookmarked', await has('Al-Mulk, verse 13, bookmarked')); await shot('bookmarked');
  await press('More for verse 13'); await press('Write a private note', 1000); await type('Your note', 'He knows what I hide.').catch(() => {}); if (!(await run(`return [...document.querySelectorAll('textarea')].some((e) => e.value)`))) { const e = Object.values(await run(`return document.querySelector('textarea')`))[0]; await wd('POST', `${at}/element/${e}/value`, { text: 'He knows what I hide.' }); } await shot('note'); await press('Save note'); await shot('note-saved');
  if (await has('Footnote', 1500)) { await press('Footnote'); await shot('footnote'); await press('Close'); } else { await scroll(900); if (await has('Footnote', 1500)) { await press('Footnote'); await shot('footnote'); await press('Close'); } }
  await press('How it looks'); await shot('looks'); await press('Show the translation'); await shot('looks-arabic'); await press('Close', 1200); await shot('arabic-alone'); await press('How it looks'); await press('Show the translation'); await press('Close');
});
const text = (re) => run(`${SEEN} const re = new RegExp(arguments[0]); return [...document.querySelectorAll('[dir=auto]')].filter(seen).map((e) => e.textContent.trim()).find((t) => re.test(t)) ?? null`, re);
const nums = (t) => (t ?? '').replace(/\d+:/g, '').match(/\d+/g)?.slice(-2).join(' ');
const reads = async (times = 3) => { for (let i = 0; i < times; i++) { await sleep(6000); await scroll(400); } await sleep(3000); };
await part('leaving', async () => {
  await go('/worship?data=rich&section=quran'); await run('localStorage.clear()'); await go('/worship?data=rich&section=quran'); await press((await has('Carry on reading', 12000)) ? 'Carry on reading' : 'Start reading', 2500); await reads(); let p = await text('^Read (verse )?\\d'); await shot('the-page'); check('the page shows what counts', !!p, p);
  await press('Back', 1200); await shot('read-sheet'); let o = await text('^You read'); check('Back asks exactly that', nums(o) === nums(p), `${p}; ${o}`); await press('Log it', 1800); await shot('logged'); check('it is back, with the place', (await url()).startsWith('/worship') && (await has('Carry on reading')), await url());
  await press('Carry on reading', 2500); await reads(); p = await text('^Read (verse )?\\d'); await wd('POST', `${at}/back`, {}); await sleep(1800); await shot('browser-back'); o = await text('^You read'); check('the browser’s own Back goes at once, and the next page asks', (await url()).startsWith('/worship') && nums(o) === nums(p), `${await url()} ${p}; ${o}`); await sleep(9000); check('it waits for an answer', !!(await text('^You read')));
  await press('Log it', 1500); check('one press logs it', !!(await text('logged$')) && !(await text('^You read')));
  await wd('POST', `${at}/forward`, {}); await sleep(2500); check('Forward opens the reader again', (await url()).startsWith('/quran/read') && (await refs()).length > 0, `${await url()} ${JSON.stringify((await refs())[0])}`); await reads(); await sleep(15000); p = await text('^Read (verse )?\\d'); await sleep(3500);
  await go('/today?data=rich'); await has('Good', 20000); await sleep(2500); await shot('page-closed'); o = await text('^You read'); check('the page was closed: the next opening asks on Today', !!p && nums(o) === nums(p), `${p}; ${o}`); await press('You read', 1000); await shot('its-sheet'); await press('To verse, one earlier'); await press('Not now', 1000); check('“Not now” ends it', !(await text('^You read')));
});
await part('choosing', async () => {
  await go('/quran/choose?data=rich'); await has('A surah', 20000); await shot('choose'); await type('A surah', 'mulk'); await shot('typed'); await press('Al-Mulk', 1500).catch(() => {}); if (!(await url()).startsWith('/quran/read')) await press('67, Al-Mulk', 1500); check('a surah opens', (await url()).startsWith('/quran/read'), await url());
    await go('/quran/search?data=rich'); await type('Words to look for', 'mercy'); await sleep(1500); await shot('search'); console.log(await url()); check('the words are in no address', !(await url()).includes('mercy'), await url());
  await go('/quran/bookmarks?data=rich'); await sleep(3000); await shot('bookmarks'); await go('/qibla?data=rich'); await sleep(3000); await shot('qibla');
});
await part('wide and dark', async () => {
  look = 'dark'; await go('/quran/read?data=rich&theme=dark'); await sleep(4000); await shot('reader'); await go('/worship?data=rich&section=quran'); await sleep(3000); await shot('doors');
  look = 'large-text'; await size(1440, 900); for (const p of ['/worship?data=rich&theme=light&section=quran', '/quran/read?data=rich', '/quran/choose?data=rich', '/quran/search?data=rich', '/quran/bookmarks?data=rich', '/qibla?data=rich']) { await go(p); await sleep(3500); await shot('wide' + p.split('?')[0].replaceAll('/', '-')); }
});
const asked = fs.readFileSync('/tmp/asked.txt', 'utf8').split('\n'); const bad = asked.filter((l) => /67|mercy|mulk|verse|255/i.test(l.replace(/_expo\/\S+|assets\/\S+/g, ''))); check('the website was never told a verse or a word', bad.length === 0, bad.slice(0, 3).join(' ; '));
if (B === 'chrome') { const log = await wd('POST', `${at}/se/log`, { type: 'browser' }).catch(() => []); const e = log.filter((l) => l.level === 'SEVERE'); check('no errors in the browser’s console', !e.length, e.slice(0, 4).map((l) => l.message.slice(0, 250)).join(' ; ')); }
await wd('DELETE', at).catch(() => {}); fs.writeFileSync('shots/results.txt', results.join('\n') + '\n'); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
