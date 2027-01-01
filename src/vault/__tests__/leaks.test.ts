import { webcrypto } from 'node:crypto';
import { AxiosError, type AxiosRequestConfig } from 'axios';
import { http, request } from '@/api/client';
import { authApi } from '@/api/auth';
import { usersApi } from '@/api/users';
import { responses } from '@/api/responses';
import { checkConnectionNow, useConnectionCheck } from '@/features/settings/connection';
import { arrivalApi, vaultApi } from '@/api/vault';
import { keep } from '@/ledger/here';
import { Device } from '@/ledger/__testutils__/device';
import { readScan } from '@/vault/codes';
import { deviceCipher } from '@/vault/device-cipher';
import { Arrival } from '@/vault/scan';
import { answeredHere } from '@/ledger/server/adapter';
import { FakeIndexedDB, FakeLocks } from '@/ledger/__testutils__/fakeIndexedDB';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { FakeBackend, type Sent } from '../__testutils__/backend';

/**
 * Reads everything that leaves the app while someone lives with it: signs up,
 * says who they are, logs one of each thing, adds a device, changes their key
 * and code, loses the internet. Nothing readable, no key and no code may be in
 * a request, on the console, or in what the browser stores.
 *
 * What may be in a request is listed here by name. A new field or address
 * fails this test until someone has thought about it.
 */
const files = new FakeIndexedDB();
const mockParts = { indexedDB: files, crypto: webcrypto, locks: new FakeLocks() };
const mockNotes = new Map<string, string>();
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
/** Every recovery code that is made, also the first one, which nobody sees. */
const mockCodes: string[] = [];
jest.mock('@/vault/device-cipher', () => {
  const { webCipher } = jest.requireActual<typeof import('@/vault/webCipher')>('@/vault/webCipher');
  const { listening } = jest.requireActual<typeof import('@/ledger/__testutils__/device')>('@/ledger/__testutils__/device');
  const cipher = listening(webCipher(jest.requireActual<typeof import('node:crypto')>('node:crypto').webcrypto as unknown as Crypto), { push: (code: string) => mockCodes.push(code) } as string[]);
  return { deviceCipher: () => cipher };
});
jest.mock('@/ledger/shelf', () => {
  const rows = jest.requireActual<typeof import('@/ledger/locked-rows')>('@/ledger/locked-rows');
  return { openShelf: (id: string) => rows.openShelf(id, mockParts as never), removeShelf: (id: string) => rows.removeShelf(id, mockParts as never) };
});
jest.mock('@/vault/key-store', () => ({ keyStore: (_c: unknown, id: string) => (jest.requireActual('@/vault/browser-key-store') as typeof import('@/vault/browser-key-store')).browserKeyStore(id, mockParts as never) }));
jest.mock('@/services/secure-storage', () => ({
  secureStorage: { get: async (k: string) => mockNotes.get(k) ?? null, set: async (k: string, v: string) => void mockNotes.set(k, v), remove: async (k: string) => void mockNotes.delete(k) },
}));

const EMAIL = 'someone@example.org';
const PASSWORD = 'Correct-horse-9';
/** Words only this person would write. */
const MINE = ['Zubaydah', 'Quillfordshire', 'Zanzoria', 'qzmother', 'qzhalaqah', 'qzpaper', 'qzhabit', 'qzgoal', 'qzstep', 'qzskill', 'qztopic', 'qzlist', 'qznote', 'qzintention', 'qzfood', 'HANAFI', 'qzlaps', 'qzversion', 'FEMALE', 'TRAVEL', 'qzword', 'qzclinic', 'qztablet', 'qzunit', 'qzfeeling', 'qzverse', 'qzphone', '08:07'];
/** Words that would show what kind of thing a box holds, and numbers that say where or who someone is. */
const KINDS = ['prayer', 'fajr', 'quran', 'dhikr', 'fasting', 'charity', 'sleep', 'habit', 'intention', 'surah', 'verseNotes', 'marks', '"place"', 'displayName', 'birthDate', 'latitude', '1991-03-07', '18.5273', '73.8561', 'excused', 'reminder', 'steady', '7d0f1c52', 'calendar', 'perWeek', 'version', 'movedFor', 'ISLAMIC', 'AMOUNT', 'perDay', '118.25'];

