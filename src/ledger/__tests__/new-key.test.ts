import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { clock, DAY_MS, Device, today } from '../__testutils__/device';
import { Lacking } from '../keep';

/**
 * A new code, a new key, and a server that was brought back from a copy
 * (ENCRYPTION.md, "A new key or code, whole or not at all"). Most of these are
 * the ways the third round of the security review found to lose entries, each
 * with its number there.
 */
// Some go through weeks, one day after the other
jest.setTimeout(30_000);
const START = clock.now;
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  clock.now = START;
});
afterEach(() => jest.useRealTimers());

async function phoneWith(...names: string[]) {
  const server = new FakeAccount();
  const phone = await new Device(server).open();
  for (const name of names) await phone.add(`my ${name}`);
  await phone.keep.send();
  return { server, phone, code: phone.keep.recoveryCode()! };
}
async function browserWith(...names: string[]) {
  const server = new FakeAccount();
  const web = await new Device(server, true).open();
  const code = web.state.code!;
  await web.keep.begin(code);
  for (const name of names) await web.add(`my ${name}`);
  await web.keep.send();
  return { server, web, code };
}
/** Another device of theirs, with the code. */
async function other(server: FakeAccount, code: string, browser = false) {
  const device = await new Device(server, browser).open();
  expect(await device.keep.unlock(code)).toMatchObject({ ok: true });
  await device.keep.send();
  return device;
}
const opens = async (server: FakeAccount, code: string) => (await (await new Device(server).open()).keep.unlock(code)).ok;
const allUnder = (server: FakeAccount) => [...new Set([...server.records.rows.values()].map((r) => r.keyNumber))];

