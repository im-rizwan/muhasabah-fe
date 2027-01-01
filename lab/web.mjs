/** Routines beside the main one, in a real browser, pressed as a person would: Chrome at a phone's and a laptop's size, and Safari. */
import fs from 'node:fs'; import { execSync } from 'node:child_process'; let BOX = '';
const which = process.env.BROWSER, [PORT, SITE, OLD] = [9515, 'http://localhost:8123', 'http://localhost:8124'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), results = []; let n = 0; fs.mkdirSync('shots', { recursive: true });
const check = (what, ok, extra = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${what}${extra !== '' ? ` (${extra})` : ''}`); console.log(results.at(-1)); };
const call = async (method, path, body) => { const r = await (await fetch(`http://localhost:${PORT}${path}`, { method, body: body ? JSON.stringify(body) : undefined })).json(); if (r.value?.error) throw new Error(`${r.value.error}: ${r.value.message}`.slice(0, 300)); return r.value; };
let id, size = ''; const at = (method, path, body) => call(method, `/session/${id}${path}`, body);
const begin = async (name, wide) => {
  size = name; if (id) await at('DELETE', '').catch(() => {});
  const caps = which === 'safari' ? { browserName: 'safari' } : { browserName: 'chrome', 'goog:loggingPrefs': { browser: 'ALL' }, 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', `--window-size=${wide ? '1280,900' : '500,900'}`, '--force-device-scale-factor=2'], ...(wide ? null : { mobileEmulation: { deviceMetrics: { width: 390, height: 844, pixelRatio: 2, touch: true } } }) } };
  id = (await call('POST', '/session', { capabilities: { alwaysMatch: caps } })).sessionId; if (which === 'safari') await at('POST', '/window/rect', { x: 0, y: 30, width: wide ? 1280 : 560, height: 700 }), BOX = `0,30,${wide ? 1280 : 560},700`;
};
const run = (script, ...args) => at('POST', '/execute/sync', { script, args });
/** Safari's own pictures come out empty here, so the Mac's screen is taken. */
const shot = async (name) => { n += 1; if (which === 'safari') { execSync('open -a Safari'); await sleep(350); execSync(`screencapture -x -R ${BOX} "shots/${String(n).padStart(2, '0')}-${size}-${name}.png"`); return; } fs.writeFileSync(`shots/${String(n).padStart(2, '0')}-${size}-${name}.png`, Buffer.from(await at('GET', '/screenshot'), 'base64')); };
const FIND = `const [what, all] = arguments, top = [...document.querySelectorAll('[role=dialog]')].at(-1) ?? document.body;
  const seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', name = (e) => (e.getAttribute('aria-label') ?? e.innerText ?? '').replace(/\\s+/g, ' ').trim();
  const list = [...top.querySelectorAll('button,a,input,textarea,[role]')].filter((e) => seen(e) && e.getAttribute('role') !== 'list'), low = what.toLowerCase();
  const e = list.find((x) => name(x).toLowerCase() === low) ?? list.find((x) => name(x).toLowerCase().startsWith(low)) ?? (all ? list.find((x) => name(x).toLowerCase().includes(low)) : null);`;
const find = async (what, ms = 6000, all = false) => { for (const end = Date.now() + ms; ; await sleep(200)) { const e = await run(`${FIND} e?.scrollIntoView({ block: 'center' }); return e ?? null;`, what, all); if (e) return e; if (Date.now() > end) return null; } };
const words = () => run('return (([...document.querySelectorAll("[role=dialog]")].at(-1) ?? document.body).innerText).replace(/\\n+/g, " | ")');
const has = async (what, ms = 5000) => { for (const end = Date.now() + ms; ; await sleep(200)) { if ((await words()).includes(what)) return true; if (Date.now() > end) return false; } };
const press = async (what, wait = 900) => { const e = await find(what, 6000, true); if (!e) { check(`press "${what}"`, false, (await words()).slice(0, 400)); await shot('not-there'); return false; } await sleep(250); await at('POST', `/element/${Object.values(e)[0]}/click`, {}); await sleep(wait); return true; };
const type = async (text) => { const e = await run(`return [...document.querySelectorAll('[role=dialog]')].at(-1).querySelector('input,textarea')`); await at('POST', `/element/${Object.values(e)[0]}/value`, { text }); await sleep(400); };
const open = async (path, q = 'data=rich&at=15:50', site = SITE) => { await at('POST', '/url', { url: `${site}${path}${path.includes('?') ? '&' : '?'}reset=1&${q.includes("theme=") ? "" : "theme=light&"}${q}` }); for (let i = 0; i < 100 && (await run('return document.body.innerText.length')) < 200; i += 1) await sleep(200); await sleep(1800); };
const to = (what) => run(`${FIND} const t = e ?? [...document.querySelectorAll('*')].find((x) => !x.children.length && x.textContent.trim().startsWith(what)); t?.scrollIntoView({ block: 'center' }); return !!t;`, what, true);
const pages = async (name, k = 4) => { const s = `let e = document.scrollingElement; for (const x of document.querySelectorAll('div')) if (x.scrollHeight > x.clientHeight + 40 && ['auto', 'scroll'].includes(getComputedStyle(x).overflowY) && x.clientHeight > 300 && x.clientHeight > (e === document.scrollingElement ? 0 : e.clientHeight)) e = x;`; for (let i = 0; i < k; i += 1) { await run(`${s} e.scrollTop = ${i} * (e.clientHeight - 140);`); await sleep(500); await shot(`${name}-${i}`); } };
const fits = async (name) => check(`${name}: nothing wider than the page`, (await run('return document.documentElement.scrollWidth - innerWidth')) <= 0);
const part = async (name, f) => { try { await f(); } catch (e) { check(`${size} ${name}`, false, String(e).slice(0, 300)); await shot(`broken-${name}`).catch(() => {}); } };
const row = async (what) => run(`${FIND} return e ? (e.getAttribute('aria-label') ?? e.innerText).replace(/\\s+/g, ' ') : null;`, what, true);

const everything = async () => {
  await part('today', async () => {
    await open('/today'); await pages('today', 5); await fits(`${size} today`); await press('Routine', 700); await to('Sunscreen'); await sleep(400); await shot('today-routine-tab');
    const t = await words(); check(`${size}: each stands under its own name`, t.includes('Skin care') && t.includes('Tahajjud') && t.includes('Sunscreen'), t.slice(0, 900));
    check(`${size}: the main routine is there too`, t.includes('Add to your routine')); await press('Sunscreen: Not yet'); await shot('ticked'); check(`${size}: ticked in place`, await has('1 of 2 done'), await row('Skin care'));
    await press('Skin care'); await shot('folded'); check(`${size}: its name folds it`, !(await words()).includes('Night cream')); await press('Skin care'); check(`${size}: and opens it`, await has('Night cream'));
  });
  await part('full', async () => { await open('/today', 'data=long&at=15:50'); await pages('full', 5); await fits(`${size} full day`); await press('Routine', 700); await shot('full-routine-tab'); });
  await part('plan', async () => {
    await open('/plan?section=routine'); await pages('plan', 3); await fits(`${size} plan`); const t = await words(); check(`${size}: plan names both kinds`, t.includes('Main routine') && t.includes('Other routines') && t.includes('On · 2 things'), t.slice(0, 900)); check(`${size}: nothing stands in another’s place`, !/in its place/.test(t));
    await press('Make another routine', 1100); await shot('make'); await press('Make it'); await shot('make-no-name'); check(`${size}: it asks for a name`, await has('Give it a name')); await type('Evening walk'); await press('Make it', 1800); await shot('made'); check(`${size}: made, and on with no last day`, (await has('Evening walk')) && (await has('Turn it off')), (await words()).slice(0, 400));
    await press('Add something', 1300); await shot('add'); await press('Something of my own', 1200) ; await shot('add-own');
  });
  await part('dates', async () => {
    await open('/plan?section=routine'); await press('Skin care', 1500); await shot('its-page'); await fits(`${size} its page`); await press('Until you turn it off', 1200); await shot('dates'); await press('40 days', 500); await press('Save its days', 1500); await shot('dated'); check(`${size}: a last day given`, (await has('On until')) && !(await words()).includes('Until you turn it off'), (await words()).slice(0, 300));
    await press('Turn it off', 1500); await shot('off'); check(`${size}: off, and what’s in it kept`, (await has('Turn it on')) && (await words()).includes('Sunscreen'), (await words()).slice(0, 300)); await press('Turn it on', 1500); check(`${size}: and on again`, await has('Turn it off'));
    await press('Sunscreen', 1400); await shot('thing'); const t = await words(); check(`${size}: which routine it is in can be changed there`, t.includes('Which routine') && t.includes('Main routine'), t.slice(0, 500)); await to('Which routine'); await shot('which'); await press('Tahajjud', 500); await shot('in-two'); await press('Save', 1500); await shot('in-two-saved'); check(`${size}: and says what else it is in`, await has('Also in Tahajjud'), (await words()).slice(0, 400));
  });
  await part('before', async () => { await open('/today', 'data=before&at=15:50'); await shot('back-note'); check(`${size}: someone whose Travel took its place hears that the main one is back`, await has('Your main routine is back'), (await words()).slice(0, 500)); await pages('back', 4); await press('See your routines', 1500); await pages('back-plan', 2); await press('Travel', 1500); await pages('back-travel', 2); });
  await part('new', async () => { await open('/plan?section=routine', 'data=fresh&at=10:50'); await pages('new', 2); });
};
await begin('phone', false); await everything();
if (which === 'chrome') await part('dark', async () => { await open('/today', 'data=rich&at=20:50&theme=dark'); await pages('dark', 4); });
await begin('laptop', true); await everything();
if (process.env.OLDS) for (const [i, v] of process.env.OLDS.split(' ').entries()) { const site = `http://localhost:${8124 + i}`; await begin(`old-${v}`, false); await part('today', async () => { await open('/today', undefined, site); await pages('today', 4); }); await part('plan', async () => { await open('/plan?section=routine', undefined, site); await pages('plan', 3); const t = await words(); console.log(`OLD ${v}: ${t.slice(0, 2500)}`); for (const r of ['Skin care', 'Tahajjud']) { await open('/plan?section=routine', undefined, site); await press(r, 1500); await shot(`page-${r.slice(0, 4)}`); console.log(`OLD ${v} ${r}: ${(await words()).slice(0, 1200)}`); } }); }
if (which === 'chrome') { const log = (await at('POST', '/se/log', { type: 'browser' }).catch(() => [])).filter((l) => l.level === 'SEVERE').map((l) => l.message.slice(0, 300)); check('no errors on the page', !log.length, log.slice(0, 4).join(' || ')); }
fs.writeFileSync('shots/results.txt', results.join('\n') + '\n'); await at('DELETE', '').catch(() => {}); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
