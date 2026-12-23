/** @jest-environment node */
/**
 * The app in a real browser, against a server at the end of the wire that knows locked boxes only.
 * Spoken to by the browser's own WebDriver (chromedriver, geckodriver, safaridriver), so nothing is installed.
 */
import { AxiosError } from 'axios';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { FakeBackend, type Sent } from '@/vault/__testutils__/backend';

const PORT = 8123, DRIVER = process.env.DRIVER!, BROWSER = process.env.BROWSER!, PROFILE = process.env.PROFILE;
const EMAIL = 'lab@example.com', PASSWORD = 'Correct-horse-9';
const DIST = path.resolve(process.env.DIST ?? 'dist');
const backend = new FakeBackend(EMAIL, PASSWORD);
const codes: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── The server ────────────────────────────────────────────────────────────────

type Hold = { when: 'before' | 'after'; what: string; caught: () => void; until: Promise<'answer' | 'cut'> };
let hold: Hold | null = null;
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
  const json = (status: number, body: unknown) => void (res.writeHead(status, { 'content-type': 'application/json' }), res.end(JSON.stringify(body)));
  if (url.pathname.includes('/health')) return json(200, { success: true, data: { status: 'ok', database: 'connected' } });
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
  chrome: { browserName: 'chrome', 'goog:chromeOptions': { args: ['--headless=new', '--no-sandbox', '--window-size=900,900', ...(PROFILE ? [`--user-data-dir=${PROFILE}`] : [])] } },
  firefox: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'] } },
  safari: { browserName: 'safari' },
};
async function openBrowser() {
  const made = await wd('POST', '/session', { capabilities: { alwaysMatch: { ...CAPS[BROWSER], pageLoadStrategy: 'eager', timeouts: { script: 110_000, pageLoad: 60_000 } } } });
  session = `/session/${made.sessionId}`;
  return `${made.capabilities.browserName} ${made.capabilities.browserVersion}`;
}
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
  async refresh() {
    await this.at();
    await wd('POST', `${session}/refresh`, {});
    await this.ready();
  }
  private async ready() {
    for (let n = 0; n < 120; n++) {
      if (await this.run('return !!window.lab && window.lab.state().auth !== "booting"').catch(() => false)) return;
      await sleep(250);
    }
    throw new Error('The app never started');
  }
  async run<T = any>(script: string, args: unknown[] = []): Promise<T> {
    await this.at();
    return wd<T>('POST', `${session}/execute/sync`, { script, args });
  }
  /** Calls one of src/lab/web.ts and waits for its answer. */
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
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (is((s = await this.lab('state')))) return s;
    throw new Error(`It stayed at ${JSON.stringify(s)}`);
  }
  settled = () => this.until((s) => s.standing === 'open' && !s.waiting && !s.failed && !s.sending && !s.changingKey);
  cdp = async (cmd: string, params: object) => (await this.at(), wd('POST', `${session}/goog/cdp/execute`, { cmd, params }));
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
const clean = { missing: 0, damaged: 0, failed: false, waiting: 0, unused: false };

let a: Tab, b: Tab;
const expected: string[] = [];
const added = (name: string) => (expected.push(name), expected.sort(), name);
beforeAll(async () => {
  fs.mkdirSync('shots', { recursive: true });
  await new Promise<void>((r) => web.listen(PORT, r));
  console.info(await openBrowser());
});
afterAll(async () => {
  await wd('DELETE', session).catch(() => undefined);
  web.close();
  web.closeAllConnections();
});

it('signs in, shows a code, takes it back, and opens', async () => {
  a = new Tab(await wd('GET', `${session}/window`));
  await a.load();
  await a.picture('01-first');
  await a.lab('signIn', EMAIL, PASSWORD);
  await a.until((s) => s.standing === 'code');
  const begun = await a.lab('begin');
  codes.push(begun.code);
  expect(begun).toMatchObject({ ok: true });
  await a.lab('onboard', 'qzname');
  await a.lab('add', added('qz-one'));
  expect(await all(a)).toEqual(expected);
  // From the first page on, as after a normal sign-in
  await a.load();
  expect(await all(a)).toEqual(expected);
  await sleep(1500);
  await a.picture('02-open');
  console.info(await a.run('return location.pathname'));
});

