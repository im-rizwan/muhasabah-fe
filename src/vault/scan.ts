import type { ArrivalApi } from '@/api/vault';
import type { AuthResponse } from '@/api/types';
import { fromBase64, joined, toBase64 } from './bytes';
import { scanText } from './codes';
import { CannotOpen, derived, idForServer, lockForScan, openForScan, type Cipher, type ForScan } from './format';

/**
 * Letting a new device in by a scan (qr-sign-in/DESIGN.md). The new device
 * shows a public key, made for this one time, and the phone that has the
 * account key locks it for that public key.
 *
 * - There is no secret in the QR code. A picture of it opens nothing.
 * - The server gets neither public key nor code, only an id worked out from
 *   it. So it can't lock a key of its own for the new device either.
 * - The method is X25519, HKDF and AES-256-GCM. Both public keys go into the
 *   key, so a box can't be passed off as an answer to another QR code.
 */
const PUBLIC = 32;
/** Loaded when somebody adds a device, and not at every start: it works out its tables first, and that takes a phone a moment. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const curve = () => (require('@noble/curves/ed25519') as typeof import('@noble/curves/ed25519')).x25519;

/** Where the server keeps it. */
export const scanId = (publicKey: Uint8Array): string => idForServer(derived(publicKey, 'scan-id', 16));

/** X25519 itself refuses a public key that would make a secret anybody could guess. */
const keyFor = (secret: Uint8Array, other: Uint8Array, shown: Uint8Array, once: Uint8Array): Uint8Array =>
  derived(joined(curve().getSharedSecret(secret, other), shown, once), 'scan-box');

/** On the phone. What comes first is the public key that it made for this one answer. */
export async function lockFor(cipher: Cipher, theirs: Uint8Array, what: ForScan, vaultId: string, keyNumber: number): Promise<string> {
  const secret = cipher.random(32);
  const once = curve().getPublicKey(secret);
  return toBase64(joined(once, await lockForScan(cipher, keyFor(secret, theirs, theirs, once), what, vaultId, keyNumber)));
}

/** What the phone left, once it is open. In memory alone, until the person says that it is their account. */
export interface Left extends ForScan {
  vaultId: string;
  keyNumber: number;
}

export type Step =
  /** The QR code shows, and nobody has scanned it yet. */
  | { is: 'waiting' }
  /** A phone has read it, and its person is deciding. */
  | { is: 'scanned' }
  /** The key is here, and this device asks whether it is their account. */
  | { is: 'ready'; left: Left }
  /** Used, or it took too long. Another one is needed. */
  | { is: 'over' };

/** One QR code, on the device that shows it. Its secrets are here and nowhere else, and go when this goes. */
export class Arrival {
  private readonly secret: Uint8Array;
  private readonly shown: Uint8Array;
  private readonly claim: string;
  private readonly id: string;
  /** What the QR code says. */
  readonly text: string;
  constructor(
    private readonly cipher: Cipher,
    private readonly api: ArrivalApi,
  ) {
    this.secret = cipher.random(32);
    this.shown = curve().getPublicKey(this.secret);
    this.claim = toBase64(cipher.random(32));
    this.id = scanId(this.shown);
    this.text = scanText(this.shown);
  }

  /** Tells the server that this device waits. */
  begin = (): Promise<void> => this.api.begin(this.id, this.claim);

  /** How far it is. A box that this device can't open isn't from a phone that scanned it, so then it is over. */
  async look(): Promise<Step> {
    const now = await this.api.collect(this.id, this.claim);
    if (!now) return { is: 'over' };
    if (now.state !== 'ready') return { is: now.state };
    const { box, vaultId, keyNumber } = now;
    try {
      const bytes = fromBase64(box);
      const once = bytes.slice(0, PUBLIC);
      const left = await openForScan(this.cipher, keyFor(this.secret, once, this.shown, once), bytes.subarray(PUBLIC), vaultId, keyNumber);
      return { is: 'ready', left: { ...left, vaultId, keyNumber } };
    } catch {
      await this.end();
      throw new CannotOpen('broken');
    }
  }
  /** They said that it is their account. Null when the phone was signed out meanwhile. */
  enter = (): Promise<AuthResponse | null> => this.api.enter(this.id, this.claim);
  /** Everything is here, or it isn't wanted. If that doesn't get through, it runs out by itself. */
  end = (): Promise<void> => this.api.over(this.id, this.claim).catch(() => undefined);
}