/** Every address the app may call, with the names of what may be in the body and in our own headers. */
const ALLOWED: Record<string, { body?: string[]; headers?: string[] }> = {
  'POST /v1/auth/verify-email': { body: ['email', 'otp', 'sayIfTaken'] },
  'POST /v1/auth/login': { body: ['email', 'password'] },
  'POST /v1/auth/logout': { body: ['refreshToken'] },
  'GET /v1/auth/session': {},
  'POST /v1/users/email/request': { body: ['newEmail', 'password'] },
  'POST /v1/users/email/confirm': { body: ['otp'], headers: ['vault-write-token'] },
  'GET /v1/health': {},
  'GET /v1/health/db': {},
  'GET /v2/vault': {},
  'PUT /v2/vault': { body: ['vaultId', 'keyNumber', 'recoveryWrap', 'previousWrap', 'writeTokenHash', 'beside'] },
  // The write token of a vault that goes, beside that of the one that has everything of it now
  'POST /v2/vault/joined': { body: ['vaultId', 'writeToken'], headers: ['vault-write-token'] },
  'POST /v2/next': { body: ['id', 'keyNumber', 'recoveryWrap', 'previousWrap', 'writeTokenHash', 'signOutOthers'], headers: ['vault-write-token'] },
  'POST /v2/next/records': { body: ['next', 'changes'], headers: ['vault-write-token'] },
  'POST /v2/next/take': { body: ['next', 'records', 'check', 'now', 'after', 'nowTag', 'leaving'], headers: ['vault-write-token'] },
  'POST /v2/confirm': { body: ['password'] },
  'POST /v2/vault/removal': { headers: ['vault-write-token'] },
  'GET /v2/records': { headers: ['vault-after', 'vault-now'] },
  'POST /v2/records': { body: ['changes', 'line'], headers: ['vault-write-token'] },
  'PUT /v2/now': { body: ['base', 'keyNumber', 'box'], headers: ['vault-write-token'] },
  'POST /v2/transfers': { body: ['id', 'box'], headers: ['vault-write-token'] },
  'POST /v2/transfers/collect': { body: ['id'] },
  'POST /v2/transfers/done': { body: ['id'] },
  // A new device that was scanned. The claim is random, and what the QR code says never goes (scan.test.ts)
  'POST /v2/arrivals': { body: ['id', 'claim'], headers: ['vault-id'] },
  'POST /v2/arrivals/collect': { body: ['id', 'claim'] },
  'POST /v2/arrivals/enter': { body: ['id', 'claim'] },
  'POST /v2/arrivals/over': { body: ['id', 'claim'] },
  'POST /v2/arrivals/look': { body: ['id'] },
  'POST /v2/arrivals/let-in': { body: ['id', 'box'], headers: ['vault-write-token'] },
  'POST /v2/arrivals/turn-away': { body: ['id'] },
};
const ALWAYS = ['accept', 'content-type', 'authorization', 'user-agent'];
/** Which vault it is about, for one that stands beside the account's own. A random number that the server gave out itself. */
const NAMES_VAULT = /^\/v2\/(vault|next|records|now|transfers|arrivals\/let-in)(\/|$)/;
const BOXES = [4096, 16384, 65536];

