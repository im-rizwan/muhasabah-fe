import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { clock, Device } from '../__testutils__/device';
import { browser, tab } from '../__testutils__/tab';

/** Something small beside the records, like what was read and not logged yet: on this device alone, and the server can't tell. */
beforeAll(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
beforeEach(() => (clock.now = Date.parse('2026-12-28T10:00:00Z')));
afterAll(() => jest.useRealTimers());

const NAME = '~reading';
/** Every way the app has to speak to the server, counted. */
function counted(server: FakeAccount) {
  const asked: string[] = [];
  const api = new Proxy(server.api, {
    get: (was_, name: string) => {
      const was = (was_ as never as Record<string, unknown>)[name];
      return typeof was === 'function' ? (...args: unknown[]) => (asked.push(name), (was as (...a: unknown[]) => unknown).apply(was_, args)) : was;
    },
  });
  Object.assign(server, { api });
  return asked;
}

it('is there after the app was closed, and the server is asked and sent nothing', async () => {
  const server = new FakeAccount();
  const asked = counted(server);
  const device = await new Device(server).open();
  await device.pray('FAJR');
  await device.keep.send();
  await jest.advanceTimersByTimeAsync(60_000);
  const [before, held] = [asked.length, JSON.stringify([...device.shelves.values()].length)];
  for (let n = 1; n <= 40; n++) expect(await device.keep.beside(NAME, (was) => `${Number(was ?? 0) + 1}`)).toBe(String(n));
  await jest.advanceTimersByTimeAsync(60_000);
  expect([asked.length, device.state.waiting, JSON.stringify([...device.shelves.values()].length)]).toEqual([before, 0, held]);
  await device.again();
  expect(await device.keep.beside(NAME, (was) => was)).toBe('40');
  // A send that happens anyway doesn't take it along
  await device.pray('ZUHR');
  await device.keep.send();
  const other = await new Device(server).open();
  await other.keep.unlock(device.firstCode);
  await other.keep.send();
  expect([await other.prayers(), await other.keep.beside(NAME, (was) => was)]).toEqual([['FAJR', 'ZUHR'], null]);
});

it('goes with the records, and is nothing where nobody is signed in', async () => {
  const device = await new Device(new FakeAccount()).open();
  await device.keep.beside(NAME, () => 'x');
  await device.keep.leave({ tryFirst: false });
  expect(await device.keep.beside(NAME, () => 'y')).toBeNull();
  await device.open();
  expect(await device.keep.beside(NAME, (was) => was)).toBeNull();
});

it('two tabs change the same thing, one after the other', async () => {
  const [server, parts] = [new FakeAccount(), browser()];
  const [a, b] = [await tab(server, parts), await tab(server, parts)];
  const add = (name: string) => (was: string | null) => `${was ?? ''}${name}`;
  await a.keep.beside(NAME, add('a'));
  await b.keep.beside(NAME, add('b'));
  await Promise.all([a.keep.beside(NAME, add('c')), b.keep.beside(NAME, add('d'))]);
  const all = await a.keep.beside(NAME, (was) => was);
  expect([all!.slice(0, 2), [...all!].sort().join('')]).toEqual(['ab', 'abcd']);
});
