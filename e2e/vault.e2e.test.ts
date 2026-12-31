import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, chmodSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { authApi } from '@/api/auth';
import { http, setSessionExpiredHandler } from '@/api/client';
import { healthApi } from '@/api/health';
import { usersApi } from '@/api/users';
import { arrivalApi, vaultApi, type VaultApi } from '@/api/vault';
import { ACCOUNT, clock, DAY_MS, Device, today } from '@/ledger/__testutils__/device';
import { tokenStore } from '@/services/tokens';
import type { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { readScan } from '@/vault/codes';
import { Arrival, type Left } from '@/vault/scan';
import { webCipher } from '@/vault/webCipher';
import { nodeHttpAdapter } from './node-adapter';

/**
 * The app's own keys, records and requests against the real server of `/v2`,
 * with a database of its own and real nightly copies. Made-up people only.
 *
 *   VAULT_SERVER=<folder with server, migrate and backup> VAULT_PG=postgresql://postgres@localhost:5433 \
 *     npx jest -c e2e/jest.config.js e2e/vault
 *
 * What the made-up server of `src/ledger/__tests__` says has to be true here
 * too, or those tests prove nothing.
 */
const PORT = 3611;
jest.mock('@/constants/config', () => ({ Config: { apiUrl: 'http://localhost:3611/api/v1', appEnv: 'test', sentryDsn: '' } }));
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));
jest.mock('@/services/secure-storage', () => {
  const store = new Map<string, string>();
  return { secureStorage: { get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: string) => void store.set(k, v), remove: async (k: string) => void store.delete(k) } };
});

const VAULT_SERVER = process.env.VAULT_SERVER;
const VAULT_PG = process.env.VAULT_PG;
const real = VAULT_SERVER && VAULT_PG ? describe : describe.skip;
const PASSWORD = 'Quiet-dawn24';

