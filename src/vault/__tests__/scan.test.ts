import { x25519 } from '@noble/curves/ed25519';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman } from 'node:crypto';
import type { ArrivalApi } from '@/api/vault';
import { FakeAccount } from '../__testutils__/fakeVault';
import { fromBase64, fromBase64Url, joined, toBase64, u32, utf8, uuidBytes } from '../bytes';
import { readScan, scanText } from '../codes';
import { Arrival, lockFor, scanId } from '../scan';
import { webCipher } from '../webCipher';

const VAULT = '3b0c6a4e-7a51-4c1e-9f0a-2d5b8c7e6f10';
const cipher = webCipher();
const key = cipher.random(32);
const what = { accountKey: key, unseen: true, email: 'someone@example.org' };
const hex = (text: string) => Uint8Array.from(Buffer.from(text, 'hex'));

/** A server that hands out what the test puts there. */
function having(box?: string, vaultId = VAULT, keyNumber = 1) {
  const server = new FakeAccount();
  const arrival = new Arrival(cipher, server.arriving);
  return { server, arrival, put: async (made: string = box!, v = vaultId, n = keyNumber) => {
    await arrival.begin();
    Object.assign([...server.arrivals.values()][0]!, { scanned: true, box: made, vaultId: v, keyNumber: n });
  } };
}
const publicOf = (arrival: Arrival): Uint8Array => {
  const read = readScan(arrival.text);
  if (!read.ok) throw new Error(read.why);
  return read.publicKey;
};

it('X25519 is that of RFC 7748, section 6.1', () => {
  const a = hex('5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb');
  const b = hex('8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a');
  expect(x25519.getPublicKey(a)).toEqual(hex('de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f'));
  expect(x25519.getSharedSecret(a, b)).toEqual(hex('4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742'));
});

it('what the phone locks, the device that showed the code opens, and the format is the one written down', async () => {
  const { arrival, put } = having();
  const box = await lockFor(cipher, publicOf(arrival), what, VAULT, 7);
  await put(box, VAULT, 7);
  expect(await arrival.look()).toEqual({ is: 'ready', left: { ...what, vaultId: VAULT, keyNumber: 7 } });

  // Again from DESIGN.md alone, with Node's own X25519, HKDF aside, and not the app's code
  const raw = (prefix: string, bytes: Uint8Array) => Buffer.concat([Buffer.from(prefix, 'hex'), bytes]);
  const mine = createPrivateKey({ key: raw('302e020100300506032b656e04220420', cipher.random(32)), format: 'der', type: 'pkcs8' });
  const shown = new Uint8Array(createPublicKey(mine).export({ format: 'der', type: 'spki' }).subarray(-32));
  const bytes = fromBase64(await lockFor(cipher, shown, what, VAULT, 7));
  const [once, format, nonce, locked, tag] = [bytes.slice(0, 32), bytes[32], bytes.slice(33, 45), bytes.slice(45, -16), bytes.slice(-16)];
  const shared = diffieHellman({ privateKey: mine, publicKey: createPublicKey({ key: raw('302a300506032b656e032100', once), format: 'der', type: 'spki' }) });
  const open = createDecipheriv('aes-256-gcm', hkdf(sha256, joined(shared, shown, once), undefined, 'muhasabah/v1/scan-box', 32), nonce);
  open.setAAD(joined(utf8('muhasabah/v1/scan-wrap\0'), uuidBytes(VAULT), u32(7)));
  open.setAuthTag(tag);
  expect(format).toBe(1);
  expect(new Uint8Array(Buffer.concat([open.update(locked), open.final()]))).toEqual(joined(key, Uint8Array.of(1), utf8('someone@example.org')));
  expect(fromBase64Url(scanId(shown))).toEqual(hkdf(sha256, shown, undefined, 'muhasabah/v1/scan-id', 16));
});