function check({ method, url, headers, body }: Sent): void {
  const { pathname: whole, search } = new URL(url);
  const pathname = whole.replace(/^\/api/, '');
  const allowed = ALLOWED[`${method} ${pathname}`];
  if (!allowed) throw new Error(`${method} ${pathname} isn't on the list of what the app may call`);
  // Addresses end up in the hosting company's logs
  expect(search).toBe('');
  expect(Object.keys(headers).map((h) => h.toLowerCase()).filter((h) => !ALWAYS.includes(h) && !allowed.headers?.includes(h) && !(h === 'vault-id' && NAMES_VAULT.test(pathname)))).toEqual([]);
  expect(Object.keys((body as object | undefined) ?? {}).filter((k) => !allowed.body?.includes(k))).toEqual([]);
  // Only that this app can name a vault, the same word for everybody
  if (pathname === '/v2/arrivals') expect(new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])).get('vault-id')).toBe('any');
  if (pathname === '/v2/records' && method === 'POST') {
    for (const change of (body as { changes: Record<string, unknown>[] }).changes) {
      expect(Object.keys(change).sort()).toEqual(['base', 'box', 'id', 'keyNumber']);
      expect(BOXES).toContain(Buffer.from(change.box as string, 'base64').length);
    }
  }
  if (pathname === '/v2/next/records') {
    for (const change of (body as { changes: Record<string, unknown>[] }).changes) {
      expect(Object.keys(change).sort()).toEqual(['box', 'id']);
      expect(BOXES).toContain(Buffer.from(change.box as string, 'base64').length);
    }
  }
  if (pathname === '/v2/now') expect(BOXES.slice(1)).toContain(Buffer.from((body as { box: string }).box, 'base64').length);
}

/** A word as it might be hidden in a text: plain, in base64 at any of the three offsets, in hex, or in an address. */
function shapes(word: string): string[] {
  const bytes = Buffer.from(word);
  const base64 = [0, 1, 2].map((n) => Buffer.concat([Buffer.alloc(n), bytes]).toString('base64').slice(n ? n + 1 : 0, -4)).filter((s) => s.length > 5);
  return [word, encodeURIComponent(word), bytes.toString('hex'), ...base64];
}
function absent(text: string, words: string[], where: string): void {
  const lower = text.toLowerCase();
  for (const word of words) for (const shape of shapes(word)) if (shape === word ? lower.includes(word.toLowerCase()) : text.includes(shape)) throw new Error(`"${word}" is in ${where}`);
}

const console_: string[] = [];
beforeEach(() => {
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) jest.spyOn(console, level).mockImplementation((...args) => void console_.push(args.map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : typeof a === 'string' ? a : JSON.stringify(a))).join(' ')));
});

