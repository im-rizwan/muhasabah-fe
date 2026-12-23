import type { VaultApi, VaultState } from '@/api/vault';
import { NewerKey, OlderKey, OtherVault, type SyncResult } from '@/ledger/sync';
import { uuid } from '@/utils/uuid';
import { fromBase64, toBase64 } from './bytes';
import { readRecoveryCode, readTransferCode, recoveryCode, recoveryKey, transferBytes, transferCode, transferId, transferKey } from './codes';
import { CannotOpen, idForServer, unwrap, wrap, wrapKey, tokenHash, type Cipher } from './format';
import { madeFrom, type Held, type KeyStore } from './held';

/**
 * How a device gets to an account's key, and what it does with it: makes it
 * for a new account, asks for a code on a new device, and changes it.
 *
 * Losing a history is worse than anything else that can go wrong here, so
 * (ENCRYPTION.md, "Never a second key"):
 * - A key is made only when the server says there's no vault, and it's kept on
 *   the device before the server hears of it.
 * - Nothing that stands in for a key goes before the new one was tried.
 */
export type Doorway =
  /** This device has the key. */
  | { is: 'open'; held: Held }
  /**
   * A browser made the account's first key, and can't keep its recovery code.
   * So the person has to have the code before anything is locked with the key.
   */
  | { is: 'new'; held: Held; code: string }
  /** There is a vault, and this device has no key to it. `removalDue`: when it will be erased, because someone without the key asked. */
  | { is: 'locked'; removalDue?: string | null }
  /** This device had the key, and the vault was erased since. */
  | { is: 'erased'; at: string | null; held: Held };

export type Tried = { ok: true; held: Held } | { ok: false; why: 'short' | 'long' | 'character' | 'mistake' | 'wrong' | 'used' };

const isVault = (state: object): state is VaultState => 'vaultId' in state;
const isCode = (error: unknown, code: string) => (error as { code?: string } | null)?.code === code;

export class Door {
  constructor(
    private readonly cipher: Cipher,
    private readonly store: KeyStore,
    private readonly api: VaultApi,
    private readonly now: () => number = Date.now,
  ) {}

  /** What this device knows without asking anyone. A key that waits for the server's word is used, too. */
  kept = (): Promise<Held | null> => this.store.load();

  /** Finds out where this device stands. Needs the server, unless the key is here and settled. */
  async come(): Promise<Doorway> {
    const held = await this.store.load();
    if (held && !held.waiting) return { is: 'open', held };
    if (held?.instead) return { is: 'open', held: await this.swapped(held) };
    const vault = await this.api.read();
    if (!isVault(vault)) {
      if (this.store.keepsAccountKey || held?.codeKept) return { is: 'open', held: await this.setUp(held) };
      // Made again if the page was closed before they had the code: nothing was locked with that one
      const made = await this.made(uuid().toLowerCase(), 1);
      return { is: 'new', held: made, code: this.fresh! };
    }
    if (held && held.vaultId === vault.vaultId) return { is: 'open', held: await this.settled(held) };
    // Another device was first. What was made here never locked anything that is on the server
    if (held) await this.store.clear();
    return { is: 'locked', removalDue: vault.removalDue };
  }

  /** A browser's first key: they typed the code back, so the key can be used. */
  async begin(held: Held, typed: string): Promise<Tried> {
    const wrong = await this.typedBack(held, typed);
    if (wrong) return wrong;
    const next = { ...held, codeKept: this.now() };
    await this.store.save({ ...next, waiting: true });
    this.fresh = null;
    return { ok: true, held: await this.setUp(next) };
  }
  private async typedBack(held: Held, typed: string): Promise<Tried | null> {
    const read = readRecoveryCode(typed);
    if (!read.ok) return read;
    const accountKey = await unwrap(this.cipher, 'recovery-wrap', recoveryKey(read.bytes, held.vaultId), held.recoveryWrap, held.vaultId, held.keyNumber).catch(() => null);
    return accountKey && (await madeFrom(this.cipher, accountKey)).token === held.token ? null : { ok: false, why: 'wrong' };
  }