it('a second tab opens by itself, and each sees what the other added', async () => {
  b = await Tab.open();
  await b.settled();
  expect(await b.lab('names')).toEqual(expected);
  await b.lab('add', added('qz-two'));
  expect(await all(b)).toEqual(expected);
  expect(await all(a)).toEqual(expected);
});

it('both add and send at the same time', async () => {
  for (let n = 0; n < 6; n++) {
    await a.start('add', added(`qz-a${n}`));
    await b.start('add', added(`qz-b${n}`));
    await a.start('send');
    await b.start('send');
  }
  await sleep(500);
  for (const tab of [a, b, a]) await tab.lab('send');
  for (const tab of [a, b]) {
    expect(await all(tab)).toEqual(expected);
    expect(await tab.lab('state')).toMatchObject(clean);
  }
});

it.each([
  ['before the server had it, and it never gets there', 'before', 'cut'],
  ['before the server had it, and it gets there later', 'before', 'answer'],
  ['when the server had it and its answer was on the way', 'after', 'cut'],
] as const)('reloaded in the middle of a request: %s', async (_, when, how) => {
  const name = added(`qz-reload-${when}-${how}`);
  const held = catchNext('PUT /api/v2/now', when);
  await a.start('add', name);
  await a.start('send');
  await Promise.race([held.caught, sleep(20_000).then(() => Promise.reject(new Error('nothing was sent')))]);
  if (how === 'answer') setTimeout(() => held.release('answer'), 1500);
  await a.refresh();
  held.release(how);
  expect(await all(a)).toEqual(expected);
  expect(await a.lab('state')).toMatchObject(clean);
  expect(await all(b)).toEqual(expected);
});

it('a tab closed in the middle of a request', async () => {
  const c = await Tab.open();
  await c.settled();
  const held = catchNext('PUT /api/v2/now', 'after');
  await c.start('add', added('qz-closed'));
  await c.start('send');
  await held.caught;
  await c.close();
  held.release('cut');
  const from = Date.now();
  expect(await all(a)).toEqual(expected);
  // The browser gives a closed tab's turn to the next one at once
  expect(Date.now() - from).toBeLessThan(15_000);
});

it('a tab that stands still in the middle of a request holds the other up once, not each time', async () => {
  const held = catchNext('PUT /api/v2/now', 'after');
  await a.start('add', added('qz-asleep'));
  await a.start('send');
  await held.caught;
  if (BROWSER === 'chrome') await a.cdp('Page.setWebLifecycleState', { state: 'frozen' });
  else await a.start('freezeSelf', 75_000);
  await sleep(300);
  held.release('answer');
  const times: number[] = [];
  for (let n = 0; n < 3; n++) {
    await b.lab('add', added(`qz-awake${n}`));
    const from = Date.now();
    await b.lab('send');
    times.push(Date.now() - from);
  }
  console.info(`sending beside a tab that stands still took ${times.join(', ')} ms`);
  expect(times[0]).toBeLessThan(40_000);
  expect(Math.max(...times.slice(1))).toBeLessThan(5_000);
  expect(await b.lab('names')).toEqual(expected);
  if (BROWSER === 'chrome') await a.cdp('Page.setWebLifecycleState', { state: 'active' });
  await sleep(1000);
  for (const tab of [a, b]) {
    expect(await all(tab)).toEqual(expected);
    expect(await tab.lab('state')).toMatchObject(clean);
  }
});

it('a new code, which in a browser is a new key: the other tab goes on by itself', async () => {
  const made = await b.lab('newCode', PASSWORD);
  codes.push(made.code);
  expect(made).toMatchObject({ ok: true });
  await b.lab('add', added('qz-newkey'));
  expect(await all(b)).toEqual(expected);
  expect(await all(a)).toEqual(expected);
  await a.lab('add', added('qz-newkey-a'));
  expect(await all(a)).toEqual(expected);
  expect(await all(b)).toEqual(expected);
  for (const tab of [a, b]) expect(await tab.lab('state')).toMatchObject(clean);
});

