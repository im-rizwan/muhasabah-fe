import { readScan } from '@/vault/codes';
import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { Arrival, type Left } from '@/vault/scan';
import { webCipher } from '@/vault/webCipher';
import { ACCOUNT, Device } from '../__testutils__/device';

/** A new device that was scanned, over the real keepers of keys and records and a made-up server. */
beforeAll(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
afterAll(() => jest.useRealTimers());

async function phone({ saved = false } = {}) {
  const server = new FakeAccount();
  const first = await new Device(server).open();
  await first.add('my one');
  await first.keep.send();
  if (saved) {
    await first.keep.firstCode();
    await first.keep.codeSaved();
  }
  return { server, first };
}
/** The new device shows a code, and `first` scans it and says yes. */
async function scanned(server: FakeAccount, first: Device): Promise<{ arrival: Arrival; left: Left; publicKey: Uint8Array }> {
  const arrival = new Arrival(webCipher(), server.arriving);
  await arrival.begin();
  const read = readScan(arrival.text);
  if (!read.ok) throw new Error(read.why);
  expect(await first.keep.lookAt(read.publicKey)).toEqual(server.newcomer);
  await first.keep.letIn(read.publicKey);
  const step = await arrival.look();
  if (step.is !== 'ready') throw new Error(step.is);
  return { arrival, left: step.left, publicKey: read.publicKey };
}

describe.each([['phone', false], ['browser', true]] as const)('a %s that was scanned', (_name, browser) => {
  it.each([false, true])('has everything, and knows whether anybody has a recovery code (%s)', async (saved) => {
    const { server, first } = await phone({ saved });
    const { left } = await scanned(server, first);
    expect(left).toMatchObject({ email: ACCOUNT.email, unseen: !saved });
    const second = await new Device(server, browser).open();
    expect(second.standing).toBe('locked');
    expect(await second.keep.unlockScanned(left)).toBe(true);
    await second.keep.send();
    expect(second.state).toMatchObject({ standing: 'open', codeMark: saved ? null : 'unseen', missing: 0, hasKey: !browser });
    expect(await second.has()).toEqual(['one']);
    // And it goes both ways, also after the app was closed
    await second.pray('FAJR');
    await second.keep.send();
    await second.again();
    await first.keep.send();
    expect(await first.prayers()).toEqual(['FAJR']);
    // A browser never holds the account key itself
    if (browser) expect(JSON.stringify(second.kept)).not.toContain(Buffer.from(left.accountKey).toString('base64'));
  });

  it('opens nothing with the key of another account, or one that was replaced meanwhile', async () => {
    const { server, first } = await phone();
    const stranger = await phone();
    const theirs = await scanned(stranger.server, stranger.first);
    const second = await new Device(server, browser).open();
    expect(await second.keep.unlockScanned(theirs.left)).toBe(false);
    expect([second.standing, second.held]).toEqual(['locked', null]);
    const { left } = await scanned(server, first);
    server.vault!.keyNumber = 2;
    expect(await second.keep.unlockScanned(left)).toBe(false);
    expect([second.standing, second.held]).toEqual(['locked', null]);
  });

  it('can be tried again when the answer about the vault was lost', async () => {
    const { server, first } = await phone();
    const { left } = await scanned(server, first);
    const second = await new Device(server, browser).open();
    server.cut = { what: 'GET /vault', when: 'before' };
    await expect(second.keep.unlockScanned(left)).rejects.toThrow('NETWORK_ERROR');
    expect(await second.keep.unlockScanned(left)).toBe(true);
    // It has the key by now: asked once more, nothing changes
    expect(await second.keep.unlockScanned(left)).toBe(true);
  });
});

it('a browser that others use too keeps nothing after the tab is closed', async () => {
  const { server, first } = await phone();
  const { left } = await scanned(server, first);
  const second = await new Device(server, true).open();
  const store = (second.keep as unknown as { store: { forNow?: boolean } }).store;
  await second.keep.unlockScanned(left, { forNow: true });
  expect(store.forNow).toBe(true);
});

it('wants the password, and a phone whose key was replaced can’t let anybody in', async () => {
  const { server, first } = await phone();
  server.password = 'Correct-horse-9';
  await expect(scanned(server, first)).rejects.toMatchObject({ code: 'CONFIRM_PASSWORD' });
  await first.keep.confirm('Correct-horse-9');
  await scanned(server, first);
  server.vault!.writeTokenHash = 'another';
  await expect(scanned(server, first)).rejects.toMatchObject({ code: 'WRITE_TOKEN_WRONG' });
});

it('no is no: the code is over, and saying it without a connection doesn’t fail', async () => {
  const { server, first } = await phone();
  const arrival = new Arrival(webCipher(), server.arriving);
  await arrival.begin();
  const read = readScan(arrival.text);
  if (!read.ok) throw new Error();
  await first.keep.lookAt(read.publicKey);
  server.lose = 'before';
  await first.keep.turnAway(read.publicKey);
  expect(await arrival.look()).toEqual({ is: 'scanned' });
  await first.keep.turnAway(read.publicKey);
  expect(await arrival.look()).toEqual({ is: 'over' });
});