  /**
   * A new code for someone who only has this browser. It has no account key to
   * lock with another code, but it does have every entry. So it makes a new
   * vault, and once the person has typed its code back, that one takes the
   * place of the old one and everything is sent again.
   */
  async another(): Promise<{ held: Held; code: string }> {
    const held = await this.made(uuid().toLowerCase(), 1);
    return { held, code: this.fresh! };
  }
  async replace(old: Held, by: Held, typed: string): Promise<Tried> {
    const wrong = await this.typedBack(by, typed);
    if (wrong) return wrong;
    // With the old one beside it: whatever goes wrong from here on, one of the two is right
    const next: Held = { ...by, codeKept: this.now(), waiting: true, instead: old };
    await this.store.save(next);
    this.fresh = null;
    return { ok: true, held: await this.swapped(next) };
  }
  private async swapped({ instead, ...next }: Held): Promise<Held> {
    const vault = await this.api.read();
    if (isVault(vault) && vault.vaultId === instead!.vaultId) await this.api.remove(instead!.token);
    return this.setUp(next);
  }

  private async settled({ waiting: _was, ...held }: Held): Promise<Held> {
    await this.store.save(held);
    return held;
  }

  /** Makes the account's first key, or goes on with one whose answer never came. */
  private async setUp(waiting: Held | null): Promise<Held> {
    const made = waiting ?? (await this.made(uuid().toLowerCase(), 1));
    // Before the server knows: if the answer is lost, this device still has it
    if (!waiting) await this.store.save({ ...made, waiting: true });
    try {
      await this.api.write({ replaces: null, vaultId: made.vaultId, keyNumber: 1, recoveryWrap: made.recoveryWrap, previousWrap: null, writeTokenHash: hashOf(made.token) });
    } catch (error) {
      if (!isCode(error, 'VAULT_EXISTS')) throw error;
      const there = await this.api.read();
      if (!isVault(there) || there.vaultId !== made.vaultId) {
        await this.store.clear();
        throw new Taken();
      }
    }
    return this.settled(made);
  }

  /** A code made just now. It is in memory alone, until the person has it or the app is closed. */
  private fresh: string | null = null;

  private async made(vaultId: string, keyNumber: number, before?: Held): Promise<Held> {
    const accountKey = this.cipher.random(32);
    const code = recoveryCode(this.cipher.random(16));
    this.fresh = code;
    return {
      vaultId,
      keyNumber,
      ...(await madeFrom(this.cipher, accountKey)),
      recoveryWrap: await this.wrapped(accountKey, code, vaultId, keyNumber),
      codeShown: this.now(),
      ...(before ? { previous: { records: before.records, ids: before.ids } } : null),
      ...(this.store.keepsAccountKey ? { account: { keys: { ...before?.account?.keys, [keyNumber]: toBase64(accountKey) } } } : null),
    };
  }
  private wrapped(accountKey: Uint8Array, code: string, vaultId: string, keyNumber: number): Promise<string> {
    const typed = readRecoveryCode(code);
    if (!typed.ok) throw new Error('A code that does not read back');
    return wrap(this.cipher, 'recovery-wrap', recoveryKey(typed.bytes, vaultId), accountKey, vaultId, keyNumber);
  }

  /** The recovery code, right after it was made. Later nobody but the person has it. */
  code = (): string | null => this.fresh;

  /**
   * The person typed their code back. It is tried on what the server has now,
   * not on what this device remembers, and only then counts as kept.
   */
  async codeKept(held: Held, typed: string): Promise<Tried> {
    const read = readRecoveryCode(typed);
    if (!read.ok) return read;
    const vault = await this.api.read();
    if (!isVault(vault) || vault.vaultId !== held.vaultId || vault.keyNumber !== held.keyNumber) return { ok: false, why: 'wrong' };
    const accountKey = await this.opens(vault, read.bytes);
    if (!accountKey || (await madeFrom(this.cipher, accountKey)).token !== held.token) return { ok: false, why: 'wrong' };
    const next = { ...held, codeKept: this.now() };
    await this.store.save(next);
    this.fresh = null;
    return { ok: true, held: next };
  }
  private opens(vault: VaultState, code: Uint8Array): Promise<Uint8Array | null> {
    return unwrap(this.cipher, 'recovery-wrap', recoveryKey(code, vault.vaultId), vault.recoveryWrap, vault.vaultId, vault.keyNumber).catch((error: unknown) => {
      if (error instanceof CannotOpen) return null;
      throw error;
    });
  }

  // ── A new device ───────────────────────────────────────────────────────────

