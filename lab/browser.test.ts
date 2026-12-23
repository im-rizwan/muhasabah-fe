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
/** What the test itself sent readable, on purpose. */
const planted: string[] = [];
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
  if (url.pathname === '/api/v2/planted') {
    let text = '';
    for await (const part of req) text += part;
    planted.push(text);
    return json(200, {});
  }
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
  firefox: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless', ...(PROFILE ? ['-profile', PROFILE] : [])] } },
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
  const from = Date.now();
  b = await Tab.open();
  await b.settled();
  expect(await b.lab('names')).toEqual(expected);
  expect(Date.now() - from).toBeLessThan(15_000);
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
  const held = catchNext('PUT /api/v2/now', when), from = Date.now();
  await a.start('add', name);
  await a.start('send');
  await Promise.race([held.caught, sleep(20_000).then(() => Promise.reject(new Error('nothing was sent')))]);
  if (how === 'answer') setTimeout(() => held.release('answer'), 1500);
  await a.refresh();
  held.release(how);
  expect(await all(a)).toEqual(expected);
  expect(await a.lab('state')).toMatchObject(clean);
  expect(await all(b)).toEqual(expected);
  // Nobody waits for the page that went away
  expect(Date.now() - from).toBeLessThan(15_000);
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
  // Less, and the other tab wasn't standing still at all
  expect(times[0]).toBeGreaterThan(25_000);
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

