/** @jest-environment node */
/**
 * The app in a real browser, against a server at the end of the wire that knows locked boxes only.
 * Spoken to by the browser's own WebDriver (chromedriver, geckodriver, safaridriver), so nothing is installed.
 */
import { AxiosError } from 'axios';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { FakeBackend } from '@/vault/__testutils__/backend';

const PORT = 8123, DRIVER = process.env.DRIVER!, BROWSER = process.env.BROWSER!, PROFILE = process.env.PROFILE;
const EMAIL = 'lab@example.com', PASSWORD = 'Correct-horse-9';
const DIST = path.resolve(process.env.DIST ?? 'dist');
let backend = new FakeBackend(EMAIL, PASSWORD);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── The server ────────────────────────────────────────────────────────────────

type Hold = { when: 'before' | 'after'; what: string; caught: () => void; until: Promise<'answer' | 'cut'> };
let hold: Hold | null = null;
const log: string[] = [];
/** Catches the next such request: `before` the server does anything with it, or `after`, before its answer leaves. */
function catchNext(what: string, when: Hold['when']) {
  let let_!: (how: 'answer' | 'cut') => void, caught!: () => void;
  const isCaught = new Promise<void>((r) => (caught = r));
  hold = { what, when, caught, until: new Promise((r) => (let_ = r)) };
  return { caught: isCaught, release: let_ };
}
const csp = /Content-Security-Policy\n\s+value: "(.*)"/.exec(fs.readFileSync('render.yaml', 'utf8'))![1]!.replace('; upgrade-insecure-requests', '').replace(/https:\/\/track-your-life\S+/, `http://localhost:${PORT}`);
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
const web = http.createServer(async (req, res) => {
  const url = new URL(req.url!, `http://localhost:${PORT}`);
  if (!url.pathname.startsWith('/api/')) {
    let file = path.join(DIST, decodeURIComponent(url.pathname));
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'content-security-policy': csp, 'x-content-type-options': 'nosniff' });
    return void fs.createReadStream(file).pipe(res);
  }
  if (BROWSER === 'safari') log.push(`${new Date().toISOString().slice(17, 23)} ${req.method} ${url.pathname}`);
  const json = (status: number, body: unknown) => void (res.writeHead(status, { 'content-type': 'application/json' }), res.end(JSON.stringify(body)));
  if (url.pathname.includes('/health')) return json(200, { success: true, data: { status: 'ok', database: 'connected' } });
  if (url.pathname === '/api/v1/auth/register') return json(201, { success: true, data: { email: EMAIL, message: 'sent' } });
  let body = '';
  for await (const part of req) body += part;
  const mine = hold && `${req.method} ${url.pathname}` === hold.what ? hold : null;
  if (mine) hold = null;
  if (mine?.when === 'before') {
    mine.caught();
    if ((await mine.until) === 'cut') return void req.socket.destroy();
  }
  try {
    const answer = await backend.adapter({ method: req.method, url: url.href, headers: req.headers, data: body } as never);
    if (mine?.when === 'after') {
      mine.caught();
      if ((await mine.until) === 'cut') return void req.socket.destroy();
    }
    json(answer.status, answer.data);
  } catch (error) {
    const answer = (error as AxiosError).response;
    if (answer) json(answer.status, answer.data);
    else json(500, { success: false, error: { code: 'INTERNAL_ERROR', message: String(error) } });
  }
});

// ── The browser ───────────────────────────────────────────────────────────────