/** The server's programs, and its database now: a restore makes another one. */
const work = mkdtempSync(join(tmpdir(), 'vault-'));
let database = '';
let running: ChildProcess | null = null;
let databases = 0;
let keys: { public: string; secret: string };
const at = (name: string) => `${VAULT_PG}/${name}`;
const run = (program: string, args: string[], env: Record<string, string> = {}) => execFileSync(join(work, program), args, { env: { ...process.env, ...env } as NodeJS.ProcessEnv, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const sql = (text: string) => execFileSync('psql', ['-At', at(database), '-c', text], { encoding: 'utf8' }).trim();
/** A code is made at its place in the line of emails, a moment after the answer. */
function codeOf(text: string): string {
  for (let n = 0; n < 100; n++) {
    const code = sql(text);
    if (/^\d{6}$/.test(code)) return code;
    execFileSync('sleep', ['0.1']);
  }
  throw new Error('No code came');
}
/** A sign-up is no account yet, so its code can't be looked up by address. */
const signUpCode = () => codeOf('SELECT code_hash FROM accounts.newcomer ORDER BY created_at DESC LIMIT 1');
function fresh(): string {
  const name = `vault_e2e_${(databases += 1)}_test`;
  execFileSync('psql', ['-q', at('postgres'), '-c', `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`, '-c', `CREATE DATABASE ${name}`], { stdio: 'ignore' });
  return name;
}
const SECRETS = { MODE: 'test', STRICT_LIMITS: 'false', DISABLE_EMAIL: 'true', EMAILS_PER_MONTH: '0', EMAIL_EVERY_MS: '10', JWT_SECRET: 'e2e-'.repeat(10), JWT_REFRESH_SECRET: 'e2f-'.repeat(10) };
async function start(name: string) {
  database = name;
  running = spawn(join(work, 'server'), [], { env: { ...process.env, ...SECRETS, DATABASE_URL: at(name), PORT: String(PORT) } as NodeJS.ProcessEnv, stdio: 'ignore' });
  for (let n = 0; n < 100; n++) {
    if (await fetchHealth()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('The server did not start');
}
const fetchHealth = () => new Promise<boolean>((resolve) => (require('node:http') as typeof import('node:http')).get(`http://localhost:${PORT}/health`, (r) => (r.resume(), resolve(r.statusCode === 200))).on('error', () => resolve(false)));
async function stop() {
  const { running: was } = { running };
  running = null;
  if (!was) return;
  const gone = new Promise((resolve) => was.once('exit', resolve));
  was.kill('SIGTERM');
  await gone;
}
let copies = 0;
/** A nightly copy, by the server's own tool. */
function copy(): string {
  const file = join(work, `${(copies += 1)}.age`);
  run('backup', ['copy', file], { DATABASE_URL: at(database), BACKUP_KEY: keys.public, WORK_DATABASE_URL: at(fresh()) });
  return file;
}
/** Brings a copy back. `lost`: the database it came from is gone, too, with its journal. */
async function restore(file: string, { lost = false } = {}) {
  const present = lost ? 'lost' : at(database);
  await stop();
  const next = fresh();
  run('backup', ['restore', file], { TO_DATABASE_URL: at(next), PRESENT_DATABASE_URL: present, BACKUP_SECRET_KEY: keys.secret, WORK_DATABASE_URL: at(fresh()) });
  await start(next);
}

type Step = Exclude<keyof VaultApi, 'records' | 'at'>;
let user = '';
/** The next answer of that request never comes. */
let lose: Step | null = null;
const losing = (through: VaultApi): VaultApi => new Proxy(through, {
  get: (target, name: keyof VaultApi) =>
    name === 'at'
      ? (id: string) => losing(target.at(id))
      : name === 'records'
      ? target.records
      : async (...args: unknown[]) => {
          const answer = await (target[name] as (...a: unknown[]) => Promise<unknown>)(...args);
          if (lose !== name) return answer;
          lose = null;
          throw Object.assign(new Error('NETWORK_ERROR'), { code: 'NETWORK_ERROR' });
        },
});
const api = losing(vaultApi);
/** Whether this server can have a vault beside the account's own. One from before that is tried as well. */
const besides = async () => 'beside' in (await vaultApi.read());
const device = (browser = false) => new Device({ api } as unknown as FakeAccount, browser).open();
const signIn = async (email: string) => {
  await tokenStore.set((await authApi.login(email, PASSWORD)).tokens);
  // Two devices of one person share a session here
};
let people = 0;
async function person(): Promise<string> {
  const email = `vault.${process.pid}.${(people += 1)}@example.com`;
  await authApi.register(email, PASSWORD);
  await authApi.verifyEmail(email, signUpCode());
  user = sql(`SELECT id FROM accounts.account WHERE email = '${email}'`);
  await signIn(email);
  return email;
}
async function phoneWith(...names: string[]) {
  const email = await person();
  const phone = await device();
  for (const name of names) await phone.add(`my ${name}`);
  await phone.keep.send();
  expect(phone.state).toMatchObject({ standing: 'open', failed: false, waiting: 0 });
  return { email, phone, code: phone.firstCode };
}
async function other(code: string, browser = false) {
  const next = await device(browser);
  expect(await next.keep.unlock(code)).toMatchObject({ ok: true });
  await next.keep.send();
  return next;
}
const opens = async (code: string) => (await (await device()).keep.unlock(code)).ok;
/** The password was typed longer ago than the server likes. */
const later = () => sql(`UPDATE accounts.session SET password_until = NULL WHERE user_id = '${user}'`);
const records = () => sql(`SELECT key_number || ':' || count(*) FROM vault.record WHERE user_id = '${user}' GROUP BY key_number ORDER BY 1`);

real('the app against the real server', () => {
  beforeAll(async () => {
    for (const program of ['server', 'migrate', 'backup']) {
      copyFileSync(join(VAULT_SERVER!, program), join(work, program));
      chmodSync(join(work, program), 0o755);
    }
    const made = run('backup', ['key']);
    keys = { public: /age1\S+/.exec(made)![0], secret: /AGE-SECRET-KEY-\S+/.exec(made)![0] };
    // Not `__setAdapterForTests`: what may leave the device is checked here as in the real app
    http.defaults.adapter = nodeHttpAdapter;
    setSessionExpiredHandler(null);
    const first = fresh();
    run('migrate', [], { ...SECRETS, DATABASE_URL: at(first) });
    await start(first);
  }, 60_000);
  afterAll(stop);
  beforeEach(() => {
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'queueMicrotask', 'performance', 'hrtime'] });
    clock.now = Date.now();
    lose = null;
  });
  afterEach(() => jest.useRealTimers());

  it('two devices, a transfer code and a new code', async () => {
    const { phone, code } = await phoneWith('one');
    const second = await device(true);
    const { code: once } = await phone.keep.leaveKey();
    expect(await second.keep.unlock(once)).toMatchObject({ ok: true });
    await second.keep.send();
    expect(await second.has()).toEqual(['one']);
    // It works once
    expect(await (await device()).keep.unlock(once)).toMatchObject({ ok: false });
    await second.add('my two');
    await second.keep.send();
    await phone.keep.send();
    expect(await phone.has()).toEqual(['one', 'two']);
    const next = await phone.keep.another('code');
    expect(await phone.keep.agree(next)).toMatchObject({ ok: true });
    expect([await opens(code), await opens(next)]).toEqual([false, true]);
  });

  describe('a new device that shows a QR code', () => {
    const shows = async () => {
      const arrival = new Arrival(webCipher(), arrivalApi);
      await arrival.begin();
      const read = readScan(arrival.text);
      if (!read.ok) throw new Error(read.why);
      return { arrival, publicKey: read.publicKey };
    };
    const ready = async (arrival: Arrival): Promise<Left> => {
      const step = await arrival.look();
      if (step.is !== 'ready') throw new Error(step.is);
      return step.left;
    };

    it.each([['phone', false], ['browser', true]] as const)('is signed in and open without a password or a code (%s), once', async (_name, browser) => {
      const { email, phone } = await phoneWith('one');
      const before = Number(sql(`SELECT count(*) FROM accounts.session WHERE user_id = '${user}'`));
      const { arrival, publicKey } = await shows();
      expect(await arrival.look()).toEqual({ is: 'waiting' });
      expect(await phone.keep.lookAt(publicKey)).toMatchObject({ device: 'iPhone or iPad', near: true });
      expect(await arrival.look()).toEqual({ is: 'scanned' });
      await phone.keep.letIn(publicKey);
      const left = await ready(arrival);
      // The made-up phone's own address, sealed in with the key
      expect(left).toMatchObject({ email: ACCOUNT.email, unseen: true });
      // Nobody is signed in before the person says that it is them
      expect(Number(sql(`SELECT count(*) FROM accounts.session WHERE user_id = '${user}'`))).toBe(before);
      const phones = tokenStore.get()!;
      const answer = await arrival.enter();
      expect(answer!.user.email).toBe(email);
      await tokenStore.set(answer!.tokens);
      const second = await device(browser);
      expect(await second.keep.unlockScanned(left)).toBe(true);
      await arrival.end();
      await second.add('my two');
      await second.keep.send();
      expect(await second.has()).toEqual(['one', 'two']);
      expect(Number(sql(`SELECT count(*) FROM accounts.session WHERE user_id = '${user}'`))).toBe(before + 1);
      // The picture of that code is worth nothing now, neither to look at nor to answer
      expect(await arrival.look()).toEqual({ is: 'over' });
      expect(await arrival.enter()).toBeNull();
      await tokenStore.set(phones);
      await expect(phone.keep.lookAt(publicKey)).rejects.toMatchObject({ status: 404, code: 'ARRIVAL_NOT_FOUND' });
      await expect(phone.keep.letIn(publicKey)).rejects.toMatchObject({ status: 404 });
      await phone.keep.send();
      expect(await phone.has()).toEqual(['one', 'two']);
    });

    it('someone who started again adds a device the same day, before they have looked at their new code', async () => {
      await phoneWith('old');
      const phone = await device();
      await phone.keep.startAgain();
      if (!(await besides())) return;
      expect(phone.state).toMatchObject({ hasKey: true, apart: { own: true } });
      await phone.add('my new');
      await phone.keep.send();
      const { arrival, publicKey } = await shows();
      expect(await phone.keep.lookAt(publicKey)).toMatchObject({ beside: true });
      await phone.keep.letIn(publicKey);
      const left = await ready(arrival);
      const phones = tokenStore.get()!;
      await tokenStore.set((await arrival.enter())!.tokens);
      const second = await device();
      expect(await second.keep.unlockScanned(left)).toBe(true);
      await arrival.end();
      await second.keep.send();
      expect(second.state).toMatchObject({ standing: 'open', apart: { own: true, due: expect.any(String) }, failed: false });
      expect(await second.has()).toEqual(['new']);
      await second.add('my two');
      await second.keep.send();
      await tokenStore.set(phones);
      await phone.keep.send();
      expect(await phone.has()).toEqual(['new', 'two']);
      // And the code that is typed instead of the camera
      const { code: once } = await phone.keep.leaveKey();
      const third = await device(true);
      expect(await third.keep.unlock(once)).toMatchObject({ ok: true });
      await third.keep.send();
      expect(await third.has()).toEqual(['new', 'two']);
    });

    it('belongs to the first account that scans it, and stays shut after a no', async () => {
      const { phone } = await phoneWith('one');
      const mine = tokenStore.get()!;
      const { arrival, publicKey } = await shows();
      await phone.keep.lookAt(publicKey);
      const stranger = await phoneWith('theirs');
      await expect(stranger.phone.keep.lookAt(publicKey)).rejects.toMatchObject({ status: 404 });
      await expect(stranger.phone.keep.letIn(publicKey)).rejects.toMatchObject({ status: 404 });
      await tokenStore.set(mine);
      await phone.keep.turnAway(publicKey);
      expect(await arrival.look()).toEqual({ is: 'over' });
      await expect(phone.keep.letIn(publicKey)).rejects.toMatchObject({ status: 404 });
    });

    it('needs the password on the phone when that was a while ago, and gets nothing from a phone whose key was replaced', async () => {
      const { phone, code } = await phoneWith('one');
      const second = await other(code);
      const { arrival, publicKey } = await shows();
      await phone.keep.lookAt(publicKey);
      later();
      await expect(phone.keep.letIn(publicKey)).rejects.toMatchObject({ code: 'CONFIRM_PASSWORD' });
      expect(await arrival.look()).toEqual({ is: 'scanned' });
      await phone.keep.confirm(PASSWORD);
      await second.keep.agree(await second.keep.another('key'));
      // A new key ends every scan that is under way, and the phone without it can't answer the next one either
      expect(await arrival.look()).toEqual({ is: 'over' });
      const next = await shows();
      await phone.keep.lookAt(next.publicKey);
      await expect(phone.keep.letIn(next.publicKey)).rejects.toMatchObject({ code: 'KEY_REPLACED' });
      expect(await next.arrival.look()).toEqual({ is: 'scanned' });
    });
  });

  it('34, 4a: forty days, some without the app, and then two new keys', async () => {
    clock.now -= 40 * DAY_MS;
    const { phone } = await phoneWith('one');
    let logged = 0;
    for (let day = 0; day < 40; day++, clock.now += DAY_MS) {
      if (day % 9 > 6) continue;
      if (day % 5) {
        await phone.pray('FAJR', today());
        logged += 1;
      }
      await phone.keep.send();
      expect(phone.state).toMatchObject({ failed: false, missing: 0, waiting: 0 });
    }
    // Every day since the line under one revision, and those before it under round ones
    const revisions = sql(`SELECT DISTINCT revision FROM vault.record WHERE user_id = '${user}' ORDER BY 1`).split('\n').map(Number);
    expect(revisions.filter((r) => r % 1000 && r < revisions.at(-1)!).length).toBeLessThanOrEqual(3);
    await phone.keep.agree(await phone.keep.another('key', { signOutOthers: true }));
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    expect(phone.state).toMatchObject({ changingKey: false, failed: false, missing: 0, damaged: 0 });
    expect(records()).toMatch(/^3:\d+$/);
    const next = await other(fresh);
    expect(next.state).toMatchObject({ missing: 0, failed: false });
    expect(await next.prayers()).toHaveLength(logged);
  }, 120_000);

  it.each(['begin', 'ready', 'take'] as const)('32, 37: a browser makes a new key and the answer to "%s" is lost', async (step) => {
    await person();
    const web = await device(true);
    const code = web.firstCode;
    await web.add('my one');
    await web.keep.send();
    lose = step;
    let fresh = await web.keep.another('code').catch(() => null);
    fresh ??= await web.keep.another('code');
    await web.keep.agree(fresh).catch(() => null);
    await web.again();
    for (let n = 0; n < 3; n++) await web.keep.send();
    expect(web.state).toMatchObject({ standing: 'open', changingKey: false, unused: false, failed: false });
    expect([await opens(code), await opens(fresh)]).toEqual([false, true]);
    expect(await (await other(fresh)).has()).toEqual(['one']);
  });

  it.each([['phone', false], ['browser', true]] as const)('someone who signed up without a code gets one days later, and it opens everything (%s)', async (_name, browser) => {
    await person();
    const mine = await device(browser);
    await mine.add('my one');
    await mine.keep.send();
    expect(mine.state).toMatchObject({ standing: 'open', codeMark: 'unseen', failed: false, waiting: 0 });
    expect(await mine.keep.firstCode()).toBe(true);
    const code = mine.state.code!;
    expect([await opens(mine.firstCode), await opens(code)]).toEqual([false, true]);
    expect(await (await other(code)).has()).toEqual(['one']);
    await mine.keep.codeSaved();
    await mine.again();
    expect(mine.state).toMatchObject({ standing: 'open', codeMark: null, code: null, changingKey: false, failed: false });
  });

  it.each([false, true])('the first code never takes the place of one that another device made (browser: %s)', async (browser) => {
    await person();
    const mine = await device(browser);
    await mine.keep.send();
    const second = await other(mine.firstCode);
    const theirs = await second.keep.another('code');
    await second.keep.agree(theirs);
    expect(await mine.keep.firstCode()).toBe(false);
    expect(await opens(theirs)).toBe(true);
  });

  it.each([['phone', false], ['browser', true]] as const)('98: a %s that came in with a ten-minute code knows that there is no recovery code, and hears of the first', async (_name, browser) => {
    await person();
    const mine = await device();
    await mine.add('my one');
    await mine.keep.send();
    const { code } = await mine.keep.leaveKey();
    const second = await other(code, browser);
    expect(second.state).toMatchObject({ standing: 'open', codeMark: 'unseen', joined: true });
    expect(await second.has()).toEqual(['one']);
    await mine.keep.firstCode();
    await second.keep.askUnseen();
    expect(second.state).toMatchObject({ codeMark: null, joined: false });
    expect(await opens(mine.state.code!)).toBe(true);
  });

  it.each(['begin', 'take'] as const)('the first code, and the answer to "%s" is lost: they can try again', async (step) => {
    await person();
    const mine = await device();
    await mine.add('my one');
    await mine.keep.send();
    lose = step;
    await expect(mine.keep.firstCode()).rejects.toBeTruthy();
    await mine.again();
    expect(mine.state.codeMark).toBe('unseen');
    expect(await mine.keep.firstCode()).toBe(true);
    expect(await (await other(mine.state.code!)).has()).toEqual(['one']);
  });

  it('33: asks for the password before anything is made', async () => {
    const { phone, code } = await phoneWith('one');
    later();
    for (const work of [() => phone.keep.another('key'), () => phone.keep.another('code'), () => phone.keep.leaveKey(), () => phone.keep.startAgain()]) await expect(work()).rejects.toMatchObject({ code: 'CONFIRM_PASSWORD' });
    await expect(phone.keep.confirm('Wrong-one99')).rejects.toMatchObject({ code: 'INVALID_PASSWORD' });
    await phone.again();
    expect(phone.state).toMatchObject({ standing: 'open', failed: false });
    await phone.keep.confirm(PASSWORD);
    const fresh = await phone.keep.another('key');
    later();
    await phone.keep.agree(fresh);
    expect([await opens(code), await opens(fresh)]).toEqual([false, true]);
  });

  it('31, 36: other devices are locked out, keep what they had, and only one of two changes wins', async () => {
    const { phone, code } = await phoneWith('one');
    const second = await other(code);
    const web = await other(code, true);
    await web.add('my web');
    const [a, b] = [await phone.keep.another('key'), await second.keep.another('key')];
    await phone.keep.agree(a);
    expect(phone.state).toMatchObject({ unused: true, standing: 'open' });
    await second.keep.agree(b);
    expect(second.state).toMatchObject({ unused: false, changingKey: false });
    await web.keep.send();
    expect(web.standing).toBe('locked');
    await web.keep.unlock(b);
    await web.keep.send();
    await phone.keep.send();
    expect(phone.standing).toBe('locked');
    await phone.keep.unlock(b);
    await phone.keep.send();
    expect(await phone.has()).toEqual(['one', 'web']);
  });

  it('45: a box made ready twice, the older one last', async () => {
    const { phone, code } = await phoneWith('one');
    const second = await other(code);
    const { ready, take } = vaultApi;
    const sent: Parameters<typeof ready>[] = [];
    let tries = 0;
    jest.spyOn(vaultApi, 'ready').mockImplementation((...args) => (sent.push(args), ready(...args)));
    jest.spyOn(vaultApi, 'take').mockImplementation(async (...args) => {
      tries += 1;
      if (tries === 1) {
        await second.pray('FAJR', today());
        clock.now += DAY_MS;
        await second.keep.send();
      }
      if (tries === 2) await ready(...sent[0]!);
      return take(...args);
    });
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    jest.restoreAllMocks();
    expect(phone.state).toMatchObject({ changingKey: false, failed: false });
    expect(await (await other(fresh)).prayers()).toHaveLength(1);
    expect(tries).toBe(3);
  });

  it('erased here, and on another device', async () => {
    const { phone, code } = await phoneWith('one');
    const second = await other(code);
    await second.add('my unsent');
    lose = 'remove';
    await expect(phone.keep.startAgain()).rejects.toThrow();
    await phone.keep.send();
    expect(phone.standing).toBe('open');
    expect(await phone.has()).toEqual([]);
    await second.keep.send();
    expect(second.standing).toBe('erased');
    await second.keep.carryOn();
    await second.keep.unlock(phone.codes.at(-1)!);
    await second.keep.send();
    await phone.keep.send();
    expect(await phone.has()).toEqual(['one', 'unsent']);
  });

  it('without the key: waits 14 days, and a device with it stops that', async () => {
    const { phone } = await phoneWith('one');
    const without = await device();
    expect(await without.keep.startAgain()).not.toBeNull();
    expect(await phone.keep.waits()).toMatchObject({ kind: 'vault' });
    await phone.keep.stop();
    expect(await phone.keep.waits()).toBeNull();
    expect(sql(`SELECT count(*) FROM vault.hold WHERE user_id = '${user}'`)).toBe('1');
  });

  /** Two weeks go by. The jobs run 20 seconds after a server starts. */
  const twoWeeks = async () => {
    for (let n = 0; n < 100 && sql(`SELECT count(*) FROM vault.removal WHERE notified_at IS NULL`) !== '0'; n++) await new Promise((resolve) => setTimeout(resolve, 100));
    await stop();
    sql(`UPDATE vault.removal SET due_at = due_at - interval '15 days', requested_at = requested_at - interval '15 days', notified_at = notified_at - interval '15 days'`);
    sql(`DELETE FROM platform.job_run`);
    await start(database);
    for (let n = 0; n < 350 && sql(`SELECT count(*) FROM vault.removal WHERE due_at < now()`) !== '0'; n++) await new Promise((resolve) => setTimeout(resolve, 100));
  };

  it('starting again without the key: a code and a place to save on the same day, and later it is the account’s own', async () => {
    const { phone } = await phoneWith('old');
    const without = await device();
    inTwoWeeks(await without.keep.startAgain());
    await without.add('my new');
    await without.keep.send();
    if (!(await besides())) {
      // A server from before: as the app did it until now
      expect(without.state).toMatchObject({ standing: 'open', code: null, waiting: 1, failed: false, apart: { why: 'server' } });
      await twoWeeks();
      await without.keep.come();
      await without.keep.send();
      expect(without.state).toMatchObject({ standing: 'open', apart: null, waiting: 0, codeMark: 'unseen' });
      return;
    }
    const code = without.state.code!;
    expect(without.state).toMatchObject({ standing: 'open', codeMark: 'shown', apart: { own: true }, waiting: 0, failed: false });
    const browser = await other(code, true);
    expect(await browser.has()).toEqual(['new']);
    await browser.add('my next');
    await browser.keep.send();
    await phone.keep.send();
    expect(await phone.has()).toEqual(['old']);
    // The way for another device, and a new key, as on any other
    const { code: once } = await without.keep.leaveKey();
    expect(await (await other(once)).has()).toEqual(['new', 'next']);
    await without.keep.agree(await without.keep.another('key'));
    expect(without.state).toMatchObject({ changingKey: false, failed: false });
    const newest = without.codes.at(-1)!;
    // A nightly copy with both, and what happened since
    const file = copy();
    await without.add('my last');
    await without.keep.send();
    await restore(file);
    await signIn(address());
    await without.keep.come();
    await without.keep.send();
    expect(without.state).toMatchObject({ standing: 'open', failed: false, waiting: 0, apart: { own: true } });
    await twoWeeks();
    await without.keep.come();
    expect(without.state).toMatchObject({ standing: 'open', apart: null, failed: false });
    expect(await (await other(newest)).has()).toEqual(['last', 'new', 'next']);
    expect(sql(`SELECT count(*) FROM vault.vault WHERE account = '${user}'`)).toBe('1');
    await phone.keep.send();
    expect(phone.standing).toBe('erased');
    // And now its key is the account's
    expect(await deletion(without)).toBeNull();
    expect(address()).toBe('');
    expect(sql(`SELECT count(*) FROM vault.vault WHERE account = '${user}'`)).toBe('0');
  }, 120_000);

  it.each([false, true])('the earlier code turns up after all: both are one, and nothing is erased (browser: %s)', async (browser) => {
    const { phone, code } = await phoneWith('old');
    if (!(await besides())) return;
    const without = await device(browser);
    lose = 'write';
    await without.keep.startAgain();
    expect(without.state).toMatchObject({ code: null, apart: { due: expect.any(String) } });
    await without.keep.come();
    await without.keep.send();
    expect(without.state).toMatchObject({ codeMark: 'unseen', apart: { own: true } });
    expect(sql(`SELECT count(*) FROM vault.vault WHERE account = '${user}'`)).toBe('2');
    await without.keep.confirm(PASSWORD);
    expect(await without.keep.firstCode()).toBe(true);
    await without.add('my new');
    expect(await without.keep.unlock(without.state.code!)).toEqual({ ok: false, why: 'this' });
    lose = 'joined';
    expect(await without.keep.unlock(code)).toMatchObject({ ok: true });
    await without.keep.send();
    await without.keep.send();
    expect(without.state).toMatchObject({ standing: 'open', apart: null, failed: false, waiting: 0 });
    expect(await without.has()).toEqual(['new', 'old']);
    expect(await phone.keep.waits()).toBeNull();
    await phone.keep.send();
    expect(await phone.has()).toEqual(['new', 'old']);
    expect(sql(`SELECT count(*) FROM vault.vault WHERE account = '${user}'`)).toBe('1');
  });

  it('somebody with the password alone: their key stops nothing and hurries nothing', async () => {
    const { email, phone } = await phoneWith('old');
    if (!(await besides())) return;
    const thief = await device();
    await thief.keep.startAgain();
    expect(await thief.keep.proof()).toBeUndefined();
    const token = thief.held!.vaultId && sql(`SELECT count(*) FROM vault.vault WHERE account = '${user}'`);
    expect(token).toBe('2');
    inTwoWeeks(await deletion(thief));
    await thief.keep.stop();
    expect(await phone.keep.waits()).toMatchObject({ kind: 'account' });
    await phone.keep.stop();
    expect(await phone.keep.waits()).toBeNull();
    expect(address()).toBe(email);
    expect(await phone.has()).toEqual(['old']);
  });

  /** The code in the last email. */
  const mailed = (purpose: string) => codeOf(`SELECT code_hash FROM accounts.code WHERE user_id = '${user}' AND purpose = '${purpose}' ORDER BY created_at DESC LIMIT 1`);
  const address = () => sql(`SELECT email FROM accounts.account WHERE id = '${user}'`);
  const deletion = async (phone?: Device) => {
    await authApi.initiateDeletion(PASSWORD);
    return authApi.confirmDeletion(mailed('ACCOUNT_DELETION'), await phone?.keep.proof());
  };
  const anotherEmail = async (email: string, phone?: Device) => {
    await usersApi.requestEmailChange(email, PASSWORD);
    return usersApi.confirmEmailChange(mailed('EMAIL_CHANGE'), await phone?.keep.proof());
  };
  const inTwoWeeks = (due: string | null) => expect(Math.abs(new Date(due!).getTime() - Date.now() - 14 * DAY_MS)).toBeLessThan(DAY_MS);

  it('deletes the account at once, with everything in it, on a device with the key', async () => {
    const { phone } = await phoneWith('one');
    expect(await deletion(phone)).toBeNull();
    expect(address()).toBe('');
    expect(sql(`SELECT count(*) FROM vault.vault WHERE user_id = '${user}'`)).toBe('0');
    expect(records()).toBe('');
    expect(sql(`SELECT count(*) FROM accounts.session WHERE user_id = '${user}'`)).toBe('0');
  });

  it('without the key it says when the account will be deleted, and it is still there', async () => {
    const { email, phone } = await phoneWith('one');
    const without = await device();
    await without.keep.startAgain();
    expect(await without.keep.proof()).toBeUndefined();
    inTwoWeeks(await deletion(without));
    expect(address()).toBe(email);
    expect(await phone.keep.waits()).toMatchObject({ kind: 'account' });
    await phone.keep.stop();
    await expect(deletion(without)).rejects.toMatchObject({ code: 'REMOVAL_HELD' });
    expect(address()).toBe(email);
  });

  it('another email: at once with the key, and without it the old one counts until the day it says', async () => {
    const { email, phone } = await phoneWith('one');
    const [second, third] = [`second.${email}`, `third.${email}`];
    expect(await anotherEmail(second, phone)).toBeNull();
    expect(address()).toBe(second);
    expect((await authApi.session()).email).toBe(second);
    const without = await device();
    inTwoWeeks(await anotherEmail(third, without));
    expect(address()).toBe(second);
    expect(await phone.keep.waits()).toMatchObject({ emailChangeDue: expect.any(String) });
  });

  it('a key that was replaced on another device does neither, and the code is not used up', async () => {
    const { email, phone, code } = await phoneWith('one');
    const second = await other(code);
    await second.keep.confirm(PASSWORD);
    await second.keep.agree(await second.keep.another('key'));
    await expect(deletion(phone)).rejects.toMatchObject({ code: 'KEY_REPLACED' });
    expect(address()).toBe(email);
    expect(await authApi.confirmDeletion(mailed('ACCOUNT_DELETION'), await second.keep.proof())).toBeNull();
    expect(address()).toBe('');
  });

  it('what the app says about signing in and out, passwords and codes is so', async () => {
    const { email } = await phoneWith('one');
    const refused = async (promise: Promise<unknown>) => promise.then(() => 'taken', (e: { code: string; status: number }) => `${e.status} ${e.code}`);
    const sessions = async () => (await authApi.sessions()).map((s) => s.current);
    // Another device is signed out by its name, and by a new password
    await signIn(email);
    const others = (await authApi.sessions()).filter((s) => !s.current);
    await authApi.revokeSession(others[0]!.id);
    expect((await authApi.sessions()).some((s) => s.id === others[0]!.id)).toBe(false);
    expect(await refused(authApi.revokeSession(others[0]!.id))).toBe('404 SESSION_NOT_FOUND');
    expect(await refused(authApi.changePassword('Wrong-dawn24', 'Quiet-dusk25'))).toBe('403 INVALID_PASSWORD');
    expect(await refused(authApi.changePassword(PASSWORD, PASSWORD))).toBe('422 PASSWORD_UNCHANGED');
    await tokenStore.set((await authApi.changePassword(PASSWORD, 'Quiet-dusk25')).tokens);
    expect(await sessions()).toEqual([true]);
    // A new password by email signs in here and out everywhere else
    await authApi.forgotPassword(email);
    const { resetToken } = await authApi.verifyResetOtp(email, mailed('PASSWORD_RESET'));
    await tokenStore.set((await authApi.resetPassword(resetToken, PASSWORD)).tokens);
    expect(await sessions()).toEqual([true]);
    // An address that has an account
    const taken = `taken.${email}`;
    await authApi.register(taken, PASSWORD);
    await authApi.verifyEmail(taken, signUpCode());
    // The server says so, or it keeps a code there too, so that nobody can feel a difference. It does nothing, and isn't in the email
    if ((await refused(usersApi.requestEmailChange(taken, PASSWORD))) !== '409 EMAIL_TAKEN') expect(await refused(usersApi.confirmEmailChange(mailed('EMAIL_CHANGE')))).toMatch(/^4/);
    expect(address()).toBe(email);
    if ((await refused(authApi.register(email, PASSWORD))) !== '409 EMAIL_TAKEN') expect(await refused(authApi.verifyEmail(email, '123456'))).toMatch(/^422/);
    // Five wrong passwords, then not even the right one
    for (let n = 0; n < 4; n++) expect(await refused(authApi.login(email, 'Wrong-dawn24'))).toBe('401 INVALID_CREDENTIALS');
    expect(await refused(authApi.login(email, 'Wrong-dawn24'))).toBe('401 PASSWORD_RESET_REQUIRED');
    expect(await refused(authApi.login(email, PASSWORD))).toBe('401 PASSWORD_RESET_REQUIRED');
    // This device, and then every one
    await signIn(taken);
    const here = (await authApi.sessions()).length;
    await authApi.logout(tokenStore.get()!.refreshToken);
    await signIn(taken);
    expect((await authApi.sessions()).length).toBe(here);
    await authApi.logoutAll();
    expect(sql(`SELECT count(*) FROM accounts.session s JOIN accounts.account a ON a.id = s.user_id WHERE a.email = '${taken}'`)).toBe('0');
  });

  it('an address that has an account is told at once, by a server that can, and nobody else is', async () => {
    const answer = (work: Promise<unknown>) => work.then(() => 'ok', (e: { code?: string }) => e.code);
    const email = await person();
    const says = (await answer(authApi.register(email, PASSWORD))) === 'EMAIL_TAKEN';
    // A server from before says nothing, so the page for the code has to
    if (!says) return;
    expect(await answer(usersApi.requestEmailChange(`other.${email}`, PASSWORD))).toBe('ok');
    // Begun and never confirmed: again, and the code still works after a wrong one
    const begun = `begun.${email}`;
    expect(await answer(authApi.register(begun, PASSWORD))).toBe('ok');
    expect(await answer(authApi.register(begun, PASSWORD))).toBe('ok');
    expect(await answer(authApi.resendVerification(begun))).toBe('ok');
    const code = signUpCode();
    expect(await answer(authApi.verifyEmail(begun, code === '123456' ? '654321' : '123456'))).toBe('OPERATIONAL_ERROR');
    expect(await answer(authApi.verifyEmail(begun, code))).toBe('ok');
    // The answer to that got lost: the same code again, and a new one
    expect(await answer(authApi.verifyEmail(begun, code))).toBe('EMAIL_TAKEN');
    expect(await answer(authApi.resendVerification(begun))).toBe('EMAIL_TAKEN');
    // Changing an address says it too (Rizwan, 28 December 2026: "say it there too")
    expect(await answer(usersApi.requestEmailChange(begun, PASSWORD))).toBe('EMAIL_TAKEN');
    // A sign-up from before the app was closed goes on with its number, and one that the server doesn't know has run out
    const kept = `kept.${email}`;
    await authApi.register(kept, PASSWORD);
    authApi.goOnWith(kept, authApi.signUpOf(kept));
    expect(await answer(authApi.resendVerification(kept))).toBe('ok');
    authApi.goOnWith(kept, 'AAAAAAAAAAAAAAAAAAAAAA');
    expect(await answer(authApi.resendVerification(kept))).toBe('SIGN_UP_NOT_FOUND');
  });

  it('what Settings, Connection asks', async () => {
    expect(await healthApi.server()).toMatchObject({ status: 'ok' });
    expect(await healthApi.data()).toMatchObject({ database: 'connected' });
  });

  describe('brought back from a copy', () => {
    it.each([1, 2])('2, 52: %s new keys since then, and the phone that made them is gone', async (count) => {
      const { email, phone, code } = await phoneWith('one');
      const tablet = await other(code);
      const file = copy();
      let fresh = '';
      for (let n = 0; n < count; n++) await phone.keep.agree((fresh = await phone.keep.another('key')));
      await restore(file);
      await signIn(email);
      const next = await other(fresh);
      expect(await opens(code)).toBe(false);
      expect(next.state).toMatchObject({ standing: 'open', restored: true, missing: 0, failed: false });
      expect(await next.has()).toEqual(['one']);
      await tablet.keep.send();
      expect(tablet.standing).toBe('locked');
      await tablet.keep.unlock(fresh);
      await tablet.keep.send();
      expect(await tablet.has()).toEqual(['one']);
    }, 60_000);

    it.each(['key', 'code'] as const)('50: a new %s went through, its answer was lost', async (what) => {
      const { email, phone, code } = await phoneWith('one');
      const file = copy();
      const fresh = await phone.keep.another(what);
      lose = 'take';
      await phone.keep.agree(fresh).catch(() => null);
      await restore(file);
      await signIn(email);
      if (what === 'code') expect(await phone.keep.agree(fresh)).toMatchObject({ ok: true });
      await phone.keep.send();
      expect(phone.state).toMatchObject({ standing: 'open', unused: false, changingKey: false, failed: false });
      expect([await opens(code), await opens(fresh)]).toEqual([false, true]);
    }, 60_000);

    it('38, 53: everything is lost but a copy from two keys ago, and the newest phone puts its key back', async () => {
      const { email, phone, code } = await phoneWith('one');
      const file = copy();
      await phone.keep.agree(await phone.keep.another('key'));
      const fresh = await phone.keep.another('key');
      await phone.keep.agree(fresh);
      await phone.add('my two');
      await phone.keep.send();
      await phone.again();
      await restore(file, { lost: true });
      await signIn(email);
      await phone.keep.send();
      expect(phone.state).toMatchObject({ standing: 'open', behind: null, failed: false, waiting: 0 });
      expect([await opens(code), await opens(fresh)]).toEqual([false, true]);
      expect(await (await other(fresh)).has()).toEqual(['one', 'two']);
    }, 60_000);

    it('a vault made since then is put back with the same key', async () => {
      const file = copy();
      await stop();
      await start(database);
      const { email, phone, code } = await phoneWith('one');
      await restore(file, { lost: true }).then(() => undefined);
      // The account is gone too, so nothing can be sent. The phone keeps everything and doesn't say that it was erased
      await expect(signIn(email)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
      await phone.keep.send();
      expect(phone.standing).toBe('open');
      expect(await phone.has()).toEqual(['one']);
      void code;
    }, 60_000);
  });
});