describe('a new key', () => {
  it.each([false, true])('takes the place of the old one whole, and the old code opens nothing (browser: %s)', async (browser) => {
    const { server, device, code } = browser ? await browserWith('one').then(({ web, ...rest }) => ({ ...rest, device: web })) : await phoneWith('one').then(({ phone, ...rest }) => ({ ...rest, device: phone }));
    const fresh = await device.keep.another('key', { signOutOthers: true });
    // Nothing has changed before it was typed back
    expect(await opens(server, code)).toBe(true);
    expect(await device.keep.agree(code)).toMatchObject({ ok: false });
    expect(await device.keep.agree(fresh)).toMatchObject({ ok: true });
    expect(device.state).toMatchObject({ standing: 'open', changingKey: false, codeKept: true, waiting: 0, failed: false });
    expect(server.vault).toMatchObject({ keyNumber: 2 });
    expect(allUnder(server)).toEqual([2]);
    expect([server.asideCount, server.signedOut]).toEqual([1, 1]);
    expect(await opens(server, code)).toBe(false);
    expect(await (await other(server, fresh)).has()).toEqual(['one']);
    // What was kept beside it is gone, now that it has opened everything
    expect(device.held).not.toHaveProperty('old');
    expect(device.held).not.toHaveProperty('next');
    expect(device.held?.earlier).toEqual({ 1: expect.any(String) });
  });

  it('locks out a phone that has the old one, whose entries come along once it has the new code', async () => {
    const { server, phone, code } = await phoneWith('one');
    const lost = await other(server, code);
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    await lost.add('my two');
    await lost.keep.send();
    expect(lost.standing).toBe('locked');
    await lost.keep.come();
    expect(lost.standing).toBe('locked');
    expect(await lost.keep.unlock(fresh)).toMatchObject({ ok: true });
    await lost.keep.send();
    await phone.keep.send();
    expect(await phone.has()).toEqual(['one', 'two']);
  });

  it('31: takes along what another browser had sent, and what it had waiting', async () => {
    const { server, web, code } = await browserWith('one');
    const second = await other(server, code, true);
    await second.add('my sent');
    await second.keep.send();
    server.offline = true;
    await second.add('my waiting');
    await second.keep.send();
    server.offline = false;
    const fresh = await web.keep.another('code');
    await web.keep.agree(fresh);
    expect(await web.has()).toEqual(['one', 'sent']);
    await second.keep.send();
    // Not "erased", and nothing to clear
    expect(second.standing).toBe('locked');
    await second.keep.unlock(fresh);
    await second.keep.send();
    await web.keep.send();
    expect(await web.has()).toEqual(['one', 'sent', 'waiting']);
  });

  it('31: something sent by another device while it gets ready is taken along', async () => {
    const { server, phone, code } = await phoneWith('one');
    const second = await other(server, code);
    const { take } = server.api;
    let between = 2;
    server.api.take = async (...args) => {
      if (between-- > 0) {
        await second.add(`my ${between}`);
        await second.keep.send();
      }
      return take(...args);
    };
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    expect(phone.state.changingKey).toBe(false);
    expect(await (await other(server, fresh)).has()).toEqual(['0', '1', 'one']);
  });

  it.each([true, false])('31, 35: is not made while the server holds something back, unless they agree (browser: %s)', async (browser) => {
    const { server, phone, code } = await phoneWith();
    for (const name of ['one', 'two', 'three']) {
      await phone.pray('FAJR', today());
      clock.now += DAY_MS;
      await phone.add(`my ${name}`);
      await phone.keep.send();
    }
    clock.now += DAY_MS;
    await phone.keep.send();
    const hidden = new Set([...server.records.rows.keys()].filter((_, n) => n % 2));
    const { read } = server.records.server;
    server.records.server.read = async (...args) => {
      const page = await read(...args);
      return { ...page, records: page.records.filter((r) => !hidden.has(r.id)) };
    };
    const fresh = await other(server, code, browser);
    const shown: number[] = [];
    for (let n = 0; n < 4; n++) {
      await fresh.keep.send();
      shown.push(fresh.state.missing);
    }
    expect(shown).toEqual([hidden.size, hidden.size, hidden.size, hidden.size]);
    await expect(fresh.keep.another('key')).rejects.toEqual(new Lacking(hidden.size));
    // It says so to the next one, too, instead of its own shorter list
    expect((await other(server, code)).state.missing).toBe(hidden.size);
    await phone.keep.send();
    expect(phone.state.missing).toBe(0);
    const next = await fresh.keep.another('key', { without: hidden.size });
    await fresh.keep.agree(next);
    // With the new key it begins afresh
    expect(fresh.state).toMatchObject({ changingKey: false, missing: 0 });
    // The phone still had everything
    await phone.keep.send();
    await phone.keep.unlock(next);
    await phone.keep.send();
    expect(await (await other(server, next)).has()).toEqual(['one', 'three', 'two']);
  });

  it('1: numbers made up by whoever has the lost phone do not stop it', async () => {
    const { server, phone, code } = await phoneWith('one');
    const thief = await other(server, code);
    // As if the thief's phone had written a Now with a huge count
    const ledger = (thief.keep as unknown as { ledger: { aside: Map<string, string> } }).ledger;
    const where = JSON.parse(ledger.aside.get('~where')!) as object;
    ledger.aside.set('~where', JSON.stringify({ ...where, claim: { count: 9_999, sum: 9_999 } }));
    await thief.add('my forged');
    await thief.keep.send();
    await phone.keep.send();
    expect(phone.state.missing).toBeGreaterThan(9_000);
    const fresh = await phone.keep.another('key', { signOutOthers: true, without: 10_000 });
    await phone.keep.agree(fresh);
    expect(phone.state).toMatchObject({ changingKey: false, missing: 0 });
    expect((await other(server, fresh)).state.missing).toBe(0);
  });

  it.each(['POST /next', 'POST /next/records', 'POST /next/take'].flatMap((what) => (['before', 'after'] as const).flatMap((when) => [false, true].map((restart) => [what, when, restart] as const))))(
    '32, 37: %s, the answer is lost %s the server had it (app closed: %s): nothing is lost, and nothing says "erased"',
    async (what, when, restart) => {
      const { server, web, code } = await browserWith('one');
      server.cut = { what, when };
      let fresh = await web.keep.another('code').catch(() => null);
      if (!fresh) {
        expect(await opens(server, code)).toBe(true);
        fresh = await web.keep.another('code');
      }
      await web.keep.agree(fresh).catch(() => null);
      expect(web.standing).toBe('open');
      await web.add('my two');
      if (restart) await web.again();
      for (let n = 0; n < 3; n++) await web.keep.send();
      expect(web.state).toMatchObject({ standing: 'open', changingKey: false, waiting: 0, failed: false });
      expect(await (await other(server, fresh)).has()).toEqual(['one', 'two']);
    },
  );

  it.each([false, true])('33: the password is asked before anything is made (browser: %s)', async (browser) => {
    const { server, device, code } = browser ? await browserWith('one').then(({ web, ...rest }) => ({ ...rest, device: web })) : await phoneWith('one').then(({ phone, ...rest }) => ({ ...rest, device: phone }));
    server.password = 'secret';
    const before = JSON.stringify(device.held);
    await expect(device.keep.another('key')).rejects.toMatchObject({ code: 'CONFIRM_PASSWORD' });
    // The sheet is closed, and the app opened again the next day
    expect(JSON.stringify(device.held)).toBe(before);
    await device.again();
    await device.add('my two');
    await device.keep.send();
    expect(device.state).toMatchObject({ standing: 'open', failed: false, waiting: 0 });
    expect(await (await other(server, code)).has()).toEqual(['one', 'two']);
    // And with it, writing the code down may take as long as it likes
    await device.keep.confirm('secret');
    const fresh = await device.keep.another('key');
    server.confirmed = false;
    await device.keep.agree(fresh);
    expect(await (await other(server, fresh)).has()).toEqual(['one', 'two']);
  });

  it('34: 34 days with some on which the app was not opened', async () => {
    const { server, phone } = await phoneWith('one');
    for (let day = 0; day < 34; day++, clock.now += DAY_MS) {
      if (day % 9 > 6) continue;
      if (day % 5) await phone.pray('FAJR', today());
      await phone.keep.send();
    }
    await phone.keep.send();
    const before = server.records.size;
    await phone.keep.agree(await phone.keep.another('key'));
    expect(phone.state).toMatchObject({ changingKey: false, damaged: 0, missing: 0 });
    expect(server.records.size).toBeGreaterThanOrEqual(before);
    // And another, for the next lost phone
    await phone.keep.agree(await phone.keep.another('key'));
    expect(server.vault).toMatchObject({ keyNumber: 3 });
  });

  it('45: a slow request that leaves an older box behind is noticed, and everything is made ready again', async () => {
    const { server, phone, code } = await phoneWith('one');
    const second = await other(server, code);
    const { take, ready } = server.api;
    const sent: Parameters<typeof ready>[] = [];
    server.api.ready = (...args) => {
      sent.push(args);
      return ready(...args);
    };
    let tries = 0;
    server.api.take = async (...args) => {
      tries += 1;
      // Something else is saved first, so that a box is made ready twice
      if (tries === 1) {
        await second.pray('FAJR', today());
        clock.now += DAY_MS;
        await second.keep.send();
        // It moved to its day, and Now has gone on
        await second.add('my two');
        await second.keep.send();
      }
      // And then the very first request arrives once more
      if (tries === 2) await ready(...sent[0]!);
      return take(...args);
    };
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    expect(tries).toBe(3);
    expect(phone.state).toMatchObject({ changingKey: false, failed: false });
    const next = await other(server, fresh);
    expect(await next.has()).toEqual(['one', 'two']);
    expect((await next.ask('GET', '/tracking/prayers/daily')).data.items).toHaveLength(1);
  });

  it.each(['key', 'code'] as const)('50: it went through, the answer was lost and the server restored: the new code counts, and nothing says otherwise (%s)', async (what) => {
    const { server, phone, code } = await phoneWith('one');
    const copy = server.copy();
    const fresh = await phone.keep.another(what);
    server.cut = { what: 'POST /next/take', when: 'after' };
    await phone.keep.agree(fresh).catch(() => null);
    server.restore(copy);
    if (what === 'code') expect(await phone.keep.agree(fresh)).toMatchObject({ ok: true });
    await phone.keep.send();
    expect(phone.state).toMatchObject({ standing: 'open', unused: false, changingKey: false, failed: false });
    expect([await opens(server, code), await opens(server, fresh)]).toEqual([false, true]);
  });

  it('50: without a word from the vault, nothing is said about any code', async () => {
    const { server, phone } = await phoneWith('one');
    const fresh = await phone.keep.another('key');
    server.cut = { what: 'POST /next/take', when: 'after' };
    const { read } = server.api;
    server.api.read = async () => {
      throw Object.assign(new Error('NETWORK_ERROR'), { code: 'NETWORK_ERROR' });
    };
    await phone.keep.agree(fresh).catch(() => null);
    await phone.keep.send();
    expect(phone.state).toMatchObject({ unused: false, failed: true });
    server.api.read = read;
    await phone.keep.send();
    expect(phone.state).toMatchObject({ unused: false, changingKey: false, failed: false });
  });

  it('36: two phones make one at the same moment: one wins, the other asks for its code and keeps what it had', async () => {
    const { server, phone, code } = await phoneWith('one');
    const second = await other(server, code);
    await second.add('my two');
    const [a, b] = [await phone.keep.another('key'), await second.keep.another('key')];
    await phone.keep.agree(a);
    // The second one's was begun last, so the first one's is not used, and says so
    expect(phone.state).toMatchObject({ unused: true, changingKey: false, standing: 'open' });
    expect(await opens(server, a)).toBe(false);
    await second.keep.agree(b);
    expect(second.state).toMatchObject({ unused: false, changingKey: false, standing: 'open' });
    await phone.keep.send();
    expect(phone.standing).toBe('locked');
    await phone.keep.unlock(b);
    await phone.keep.send();
    expect(await phone.has()).toEqual(['one', 'two']);
    expect(phone.held).not.toHaveProperty('old');
  });

  it('5: a "no" from the server throws no key away', async () => {
    const { server, phone } = await phoneWith('one');
    server.cut = { what: 'POST /next/take', when: 'after' };
    const fresh = await phone.keep.another('key');
    // Another device got in with the new code meanwhile and made another code, and the server lies about the token
    const { waits } = server.api;
    server.api.waits = async () => {
      throw Object.assign(new Error(), { code: 'WRITE_TOKEN_WRONG' });
    };
    const { read } = server.api;
    server.api.read = async () => {
      const vault = await read();
      return 'vaultId' in vault && vault.keyNumber === 2 ? { ...vault, recoveryWrap: vault.recoveryWrap.replace(/.{4}$/, 'AAA=') } : vault;
    };
    await phone.keep.agree(fresh);
    await phone.keep.send();
    expect(phone.standing).toBe('locked');
    expect(phone.held?.next).toBeDefined();
    server.api.waits = waits;
    // A lost connection is no answer either
    server.lose = 'before';
    await phone.keep.send();
    await phone.keep.send();
    expect(phone.state).toMatchObject({ standing: 'open', failed: false });
    expect(phone.held).toMatchObject({ keyNumber: 2 });
    expect(phone.held?.next).toBeUndefined();
  });

  it('asks before it leaves a record behind that nobody can open', async () => {
    const { server, phone } = await phoneWith('one');
    server.records.rows.set('A'.repeat(22), { id: 'A'.repeat(22), revision: (server.records.revision += 1), keyNumber: 1, box: Buffer.alloc(4096, 1).toString('base64') });
    await expect(phone.keep.another('key')).rejects.toEqual(new Lacking(1));
    const fresh = await phone.keep.another('key', { without: 1 });
    // Another one turns up while they write the code down
    server.records.rows.set('B'.repeat(22), { id: 'B'.repeat(22), revision: (server.records.revision += 1), keyNumber: 1, box: Buffer.alloc(4096, 1).toString('base64') });
    await phone.keep.agree(fresh);
    expect(phone.state).toMatchObject({ changingKey: true, leaving: 2 });
    expect(server.vault).toMatchObject({ keyNumber: 1 });
    await phone.keep.goOn();
    expect(phone.state).toMatchObject({ changingKey: false, leaving: 0 });
    expect(server.vault).toMatchObject({ keyNumber: 2 });
  });

  it('they think better of it: the old code goes on', async () => {
    const { server, phone, code } = await phoneWith('one');
    server.records.rows.set('A'.repeat(22), { id: 'A'.repeat(22), revision: (server.records.revision += 1), keyNumber: 1, box: Buffer.alloc(4096, 1).toString('base64') });
    const fresh = await phone.keep.another('key', { without: 1 }).then(async (f) => (await phone.keep.stay(), f));
    await expect(phone.keep.agree(fresh)).rejects.toMatchObject({ code: 'NEXT_NOT_FOUND' });
    await phone.keep.send();
    expect(phone.held).not.toHaveProperty('next');
    expect(await opens(server, code)).toBe(true);
  });
});

