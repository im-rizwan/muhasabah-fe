// The finished web app, as a person uses it, once from sign-up to goodbye: two Chromes, each with a profile of its own.
//   BASE=<web app> API=<server> EMAIL=… OUT=<folder> CODE_CMD='prints the newest code for $1 (sign-up | delete), or nothing' node lab/live-web.mjs
// It prints no key, no password, no code and no address. What the app sent goes to OUT/sent.json with those taken out.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
const { BASE, API, EMAIL, EMAIL2, OUT, CODE_CMD, GONE_CMD, LEAVE, CHROME = 'http://localhost:9515' } = process.env;
fs.mkdirSync(OUT, { recursive: true });
const kept = LEAVE ? JSON.parse(fs.readFileSync(LEAVE, 'utf8')) : null;
const PASSWORD = kept?.password ?? `Made-up@${randomBytes(9).toString('hex')}`, WORDS = { name: 'Qzname', city: 'Pune' };
const secrets = new Map([...(EMAIL2 ? [[EMAIL2, '<new email>']] : []), [EMAIL, '<email>'], [EMAIL.toLowerCase(), '<email>'], [PASSWORD, '<password>']]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), results = [];
const say = (t) => { let s = String(t); for (const [k, v] of secrets) s = s.replaceAll(k, v); console.log(`${new Date().toISOString().slice(11, 19)}  ${s}`); };
const check = (what, right, extra = '') => { results.push([right, what]); say(`${right ? 'PASS' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); return right; };

class Browser {
  static async open(name, driver, capabilities) {
    const b = Object.assign(new Browser(), { name, driver, shots: 0 });
    const made = await b.wd('POST', '/session', { capabilities: { alwaysMatch: { ...capabilities, timeouts: { script: 60_000, pageLoad: 90_000 } } } });
    b.at = `/session/${made.sessionId}`; say(`${name}: ${made.capabilities.browserName} ${made.capabilities.browserVersion}`); return b;
  }
  async wd(method, at, body) {
    const answer = await fetch(`${this.driver}${at}`, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : null) });
    const { value } = await answer.json();
    if (!answer.ok) throw new Error(`${this.name} ${method} ${at.split('/').slice(3).join('/')}: ${value?.error} ${String(value?.message).slice(0, 300)}`);
    return value;
  }
  run = (script, ...args) => this.wd('POST', `${this.at}/execute/sync`, { script, args });
  go = (path) => this.wd('POST', `${this.at}/url`, { url: BASE + path });
  text = () => this.run('return document.body.innerText').catch(() => '');
  path = () => this.run('return location.pathname');
  async picture(name) { fs.writeFileSync(`${OUT}/${this.name}-${String((this.shots += 1)).padStart(2, '0')}-${name}.png`, Buffer.from(await this.wd('GET', `${this.at}/screenshot`), 'base64')); }
  async until(what, is, ms = 45_000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) { const got = await is().catch(() => null); if (got) return got; }
    await this.picture('stuck').catch(() => undefined);
    throw new Error(`${this.name} waited for "${what}" and saw: ${(await this.text()).replace(/\s+/g, ' ').slice(0, 500)}`);
  }
  see = (words, ms) => this.until(words, async () => (await this.text()).includes(words), ms);
  /** The one that's drawn on top, by its role and what it's called. */
  find = (role, name) => this.run(`const [role, name] = arguments, starts = name.endsWith('*'), want = name.replace(/\\*$/, '');
    const called = (e) => (e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\\s+/g, ' ');
    const all = [...document.querySelectorAll(role === 'field' ? 'input,textarea' : role === 'any' ? '[role],a,button' : '[role=' + role + ']' + (role === 'button' ? ',button' : ''))]
      .filter((e) => (starts ? called(e).startsWith(want) : called(e) === want) && !e.closest('[aria-hidden=true],[inert]') && e.getAttribute('aria-disabled') !== 'true');
    return all.findLast((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }) || null;`, role, name);
  async press(role, name, ms) {
    await this.until(`${role} ${name}`, async () => {
      const e = await this.find(role, name); if (!e) return false;
      await this.wd('POST', `${this.at}/element/${Object.values(e)[0]}/click`, {}); return true;
    }, ms);
    await sleep(400);
  }
  async type(name, words) {
    const e = await this.until(`field ${name}`, () => this.find('field', name));
    await this.wd('POST', `${this.at}/element/${Object.values(e)[0]}/value`, { text: words });
    await sleep(200);
  }
  close = () => this.wd('DELETE', this.at).catch(() => undefined);
}

async function code(what, after) {
  say(`waiting for the code: ${what}`);
  for (const end = Date.now() + 9 * 60_000; Date.now() < end; await sleep(4000)) {
    let got = ''; try { got = execFileSync('bash', ['-c', CODE_CMD, 'code', what], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not there yet */ }
    if (/^\d{6}$/.test(got) && got !== after) { secrets.set(got, '<code>'); return got; }
  }
  throw new Error(`No code came: ${what}`);
}

// ── What Chrome sent, and what came back ──────────────────────────────────────
const sent = [], extra = new Map(), SHOWN = ['referer', 'origin', 'user-agent', 'vault-after', 'vault-now'];
const LOGS = { browserName: 'chrome', 'goog:loggingPrefs': { performance: 'ALL', browser: 'ALL' }, 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--window-size=1000,1000'] } };
/** The names of all headers, and the values of the five that hold no secret. */
const add = (mine, headers) => { for (const [k, v] of Object.entries(headers)) { const name = k.toLowerCase(); if (name.startsWith(':')) continue; mine.headers[name] = SHOWN.includes(name) ? v : '…'; } };
async function gather(b) {
  for (const { message } of await b.wd('POST', `${b.at}/se/log`, { type: 'performance' })) {
    const { method, params } = JSON.parse(message).message, id = `${b.name} ${params.requestId}`, mine = sent.findLast((s) => s.id === id);
    if (method === 'Network.requestWillBeSent') { const one = { id, by: b.name, method: params.request.method, url: params.request.url, headers: {}, body: params.request.postData }; add(one, params.request.headers); add(one, extra.get(id) ?? {}); extra.delete(id); sent.push(one); }
    if (method === 'Network.requestWillBeSentExtraInfo') { if (mine && mine.status === undefined) add(mine, params.headers); else extra.set(id, params.headers); }
    if (method === 'Network.responseReceived' && mine) mine.status = params.response.status;
    if (method === 'Network.loadingFailed' && mine) mine.failed = `${params.errorText} ${params.blockedReason ?? ''}`.trim();
  }
}
const inside = (value) => {
  // The words as they stand, in base64 at each of its three turns, and as hex
  const forms = [value, ...[0, 1, 2].map((n) => Buffer.from(`${' '.repeat(n)}${value}`).toString('base64').slice(n ? 4 : 0).replace(/.{0,3}=*$/, '')), Buffer.from(value).toString('hex')];
  return (text) => forms.some((f) => f.length > 3 && text.toLowerCase().includes(f.toLowerCase()));
};

/** The account goes, from the app's own page. */
async function leave(b, email, last, what = 'delete') {
  await b.go('/account/delete/confirm'); await b.type('Your password', PASSWORD); await b.press('button', 'Send confirmation code'); await b.see('Last check', 60_000);
  const second = await code(what, last);
  await b.type('Code from your email', second); await b.picture('delete');
  // The last digit may send it already; the button is the person's own way
  await b.press('button', 'Delete my account permanently', 5000).catch(() => undefined);
  await b.see('Your account has been deleted', 60_000); check(GOES, true); await b.picture('goodbye');
  const again = await fetch(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) });
  check('signing in afterwards is refused', again.status === 401, String(again.status));
  await gather(b); const asked = sent.findLast((s) => s.method === 'POST' && s.url.endsWith('/auth/delete-account/confirm'));
  check('the server deleted it at once: 200, and not 202 for later', asked?.status === 200, String(asked?.status));
  check('it showed that it has the key: the header Vault-Write-Token', !!asked?.headers['vault-write-token']);
}
async function signIn(b, recovery) {
  await b.go('/sign-in'); await b.type('Email', EMAIL); await b.type('Password', PASSWORD); await b.press('button', 'Sign in');
  await b.see('Open your entries', 60_000); check('a second browser signs in and is asked for the code first', !(await b.text()).includes(WORDS.name)); await b.picture('asks-for-the-code');
  await b.type('Code', recovery); await b.press('button', 'Open'); await b.see(WORDS.name, 60_000);
}
const GOES = 'the account is deleted', state = { password: PASSWORD, recovery: null };

let a, b;
try {
  if (kept) {
    secrets.set(kept.recovery, '<recovery code>'); a = await Browser.open('first', CHROME, LOGS); await signIn(a, kept.recovery); await leave(a, EMAIL); throw 'done';
  }
  const page = await fetch(BASE), policy = page.headers.get('content-security-policy') ?? '';
  check('the page lets the app talk to the new server', policy.includes(API), policy.match(/connect-src[^;]*/)?.[0]);
  check('the page no longer names the old server', !policy.includes('track-your-life'));
  // The app as it's served, for whoever compares it with the reviewed code
  for (const [, at] of (await page.text()).matchAll(/<script[^>]+src="([^"]+)"/g)) fs.writeFileSync(`${OUT}/${at.split('/').pop()}`, Buffer.from(await (await fetch(new URL(at, BASE))).arrayBuffer()));
  a = await Browser.open('first', CHROME, LOGS);
  await a.go('/register');
  await a.type('Email', EMAIL); await a.type('Password', PASSWORD); await a.picture('sign-up');
  await a.press('button', 'Create account'); await a.see('Check your email', 90_000); await a.picture('check-email');
  check('the address of the page holds no email', !/@|%40|email=/i.test(await a.run('return location.href')));
  const first = await code('sign-up');
  await a.type('Code from your email', first);
  await a.see('Email confirmed'); check('signs up, and the emailed code confirms the address', true);
  await a.press('button', 'Continue'); await a.see('Keep this code safe', 60_000);
  const recovery = (await a.run(`const e = [...document.querySelectorAll('[aria-label^="Muhasabah recovery code"]')].pop(); return e.innerText`)).trim().split(/\s+/).join('-');
  secrets.set(recovery, '<recovery code>'); state.recovery = recovery; secrets.set(recovery.replaceAll('-', ''), '<recovery code>'); check('a recovery code is shown', /^[0-9A-Z]{4,}(-[0-9A-Z]{4,})+$/.test(recovery), `${recovery.split('-').length} groups`);
  await a.press('button', 'I’ve kept it'); await a.see('Now type it here'); await a.type('Recovery code', recovery); await a.press('button', 'Continue');
  await a.see('A little about you'); check('typed back, it is taken', true);
  await a.type('What should we call you?', WORDS.name); await a.press('any', 'Female*').catch(() => a.press('radio', 'Female')); await a.press('button', 'Continue');
  await a.see('Where are you based?'); await a.type('City', WORDS.city);
  await a.press('any', 'Country*'); await a.type('Search', 'India'); await sleep(800); await a.press('radio', 'India').catch(() => a.press('any', 'India*')); await sleep(800); await a.picture('where');
  await a.press('button', 'Continue'); await a.see('How should we set your prayer times?', 60_000); await a.picture('prayer-times');
  await a.press('button', 'Continue'); await a.see('See your life in days?', 60_000);
  await a.press('button', 'Skip for now'); await a.see('What would you like to begin with?'); await a.press('button', 'Skip for now');
  await a.see(WORDS.name, 60_000); await a.until('Today', async () => (await a.path()) === '/today'); await sleep(1500); await a.picture('today');
  check('getting started ends on Today, with the name', true);

  const fajr = () => a.run(`const e = [...document.querySelectorAll('[role=checkbox]')].find((e) => /^Fajr/.test(e.getAttribute('aria-label') || '')); return e ? e.getAttribute('aria-label') + ' ' + e.getAttribute('aria-checked') : ''`);
  say(`before: ${await fajr()}`); await a.press('checkbox', 'Fajr*');
  await a.until('Fajr is logged', async () => /true$/.test(await fajr()));
  await sleep(4000); await gather(a);
  await a.go('/today'); await a.see(WORDS.name, 60_000); await a.until('Fajr is still logged', async () => /true$/.test(await fajr()));
  check('Fajr logged on Today, and still there after a reload', true, await fajr()); await sleep(2500); await a.picture('reloaded');
  await a.go('/settings/connection'); await a.see('Everything is synced', 45_000);
  await a.until('both parts working', async () => (await a.text()).split('Working').length === 3); check('Settings, Connection: everything is synced, and both parts are working', true); await a.picture('connection');

  // Each opening has a profile of its own
  b = await Browser.open('second', CHROME, LOGS); await signIn(b, recovery);
  await b.until('Fajr on the second browser', async () => /true$/.test(await b.run(`const e = [...document.querySelectorAll('[role=checkbox]')].find((e) => /^Fajr/.test(e.getAttribute('aria-label') || '')); return String(e && e.getAttribute('aria-checked'))`)));
  check('with the recovery code it shows the name and Fajr from the first', true); await sleep(4000); await b.picture('open'); await gather(b);

  const where = () => a.run('return location.pathname + location.search');
  await a.go('/settings'); await a.press('any', 'Excused days*', 45_000); await a.see('They began earlier', 45_000); await sleep(800); await a.picture('excused');
  check('the excused days open, and the address says only /plan', (await where()) === '/plan', await where());
  await a.press('button', 'Start today'); await a.see('On now', 45_000); await sleep(3500); await a.press('any', 'Settings*'); await a.until('Settings again', async () => (await a.path()) === '/settings'); check('back leads to Settings', true);
  // The message at the bottom begins with the same words
  await a.until('the message has gone', async () => !(await a.text()).includes('Excused days are on'));
  await a.press('any', 'Excused days*', 45_000); await a.see('On now', 45_000); await a.run('location.reload()'); await sleep(2500);
  await a.until('Plan', async () => (await a.path()) === '/plan' && (await a.run('return document.title')).startsWith('Plan'), 60_000); check('a reload there opens Plan', true);
  await a.go('/worship?section=quran&log=1'); await a.see('Your time with the Quran', 45_000); await sleep(1500);
  check('the address doesn’t say which log is open', !/log=/.test(await where()), await where());
  // Opened from an address, the page opens without the form: that part of the address is gone by then
  await a.press('button', 'Log reading'); await a.see('What you did');
  for (const n of [1, 2]) {
    await a.press('any', 'Surah*'); await a.until('the surahs', async () => (await a.path()) === '/quran/surah'); await sleep(800);
    check(`choosing a surah, time ${n}: no number in the address`, (await where()) === '/quran/surah', await where());
    await a.picture('surah'); await a.press('button', '2, *'); await a.see('What you did', 45_000); await sleep(1200);
  }
  await a.go('/account/delete'); await a.press('any', 'Sign out instead'); await a.see('Sign out of this', 20_000); await a.picture('sign-out-instead');
  check('"Sign out instead" asks first', (await a.text()).includes('you’ll need your email, your password, and your recovery code'));
  let last = first, email = EMAIL;
  if (EMAIL2) {
    await a.go('/account/email'); await a.type('New email', EMAIL2); await a.type('Current password', PASSWORD); await a.press('button', 'Send code'); await a.see('Check your new inbox', 60_000);
    last = await code('email', first); await a.type('Code from your new email', last); await a.press('button', 'Confirm new email', 5000).catch(() => undefined);
    await a.see(EMAIL2, 60_000); await a.until('Account', async () => (await a.path()) === '/account'); await sleep(1500); await a.picture('new-email');
    await a.go('/account'); await a.see(EMAIL2, 60_000); check('the email changes at once, and the new one is shown after a reload too', !(await a.text()).includes(EMAIL)); email = EMAIL2;
  }
  await leave(a, email, last);
  if (GONE_CMD) { const left = execFileSync('bash', ['-c', GONE_CMD], { encoding: 'utf8' }).trim(); check('nothing of the account is left in the database', left === '0', left); }
} catch (error) {
  if (error !== 'done') check(`it stopped: ${error.message}`, false);
  // Whatever happened, the made-up account goes. If it can't, what's needed to take it away later is kept
  if (error !== 'done' && !kept && state.recovery && !results.some(([ok, w]) => ok && w === GOES)) await leave(a, EMAIL, undefined, 'delete-again').catch((e) => {
    check(`the account is still there: ${e.message}`, false); fs.writeFileSync('state.json', JSON.stringify(state));
  });
} finally {
  if (a) {
    if (b) await gather(b).catch(() => undefined);
    await gather(a).catch((e) => check(`what was sent could not be read: ${e.message}`, false));
    const toServer = sent.filter((s) => s.url.startsWith(API)), hosts = [...new Set(sent.map((s) => { try { return new URL(s.url).host || s.url.slice(0, 20); } catch { return s.url.slice(0, 20); } }))];
    say(`hosts: ${hosts.join(', ')}; requests to the server: ${toServer.length}`);
    for (const [what, value] of Object.entries(WORDS)) check(`the server got no readable ${what}`, toServer.length > 0 && !toServer.some((s) => inside(value)(`${s.url} ${s.body ?? ''}`)));
    if (state.recovery) check(`the recovery code is in nothing that either browser sent, whole or without its dashes`, sent.some((s) => s.by === 'second') && ![state.recovery, state.recovery.replaceAll('-', '')].some((c) => sent.some((s) => inside(c)(`${s.url} ${s.body ?? ''}`))));
    for (const w of ['FAJR', 'PRAYED', 'latitude', 'KARACHI', 'FEMALE', 'xcused']) check(`and nothing with ${w}`, !toServer.some((s) => (s.body ?? '').includes(w)));
    check('no page was asked for with the email in its address', !sent.some((s) => [EMAIL, EMAIL2].some((e) => e && (s.url.includes(e) || s.url.includes(encodeURIComponent(e))))));
    check('nothing was blocked or failed', !sent.some((s) => s.failed && !/ABORTED/.test(s.failed)), sent.filter((s) => s.failed && !/ABORTED/.test(s.failed)).map((s) => `${s.url.slice(0, 80)} ${s.failed}`).slice(0, 4).join('; '));
    let text = JSON.stringify(sent.map(({ id, ...s }) => ({ ...s, ...(s.body ? { body: (() => { try { return JSON.parse(s.body, (k, v) => (/token$/i.test(k) && typeof v === 'string' ? `<${k}, ${v.length} characters>` : k === 'signUp' ? '<sign-up number>' : v)); } catch { return s.body; } })() } : null) })), null, 1);
    for (const [k, v] of secrets) text = text.replaceAll(k, v).replaceAll(encodeURIComponent(k), v);
    fs.writeFileSync(`${OUT}/sent.json`, text);
    const log = await a.wd('POST', `${a.at}/se/log`, { type: 'browser' }).catch(() => []); for (const l of log.slice(0, 12)) say(`console ${l.level}: ${l.message.slice(0, 220)}`);
    await a.close();
  }
  if (b) await b.close();
  const bad = results.filter(([ok]) => !ok); say(`${results.length - bad.length} of ${results.length} passed`);
  fs.writeFileSync(`${OUT}/results.txt`, results.map(([ok, w]) => { let s = `${ok ? 'PASS' : 'FAIL'} ${w}`; for (const [k, v] of secrets) s = s.replaceAll(k, v); return s; }).join('\n'));
  process.exitCode = bad.length ? 1 : 0;
}