const MINE = ['qz', 'Pune', 'India', '18.52', '73.86', 'intention', 'displayName'];
const secrets = () => [...codes, ...codes.map((c) => c.replace(/-/g, '')), PASSWORD];
/** A word as it might stand in bytes: plain, UTF-16, base64 at any of three offsets, hex. A short one is left plain, or chance finds it. */
const shapes = (w: string) => [w, Buffer.from(w, 'utf16le').toString('latin1'), ...(w.length > 5 ? [Buffer.from(w).toString('hex'), ...[0, 1, 2].map((n) => Buffer.concat([Buffer.alloc(n), Buffer.from(w)]).toString('base64').slice(n ? n + 1 : 0, -4))] : [])];
const found = (text: string, words: string[]) => words.filter((w) => shapes(w).some((s) => s.length > 4 && text.includes(s)));

it('nothing readable is in what the browser keeps, nor in what left it', async () => {
  const kept = await a.lab('kept');
  console.info(JSON.stringify({ stores: Object.fromEntries(Object.entries(kept.databases).map(([k, v]: any) => [k, v.keys.length])), localStorage: Object.keys(kept.localStorage), sessionStorage: Object.keys(kept.sessionStorage), cookie: kept.cookie, caches: kept.caches }));
  const words = ['qz-one', 'qzname', 'qz-asleep', ...MINE.slice(5), ...secrets()];
  expect(Object.keys(kept.databases).length).toBeGreaterThan(0);
  expect(found(JSON.stringify(kept.databases), words)).toEqual([]);
  expect(found(JSON.stringify([kept.localStorage, kept.sessionStorage, kept.cookie]), words)).toEqual([]);
  expect(JSON.stringify(kept.databases)).not.toContain('"extractable":true');
  // As bytes, not as base64, where a short word turns up by chance
  const sent = backend.sent.map((s: Sent) => JSON.stringify(s, (_, v: unknown) => (typeof v === 'string' && v.length > 5000 ? Buffer.from(v, 'base64').toString('latin1') : v))).join('\n');
  expect(backend.sent.length).toBeGreaterThan(20);
  expect(found(sent, ['qz-one', 'qzname', 'qz-asleep', ...codes, ...codes.map((c) => c.replace(/-/g, ''))])).toEqual([]);
});

if (PROFILE)
  it('nothing readable is in the browser’s files on the disk, and it all opens again after a restart of the browser', async () => {
    await sleep(3000);
    await wd('DELETE', session);
    await sleep(2000);
    const files = (fs.readdirSync(PROFILE, { recursive: true }) as string[]).map((f) => path.join(PROFILE, f)).filter((f) => fs.statSync(f, { throwIfNoEntry: false })?.isFile());
    const bad = files.flatMap((f) => found(fs.readFileSync(f).toString('latin1'), ['qz-one', 'qzname', 'qz-asleep', ...secrets()]).map((w) => `${f.slice(PROFILE.length)}: ${w}`));
    console.info(`${files.length} files, ${files.filter((f) => /IndexedDB/.test(f)).length} of IndexedDB`);
    expect(bad).toEqual([]);
    await openBrowser();
    a = new Tab(await wd('GET', `${session}/window`));
    await a.load();
    expect(await all(a)).toEqual(expected);
    b = await Tab.open();
  });

it('signing out takes the entries and the key off this browser', async () => {
  await b.close();
  await a.lab('signOut');
  await sleep(1500);
  const kept = await a.lab('kept');
  console.info(`left after signing out: ${JSON.stringify([Object.entries(kept.databases).map(([k, v]: any) => [k, v.keys.length]), Object.keys(kept.localStorage)])}`);
  expect(Object.values(kept.databases).every((v: any) => v.keys.length === 0)).toBe(true);
});