describe('a new code alone', () => {
  it.each([null, 'before', 'after'] as const)('is used once it was typed back (answer lost: %s)', async (when) => {
    const { server, phone, code } = await phoneWith('one');
    await phone.keep.codeKept(code);
    const fresh = await phone.keep.another('code');
    expect(await opens(server, code)).toBe(true);
    if (when) {
      server.cut = { what: 'POST /next/take', when };
      await expect(phone.keep.agree(fresh)).rejects.toThrow('NETWORK_ERROR');
      expect(phone.state.codeKept).toBe(false);
    }
    expect(await phone.keep.agree(fresh)).toMatchObject({ ok: true });
    expect(phone.state.codeKept).toBe(true);
    expect([await opens(server, code), await opens(server, fresh)]).toEqual([false, true]);
    expect(server.vault).toMatchObject({ keyNumber: 1 });
    await phone.again();
    expect(phone.state).toMatchObject({ standing: 'open', failed: false });
  });
});

describe('a server that was brought back from a copy', () => {
  it('2: the phone that made the key sends everything again, and takes in nothing under the old one', async () => {
    const { server, phone } = await phoneWith('one');
    const copy = server.copy();
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    await phone.add('my two');
    await phone.keep.send();
    server.restore(copy);
    await phone.keep.send();
    expect(phone.state).toMatchObject({ standing: 'open', restored: false, missing: 0, waiting: 0 });
    // The present ones are complete again, so a new device takes nothing from the older ones either
    const next = await other(server, fresh);
    expect(await next.has()).toEqual(['one', 'two']);
    expect(next.state).toMatchObject({ restored: false, missing: 0 });
  });

  it.each(['new', 'offline for weeks'])('2: only someone with the new code gets the older records too (%s)', async (who) => {
    const { server, phone, code } = await phoneWith('one');
    const tablet = who === 'new' ? null : await other(server, code);
    server.offline = true;
    await tablet?.add('my tablet');
    server.offline = false;
    const copy = server.copy();
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    server.restore(copy);
    // The phone is gone
    let device: Device;
    if (tablet) {
      device = tablet;
      await device.keep.send();
      expect(device.standing).toBe('locked');
      await device.keep.unlock(fresh);
      await device.keep.send();
    } else device = await other(server, fresh);
    expect(device.state).toMatchObject({ standing: 'open', restored: true, missing: 0, waiting: 0 });
    expect(await device.has()).toEqual(who === 'new' ? ['one'] : ['one', 'tablet']);
    // From now on it takes nothing in from there
    expect(device.held).not.toHaveProperty('before');
    expect(device.held).not.toHaveProperty('account.before');
    expect(await (await other(server, fresh)).has()).toEqual(await device.has());
  });

  it('2: after a new key from a browser that is gone, the history is missing, not empty, and nobody lets it go', async () => {
    const { server, web } = await browserWith('one');
    clock.now += DAY_MS;
    await web.keep.send();
    const copy = server.copy();
    const fresh = await web.keep.another('code');
    await web.keep.agree(fresh);
    server.restore(copy);
    const phone = await other(server, fresh);
    expect(phone.state.missing).toBeGreaterThan(0);
    for (let day = 0; day < 60; day++, clock.now += DAY_MS) await phone.keep.send();
    expect(allUnder(server)).toEqual(expect.arrayContaining([1]));
    // The browser turns up after all
    await web.keep.send();
    await phone.keep.send();
    expect(await phone.has()).toEqual(['one']);
  });

  it.each(['new', 'offline since the first'])('52: two new keys since the copy: the way back leads over both (%s)', async (who) => {
    const { server, phone, code } = await phoneWith('one');
    const tablet = who === 'new' ? null : await other(server, code);
    const copy = server.copy();
    await phone.keep.agree(await phone.keep.another('key'));
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    server.restore(copy);
    // The phone is gone
    if (tablet) {
      await tablet.keep.send();
      await tablet.keep.unlock(fresh);
      await tablet.keep.send();
    }
    const device = tablet ?? (await other(server, fresh));
    expect(device.state).toMatchObject({ standing: 'open', restored: true, missing: 0 });
    expect(await device.has()).toEqual(['one']);
    expect(device.held?.before).toBeUndefined();
    expect(device.held?.account).toEqual({ key: expect.any(String) });
  });

  it('53: after a total loss, a copy from two keys ago: the newest phone puts its key back', async () => {
    const { server, phone, code } = await phoneWith('one');
    const copy = server.copy();
    await phone.keep.agree(await phone.keep.another('key'));
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    await phone.add('my two');
    await phone.keep.send();
    await phone.again();
    server.restore(copy, { all: true });
    await phone.keep.send();
    expect(phone.state).toMatchObject({ standing: 'open', behind: null, failed: false, waiting: 0 });
    expect(server.vault).toMatchObject({ keyNumber: 3 });
    expect([await opens(server, code), await opens(server, fresh)]).toEqual([false, true]);
    expect(await (await other(server, fresh)).has()).toEqual(['one', 'two']);
  });

  it('54: after a total loss, the others went on with the older key and have more: the newest device gets in when the person says so', async () => {
    const { server, phone, code } = await phoneWith('one');
    const web = await other(server, code, true);
    const copy = server.copy();
    const fresh = await web.keep.another('code');
    await web.keep.agree(fresh);
    await web.add('my two');
    await web.keep.send();
    server.offline = true;
    await web.add('my unsent');
    server.restore(copy, { all: true });
    server.offline = false;
    // The phone doesn't know that there ever was another key
    for (const day of Array.from({ length: 9 }, (_, n) => `2026-12-1${n}`)) await phone.pray('FAJR', day);
    for (let day = 0; day < 2; day++, clock.now += DAY_MS) {
      await phone.pray('FAJR', today());
      await phone.keep.send();
    }
    server.password = 'secret';
    await web.keep.send();
    expect(web.state).toMatchObject({ standing: 'open', behind: 'here', wantsPassword: true });
    await web.keep.confirm('secret');
    await web.keep.goOn();
    // There's more than this device has. It says how much, and leaves it to the person
    expect(web.state.leaving).toBeGreaterThan(0);
    await web.keep.goOn();
    expect(web.state).toMatchObject({ standing: 'open', behind: null, wantsPassword: false, leaving: 0, waiting: 0, failed: false });
    await phone.keep.send();
    expect(phone.standing).toBe('locked');
    await phone.keep.unlock(fresh);
    await phone.keep.send();
    await web.keep.send();
    for (const device of [phone, web]) {
      expect(await device.has()).toEqual(['one', 'two', 'unsent']);
      expect(await device.prayers()).toHaveLength(11);
      expect(device.state.missing).toBe(0);
    }
  });

  it('56: an entry that is only in the older Now, which a new device wrote over: a device with the older key brings it back', async () => {
    const { server, phone, code } = await phoneWith('one');
    const web = await other(server, code, true);
    const tablet = await other(server, code);
    clock.now += 60_000;
    await phone.add('my late');
    await phone.keep.send();
    const copy = server.copy();
    await web.keep.send();
    const fresh = await web.keep.another('code');
    await web.keep.agree(fresh);
    server.restore(copy);
    // The phone and the browser are gone
    const next = await other(server, fresh);
    await next.add('my new');
    for (let day = 0; day < 40; day++, clock.now += DAY_MS) await next.keep.send();
    expect(next.state.missing).toBeGreaterThan(0);
    await tablet.keep.send();
    await tablet.keep.unlock(fresh);
    await tablet.keep.send();
    expect(await tablet.has()).toEqual(['late', 'new', 'one']);
    expect(tablet.state.missing).toBe(0);
    await next.keep.send();
    expect(await next.has()).toEqual(['late', 'new', 'one']);
    expect(next.state.missing).toBe(0);
  });

  it('56: what is really gone does not stand in the way of a new key', async () => {
    const { server, phone, code } = await phoneWith('one');
    const web = await other(server, code, true);
    await phone.add('my late');
    await phone.keep.send();
    const copy = server.copy();
    await web.keep.send();
    const fresh = await web.keep.another('code');
    await web.keep.agree(fresh);
    server.restore(copy);
    const next = await other(server, fresh);
    await next.add('my new');
    for (let day = 0; day < 3; day++, clock.now += DAY_MS) await next.keep.send();
    const lacking = await next.keep.another('key').catch((e: unknown) => e);
    expect(lacking).toBeInstanceOf(Lacking);
    const { count } = lacking as Lacking;
    expect(count).toBe(next.state.missing);
    const last = await next.keep.another('key', { without: count });
    await next.keep.agree(last);
    expect(next.state).toMatchObject({ missing: 0, changingKey: false, leaving: 0 });
    expect(server.vault).toMatchObject({ keyNumber: 3 });
    const after = await other(server, last);
    expect(after.state.missing).toBe(0);
    expect(await after.has()).toEqual(['new']);
  });

  it('a wrap that is not of this account leads nowhere', async () => {
    const { server, phone } = await phoneWith('one');
    const copy = server.copy();
    await phone.keep.agree(await phone.keep.another('key'));
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    server.journal = server.journal.map((w) => ({ ...w, previousWrap: server.vault!.recoveryWrap }));
    server.restore(copy);
    expect(await opens(server, fresh)).toBe(true);
    for (let n = 0; n < 2; n++) {
      const next = await other(server, fresh);
      expect(next.standing).toBe('open');
      expect(next.state.missing).toBeGreaterThan(0);
      await next.keep.send();
      expect(next.state.missing).toBeGreaterThan(0);
    }
  });

  it('puts the same vault in place again when the server lost it', async () => {
    const { server, phone } = await phoneWith('one');
    const fresh = await phone.keep.another('key');
    await phone.keep.agree(fresh);
    server.vault = null;
    server.records.rows.clear();
    server.records.now = null;
    await phone.keep.send();
    expect(server.vault).toMatchObject({ keyNumber: 2 });
    expect(await (await other(server, fresh)).has()).toEqual(['one']);
  });
});