const secrets = () => [...codes, ...codes.map((c) => c.replace(/-/g, '')), PASSWORD];
const words = () => ['qz-one', 'qzname', 'qz-asleep', ...secrets()];
/** A word as it might stand in bytes: plain, UTF-16, hex, and base64 at each of its three places in it, as much of it as only the word decides. */
const shapes = (w: string) => {
  const inBase64 = [0, 1, 2].map((n) => {
    const whole = Buffer.concat([Buffer.alloc(n), Buffer.from(w)]);
    return whole.toString('base64').slice(Math.ceil((n * 8) / 6), Math.floor((whole.length * 8) / 6));
  });
  return [w, Buffer.from(w, 'utf16le').toString('latin1'), Buffer.from(w).toString('hex'), ...inBase64, ...inBase64.map((t) => t.replace(/\+/g, '-').replace(/\//g, '_'))];
};
const found = (bytes: Buffer, wanted: string[]) => {
  const text = bytes.toString('latin1');
  return wanted.filter((w) => shapes(w).some((s) => text.includes(s)));
};
/** A file, with what is packed in it (Snappy, as the browsers' databases do) opened too: from every place where a packed piece may begin. */
function unpacked(file: Buffer): Buffer {
  const all = [file];
  for (let at = 0; at < file.length - 8; at++) {
    const piece = snappy(file, at);
    if (piece) all.push(piece.bytes), (at = piece.end - 1);
  }
  return all.length > 1 ? Buffer.concat(all) : file;
}
const opened_ = new Map<string, Buffer>();
const unpackedOnce = (f: string) => opened_.get(f) ?? (opened_.set(f, unpacked(fs.readFileSync(f))), opened_.get(f)!);
function snappy(b: Buffer, from: number): { bytes: Buffer; end: number } | null {
  let at = from, size = 0, shift = 0;
  for (;;) {
    const v = b[at++];
    if (v === undefined || shift > 21) return null;
    size |= (v & 127) << shift;
    shift += 7;
    if (v < 128) break;
  }
  if (size < 48 || size > 500_000 || (b[at]! & 3) !== 0) return null;
  const out = Buffer.allocUnsafe(size);
  let n = 0;
  while (n < size) {
    const tag = b[at++];
    if (tag === undefined) return null;
    if ((tag & 3) === 0) {
      let len = tag >> 2;
      if (len > 59) {
        const more = len - 59;
        if (more > 3 || at + more > b.length) return null;
        len = b.readUIntLE(at, more);
        at += more;
      }
      len += 1;
      if (n + len > size || at + len > b.length) return null;
      b.copy(out, n, at, at + len);
      n += len;
      at += len;
    } else {
      const kind = tag & 3, len = kind === 1 ? ((tag >> 2) & 7) + 4 : (tag >> 2) + 1, wide = kind === 1 ? 1 : kind === 2 ? 2 : 4;
      if (at + wide > b.length) return null;
      const back = kind === 1 ? ((tag >> 5) << 8) | b[at]! : b.readUIntLE(at, wide);
      at += wide;
      if (!back || back > n || n + len > size) return null;
      for (let i = 0; i < len; i++) out[n + i] = out[n + i - back]!;
      n += len;
    }
  }
  return { bytes: out, end: at };
}
const PLANTED = 'qzplanted-word';
type Kept = { rows: Record<string, number>; pieces: { where: string; bytes: string }[]; keys: { where: string; type: string; extractable: boolean; out: string[] }[]; caches: string[]; localStorage: string[] };
/** What stands readable, by where. */
const readable = (kept: Kept, wanted: string[]) => [...new Set(kept.pieces.flatMap(({ where, bytes }) => found(Buffer.from(bytes, 'base64'), wanted).map((w) => `${where}: ${w}`)))];
/** What was sent, as it stood on the wire and with what is base64 in it opened too. */
const wire = () => Buffer.from(backend.sent.map((s: Sent) => JSON.stringify(s)).join('\n'));
const opened = () => {
  const boxes: Buffer[] = [];
  JSON.stringify(backend.sent, (_, v: unknown) => (typeof v === 'string' && v.length > 20 && boxes.push(Buffer.from(v, 'base64')), v));
  return Buffer.concat(boxes);
};

it('the search finds what was put there readable on purpose, in every place and shape', async () => {
  await a.lab('plant', PLANTED);
  const kept: Kept = await a.lab('kept');
  const of = (end: string) => readable(kept, [`${PLANTED}${end}`]);
  for (const end of ['-string', '-bytes', '-utf16', '-b64-0', '-b64-1', '-b64-2', '-b64-3', '-name']) expect([end, of(end)]).toEqual([end, ['lab-planted/s: ' + PLANTED + end]]);
  expect(of('-local')).toEqual(['localStorage: ' + PLANTED + '-local']);
  expect(of('-session')).toEqual(['sessionStorage: ' + PLANTED + '-session']);
  expect(found(Buffer.from(planted.join('\n')), [`${PLANTED}-sent`])).toEqual([`${PLANTED}-sent`]);
});

it('nothing readable is in what the browser keeps, nor in what left it, and no key can be taken out', async () => {
  const kept: Kept = await a.lab('kept');
  console.info(JSON.stringify({ rows: kept.rows, pieces: kept.pieces.length, keys: kept.keys, localStorage: kept.localStorage, caches: kept.caches }));
  expect(Object.keys(kept.rows).filter((n) => n.startsWith('muhasabah-')).length).toBe(3);
  expect(readable(kept, words())).toEqual([]);
  // Two for the rows here, the two of the vault, and the one that locks the note beside them
  expect(kept.keys.length).toBeGreaterThanOrEqual(5);
  for (const key of kept.keys) expect(key).toMatchObject({ extractable: false, out: [] });
  expect(kept.caches).toEqual([]);
  expect(backend.sent.length).toBeGreaterThan(20);
  expect(found(wire(), [...codes, ...codes.map((c) => c.replace(/-/g, '')), 'qz-one', 'qzname', 'qz-asleep'])).toEqual([]);
  expect(found(opened(), words().filter((w) => w !== PASSWORD))).toEqual([]);
});

if (PROFILE)
  it('nothing readable is in the browser’s files on the disk, and it all opens again after a restart of the browser', async () => {
    await sleep(3000);
    await wd('DELETE', session);
    await sleep(2000);
    const files = (fs.readdirSync(PROFILE, { recursive: true }) as string[]).map((f) => path.join(PROFILE, f)).filter((f) => fs.statSync(f, { throwIfNoEntry: false })?.isFile());
    const inFiles = (wanted: string[]) => files.flatMap((f) => found(/IndexedDB|idb|storage/i.test(f.slice(PROFILE.length)) ? unpackedOnce(f) : fs.readFileSync(f), wanted).map((w) => `${f.slice(PROFILE.length)}: ${w}`));
    const bad = inFiles(words());
    const plants = ['-string', '-bytes', '-utf16', '-b64-0', '-b64-1', '-b64-2', '-name', '-local'].map((end) => [end, inFiles([PLANTED + end])] as const);
    console.info(`${files.length} files, ${files.filter((f) => /IndexedDB|idb/.test(f)).length} of IndexedDB. Planted: ${JSON.stringify(plants)}`);
    // The search works here too: each word planted on purpose is found
    expect(plants.filter(([, where]) => !where.length)).toEqual([]);
    expect(bad).toEqual([]);
    await openBrowser();
    a = new Tab(await wd('GET', `${session}/window`));
    await a.load();
    expect(await all(a)).toEqual(expected);
    await a.lab('unplant');
    b = await Tab.open();
  });

it('signing out takes the entries and the key off this browser', async () => {
  await a.lab('unplant');
  await b.close();
  await a.lab('signOut');
  await sleep(1500);
  const kept: Kept = await a.lab('kept');
  console.info(`left after signing out: ${JSON.stringify([kept.rows, kept.localStorage])}`);
  expect(Object.values(kept.rows).every((n) => n === 0)).toBe(true);
  expect(kept.keys).toEqual([]);
});

it('“Only until I close this tab”: the browser keeps nothing of it, and asks for the code again', async () => {
  await a.lab('signIn', EMAIL, PASSWORD);
  await a.until((s) => s.standing === 'locked');
  expect(await a.lab('unlockForNow', codes[codes.length - 1])).toMatchObject({ ok: true });
  expect(await all(a)).toEqual(expected);
  await a.lab('add', added('qz-fornow'));
  expect(await all(a)).toEqual(expected);
  const kept: Kept = await a.lab('kept');
  console.info(`only for now: ${JSON.stringify([kept.rows, kept.localStorage])}`);
  expect(Object.values(kept.rows).every((n) => n === 0)).toBe(true);
  expect(kept.keys).toEqual([]);
  expect(readable(kept, [...words(), 'qz-fornow'])).toEqual([]);
  // Opened again from its first page: the lab signed in beneath the sign-in screen, which stays where it is
  await a.load();
  await a.until((s) => s.standing === 'locked');
  expect(await a.lab('unlockForNow', codes[codes.length - 1])).toMatchObject({ ok: true });
  expect(await all(a)).toEqual(expected);
});
