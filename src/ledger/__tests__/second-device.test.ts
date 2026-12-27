import { keyNeed } from '@/features/key/KeyNeed';
import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { transferId, transferKey, readTransferCode } from '@/vault/codes';
import { idForServer, wrap } from '@/vault/format';
import { webCipher } from '@/vault/webCipher';
import { fromBase64 } from '@/vault/bytes';
import { ACCOUNT, clock, DAY_MS, Device } from '../__testutils__/device';

/** Before anyone has a recovery code: what a second device knows, and how long the first code can be read. */
jest.mock('@/ledger/here', () => ({ keep: { state: () => ({}) } }));
// Only what KeyNeed.tsx works out is wanted here, not what it draws
jest.mock('expo-router', () => ({ router: {} }));
jest.mock('@/features/key/useConfirmed', () => ({ useConfirmed: () => ({}) }));
jest.mock('@/features/key/home', () => ({ RECOVERY_HREF: '' }));
jest.mock('@/features/auth/fallback-errors', () => ({ fallbackNotice: () => ({}) }));
jest.mock('@/components/ui/Notice', () => ({ Notice: () => null }));
jest.mock('@/components/ui/TextLink', () => ({ LinkButton: () => null }));

const MINUTE = 60_000;
beforeAll(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
beforeEach(() => (clock.now = Date.parse(ACCOUNT.createdAt)));
afterAll(() => jest.useRealTimers());

async function twoPhones({ browser = false, saved = false } = {}) {
  const server = new FakeAccount();
  const first = await new Device(server).open();
  await first.add('my one');
  await first.keep.send();
  if (saved) {
    await first.keep.firstCode();
    await first.keep.codeSaved();
  }
  const { code } = await first.keep.leaveKey();
  const box = [...server.transfers.values()][0]!;
  const second = await new Device(server, browser).open();
  expect(await second.keep.unlock(code)).toMatchObject({ ok: true });
  await second.keep.send();
  return { server, first, second, box };
}
const opens = async (server: FakeAccount, code: string) => (await (await new Device(server).open()).keep.unlock(code)).ok;

describe.each([['phone', false], ['browser', true]] as const)('a %s let in with a ten-minute code', (_name, browser) => {
  it('knows that nobody has a recovery code, has everything, and asks as the first one does', async () => {
    const { first, second } = await twoPhones({ browser });
    expect(second.state).toMatchObject({ standing: 'open', codeMark: 'unseen', joined: true, codeKept: false, missing: 0 });
    expect(await second.has()).toEqual(['one']);
    await second.pray('FAJR', '2026-12-01');
    await second.keep.send();
    await first.keep.send();
    const asked = (d: Device) => [0, 1, 2, 3].map((n) => keyNeed(d.state, 'today', clock.now + n * DAY_MS));
    expect(asked(second)).toEqual(browser ? [null, 'save', 'save', 'save'] : [null, null, 'save', 'save']);
    // Also after the app was closed
    await second.again();
    expect(second.state).toMatchObject({ codeMark: 'unseen', joined: true });
  });

  it('hears of a code that the first one has made since', async () => {
    const { server, first, second } = await twoPhones({ browser });
    await second.keep.askUnseen();
    expect(second.state.codeMark).toBe('unseen');
    await first.keep.firstCode();
    const { code } = first.state;
    await second.keep.askUnseen();
    expect(second.state).toMatchObject({ codeMark: null, joined: false, code: null });
    expect(await opens(server, code!)).toBe(true);
    await second.again();
    expect(second.state.codeMark).toBeNull();
  });

  it('can make it, and then the first one doesn’t make another', async () => {
    const { server, first, second } = await twoPhones({ browser });
    expect(await second.keep.firstCode()).toBe(true);
    const { code } = second.state;
    expect(await opens(server, code!)).toBe(true);
    if (browser) return;
    expect(await first.keep.firstCode()).toBe(false);
    expect(first.state).toMatchObject({ codeMark: null, code: null });
    expect(await opens(server, code!)).toBe(true);
  });

  it('knows nothing of the kind when there is a code', async () => {
    const { second } = await twoPhones({ browser, saved: true });
    expect(second.state).toMatchObject({ standing: 'open', codeMark: null, joined: false, codeShown: null });
  });
});

it('the box that waits has the same length either way', async () => {
  const lengths = [await twoPhones(), await twoPhones({ saved: true })].map(({ box }) => fromBase64(box).length);
  expect(lengths).toEqual([62, 62]);
});

it('a key left by an app from before still opens', async () => {
  const { server, first } = await twoPhones({ saved: true });
  const { code } = await first.keep.leaveKey();
  const read = readTransferCode(code);
  if (!read.ok) throw new Error();
  const { vaultId, keyNumber } = server.vault!;
  const { account } = JSON.parse(first.key!) as { account: { key: string } };
  server.transfers.set(idForServer(transferId(read.bytes, vaultId)), await wrap(webCipher(), 'transfer-wrap', transferKey(read.bytes, vaultId), fromBase64(account.key), vaultId, keyNumber));
  const old = await new Device(server).open();
  expect(await old.keep.unlock(code)).toMatchObject({ ok: true });
  expect(old.state.codeMark).toBeNull();
});

it('asking whether there is a code never takes the one that is just being made for another’s', async () => {
  for (let apart = 0; apart < 12; apart++) {
    const server = new FakeAccount();
    const phone = await new Device(server).open();
    await phone.add('my one');
    await phone.keep.send();
    const asking = phone.keep.askUnseen();
    for (let n = 0; n < apart; n++) await new Promise((resolve) => setImmediate(resolve));
    const made = phone.keep.firstCode();
    void phone.keep.askUnseen();
    await Promise.all([asking, made]);
    await phone.keep.askUnseen();
    expect(phone.state).toMatchObject({ codeMark: 'shown' });
    expect(await opens(server, phone.state.code!)).toBe(true);
  }
});

describe.each([['phone', false], ['browser', true]] as const)('99: on a %s the first code', (_name, browser) => {
  const shown = async () => {
    const server = new FakeAccount();
    const device = await new Device(server, browser).open();
    await device.add('my one');
    await device.keep.send();
    await device.keep.firstCode();
    return { server, device, code: device.state.code! };
  };
  it('is gone after ten minutes by itself, and goes on counting', async () => {
    const { server, device, code } = await shown();
    await jest.advanceTimersByTimeAsync(9 * MINUTE);
    expect(device.state.code).toBe(code);
    await jest.advanceTimersByTimeAsync(MINUTE);
    expect(device.state).toMatchObject({ code: null, codeMark: 'shown' });
    expect(keyNeed(device.state, 'today', clock.now)).toBe('check');
    expect(await opens(server, code)).toBe(true);
    expect(await device.keep.codeKept(code)).toMatchObject({ ok: true });
  });
  it('is gone when the app comes back after longer than that, though its timers stood still', async () => {
    const { device, code } = await shown();
    clock.now += 9 * MINUTE;
    device.keep.hideCode();
    expect(device.state.code).toBe(code);
    clock.now += MINUTE;
    device.keep.hideCode();
    expect(device.state.code).toBeNull();
  });
  it('is gone when the clock was put back', async () => {
    const { device } = await shown();
    clock.now -= DAY_MS;
    device.keep.hideCode();
    expect(device.state.code).toBeNull();
  });
  it('is gone at once when they say that they have it, and nothing comes for a later one', async () => {
    const { device } = await shown();
    await device.keep.codeSaved();
    expect(device.state).toMatchObject({ code: null, codeMark: null });
    await jest.advanceTimersByTimeAsync(11 * MINUTE);
    expect(device.state).toMatchObject({ code: null, codeMark: null });
  });
});
