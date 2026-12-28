import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { clock, DAY_MS, Device } from '../__testutils__/device';

/**
 * Signing up shows no recovery code. Days later the first one is made, and
 * whatever happens on the way: a code that was shown opens everything, nothing
 * that was logged is lost, and someone who saw none is asked again.
 */
beforeAll(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
beforeEach(() => (clock.now = Date.parse('2026-12-23T10:00:00Z')));
afterAll(() => jest.useRealTimers());

const having = async (browser: boolean, ...names: string[]) => {
  const server = new FakeAccount();
  const device = await new Device(server, browser).open();
  for (const name of names) await device.add(`my ${name}`);
  await device.keep.send();
  return { server, device };
};
const other = async (server: FakeAccount, code: string) => {
  const next = await new Device(server).open();
  const { ok } = await next.keep.unlock(code);
  if (ok) await next.keep.send();
  return { ok, has: ok ? await next.has() : null };
};

describe.each([['phone', false], ['browser', true]] as const)('on a %s', (_name, browser) => {
  it('the code opens everything from the moment it is shown', async () => {
    const { server, device } = await having(browser, 'one', 'two');
    expect(await device.keep.firstCode()).toBe(true);
    const { code } = device.state;
    expect(await other(server, code!)).toEqual({ ok: true, has: ['one', 'two'] });
    expect(await other(server, device.firstCode)).toMatchObject({ ok: false });
    expect(device.state).toMatchObject({ standing: 'open', codeMark: 'shown', changingKey: false, unused: false, failed: false, codeKept: false });
    expect(await device.has()).toEqual(['one', 'two']);
    // Asked again, it is the same one
    const made = device.codes.length;
    await device.keep.firstCode();
    expect([device.state.code, device.codes.length]).toEqual([code, made]);
    await device.keep.codeSaved();
    expect(device.state).toMatchObject({ code: null, codeMark: null });
    await device.again();
    expect(device.state).toMatchObject({ code: null, codeMark: null, standing: 'open' });
    expect(await device.has()).toEqual(['one', 'two']);
  });

  it('closing the app before they said that they have it: it is known that they were shown one', async () => {
    const { server, device } = await having(browser, 'one');
    await device.keep.firstCode();
    const code = device.state.code!;
    await device.again();
    expect(device.state).toMatchObject({ code: null, codeMark: 'shown' });
    expect((await other(server, code)).ok).toBe(true);
    expect(await device.keep.codeKept(code)).toMatchObject({ ok: true });
    expect(device.state).toMatchObject({ codeMark: null, codeKept: true });
  });

  it('asks for the password first, and changes nothing without it', async () => {
    const { server, device } = await having(browser, 'one');
    server.password = 'secret';
    await expect(device.keep.firstCode()).rejects.toMatchObject({ code: 'CONFIRM_PASSWORD' });
    expect(device.state).toMatchObject({ code: null, codeMark: 'unseen', changingKey: false });
    await device.keep.confirm('secret');
    expect(await device.keep.firstCode()).toBe(true);
    expect(await other(server, device.state.code!)).toEqual({ ok: true, has: ['one'] });
  });

  const steps = browser ? ['POST /next', 'POST /next/records', 'POST /next/take', 'GET /vault'] : ['POST /next', 'POST /next/take', 'GET /vault'];
  it.each(steps.flatMap((what) => [[what, 'before'], [what, 'after']] as const))('the answer to %s is lost %s it arrived: no code is shown that doesn’t count, and nothing is lost', async (what, when) => {
    const { server, device } = await having(browser, 'one');
    server.cut = { what, when };
    const since = device.state.codeShown;
    clock.now += 2 * DAY_MS;
    const got = await device.keep.firstCode().catch(() => null);
    if (got) expect(await other(server, device.state.code!)).toEqual({ ok: true, has: ['one'] });
    else expect(device.state.code).toBeNull();
    // The app is closed and opened again, and they try once more
    await device.again();
    await device.add('my two');
    await device.keep.send();
    expect(device.state).toMatchObject({ standing: 'open', changingKey: false, unused: false });
    if (!got) {
      // Asked again at once, not days after this try
      expect(device.state).toMatchObject({ codeMark: 'unseen', codeShown: since });
      expect(await device.keep.firstCode()).toBe(true);
      expect(await other(server, device.state.code!)).toEqual({ ok: true, has: ['one', 'two'] });
    }
    expect(await device.has()).toEqual(['one', 'two']);
  });

  it('leaves a code alone that another device of theirs has made', async () => {
    const { server, device } = await having(browser, 'one');
    // A second phone, let in while nobody had a code
    const second = await new Device(server).open();
    await second.keep.unlock(device.firstCode);
    await second.keep.send();
    const theirs = await second.keep.another('code');
    await second.keep.agree(theirs);
    expect(await device.keep.firstCode()).toBe(false);
    expect(device.state).toMatchObject({ code: null, codeMark: null, changingKey: false });
    expect(await other(server, theirs)).toEqual({ ok: true, has: ['one'] });
  });

  it('without the internet it says so, and they can try again', async () => {
    const { server, device } = await having(browser, 'one');
    const { begin } = server.api;
    server.api.begin = async () => Promise.reject(Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }));
    server.offline = true;
    await expect(device.keep.firstCode()).rejects.toBeTruthy();
    expect(device.state).toMatchObject({ code: null, codeMark: 'unseen' });
    server.api.begin = begin;
    server.offline = false;
    expect(await device.keep.firstCode()).toBe(true);
  });
});

it.each([['phone', false], ['browser', true]] as const)('what only a %s remembers is there after a restart, isn’t sent, and goes when they leave', async (_name, browser) => {
  const { server, device } = await having(browser, 'one');
  const closed = { 'friday:2026-12-18': '2026-12-18' };
  device.keep.remember('closed', closed);
  device.keep.remember('other', 1);
  // Something logged before it is written down doesn't bring the old one back
  await device.pray('ASR');
  expect(JSON.parse(device.state.mine!)).toEqual({ closed, other: 1 });
  await device.keep.send();
  await device.again();
  expect(JSON.parse(device.state.mine!)).toEqual({ closed, other: 1 });
  const next = await new Device(server).open();
  await next.keep.unlock(device.firstCode);
  await next.keep.send();
  expect(next.state.mine).toBeNull();
  await device.keep.leave({ tryFirst: true });
  expect(device.state.mine).toBeNull();
});

it('a phone keeps its key and sends nothing again: only the lock with the code is new', async () => {
  const { server, device } = await having(false, 'one');
  const before = [...server.records.rows.values()].map((r) => r.box);
  await device.keep.firstCode();
  expect(server.vault!.keyNumber).toBe(1);
  expect([...server.records.rows.values()].map((r) => r.box)).toEqual(before);
});