let session = '';
async function wd<T = any>(method: string, at: string, body?: object): Promise<T> {
  // Not fetch: jest-expo has the phone's in its place
  const text = body ? JSON.stringify(body) : undefined;
  const [status, answer] = await new Promise<[number, string]>((resolve, reject) => {
    const asked = http.request(`${DRIVER}${at}`, { method, headers: { 'content-type': 'application/json', ...(text ? { 'content-length': Buffer.byteLength(text) } : null) } }, (res) => {
      let all = '';
      res.setEncoding('utf8').on('data', (d) => (all += d)).on('end', () => resolve([res.statusCode!, all]));
    });
    asked.on('error', reject).end(text);
  });
  const { value } = JSON.parse(answer) as { value: any };
  if (status !== 200) throw new Error(`${method} ${at}: ${value?.error} ${String(value?.message).slice(0, 500)}`);
  return value as T;
}
const CAPS: Record<string, object> = {
  chrome: { browserName: 'chrome', 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--window-size=520,1000', ...(PROFILE ? [`--user-data-dir=${PROFILE}`] : [])] } },
  firefox: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless', ...(PROFILE ? ['-profile', PROFILE] : [])] } },
  safari: { browserName: 'safari' },
};
async function openBrowser() {
  const made = await wd('POST', '/session', { capabilities: { alwaysMatch: { ...CAPS[BROWSER], pageLoadStrategy: 'eager', timeouts: { script: 110_000, pageLoad: 60_000 } } } });
  session = `/session/${made.sessionId}`;
  return `${made.capabilities.browserName} ${made.capabilities.browserVersion}`;
}
let stuck = 0;
/** Scrolled to, on the page and on top there. */
const SHOWN = `const shown = (e) => { if (!e.getClientRects().length) return false; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!top && (e.contains(top) || top.contains(e)); };`;
class Tab {
  constructor(readonly handle: string) {}
  static async open(): Promise<Tab> {
    const { handle } = await wd('POST', `${session}/window/new`, { type: 'tab' });
    const tab = new Tab(handle);
    await tab.load();
    return tab;
  }
  private at = () => wd('POST', `${session}/window`, { handle: this.handle });
  async load() {
    await this.at();
    await wd('POST', `${session}/url`, { url: `http://localhost:${PORT}/` });
    await this.ready();
  }
  async go(path: string) {
    await this.at();
    await wd('POST', `${session}/url`, { url: `http://localhost:${PORT}${path}` });
    // Only the first page reads the session: any other shows itself before that
    for (let n = 0; n < 120 && !(await this.run('return !!window.lab').catch(() => false)); n++) await sleep(250);
  }
  async refresh() {
    await this.at();
    await wd('POST', `${session}/refresh`, {});
    await this.ready();
  }
  private async ready() {
    for (let n = 0; n < 200; n++) {
      if (n === 60) await this.picture(`slow-${++stuck}`), console.info(`slow to open: ${JSON.stringify(await this.lab('why').catch(String))}`);
      if (await this.run('return !!window.lab && window.lab.state().auth !== "booting"').catch(() => false)) return;
      await sleep(250);
    }
    throw new Error(`The app never started: ${JSON.stringify(await this.lab('why').catch(String))}`);
  }
  async run<T = any>(script: string, args: unknown[] = []): Promise<T> {
    await this.at();
    return wd<T>('POST', `${session}/execute/sync`, { script, args });
  }
  /** Calls one of src/lab/web.ts and waits for its answer. */
  /** While a page loads itself again there is nothing to ask. */
  async lab<T = any>(what: string, ...args: unknown[]): Promise<T> {
    await this.at();
    const { ok, error } = await wd('POST', `${session}/execute/async`, {
      script: `const done = arguments[arguments.length - 1], [what, args] = arguments;
        Promise.resolve().then(() => window.lab[what](...args)).then((ok) => done({ ok }), (e) => done({ error: String((e && e.stack) || e) + ' ' + ((e && e.code) || '') }));`,
      args: [what, args],
    });
    if (error) throw new Error(error);
    return ok as T;
  }
  /** Begins one, without waiting. */
  start = (what: string, ...args: unknown[]) => this.run(`window.lab[arguments[0]](...arguments[1])`.replace(/^/, 'void '), [what, args]);
  async until(is: (s: any) => boolean, ms = 30_000): Promise<any> {
    let s: any;
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if ((s = await this.lab('state').catch(() => null)) && is(s)) return s;
    throw new Error(`It stayed at ${JSON.stringify(s)}`);
  }
  settled = () => this.until((s) => s.standing === 'open' && !s.waiting && !s.failed && !s.sending && !s.changingKey);
  cdp = async (cmd: string, params: object) => (await this.at(), wd('POST', `${session}/goog/cdp/execute`, { cmd, params }));
  /** The words on the screen, as someone reads them. */
  text = () => this.run<string>('return document.body.innerText');
  async sees(words: string | RegExp, ms = 20_000) {
    let text = '';
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
      text = await this.text();
      if (typeof words === 'string' ? text.includes(words) : words.test(text)) return text;
    }
    await this.picture(`stuck-${++stuck}`);
    console.info(JSON.stringify(await this.lab('why').catch(String)));
    throw new Error(`Never saw ${words}. At ${await this.run('return location.pathname')}: ${text.slice(0, 1500)}`);
  }
  private async find(script: string, arg: string, ms = 15_000): Promise<string> {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
      const found = await this.run<Record<string, string> | null>(`${SHOWN} ${script}`, [arg]);
      if (found) return Object.values(found)[0]!;
    }
    await this.picture(`stuck-${++stuck}`);
    throw new Error(`Nothing to press or fill called ${arg}. At ${await this.run('return location.pathname')}: ${(await this.text()).slice(0, 1500)}`);
  }
  /** Presses what says exactly this, with the browser's own mouse. */
  async press(words: string) {
    const id = await this.find('return [...document.querySelectorAll("*")].filter((e) => e.textContent.trim() === arguments[0] && shown(e)).pop() || null', words);
    await wd('POST', `${session}/element/${id}/click`, {});
    await sleep(400);
  }
  async fill(label: string, text: string) {
    const id = await this.find('return [...document.querySelectorAll("input")].filter((e) => (e.getAttribute("aria-label") || "").startsWith(arguments[0]) && shown(e)).pop() || null', label);
    await wd('POST', `${session}/element/${id}/value`, { text });
  }
  /** Goes to another page of the app and back to Today, some days later. */
  async later(days: number) {
    await this.lab('days', days);
    await this.load();
    await this.settled();
  }
  async close() {
    await this.at();
    await wd('DELETE', `${session}/window`);
  }
  async picture(name: string) {
    await this.at();
    fs.writeFileSync(`shots/light-${name}.png`, Buffer.from(await wd<string>('GET', `${session}/screenshot`), 'base64'));
  }
}

