import { keyNeed } from '@/features/key/KeyNeed';
import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { ACCOUNT, clock, Device } from '../__testutils__/device';

/**
 * Starting again without a code: a vault of their own from the first minute,
 * beside the one that waits 14 days to be erased, with a code that counts.
 */
jest.mock('@/ledger/here', () => ({ keep: { state: () => ({}) } }));
jest.mock('expo-router', () => ({ router: {} }));
jest.mock('@/features/key/useConfirmed', () => ({ useConfirmed: () => ({}) }));
jest.mock('@/features/key/home', () => ({ RECOVERY_HREF: '' }));
jest.mock('@/features/auth/fallback-errors', () => ({ fallbackNotice: () => ({}) }));
jest.mock('@/components/ui/Notice', () => ({ Notice: () => null }));
jest.mock('@/components/ui/TextLink', () => ({ LinkButton: () => null }));

const DUE = '2027-01-06T10:00:00.000Z';
beforeAll(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
beforeEach(() => (clock.now = Date.parse('2026-12-23T10:00:00Z')));
afterAll(() => jest.useRealTimers());

/** A phone with a history and a code, somewhere out of reach. */
async function lost() {
  const server = new FakeAccount();
  const phone = await new Device(server).open();
  await phone.add('my old');
  await phone.keep.send();
  await phone.keep.firstCode();
  const oldCode = phone.state.code!;
  await phone.keep.codeSaved();
  return { server, phone, oldCode };
}
async function again(browser = false) {
  const all = await lost();
  const device = await new Device(all.server, browser).open();
  expect(device.standing).toBe('locked');
  expect(await device.keep.startAgain()).toBe(DUE);
  return { ...all, device, newCode: device.state.code! };
}
/** A new device that types this code: what it sees. */
async function with_(server: FakeAccount, code: string) {
  const device = await new Device(server).open();
  expect(await device.keep.unlock(code)).toMatchObject({ ok: true });
  await device.keep.send();
  return device;
}

describe.each([['phone', false], ['browser', true]] as const)('on a %s', (_name, browser) => {
  it('they have a new code at once, and what they log is saved', async () => {
    const { server, phone, device, newCode } = await again(browser);
    expect(newCode).toBeTruthy();
    expect(device.state).toMatchObject({ standing: 'open', codeMark: 'shown', apart: { due: DUE, own: true }, failed: false });
    await device.add('my new');
    await device.keep.send();
    expect(device.state).toMatchObject({ waiting: 0, sentAt: clock.now });
    expect(await (await with_(server, newCode)).has()).toEqual(['new']);
    // The earlier one is where it was, and only waits
    expect(server.waits.removalDue).toBe(DUE);
    await phone.keep.send();
    expect(await phone.has()).toEqual(['old']);
    expect(phone.standing).toBe('open');
  });

  it('it goes on so after the app was closed, with the internet and without', async () => {
    const { server, device } = await again(browser);
    await device.add('my new');
    for (const offline of [true, false, true]) {
      server.offline = offline;
      if (offline) server.lose = 'before';
      await device.again();
      await device.keep.come();
      expect(device.state).toMatchObject({ standing: 'open', apart: { due: DUE, own: true } });
      expect(await device.has()).toEqual(['new']);
    }
  });

  it('after 14 days it is the account’s own, with the same code', async () => {
    const { server, device, newCode } = await again(browser);
    await device.add('my new');
    await device.keep.send();
    expect(await device.keep.proof()).toBeUndefined();
    server.erase();
    // It has not heard of it, and goes on as before
    await device.add('my next');
    await device.keep.send();
    expect(device.state).toMatchObject({ failed: false, waiting: 0 });
    await device.keep.come();
    expect(device.state).toMatchObject({ standing: 'open', apart: null });
    expect(device.held!.beside).toBeUndefined();
    expect(await device.keep.proof()).toEqual(expect.any(String));
    await device.again();
    expect(device.state).toMatchObject({ standing: 'open', apart: null, waiting: 0 });
    expect(await (await with_(server, newCode)).has()).toEqual(['new', 'next']);
  });

  it.each(['the code', 'their other phone'])('they get the earlier entries back with %s, and both are one', async (by) => {
    const { server, phone, device, oldCode } = await again(browser);
    await device.add('my new');
    const code = by === 'the code' ? oldCode : (await phone.keep.leaveKey()).code;
    expect(await device.keep.unlock(code)).toMatchObject({ ok: true });
    await device.keep.send();
    expect(device.state).toMatchObject({ standing: 'open', apart: null, waiting: 0, failed: false });
    expect(await device.has()).toEqual(['new', 'old']);
    // Nothing is erased any more, and nothing stands beside it
    expect(server.waits.removalDue).toBeNull();
    expect(server.beside).toEqual([]);
    expect(device.held!.left).toBeUndefined();
    await phone.keep.send();
    expect(await phone.has()).toEqual(['new', 'old']);
    expect(await (await with_(server, oldCode)).has()).toEqual(['new', 'old']);
    await device.again();
    expect(device.state).toMatchObject({ standing: 'open', apart: null });
  });

  it('a lost answer makes no second one, and the code is offered again', async () => {
    for (const when of ['before', 'after'] as const) {
      const { server } = await lost();
      const device = await new Device(server, browser).open();
      server.cut = { what: 'PUT /vault', when };
      expect(await device.keep.startAgain()).toBe(DUE);
      expect(device.state).toMatchObject({ standing: 'open', code: null, failed: true, apart: { due: DUE } });
      expect(device.state.apart!.own).toBeUndefined();
      await device.add('my new');
      await device.again();
      await device.keep.come();
      await device.keep.send();
      expect(device.state).toMatchObject({ standing: 'open', codeMark: 'unseen', apart: { due: DUE, own: true }, waiting: 0 });
      expect(server.beside).toHaveLength(1);
      expect(keyNeed(device.state, 'today', clock.now)).toBe('save');
      expect(await device.keep.firstCode()).toBe(true);
      expect(await (await with_(server, device.state.code!)).has()).toEqual(['new']);
    }
  });

  it('starting again once more with its key: another new one, and the earlier entries still wait', async () => {
    const { server, device, newCode } = await again(browser);
    await device.add('my new');
    await device.keep.send();
    await device.keep.startAgain();
    expect(device.state).toMatchObject({ standing: 'open', codeMark: 'shown', apart: { due: DUE, own: true } });
    expect(device.state.code).not.toBe(newCode);
    expect(await device.has()).toEqual([]);
    expect(server.beside).toHaveLength(1);
    expect(server.waits.removalDue).toBe(DUE);
    expect(await (await with_(server, device.state.code!)).has()).toEqual([]);
  });
});

it('typing the new code where the earlier one is asked for says so', async () => {
  const { device, newCode } = await again();
  expect(await device.keep.unlock(newCode)).toEqual({ ok: false, why: 'this' });
  expect(await device.keep.unlock('0'.repeat(26))).toMatchObject({ ok: false });
  expect(device.state).toMatchObject({ standing: 'open', apart: { own: true } });
});

it('a new device that types the new code knows of the earlier entries too', async () => {
  const { server, newCode, oldCode } = await again();
  const other = await with_(server, newCode);
  expect(other.state).toMatchObject({ standing: 'open', codeKept: true, apart: { due: DUE, own: true } });
  await other.add('my other');
  expect(await other.keep.unlock(oldCode)).toMatchObject({ ok: true });
  await other.keep.send();
  expect(await other.has()).toEqual(['old', 'other']);
});

it('the earlier code works on a new device meanwhile, and the new one stays', async () => {
  const { server, device, newCode, oldCode } = await again();
  await device.add('my new');
  await device.keep.send();
  expect(await (await with_(server, oldCode)).has()).toEqual(['old']);
  expect(await (await with_(server, newCode)).has()).toEqual(['new']);
});

it('someone who was waiting before this update gets a code, and keeps the day', async () => {
  const { server } = await lost();
  server.mostBeside = null;
  const device = await new Device(server).open();
  await device.keep.startAgain();
  expect(device.state).toMatchObject({ standing: 'open', code: null, apart: { due: DUE, why: 'server' } });
  await device.add('my new');
  const other = await new Device(server).open();
  await other.keep.startAgain();
  await other.add('my other');
  // The server is updated, and then the app
  server.mostBeside = 2;
  await device.again();
  await device.keep.come();
  await device.keep.send();
  expect(device.state).toMatchObject({ codeMark: 'unseen', apart: { due: DUE, own: true }, waiting: 0 });
  // Their other device waited as well. It doesn't begin a third history by itself
  await other.again();
  await other.keep.come();
  expect(other.state).toMatchObject({ standing: 'open', apart: { due: DUE, why: 'other' } });
  expect(server.beside).toHaveLength(1);
  await device.keep.firstCode();
  expect(await other.keep.unlock(device.state.code!)).toMatchObject({ ok: true });
  await other.keep.send();
  expect(other.state).toMatchObject({ apart: { due: DUE, own: true }, waiting: 0 });
  expect(await other.has()).toEqual(['new', 'other']);
});

it('a server that went back to its earlier version loses nothing, and it all goes up later', async () => {
  const { server, device } = await again();
  await device.add('my new');
  await device.keep.send();
  server.mostBeside = null;
  await device.add('my next');
  await device.keep.send();
  expect(device.state).toMatchObject({ standing: 'open', failed: true });
  await device.again();
  await device.keep.come();
  expect(device.state).toMatchObject({ standing: 'open', apart: { due: DUE, own: true } });
  expect(await device.has()).toEqual(['new', 'next']);
  server.mostBeside = 2;
  await device.keep.come();
  expect(device.state).toMatchObject({ failed: false, waiting: 0 });
  expect(await (await with_(server, device.codes[0]!)).has()).toEqual(['new', 'next']);
});

it('after starting again too often it says so, until there is room', async () => {
  const { server } = await again();
  await (await new Device(server).open()).keep.startAgain();
  const third = await new Device(server).open();
  await third.keep.startAgain();
  expect(third.state).toMatchObject({ standing: 'open', code: null, failed: false, apart: { due: DUE, why: 'full' } });
  await third.add('my third');
  // The first is erased. There is another beside by then, so it asks for that code, or for a new start
  server.erase();
  await third.keep.come();
  expect(third.state).toMatchObject({ apart: { why: 'other' } });
  await third.keep.startAgain();
  expect(third.state).toMatchObject({ codeMark: 'shown', apart: { own: true } });
  expect(await third.has()).toEqual(['third']);
});

it('the first device hears that another one started again, and keeps its own', async () => {
  const { server, device } = await again();
  const other = await new Device(server).open();
  await other.keep.startAgain();
  expect(await device.keep.waits()).toMatchObject({ removalDue: DUE });
  await device.keep.stop();
  expect(await device.keep.waits()).toBeNull();
  expect(server.waits.removalDue).toBe(DUE);
});

it('with a device that stopped it a short while ago, they still begin anew', async () => {
  const { server, phone } = await lost();
  server.held = true;
  const device = await new Device(server).open();
  expect(await device.keep.startAgain()).toBeNull();
  expect(device.state).toMatchObject({ standing: 'open', codeMark: 'shown', apart: { due: null, own: true } });
  await device.again();
  expect(device.state).toMatchObject({ standing: 'open', apart: { due: null, own: true } });
  await phone.keep.send();
  expect(await phone.has()).toEqual(['old']);
});

it('a phone whose key was replaced elsewhere can start again without a code', async () => {
  const { server, phone, oldCode } = await lost();
  const other = await with_(server, oldCode);
  await other.keep.agree(await other.keep.another('key'));
  await phone.keep.send();
  expect(phone.standing).toBe('locked');
  expect(await phone.keep.startAgain()).toBe(DUE);
  expect(phone.state).toMatchObject({ standing: 'open', codeMark: 'shown', apart: { due: DUE, own: true } });
  expect(await phone.has()).toEqual([]);
  await other.keep.send();
  expect(await other.has()).toEqual(['old']);
});

it('another device of the new history finds it joined, and what it hadn’t sent joins too', async () => {
  const { server, device, newCode, oldCode } = await again();
  const other = await with_(server, newCode);
  await device.add('my new');
  await other.add('my unsent');
  await device.keep.unlock(oldCode);
  await device.keep.send();
  expect(server.beside).toEqual([]);
  await other.keep.send();
  expect(other.state).toMatchObject({ standing: 'erased', apart: { own: true } });
  await other.keep.carryOn();
  expect(other.state).toMatchObject({ standing: 'locked', apart: null });
  await other.keep.unlock(oldCode);
  await other.keep.send();
  await device.keep.send();
  expect(await device.has()).toEqual(['new', 'old', 'unsent']);
});

it('what isn’t on the server yet when they open the earlier one goes there, and only then the new one goes', async () => {
  const { server, device, oldCode } = await again();
  await device.add('my new');
  await device.keep.send();
  await device.keep.unlock(oldCode);
  server.offline = true;
  await device.keep.send();
  expect(server.beside).toHaveLength(1);
  expect(server.waits.removalDue).toBe(DUE);
  await device.again();
  expect(server.beside).toHaveLength(1);
  server.offline = false;
  server.cut = { what: 'POST /vault/joined', when: 'after' };
  await device.keep.send();
  expect(device.state.failed).toBe(true);
  await device.keep.send();
  expect(device.state).toMatchObject({ failed: false, apart: null });
  expect(device.held!.left).toBeUndefined();
  expect(server.beside).toEqual([]);
  expect(server.waits.removalDue).toBeNull();
});

it('when the new one can’t be read in full, it stays beside the earlier one', async () => {
  const { server, device, oldCode } = await again();
  await device.add('my new');
  await device.keep.send();
  const other = server.beside[0]!;
  server.offline = true;
  // Offline while it should have been read: the key opens the earlier vault, and nothing of the other is given up
  const unlocking = device.keep.unlock(oldCode);
  await unlocking;
  server.offline = false;
  await device.keep.send();
  expect(device.state).toMatchObject({ standing: 'open', apart: null });
  expect(await device.has()).toEqual(['new', 'old']);
  expect(server.beside).toEqual([other]);
  // It still waits, so they are asked
  expect(await device.keep.waits()).toMatchObject({ removalDue: DUE });
});

it('when the earlier one was erased before they pressed it, the new one is their own at once', async () => {
  const { server } = await lost();
  const device = await new Device(server).open();
  expect(device.standing).toBe('locked');
  server.erase();
  await device.keep.startAgain();
  expect(device.state).toMatchObject({ standing: 'open', apart: null, failed: false });
  await device.keep.firstCode(); // As in every new account
  expect(server.waits.removalDue).toBeNull();
  await device.add('my new');
  await device.keep.send();
  expect(await (await with_(server, device.state.code!)).has()).toEqual(['new']);
});

it('signed out by the server, its key opens no way to stop anything', async () => {
  const { device } = await again();
  await device.keep.close();
  expect(await device.keep.guard(ACCOUNT.id)).toBeNull();
});

it('a new key and a new code work on it as on any other', async () => {
  const { server, device } = await again();
  await device.add('my new');
  await device.keep.agree(await device.keep.another('key'));
  expect(device.state).toMatchObject({ changingKey: false, failed: false, apart: { own: true } });
  const code = await device.keep.another('code');
  await device.keep.agree(code);
  server.erase();
  await device.keep.come();
  expect(device.state).toMatchObject({ apart: null, failed: false });
  expect(await (await with_(server, code)).has()).toEqual(['new']);
});

/** SEEDS=3000 for a long run, FROM to begin at another. */
const SEEDS = Number(process.env.SEEDS ?? 60);
/** Made-up days with lost answers: nobody loses what they logged, and there is always a way in. */
it('whatever happens in which order, no entry is lost', async () => {
  const from = Number(process.env.FROM ?? 1);
  for (let seed = from; seed < from + SEEDS; seed++) {
    let n = seed * 7919;
    const pick = (of: number) => {
      n = (n * 48271) % 2147483647;
      return n % of;
    };
    const story: string[] = [];
    const { server, phone, oldCode } = await lost();
    const devices = [await new Device(server, seed % 3 === 0).open(), await new Device(server).open()];
    const logged = new Map<Device, string[]>(devices.map((d) => [d, []]));
    const codes = new Set([oldCode]);
    const note = (d: Device) => d.state.code && codes.add(d.state.code);
    let count = 0;
    for (let step = 0; step < 14; step++) {
      const i = pick(2);
      const d = devices[i]!;
      if (pick(5) === 0) server.lose = pick(2) ? 'before' : 'after';
      const what = pick(9);
      story.push(`${i}:${what}${server.lose ? `(${server.lose})` : ''} ${d.standing}${d.state.apart ? `/${JSON.stringify(d.state.apart)}` : ''}`);
      try {
        if (what <= 1 && ['open', 'arriving'].includes(d.standing)) {
          const name = `n${count++}`;
          await d.add(`my ${name}`);
          logged.get(d)!.push(name);
        } else if (what === 2) await d.keep.send();
        else if (what === 3) await d.keep.come();
        else if (what === 4 && d.standing === 'locked' && !d.held) await d.keep.startAgain();
        else if (what === 5) await d.again();
        else if (what === 6 && (d.standing === 'locked' || d.state.apart)) await d.keep.unlock([...codes][pick(codes.size)]!);
        else if (what === 7 && pick(3) === 0 && server.waits.removalDue) {
          server.erase();
          story.push('erased');
        } else if (what === 8 && d.standing === 'erased') await d.keep.carryOn();
      } catch (error) {
        if ((error as { code?: string }).code !== 'NETWORK_ERROR') throw new Error(`seed ${seed}: ${String(error)}\n${story.join('\n')}`);
      }
      note(d);
    }
    server.lose = null;
    for (const [i, d] of devices.entries()) {
      for (let k = 0; k < 3; k++) {
        await d.again();
        await d.keep.come();
        if (d.standing === 'erased') await d.keep.carryOn();
        if (d.standing === 'locked') for (const code of codes) if (d.standing === 'locked') await d.keep.unlock(code);
        await d.keep.send();
      }
      const wrong = (why: string) => new Error(`seed ${seed}: device ${i} ${why} ${JSON.stringify({ ...d.state, mine: undefined })}\n${story.join('\n')}`);
      if (d.standing === 'locked') {
        // Nobody saw the code of the one that took the place. Starting again brings what this device has along
        if (!logged.get(d)!.length) continue;
        await d.keep.startAgain();
        await d.keep.send();
      }
      if (d.standing !== 'open' || d.state.failed) throw wrong('is not open');
      const has = await d.has();
      for (const name of logged.get(d)!) if (!has.includes(name)) throw wrong(`lost ${name}, has ${has.join()}`);
      if (!d.state.apart?.why && d.state.waiting) throw wrong('has not sent everything');
    }
    expect(phone).toBeTruthy();
  }
}, 60_000 + SEEDS * 400);