it('nothing readable, no key and no code leaves the app or stays in the browser', async () => {
  const backend = new FakeBackend(EMAIL, PASSWORD);
  http.defaults.adapter = backend.adapter;
  const codes = mockCodes;
  const today = new Date().toISOString().slice(0, 10);

  // Signing up in a browser: nobody is shown a code
  await useAuthStore.getState().startSession(await authApi.verifyEmail(EMAIL, '123456'));
  expect(keep.state.getState()).toMatchObject({ standing: 'open', code: null, codeMark: 'unseen' });
  expect(codes).toHaveLength(1);

  // One of everything
  await request('POST /users/onboarding', { body: { displayName: 'Zubaydah', age: 35, city: 'Quillfordshire', country: 'Zanzoria', latitude: 18.5273, longitude: 73.8561 } });
  await request('PUT /users/profile', { body: { birthDate: '1991-03-07', timeAhead: true, sex: 'FEMALE' } as never });
  await request('PUT /prayer-times/config', { body: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: 'HANAFI' } as never });
  const add = async (path: string, body: object) => ((await request(`POST ${path}` as never, { body } as never)) as { id: string }).id;
  const [skill, intention, dhikr, food] = [await add('/customization/skills', { name: 'qzskill' }), await add('/customization/intentions', { name: 'qzintention' }), await add('/customization/dhikr-types', { name: 'qzlist' }), await add('/customization/nutrition-foods', { name: 'qzfood' })];
  await request('POST /customization/skills/{skillId}/topics' as never, { path: { skillId: skill }, body: { name: 'qztopic' } } as never);
  const log = (area: string, body: object) => add(`/tracking/${area}`, { date: today, notes: 'qznote', ...body });
  await log('prayers/daily', { prayerName: 'FAJR', prayerStatusId: 'PRAYED_ON_TIME', khushuRating: 4 });
  await log('quran', { surahNumber: 18, quranActivityTypeId: 'RECITATION', versesCount: 10 });
  await log('quran', { surahNumber: 67, quranActivityTypeId: 'RECITATION', versesCount: 15, fromVerse: 1, toVerse: 15 });
  await request('PUT /quran/place', { body: { surah: 67, verse: 16, date: today } });
  await request('PUT /quran/marks/{verse}', { path: { verse: '67:13' }, body: { on: true, date: today } });
  await request('PUT /quran/notes/{verse}', { path: { verse: '67:13' }, body: { text: 'qzverse, before I speak', date: today } });
  await log('dhikr', { dhikrTypeId: dhikr, count: 33 });
  await log('nutrition', { nutritionFoodId: food, quantity: 'qzpaper' });
  await log('sleep', { bedtime: `${today}T00:10:00.000Z`, wakeupTime: `${today}T00:50:00.000Z`, sleepQuality: 3 });
  await log('skills', { skillId: skill, progress: 20 });
  await log('tasks', { title: 'Call qzmother after qzhalaqah', intentionId: intention });
  await log('intentions', { intentionId: intention });
  const habit = await add('/routine/items', { kind: 'CUSTOM', name: 'qzhabit', startDate: today, unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6] });
  await request('PUT /routine/items/{id}/days/{date}' as never, { path: { id: habit, date: today }, body: { amount: 1, unit: 'TIMES' } } as never);
  await add('/routine/goals', { kind: 'STEPS', title: 'qzgoal', startDate: today, steps: [{ id: 's1', title: 'qzstep' }] });
  // A habit three times a week in a word of their own, a goal over two habits, a version that is on, and excused days
  const laps = await add('/routine/items', { kind: 'CUSTOM', name: 'qzlaps', startDate: today, unit: 'COUNT', word: 'qzword', target: 2, days: [0, 1, 2, 3, 4, 5, 6], perWeek: 3 });
  await add('/routine/goals', { kind: 'KEEP', title: 'qzgoal two', itemIds: [habit, laps], target: 5, startDate: today });
  const made = (await request('POST /routine/versions', { body: { kind: 'TRAVEL', name: 'qzversion' } })) as { versions: { id: string }[] };
  const version = made.versions[0]!.id;
  await request('PUT /routine/versions/{id}/items/{itemId}', { path: { id: version, itemId: habit }, body: { as: 'OUT', from: today } });
  await request('POST /routine/switches', { body: { versionId: version, startDate: today, endDate: today } });
  await request('POST /routine/excused', { body: { startDate: today } });
  // A list of their own, a habit every few days, and one on dates of the Islamic month
  await add('/routine/items', { kind: 'CUSTOM', name: 'qzhabit two', startDate: today, unit: 'TIMES', target: 1, days: [0], every: { days: 3, from: today } });
  await add('/routine/items', { kind: 'CUSTOM', name: 'qzhabit three', startDate: today, unit: 'TIMES', target: 1, days: [0], month: { of: 'ISLAMIC', on: [13, 14, 15] } });
  const clinic = await add('/own/lists', { name: 'qzclinic', icon: 'health', place: 'health' });
  const inIt = async (body: object) => ((await request('POST /own/lists/{id}/items', { path: { id: clinic }, body } as never)) as { id: string }).id;
  const tablet = await inIt({ name: 'qztablet', kind: 'AMOUNT', word: 'qzunit', when: { days: [0, 1, 2, 3, 4, 5, 6] }, perDay: 2 });
  await add('/own/entries', { itemId: tablet, date: today, n: 118.25, notes: 'qzfeeling' });
  await request('PUT /reminders', { body: { how: { level: 'steady' }, own: [{ id: tablet, reminder: { way: 'TIMES', at: ['08:07'] } }], phone: { id: '7d0f1c52-88aa-4a6e-9b7e-0c1d2e3f4a5b', name: 'qzphone', on: true, seen: today } } } as never);
  await keep.send();
  expect(keep.state.getState()).toMatchObject({ standing: 'open', waiting: 0, failed: false });

  // Without the internet, and through the queue the screens use
  backend.offline = true;
  await log('dhikr', { dhikrTypeId: dhikr, count: 34 });
  await keep.send();
  expect(keep.state.getState()).toMatchObject({ failed: true, waiting: 1 });
  backend.offline = false;

  // A refused request, whose message might go somewhere
  await expect(log('tasks', { title: '' })).rejects.toThrow();

  // The first code they see, which in a browser means another key
  await keep.send();
  backend.account.confirmed = false;
  await expect(keep.firstCode()).rejects.toMatchObject({ code: 'CONFIRM_PASSWORD' });
  await keep.confirm(PASSWORD);
  expect(await keep.firstCode()).toBe(true);
  expect(keep.state.getState().code).toBe(codes.at(-1));
  expect(keep.state.getState()).toMatchObject({ changingKey: false, waiting: 0, codeMark: 'shown' });
  await keep.codeSaved();
  expect(keep.state.getState()).toMatchObject({ code: null, codeMark: null });
  // And another
  backend.account.confirmed = false;
  await expect(keep.another('code')).rejects.toMatchObject({ code: 'CONFIRM_PASSWORD' });
  await keep.confirm(PASSWORD);
  expect(await keep.agree(await keep.another('code'))).toMatchObject({ ok: true });
  expect(keep.state.getState()).toMatchObject({ changingKey: false, waiting: 0 });
  // Another email, at once because this browser has the key
  await usersApi.requestEmailChange(EMAIL, PASSWORD);
  expect(await usersApi.confirmEmailChange('123456', await keep.proof())).toBeNull();
  await useAuthStore.getState().signOut({ local: true, keepEntries: true });
  await useAuthStore.getState().startSession(await authApi.login(EMAIL, PASSWORD));
  await keep.send();
  expect(keep.state.getState()).toMatchObject({ standing: 'open', waiting: 0 });
  expect(keep.person()).toMatchObject({ displayName: 'Zubaydah', city: 'Quillfordshire', sex: 'FEMALE' });
  // All of it came back from the server, so all of it was in what left
  expect(await request('GET /routine/calendar')).toMatchObject({ versions: [{ name: 'qzversion' }], switches: [{ versionId: version }], excused: [{ startDate: today }] });
  expect(await request('GET /routine/items')).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'qzlaps', spans: [expect.objectContaining({ perWeek: 3, word: 'qzword' })] })]));
  expect(await request('GET /reminders')).toMatchObject({ how: { level: 'steady' }, own: [{ id: tablet, reminder: { at: ['08:07'] } }], phones: [{ name: 'qzphone' }] });
  expect(await request('GET /own/lists')).toMatchObject([{ name: 'qzclinic', items: [{ name: 'qztablet', word: 'qzunit', perDay: 2, uses: 1, last: { n: 118.25, notes: 'qzfeeling' } }] }]);

  expect(await request('GET /quran/kept')).toMatchObject({ places: [{ surah: 67, verse: 16 }], marks: [{ surah: 67, verse: 13 }], notes: [{ text: 'qzverse, before I speak' }] });

  // ── What left ──
  expect(backend.sent.length).toBeGreaterThan(15);
  backend.sent.forEach(check);
  const secrets = [...codes, ...codes.map((c) => c.replace(/-/g, '')), ...codes.flatMap((c) => c.split('-').slice(0, 4).map((_, i, all) => all.slice(i, i + 2).join('-'))).filter((c) => c.length > 8)];
  // A locked box is a million random letters, in which a short word turns up by chance. So a word is looked for in its bytes
  const boxes: string[] = [];
  const sent = JSON.stringify(backend.sent, (_, value: unknown) => (typeof value === 'string' && value.length > 5000 ? `box ${boxes.push(Buffer.from(value, 'base64').toString('latin1'))}` : value));
  expect(boxes.length).toBeGreaterThan(10);
  absent(boxes.join('\n'), [...MINE, ...KINDS, ...secrets], 'a box');
  absent(sent, [...MINE, ...KINDS, ...secrets], 'a request');
  absent(console_.join('\n'), [...MINE, ...KINDS.slice(-7), ...secrets, PASSWORD, EMAIL], 'the console');
  // ── What stays in the browser's files ──
  absent(files.dump(), [...MINE, ...KINDS, ...secrets, PASSWORD, EMAIL], 'the database');
  absent(JSON.stringify([...mockNotes]), [...MINE, ...KINDS, ...secrets, PASSWORD], 'the browser’s notes');
  expect([...mockNotes.keys()].sort()).toEqual(['muhasabah.accessToken', 'muhasabah.lastActiveAt', 'muhasabah.lastEmail', 'muhasabah.lastKept', 'muhasabah.refreshToken', 'muhasabah.sessionUser']);
  expect(outbox.pendingCount).toBe(0);
});