it('nothing else opens: another code, another vault, another key number, one changed byte, a key of the server’s own', async () => {
  const refused = async (make: (theirs: Uint8Array) => Promise<[string, string?, number?]>) => {
    const { server, arrival, put } = having();
    const [box, vaultId, keyNumber] = await make(publicOf(arrival));
    await put(box, vaultId, keyNumber);
    await expect(arrival.look()).rejects.toThrow("The box and its key don't belong together");
    expect(server.arrivals.size).toBe(0);
  };
  const other = publicOf(having().arrival);
  await refused(async () => [await lockFor(cipher, other, what, VAULT, 1)]);
  await refused(async (theirs) => [await lockFor(cipher, theirs, what, VAULT, 1), VAULT.replace('3', '4')]);
  await refused(async (theirs) => [await lockFor(cipher, theirs, what, VAULT, 1), VAULT, 2]);
  for (const at of [0, 31, 32, 40, 60, 100]) {
    await refused(async (theirs) => {
      const bytes = fromBase64(await lockFor(cipher, theirs, what, VAULT, 1));
      bytes[at]! ^= 1;
      return [toBase64(bytes)];
    });
  }
  await refused(async () => ['AAAA']);
  // All a server has is the id. It could only try the id's own bytes as a public key
  await refused(async (theirs) => [await lockFor(cipher, joined(fromBase64Url(scanId(theirs)), new Uint8Array(16).fill(1)), what, VAULT, 1)]);
  // Locked for the right one, but with something in it that no phone writes
  await refused(async (theirs) => {
    const secret = cipher.random(32);
    const once = x25519.getPublicKey(secret);
    const by = hkdf(sha256, joined(x25519.getSharedSecret(secret, theirs), theirs, once), undefined, 'muhasabah/v1/scan-box', 32);
    const nonce = cipher.random(12);
    const lock = createCipheriv('aes-256-gcm', by, nonce);
    lock.setAAD(joined(utf8('muhasabah/v1/scan-wrap\0'), uuidBytes(VAULT), u32(1)));
    const locked = Buffer.concat([lock.update(joined(key, Uint8Array.of(2), utf8('x'))), lock.final(), lock.getAuthTag()]);
    return [toBase64(joined(once, Uint8Array.of(1), nonce, locked))];
  });
});

it('a code that would make a secret anybody can guess is refused by the phone', async () => {
  for (const weak of [new Uint8Array(32), Uint8Array.of(1, ...new Uint8Array(31))]) await expect(lockFor(cipher, weak, what, VAULT, 1)).rejects.toThrow();
});

it('two codes are never the same, and neither are two answers to one', async () => {
  const { arrival } = having();
  const theirs = publicOf(arrival);
  expect(new Set([arrival.text, having().arrival.text, having().arrival.text]).size).toBe(3);
  const [a, b] = [await lockFor(cipher, theirs, what, VAULT, 1), await lockFor(cipher, theirs, what, VAULT, 1)];
  expect(fromBase64(a).slice(0, 32)).not.toEqual(fromBase64(b).slice(0, 32));
});

it('the server is told an id and a claim, and never what the code says', async () => {
  const { server, arrival, put } = having();
  const theirs = publicOf(arrival);
  await put(await lockFor(cipher, theirs, what, VAULT, 1));
  await arrival.look();
  await arrival.enter();
  await arrival.end();
  const sent = server.seen.join('\n');
  for (const form of [arrival.text, arrival.text.slice(11), toBase64(theirs), Buffer.from(theirs).toString('hex')]) expect(sent).not.toContain(form);
  // And the claim, which gets the answer, isn't in the code
  const { claim } = JSON.parse(server.seen[0]!)[1] as { claim: string };
  expect(fromBase64(claim)).toHaveLength(32);
  expect(theirs).not.toEqual(fromBase64(claim));
  expect(server.arrivals.size).toBe(0);
});

describe('reading a code', () => {
  const bytes = Uint8Array.from({ length: 32 }, (_, n) => (n * 37 + 5) & 255);
  it('takes ours, in letters that a QR code holds tightly', () => {
    const text = scanText(bytes);
    expect(text).toMatch(/^MUHASABAH1:[0-9A-HJKMNP-TV-Z]{52}$/);
    expect(readScan(text)).toEqual({ ok: true, publicKey: bytes });
  });
  it.each([
    ['a web address', 'https://muhasabah.example/add?key=1'],
    ['a WhatsApp code', '2@abc,def,ghi=='],
    ['nothing', ''],
    ['one letter less', scanText(bytes).slice(0, -1)],
    ['one more', `${scanText(bytes)}0`],
    ['a letter that isn’t used', `${scanText(bytes).slice(0, -1)}U`],
    ['bits past the end', `${scanText(bytes).slice(0, -1)}Z`],
    ['small letters', scanText(bytes).toLowerCase()],
    ['something before it', ` ${scanText(bytes)}`],
  ])('refuses %s', (_name, text) => expect(readScan(text)).toEqual({ ok: false, why: 'other' }));
  it('knows one from a newer app', () => expect(readScan('MUHASABAH2:ANYTHING')).toEqual({ ok: false, why: 'newer' }));
});

it('a server that forgets it, or is asked by somebody else, says that it’s over', async () => {
  const { server, arrival } = having();
  await arrival.begin();
  expect(await arrival.look()).toEqual({ is: 'waiting' });
  const thief: ArrivalApi = server.arriving;
  const [id] = [...server.arrivals.keys()];
  expect(await thief.collect(id!, toBase64(cipher.random(32)))).toBeNull();
  server.arrivals.clear();
  expect(await arrival.look()).toEqual({ is: 'over' });
});