describe('38: a server that names an older key', () => {
  async function gone() {
    const { server, phone, code } = await phoneWith('one');
    const thief = await other(server, code);
    server.password = 'secret';
    await phone.keep.confirm('secret');
    const fresh = await phone.keep.another('key', { signOutOthers: true });
    const old = server.copy();
    await phone.keep.agree(fresh);
    server.restore(old, { all: true });
    // Something made with the lost phone's key
    await thief.keep.stay();
    await thief.add('my forged');
    await thief.keep.send();
    return { server, phone, fresh };
  }

  it('sends nothing, takes nothing in, and puts its own in place with the password', async () => {
    const { server, phone, fresh } = await gone();
    server.confirmed = false;
    const seen = server.seen.length;
    await phone.keep.send();
    expect(phone.state).toMatchObject({ standing: 'open', behind: 'here', wantsPassword: true });
    expect(server.seen.slice(seen).map((s) => (JSON.parse(s) as string[])[0])).toEqual(['GET /vault', 'POST /next']);
    expect(await phone.has()).toEqual(['one']);
    await expect(phone.keep.goOn()).rejects.toMatchObject({ code: 'CONFIRM_PASSWORD' });
    await phone.keep.confirm('secret');
    await phone.keep.goOn();
    expect(phone.state).toMatchObject({ behind: null, wantsPassword: false, waiting: 0, failed: false });
    expect(server.vault).toMatchObject({ keyNumber: 2 });
    expect(await (await other(server, fresh)).has()).toEqual(['one']);
    await phone.add('my three');
    await phone.keep.send();
    expect(await (await other(server, fresh)).has()).toEqual(['one', 'three']);
  });

  it('a browser can do it too, with the token it kept', async () => {
    const { server, web } = await browserWith('one');
    const old = server.copy();
    const fresh = await web.keep.another('code');
    await web.keep.agree(fresh);
    server.restore(old, { all: true });
    await web.keep.send();
    expect(web.state).toMatchObject({ behind: null, failed: false });
    expect(await (await other(server, fresh)).has()).toEqual(['one']);
  });

  it('a device that never had everything leaves it to another', async () => {
    const { server, phone, fresh } = await gone();
    void phone;
    server.password = null;
    const old = server.copy();
    // In between the server was right once, and this device had begun to read
    await phone.keep.goOn();
    const next = await new Device(server).open();
    server.offline = true;
    await next.keep.unlock(fresh);
    server.offline = false;
    server.restore(old, { all: true });
    await next.keep.send();
    expect(next.state).toMatchObject({ behind: 'elsewhere' });
    expect(server.vault).toMatchObject({ keyNumber: 1 });
  });
});