const all = async (tab: Tab) => {
  await tab.lab('send');
  await tab.settled();
  return tab.lab<string[]>('names');
};
/** Five groups or more of four, as a recovery code is written. On the page each group stands by itself. */
const codeIn = (text: string) => /(?:\b[0-9A-Z]{4}\b[\s-]+){4,}\b[0-9A-Z]{4}\b/.exec(text)?.[0].trim().split(/[\s-]+/).join('-') ?? null;
const count = (what: string) => backend.sent.filter((s) => `${s.method} ${new URL(s.url).pathname}` === what).length;
const shapes = (w: string) => [w, Buffer.from(w, 'utf16le').toString('latin1'), ...[0, 1, 2].map((n) => { const whole = Buffer.concat([Buffer.alloc(n), Buffer.from(w)]); return whole.toString('base64').slice(Math.ceil((n * 8) / 6), Math.floor((whole.length * 8) / 6)); })];
const found = (text: string, wanted: string[]) => wanted.filter((w) => shapes(w).some((s) => text.includes(s)));
const keptIn = async (tab: Tab) => {
  const { pieces, keys } = await tab.lab<{ pieces: { where: string; bytes: string }[]; keys: boolean[] }>('kept');
  return { text: pieces.map((p) => Buffer.from(p.bytes, 'base64').toString('latin1')).join('\n'), keys, pieces: pieces.length };
};