  async withRecoveryCode(typed: string): Promise<Tried> {
    const read = readRecoveryCode(typed);
    if (!read.ok) return read;
    const vault = await this.api.read();
    const accountKey = isVault(vault) ? await this.opens(vault, read.bytes) : null;
    if (!accountKey) return { ok: false, why: 'wrong' };
    return { ok: true, held: await this.entered(vault as VaultState, accountKey, recoveryCode(read.bytes)) };
  }

  async withTransferCode(typed: string): Promise<Tried> {
    const read = readTransferCode(typed);
    if (!read.ok) return read;
    const vault = await this.api.read();
    if (!isVault(vault)) return { ok: false, why: 'wrong' };
    const id = idForServer(transferId(read.bytes, vault.vaultId));
    const box = await this.api.collect(id);
    if (!box) return { ok: false, why: 'used' };
    const accountKey = await unwrap(this.cipher, 'transfer-wrap', transferKey(read.bytes, vault.vaultId), box, vault.vaultId, vault.keyNumber).catch(() => null);
    if (!accountKey) return { ok: false, why: 'wrong' };
    const held = await this.entered(vault, accountKey, null);
    // The key is on this device: the box can go. If that doesn't get through, it goes by itself after ten minutes
    await this.api.collected(id).catch(() => undefined);
    return { ok: true, held };
  }

  private async entered(vault: VaultState, accountKey: Uint8Array, code: string | null): Promise<Held> {
    const { vaultId, keyNumber, recoveryWrap, previousWrap } = vault;
    const before = previousWrap ? await unwrap(this.cipher, 'previous-wrap', wrapKey(accountKey), previousWrap, vaultId, keyNumber) : null;
    const made = await madeFrom(this.cipher, accountKey);
    const held: Held = {
      vaultId,
      keyNumber,
      ...made,
      recoveryWrap,
      ...(before ? { previous: await pairOf(this.cipher, before) } : null),
      // One who typed it has it
      ...(code ? { codeKept: this.now() } : null),
      ...(this.store.keepsAccountKey ? { account: { keys: { [keyNumber]: toBase64(accountKey), ...(before ? { [keyNumber - 1]: toBase64(before) } : null) } } } : null),
    };
    await this.store.save(held);
    return held;
  }

  /** For another device: a code that works once, for ten minutes. Only a phone can make one. */
  async leaveKey(held: Held): Promise<{ code: string; expiresAt: string }> {
    const accountKey = this.accountKeyOf(held);
    const bytes = transferBytes(this.cipher.random(13));
    const box = await wrap(this.cipher, 'transfer-wrap', transferKey(bytes, held.vaultId), accountKey, held.vaultId, held.keyNumber);
    const { expiresAt } = await this.api.leave(idForServer(transferId(bytes, held.vaultId)), box, held.token);
    return { code: transferCode(bytes), expiresAt };
  }
  private accountKeyOf(held: Held): Uint8Array {
    const key = held.account?.keys[held.keyNumber];
    if (!key) throw new Error('Only a phone can do this');
    return fromBase64(key);
  }

  // ── Changing it ────────────────────────────────────────────────────────────

  /** "I lost my code". Whoever has the old one and an old copy of the server's could still use it: the screen says so. */
  async newCode(held: Held): Promise<Held> {
    const code = recoveryCode(this.cipher.random(16));
    const recoveryWrap = await this.wrapped(this.accountKeyOf(held), code, held.vaultId, held.keyNumber);
    const vault = await this.present(held);
    const { codeKept: _was, ...rest } = held;
    // If the answer is lost, nobody can tell which code counts. So from here on this device says that they have none
    await this.store.save(rest);
    await this.api.write({ replaces: vault.version, vaultId: held.vaultId, keyNumber: held.keyNumber, recoveryWrap, previousWrap: vault.previousWrap, writeTokenHash: hashOf(held.token) }, held.token);
    const next = { ...rest, recoveryWrap, codeShown: this.now() };
    await this.store.save(next);
    this.fresh = code;
    return next;
  }