it('a browser that comes in by a scan sends its id and its claim, and never what its code says', async () => {
  const backend = new FakeBackend(EMAIL, PASSWORD);
  http.defaults.adapter = backend.adapter;
  await useAuthStore.getState().signOut({ local: true, losing: true });
  console_.length = 0;
  // The phone, with the same server behind it
  const phone = await new Device(backend.account).open();
  backend.account.confirmed = true;
  const cipher = deviceCipher()!;
  const random: Uint8Array[] = [];
  const arrival = new Arrival(Object.assign(Object.create(cipher), { random: (n: number) => (random.push(cipher.random(n)), random.at(-1)!) }), arrivalApi);
  await arrival.begin();
  const read = readScan(arrival.text);
  if (!read.ok) throw new Error();
  await phone.keep.lookAt(read.publicKey);
  expect(await arrival.look()).toEqual({ is: 'scanned' });
  await phone.keep.letIn(read.publicKey);
  const step = await arrival.look();
  if (step.is !== 'ready') throw new Error(step.is);
  await useAuthStore.getState().startSession((await arrival.enter())!);
  expect(keep.state.getState().standing).toBe('locked');
  expect(await keep.unlockScanned(step.left)).toBe(true);
  await arrival.end();
  expect(await arrival.look()).toEqual({ is: 'over' });
  await keep.send();
  expect(keep.state.getState()).toMatchObject({ standing: 'open', hasKey: false });

  backend.sent.forEach(check);
  const ways = (bytes: Uint8Array) => [Buffer.from(bytes).toString('base64').slice(0, -2), Buffer.from(bytes).toString('base64url'), Buffer.from(bytes).toString('hex')];
  const [secret] = random;
  const hidden = [arrival.text, arrival.text.slice(11), ...ways(read.publicKey), ...ways(secret!), ...ways(step.left.accountKey)];
  for (const [where, text] of [['a request', JSON.stringify(backend.sent)], ['the console', console_.join('\n')], ['the database', files.dump()], ['the browser’s notes', JSON.stringify([...mockNotes])]] as const) {
    for (const one of hidden) if (text.includes(one)) throw new Error(`what must stay here is in ${where}`);
  }
});

