/** One Chrome with one profile: signed in with the old website, then the site is updated under it. Its key and entries have to stay. */
import fs from 'node:fs'; import { spawn } from 'node:child_process';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); fs.mkdirSync('shots', { recursive: true });
let bad = 0, n = 0; const said = []; const say = (...a) => { said.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); console.log(said.at(-1)); fs.writeFileSync('shots/said.txt', said.join('\n') + '\n'); };
const check = (what, ok, extra = '') => { if (!ok) bad += 1; say(ok ? 'PASS' : 'FAIL', what, extra); };
let chrome, port = 9222;
async function open() {
  port += 1; chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--no-first-run', `--remote-debugging-port=${port}`, '--user-data-dir=/tmp/profile', '--window-size=500,900', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await sleep(500); } }
}
async function tab() {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(); const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const waits = new Map(), lab = [], errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data); if (d.id) { const [y, no] = waits.get(d.id) ?? []; waits.delete(d.id); return d.error ? no?.(new Error(d.error.message)) : y?.(d.result); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(String(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).slice(0, 300));
    if (d.method === 'Runtime.consoleAPICalled') { const a = d.params.args.map((x) => x.value ?? x.description); if (a[0] === '[lab]') lab.push(a.slice(1).join(' ')); else if (d.params.type === 'error') errors.push(a.join(' ').slice(0, 300)); }
  };
  const cdp = (method, params = {}) => new Promise((y, no) => { id += 1; waits.set(id, [y, no]); ws.send(JSON.stringify({ id, method, params })); });
  await cdp('Page.enable'); await cdp('Runtime.enable');
  const run = async (e) => (await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result.value;
  return {
    lab, errors, cdp, run, go: async (url, ms = 6000) => { await cdp('Page.navigate', { url: `http://localhost:8123${url}` }); await sleep(ms); },
    text: () => run('document.body.innerText'), bundle: () => run(`[...document.scripts].map((s) => s.src.split('/').pop()).filter((s) => /entry|index/.test(s)).join(' ')`),
    shot: async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); n += 1; fs.writeFileSync(`shots/light-${String(n).padStart(2, '0')}-${name}.png`, Buffer.from(r.data, 'base64')); },
    press: (words) => run(`(() => { const e = [...document.querySelectorAll('[role=button],button,a,[role=tab],[role=link]')].filter((e) => (e.getAttribute('aria-label') ?? e.textContent).trim().startsWith(${JSON.stringify(words)})).at(-1); e?.click(); return !!e; })()`),
    async ask(what, secs = 60) { lab.length = 0; await cdp('Page.navigate', { url: `http://localhost:8123/?lab=${what}` }); for (let i = 0; i < secs * 4 && !lab.some((l) => /^(DONE|FAILED)/.test(l)); i += 1) await sleep(250); for (const l of lab) say('   ', l.slice(0, 700)); if (!lab.some((l) => l.startsWith('DONE'))) { say('   no DONE;', errors.slice(-4)); await this.shot(`stuck-${what}`); say((await this.text()).slice(0, 400)); } return lab.filter((l) => /^(HAS|AND)/.test(l)).join('\n'); },
    close: () => cdp('Page.close').catch(() => undefined), end: () => cdp('Browser.close').catch(() => undefined),
  };
}
const about = async () => (await fetch('http://localhost:3611/about')).json();
const site = (which) => fs.writeFileSync('/tmp/now', which);
/** Without the internet, or the server away. */
const offline = (yes) => (yes ? fs.writeFileSync('/tmp/offline', '1') : fs.rmSync('/tmp/offline', { force: true }));
const same = (a, b) => a.replace(/"waiting":\d+/g, '') === b.replace(/"waiting":\d+/g, '');
/** Which databases the page has, and how many rows are in each of their stores. */
const HELD = `(async () => { const out = {}; for (const { name, version } of await indexedDB.databases()) { const db = await new Promise((y, n) => { const r = indexedDB.open(name); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); }); out[name + ' v' + version] = Object.fromEntries(await Promise.all([...db.objectStoreNames].map((s) => new Promise((y) => { const r = db.transaction(s).objectStore(s).count(); r.onsuccess = () => y([s, r.result]); })))); db.close(); } return out; })()`;
async function round(pending) {
  say(`######## ${pending ? 'with "Start again" pressed on another device' : 'as it is'}`); await fetch('http://localhost:3611/reset'); site('dist-old'); offline(false); fs.rmSync('/tmp/profile', { recursive: true, force: true });
  await open(); let t = await tab(); await t.ask('in', 90); await t.ask('more'); const had = await t.ask('has'); check('the old website has it all', /"standing":"open"/.test(had) && /qzverse/.test(had) && /"prayers":9/.test(had));
  await t.go('/today'); const oldBundle = await t.bundle(); say('  old:', oldBundle, await t.run(HELD)); await t.shot('old-today');
  if (pending) { const r = await fetch('http://localhost:3611/api/v2/vault/removal', { method: 'POST', headers: { authorization: 'Bearer access', 'content-type': 'application/json' }, body: '{}' }); say('  start again answers', r.status, (await r.text()).slice(0, 200)); }
  // The site is updated while this page is open
  site('dist-new'); t.errors.length = 0; for (const p of ['Rhythm', 'Worship', 'Plan', 'Today']) { const ok = await t.press(p); await sleep(2500); check(`the page that was open still works: ${p}`, ok && (await t.text()).length > 150, t.errors.slice(-1)[0] ?? ''); } await t.shot('old-page-still-open');
  // Beside it, a second page with the new one
  const u = await tab(); await u.go('/today', 9000); check('a new page has the new website', (await u.bundle()) !== oldBundle, await u.bundle()); await u.shot('new-today');
  const body = await u.text(); say('  ', body.replace(/\n+/g, ' | ').slice(0, 700)); check('and is signed in, with its entries', /Qzname/.test(body) && /qzhabit/.test(body)); say('  new:', await u.run(HELD));
  if (pending) {
    check('it says that they would be erased', /Your entries will be erased on/.test(body)); check('and offers to keep them', /Keep my entries/.test(body));
    check('Keep my entries can be pressed', await u.press('Keep my entries')); await sleep(4000); await u.shot('kept'); const w = await (await fetch('http://localhost:3611/api/v2/vault', { headers: { authorization: 'Bearer access' } })).json(); say('  the server:', JSON.stringify(w).replace(/"[A-Za-z0-9_+/=-]{40,}"/g, '"…"').slice(0, 500)); check('nothing waits to be erased any more', !w.data?.removalDue);
  }
  await t.close(); check('every entry is there', same(await u.ask('has'), had));
  // From this browser alone
  offline(true); check('also without the server', same(await u.ask('has'), had)); offline(false);
  // Chrome closed, and opened again
  await u.end(); await sleep(3000); await open(); t = await tab(); check('and after Chrome was closed', same(await t.ask('has'), had)); await t.go('/today', 8000); check('nobody is asked for a code', !/recovery code to open|Open your entries/i.test(await t.text())); await t.shot('chrome-again');
  // Writes with the new one arrive
  const before = await about(); await t.go('/settings/pause', 5000); const st = await t.text(); check('Screen time says it is in the phone app', /This is in the phone app/.test(st) && /On an iPhone/.test(st)); await t.shot('screen-time'); say('  server', before, 'errors', t.errors.slice(0, 3));
  // Back to the old website, should that ever be needed
  site('dist-old'); check('and the old website still opens them, should it have to go back', same(await t.ask('has'), had)); await t.end(); await sleep(2500);
}
try { await round(false); await round(true); } catch (e) { bad += 1; say('STOPPED', String(e.stack)); }
say('BAD', bad); process.exit(bad ? 1 : 0);