  /** "Someone may have my key or my code". Everything has to be locked again after this; `ended` when that is done. */
  async newKey(held: Held): Promise<Held> {
    if (held.previous) throw new Error('A key change is still under way');
    const old = this.accountKeyOf(held);
    const next = await this.made(held.vaultId, held.keyNumber + 1, held);
    // Kept first. If the server never hears of it, `caughtUp` tells it, or finds that this device is back at the old one
    await this.store.save({ ...next, waiting: true });
    const vault = await this.present(held);
    await this.sendKey(next, old, vault.version, held.token);
    return this.settled(next);
  }
  private async sendKey(next: Held, before: Uint8Array, version: number, token: string): Promise<void> {
    const previousWrap = await wrap(this.cipher, 'previous-wrap', wrapKey(this.accountKeyOf(next)), before, next.vaultId, next.keyNumber);
    await this.api.write({ replaces: version, vaultId: next.vaultId, keyNumber: next.keyNumber, recoveryWrap: next.recoveryWrap, previousWrap, writeTokenHash: hashOf(next.token) }, token);
  }
  private async present(held: Held): Promise<VaultState> {
    const vault = await this.api.read();
    if (!isVault(vault)) throw new Error('The vault is gone');
    if (vault.vaultId !== held.vaultId) throw new OtherVault();
    if (vault.keyNumber > held.keyNumber) throw new NewerKey();
    if (vault.keyNumber < held.keyNumber) throw new OlderKey();
    return vault;
  }

  /**
   * Every record is there under the new key: what is left under the old one
   * goes. Gives how many would be gone for good, because nobody can open them,
   * and does nothing then until the person has agreed.
   */
  async ended(held: Held, last: SyncResult, evenWithDamaged = false): Promise<{ held: Held; leaving: number }> {
    if (!held.previous || last.full || last.newer) return { held, leaving: 0 };
    if (last.damaged && !evenWithDamaged) return { held, leaving: last.damaged };
    const vault = await this.present(held);
    if (vault.previousWrap) {
      const end = (leaving: number) =>
        this.api.write({ replaces: vault.version, vaultId: held.vaultId, keyNumber: held.keyNumber, recoveryWrap: vault.recoveryWrap, previousWrap: null, writeTokenHash: hashOf(held.token), ...(leaving ? { leaving } : null) }, held.token);
      try {
        await end(last.damaged);
      } catch (error) {
        // The server counts too, and it has more under the old key than under the new one
        if (!isCode(error, 'OLD_KEY_IN_USE')) throw error;
        const { before, there } = (error as { details?: { before: number; there: number } }).details ?? { before: 1, there: 0 };
        const leaving = Math.max(1, last.damaged, before - there);
        if (!evenWithDamaged) return { held, leaving };
        await end(leaving);
      }
    }
    const { previous: _done, ...next } = held;
    await this.store.save(next);
    return { held: next, leaving: 0 };
  }

  /**
   * The server and this device disagree about the vault. Puts it right where
   * that can be done without a person, and says how it stands.
   */
  async caughtUp(held: Held): Promise<Doorway> {
    const vault = await this.api.read();
    if (!isVault(vault)) {
      if (vault.erased) return { is: 'erased', at: vault.erased, held };
      // Lost when the server was restored: the same vault again, with the same key
      if (held.keyNumber > 1 && !held.account) throw new OlderKey();
      await this.api.write({ replaces: null, vaultId: held.vaultId, keyNumber: held.keyNumber, recoveryWrap: held.recoveryWrap, previousWrap: null, writeTokenHash: hashOf(held.token) });
      return { is: 'open', held: await this.settled(held) };
    }
    // Erased and begun again: what is here belongs to the vault that is gone, and must not get into the new one
    if (vault.vaultId !== held.vaultId) return { is: 'erased', at: null, held };
    if (vault.keyNumber > held.keyNumber) return { is: 'locked' };
    if (vault.keyNumber < held.keyNumber) {
      // An old copy. This device goes back to nothing: it tells the server about its key again, and sends nothing before
      const before = held.account?.keys[vault.keyNumber];
      if (!before) throw new OlderKey();
      const old = fromBase64(before);
      await this.sendKey(held, old, vault.version, (await madeFrom(this.cipher, old)).token);
      const next = { ...held, previous: await pairOf(this.cipher, old) };
      return { is: 'open', held: await this.settled(next) };
    }
    return { is: 'open', held: held.waiting ? await this.settled(held) : held };
  }

  /** The person signs out, or starts again: this device forgets the key. */
  forget = (): Promise<void> => this.store.clear();
}

/** Another device set the vault up at the same moment. */
export class Taken extends Error {}

const pairOf = async (cipher: Cipher, accountKey: Uint8Array) => {
  const { records, ids } = await madeFrom(cipher, accountKey);
  return { records, ids };
};
const hashOf = (token: string) => tokenHash(fromBase64(token));