let a: Tab, b: Tab, code = '';
beforeAll(async () => {
  fs.mkdirSync('shots', { recursive: true });
  await new Promise<void>((r) => web.listen(PORT, r));
  console.info(await openBrowser());
  await wd('POST', `${session}/window/rect`, { width: 520, height: 1000 }).catch(() => undefined);
  a = new Tab(await wd('GET', `${session}/window`));
});
afterEach(() => {
  if (log.length) console.info(`server: ${log.splice(0).join(' | ')}`);
});
afterAll(async () => {
  await wd('DELETE', session).catch(() => undefined);
  web.close();
  web.closeAllConnections();
});

it('two tabs that sign up at the same moment end up with one key, and both work', async () => {
  await a.load();
  b = await Tab.open();
  // The one signs up. While its key is on the way to the server, the other opens and looks for one too
  const held = catchNext('PUT /api/v2/vault', 'before');
  await b.start('signIn', EMAIL, PASSWORD);
  await Promise.race([held.caught, sleep(20_000).then(() => Promise.reject(new Error('no key was sent')))]);
  await a.load();
  await sleep(2000);
  held.release('answer');
  for (const tab of [a, b]) await tab.settled();
  for (const tab of [a, b]) expect(await tab.until((s) => s.standing === 'open')).toMatchObject({ codeMark: 'unseen', hasCode: false });
  await a.lab('onboard', 'qzname');
  await a.lab('add', 'qz-a');
  await b.lab('add', 'qz-b');
  await a.lab('send');
  await b.lab('send');
  for (const tab of [a, b]) {
    expect(await all(tab)).toEqual(['qz-a', 'qz-b']);
    expect(await tab.lab('state')).toMatchObject({ missing: 0, damaged: 0, failed: false, waiting: 0 });
  }
  console.info(`keys sent at sign-up by two tabs: ${count('PUT /api/v2/vault')}`);
  // Opened again from the disk: the key it kept is the one that counts
  await a.load();
  expect(await all(a)).toEqual(['qz-a', 'qz-b']);
  expect(await b.lab('state')).toMatchObject({ codeMark: 'unseen' });
  await b.close();
  await a.lab('signOut');
});

it('signing up on the screens shows no code at any step', async () => {
  backend = new FakeBackend(EMAIL, PASSWORD);
  await a.go('/welcome');
  await sleep(1200);
  await a.picture('01-welcome');
  if ((await a.text()).includes('Skip')) await a.press('Skip');
  await sleep(1200);
  await a.picture('02-opening-page-private');
  await a.sees('yours alone');
  await a.go('/register');
  await a.sees('Create your account');
  await a.fill('Email', EMAIL);
  await a.fill('Password', PASSWORD);
  await a.picture('03-register');
  await a.press('Create account');
  await a.sees('Check your email');
  await wd('POST', `${session}/actions`, { actions: [{ type: 'key', id: 'k', actions: [...'123456'].flatMap((value) => [{ type: 'keyDown', value }, { type: 'keyUp', value }]) }] });
  const seen: string[] = [];
  const step = async (words: string, name: string) => {
    const text = await a.sees(words);
    await sleep(700);
    await a.picture(name);
    seen.push(await a.run('return location.pathname'));
    expect(codeIn(text)).toBeNull();
    expect(text).not.toMatch(/recovery code|back in/i);
  };
  await step('Email confirmed', '04-confirmed');
  await a.press('Continue').catch(async () => a.press('Set up your profile'));
  await step('A little about you', '05-about');
  await a.fill('What should we call you?', 'qzname');
  await a.press('Continue');
  await step('Where are you based?', '06-where');
  // The country list and the map service aren't there in this lab: saved beneath the screen, then on
  await a.lab('onboard', 'qzname');
  await a.lab('go', '/onboarding/start');
  await step('What would you like to begin with?', '07-start');
  await a.press('Skip for now');
  await a.until((s) => s.standing === 'open');
  await sleep(2500);
  await a.picture('08-today-day-1');
  expect(await a.text()).not.toMatch(/this browser ever forgets/i);
  expect(await a.lab('state')).toMatchObject({ codeMark: 'unseen', hasCode: false });
  console.info(`steps: ${seen.join(', ')}`);
});