it('starting again without a code, and going back: the same, whatever the vault', async () => {
  const backend = new FakeBackend(EMAIL, PASSWORD);
  http.defaults.adapter = backend.adapter;
  await useAuthStore.getState().signOut({ local: true, losing: true });
  console_.length = 0;
  mockCodes.length = 0;
  // Someone's history, and a browser that can't open it
  const phone = await new Device(backend.account).open();
  await phone.add('my qzskill');
  await phone.keep.send();
  const earlier = phone.firstCode;
  await useAuthStore.getState().startSession(await authApi.login(EMAIL, PASSWORD));
  expect(keep.state.getState().standing).toBe('locked');
  await keep.startAgain();
  const { code } = keep.state.getState();
  expect(code).toBe(mockCodes.at(-1));
  expect(keep.state.getState()).toMatchObject({ standing: 'open', apart: { own: true } });
  // A phone that started again lets another device in to the new one, and names it. A browser can't, so only the request
  await vaultApi.at(backend.account.beside[0]!.vault!.vaultId).letIn('id', 'box', 'token').catch(() => undefined);
  await request('POST /customization/intentions' as never, { body: { name: 'qzintention' } } as never);
  await keep.send();
  await keep.confirm(PASSWORD);
  expect(await keep.agree(await keep.another('code'))).toMatchObject({ ok: true });
  expect(keep.state.getState()).toMatchObject({ waiting: 0, failed: false, changingKey: false });
  expect(await keep.unlock(earlier)).toMatchObject({ ok: true });
  await keep.send();
  expect(keep.state.getState()).toMatchObject({ waiting: 0, failed: false, apart: null });
  expect(backend.account.beside).toEqual([]);

  const asked = backend.sent.map(({ method, url }) => `${method} ${new URL(url).pathname.replace(/^\/api/, '')}`);
  expect(asked).toEqual(expect.arrayContaining(['PUT /v2/vault', 'POST /v2/arrivals/let-in', 'POST /v2/vault/joined', 'POST /v2/next/take']));
  backend.sent.forEach(check);
  const secrets = [earlier, ...mockCodes].flatMap((c) => [c, c.replace(/-/g, '')]);
  const sent = JSON.stringify(backend.sent, (_, value: unknown) => (typeof value === 'string' && value.length > 5000 ? 'box' : value));
  absent(sent, [...MINE, ...KINDS, ...secrets], 'a request');
  absent(console_.join('\n'), [...MINE, ...secrets, PASSWORD, EMAIL], 'the console');
  absent(files.dump(), [...MINE, ...secrets, PASSWORD, EMAIL], 'the database');
});