describe('erased', () => {
  it('32: this device asked for it and never heard back: it knows, and begins anew', async () => {
    const { server, phone } = await phoneWith('one');
    server.cut = { what: 'POST /vault/removal', when: 'after' };
    await expect(phone.keep.startAgain()).rejects.toThrow('NETWORK_ERROR');
    await phone.keep.send();
    expect(phone.standing).toBe('open');
    expect(await phone.has()).toEqual([]);
    expect(server.vault).not.toBeNull();
  });

  it('55: this device asked for it and that never arrived: once the vault is seen to be there, nothing is taken for granted', async () => {
    const { server, phone, code } = await phoneWith('one');
    const tablet = await other(server, code);
    server.cut = { what: 'POST /vault/removal', when: 'before' };
    await expect(phone.keep.startAgain()).rejects.toThrow('NETWORK_ERROR');
    await phone.keep.send();
    expect(await phone.has()).toEqual(['one']);
    // Weeks later, from another device
    clock.now += 20 * DAY_MS;
    await tablet.keep.startAgain();
    await phone.keep.send();
    expect(phone.standing).toBe('erased');
    await phone.keep.carryOn();
    expect(await phone.has()).toEqual(['one']);
  });

  it('32: what was logged after asking, and before anyone knew that it went through, is not part of it', async () => {
    const { server, phone } = await phoneWith('one');
    server.cut = { what: 'POST /vault/removal', when: 'after' };
    await expect(phone.keep.startAgain()).rejects.toThrow('NETWORK_ERROR');
    server.offline = true;
    await phone.add('my two');
    await phone.again();
    server.offline = false;
    await phone.keep.send();
    expect(phone.state).toMatchObject({ standing: 'erased', waiting: 1 });
    await phone.keep.carryOn();
    await phone.keep.send();
    expect(phone.standing).toBe('open');
    expect(await phone.has()).toEqual(['one', 'two']);
  });

  it.each([true, false])('on another device: this one says how much was never sent, and may keep it all (a new vault there: %s)', async (begun) => {
    const { server, phone, code } = await phoneWith('one');
    const second = await other(server, code);
    server.offline = true;
    await second.add('my unsent');
    await second.keep.send();
    server.offline = false;
    await phone.keep.startAgain();
    if (!begun) server.vault = null;
    await second.keep.send();
    expect(second.state).toMatchObject({ standing: 'erased', waiting: 1 });
    await second.keep.carryOn();
    if (begun) {
      expect(second.standing).toBe('locked');
      await second.keep.unlock(phone.keep.recoveryCode()!);
    }
    await second.keep.send();
    expect(second.standing).toBe('open');
    expect(await (await other(server, begun ? phone.keep.recoveryCode()! : second.keep.recoveryCode()!)).has()).toEqual(['one', 'unsent']);
  });
});

it('"only until I close this tab" keeps what this browser had waiting until it is sent', async () => {
  const { server, web, code } = await browserWith('one');
  const phone = await other(server, code);
  server.offline = true;
  await web.add('my waiting');
  server.offline = false;
  const fresh = await phone.keep.another('key');
  await phone.keep.agree(fresh);
  await web.keep.send();
  expect(web.standing).toBe('locked');
  server.offline = true;
  await web.keep.unlock(fresh, { forNow: true });
  await web.keep.send();
  expect(web.shelves.size).toBe(1);
  expect(await web.has()).toEqual(['one', 'waiting']);
  server.offline = false;
  await web.keep.send();
  expect(web.shelves.size).toBe(0);
  await phone.keep.send();
  expect(await phone.has()).toEqual(['one', 'waiting']);
});