it('nothing logged: nothing is asked, even days later', async () => {
  // Also when the screens before stopped halfway
  await a.load();
  if ((await a.lab('state')).auth !== 'signedIn') {
    await a.lab('signIn', EMAIL, PASSWORD);
    await a.settled();
    await a.lab('onboard', 'qzname').catch(() => undefined);
  }
  await a.later(3);
  await a.lab('go', '/today');
  await sleep(2500);
  expect(await a.text()).not.toContain('this browser ever forgets');
  await a.lab('days', 0);
});

it('asks on the second day in a browser, and "Later" means tomorrow', async () => {
  await a.load();
  await a.settled();
  await a.lab('add', 'qz-one');
  await a.lab('log');
  await a.lab('send');
  await a.settled();
  await a.load();
  await sleep(2500);
  expect(await a.text()).not.toContain('this browser ever forgets');
  await a.sees('Save your recovery code now');
  await a.later(1);
  await a.sees('this browser ever forgets');
  expect(await a.text()).not.toContain('Save your recovery code now');
  await sleep(800);
  await a.picture('09-today-day-2');
  await a.press('Later');
  await sleep(800);
  expect(await a.text()).not.toContain('this browser ever forgets');
  await a.load();
  await sleep(2500);
  expect(await a.text()).not.toContain('this browser ever forgets');
  await a.later(2);
  await a.sees('this browser ever forgets');
});

it('reloaded again and again in the middle of whatever it was writing: it always opens', async () => {
  const slowest: number[] = [];
  for (let n = 0; n < 30; n++) {
    await a.go('/');
    // While it opens, reads, writes and sends
    await sleep((n * 37) % 700);
    await a.start('add', `qx-${n}`).catch(() => undefined);
    await sleep((n * 13) % 40);
    const from = Date.now();
    await a.load();
    slowest.push(Date.now() - from);
  }
  await a.settled();
  console.info(`thirty reloads, the slowest took ${Math.max(...slowest)} ms`);
  expect(Math.max(...slowest)).toBeLessThan(12_000);
  await a.lab('send');
  expect(await a.lab('state')).toMatchObject({ failed: false, missing: 0, damaged: 0, waiting: 0 });
});

it('closed in the middle of making the code: nothing is lost, and it asks again', async () => {
  for (const when of ['before', 'after'] as const) {
    const held = catchNext('POST /api/v2/next/take', when);
    await a.start('firstCode', PASSWORD);
    await Promise.race([held.caught, sleep(20_000).then(() => Promise.reject(new Error('nothing was sent')))]);
    await a.refresh();
    held.release('cut');
    await a.settled();
    expect(await all(a)).toEqual(['qz-one']);
    const s = await a.lab('state');
    console.info(`${when}: answers without a status:${await a.run('return localStorage.getItem("lab-zero")')}; ${JSON.stringify(s)}`);
    expect(s).toMatchObject({ codeMark: 'unseen', hasCode: false, missing: 0, damaged: 0, failed: false });
  }
});