it('the search itself finds a word however it is hidden', () => {
  for (const text of ['x qzmother y', JSON.stringify({ a: Buffer.from('  qzmother  ').toString('base64') }), Buffer.from('qzmother').toString('hex'), Buffer.from('a qzmother').toString('base64')]) expect(() => absent(text, ['qzmother'], 'x')).toThrow('is in x');
  expect(() => absent('nothing here', ['qzmother'], 'x')).not.toThrow();
});

it('a request about entries can’t be sent, even by mistake', async () => {
  const backend = new FakeBackend(EMAIL, PASSWORD);
  http.defaults.adapter = backend.adapter;
  const urls = [
    '/tracking/dhikr', '/users/profile', 'https://example.org/v1/routine/goals', 'https://example.org/api/v1/routine/goals', '/customization/skills?x=1',
    // The review's other ways to write one, and addresses that don't exist yet
    '/v1/tracking/dhikr', '//tracking', '/Tracking', 'tracking/dhikr', '/habits', '/auth/../tracking/dhikr', '/auth/%2e%2e/tracking', '/auth//x', '/v2/../v1/tracking', 'https://example.org/api/v1/auth/login', '/auth/login?notes=qznote', '/users/emails', '/health/x', '/health/db/x', '/health/db?day=1', '/healthdb', '/authx',
  ];
  for (const url of urls) await expect(http.request({ method: 'POST', url, data: { notes: 'qznote' } })).rejects.toMatchObject({ code: 'NEVER_LEAVES' });
  expect(backend.sent).toEqual([]);
});

it('Settings, Connection may ask whether the server and its database are well, and says nothing by it', async () => {
  const sent: AxiosRequestConfig[] = [];
  http.defaults.adapter = async (config) => {
    sent.push(config);
    return { status: 200, statusText: '', data: { status: 'ok', database: 'connected' }, headers: { 'content-type': 'application/json' }, config };
  };
  await checkConnectionNow();
  expect(useConnectionCheck.getState()).toMatchObject({ server: 'working', data: 'working' });
  expect(sent.map((c) => [c.method, new URL(http.getUri(c)).pathname, c.data])).toEqual([
    ['get', expect.stringMatching(/\/v1\/health$/), undefined],
    ['get', expect.stringMatching(/\/v1\/health\/db$/), undefined],
  ]);
});

it('every address of the contract is answered on the device or may leave: none is asked for in vain', async () => {
  // Off the device is as far as they get here
  http.defaults.adapter = async (config) => {
    const response = { status: 400, statusText: '', data: { success: false, error: { code: 'LEFT', message: 'left' } }, headers: { 'content-type': 'application/json' }, config };
    throw new AxiosError('left', 'LEFT', config, undefined, response);
  };
  for (const route of Object.keys(responses)) {
    const [method, path] = route.split(' ') as [string, string];
    const url = path.replace(/\{\w+\}/g, 'abc');
    if (answeredHere(url)) continue;
    const code = await http.request({ method, url, skipAuth: true }).then(() => null, (e: { code?: string }) => e.code);
    expect([route, code]).not.toEqual([route, 'NEVER_LEAVES']);
  }
});