it('"Save it now" asks for the password, shows the code, and the other tab goes on by itself', async () => {
  // The tries before gave the password already: that counts for five minutes
  backend.account.confirmed = false;
  b = await Tab.open();
  await b.settled();
  await a.load();
  // At once, though the tries before were cut short
  await a.sees('this browser ever forgets');
  await a.press('Save it now');
  await a.sees('Your password first');
  await sleep(600);
  await a.picture('10-password');
  await a.fill('Password', PASSWORD);
  await a.press('Continue');
  const text = await a.sees('Your way back in', 40_000);
  await sleep(1000);
  await a.picture('11-your-way-back-in');
  code = codeIn(text) ?? '';
  expect(code).toMatch(/^([0-9A-Z]{4}-){4,}[0-9A-Z]{4}$/);
  await b.lab('add', 'qz-other-tab');
  expect(await all(b)).toEqual(['qz-one', 'qz-other-tab']);
  // While it stands on the screen it is nowhere in what the browser keeps
  const kept = await keptIn(a);
  expect(kept.pieces).toBeGreaterThan(10);
  expect(found(kept.text, [code, code.replace(/-/g, ''), 'qz-one', PASSWORD])).toEqual([]);
  expect(kept.keys.length).toBeGreaterThan(3);
  expect(kept.keys.every((extractable) => !extractable)).toBe(true);
  await a.press('I’ve written it down');
  await sleep(1200);
  await a.picture('12-saved');
  expect(await a.lab('state')).toMatchObject({ codeMark: null, hasCode: false });
  expect(await all(a)).toEqual(['qz-one', 'qz-other-tab']);
  const wire = JSON.stringify(backend.sent);
  expect(found(wire, [code, code.replace(/-/g, ''), 'qz-one', 'qzname'])).toEqual([]);
  await b.close();
});

it('Today doesn’t ask again, and the promise and the code have their place in Settings', async () => {
  await a.later(9);
  await a.lab('go', '/today');
  await sleep(2500);
  expect(await a.text()).not.toContain('this browser ever forgets');
  await a.lab('days', 0);
  for (const [path, name] of [['/settings', '13-settings'], ['/settings/privacy', '14-your-privacy']]) {
    await a.lab('go', path);
    await sleep(1800);
    await a.picture(name!);
  }
  await a.sees('Your privacy');
});

it('that code, typed after signing in again, opens everything', async () => {
  await a.lab('signOut');
  await a.lab('days', 0);
  await a.load();
  await a.lab('signIn', EMAIL, PASSWORD);
  await a.until((s) => s.standing === 'locked');
  await a.load();
  await a.sees('In the browser where you signed up');
  await sleep(800);
  await a.picture('15-unlock');
  await a.press('I don’t have a code');
  await sleep(1200);
  await a.picture('16-without-a-code');
  await a.run(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await a.load();
  await a.sees('Open your entries');
  await a.fill('Code', code);
  await a.press('Open');
  await a.until((s) => s.standing === 'open' && !s.sending);
  expect(await all(a)).toEqual(['qz-one', 'qz-other-tab']);
});

it('the quiet line on the first day: the code, hidden again once ten minutes are over', async () => {
  await a.lab('signOut');
  backend = new FakeBackend(EMAIL, PASSWORD);
  await a.load();
  await a.lab('signIn', EMAIL, PASSWORD);
  await a.settled();
  await a.lab('onboard', 'qzname');
  await a.lab('log');
  await a.lab('send');
  await a.load();
  await a.sees('Save your recovery code now');
  await a.press('Save your recovery code now');
  await sleep(500);
  if ((await a.text()).includes('Your password first')) {
    await a.fill('Password', PASSWORD);
    await a.press('Continue');
  }
  const text = await a.sees('Your way back in', 40_000);
  const early = codeIn(text)!;
  expect(early).toMatch(/^([0-9A-Z]{4}-){4,}[0-9A-Z]{4}$/);
  await sleep(800);
  await a.picture('17-code-early');
  // Left in the background for longer than that, and looked at again
  await a.run('window.labDays = 1; document.dispatchEvent(new Event("visibilitychange"))');
  await a.sees('Did you save your code?');
  expect(codeIn(await a.text())).toBeNull();
  await sleep(800);
  await a.picture('18-hidden-again');
  expect(await a.lab('state')).toMatchObject({ hasCode: false, codeMark: 'shown' });
});
