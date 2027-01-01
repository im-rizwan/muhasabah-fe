import type { VaultApi, VaultState } from '@/api/vault';
import { NewerKey, OlderKey, OtherVault, type Ready } from '@/ledger/sync';
import { uuid } from '@/utils/uuid';
import { fromBase64, toBase64, toBase64Url } from './bytes';
import { readRecoveryCode, readTransferCode, recoveryCode, recoveryKey, transferBytes, transferCode, transferId, transferKey } from './codes';
import { CannotOpen, idForServer, lockTransfer, openTransfer, unwrap, wrap, wrapKey, tokenHash, type Cipher } from './format';
import { madeFrom, type Held, type KeyStore, type Next } from './held';
import { lockFor, scanId, type Left } from './scan';

/**
 * How a device gets to an account's key, and what it does with it: makes it
 * for a new account, asks for a code on a new device, and changes it.
 *
 * Losing a history is worse than anything else that can go wrong here, so
 * (ENCRYPTION.md, "Never a second key"):
 * - A key is made only when the server says there's no vault, and it's kept on
 *   the device before the server hears of it.
 * - Signing up shows no recovery code. The first one is thrown away the moment
 *   it is made, and the device remembers that nobody has one (`unseen`).
 * - A code that is shown for the first time already counts (`firstCode`).
 *   After that, a new key or code changes nothing until the person has typed
 *   it back. The vault takes a new key whole or not at all.
 * - A key is this device's only if the vault holds the very lock made here. The
 *   number alone says nothing: another device may have made one too.
 */
export type Doorway =
  /** This device has the key. */
  | { is: 'open'; held: Held }
  /** There is a vault, and this device has no key to it. `removalDue`: when it will be erased, because someone without the key asked. */
  | { is: 'locked'; removalDue?: string | null; why?: NoneYet }
  /** This device had the key, and the vault was erased since. */
  | { is: 'erased'; at: string | null; held: Held }
  /** The server was restored from before this device's key, or says so: it names the number `over`. */
  | { is: 'behind'; held: Held; over: number };

/** `this`: the code opens the vault that this device has open already, and they were asked for that of an earlier one. */
export type Tried = { ok: true; held: Held } | { ok: false; why: 'short' | 'long' | 'character' | 'mistake' | 'wrong' | 'used' | 'this' };

/**
 * Why somebody who started again has no new vault yet, and so no code either:
 * - server: it is from before vaults could stand beside another, or nobody has reached it yet
 * - other: another device of theirs began one, and its code opens it here
 * - full: they started again too often in these days
 */
export type NoneYet = 'server' | 'other' | 'full';

const isVault = (state: object): state is VaultState => 'vaultId' in state;
/** Every vault of the account, its own first. */
const all = (own: VaultState): { vault: VaultState; beside: boolean }[] => [{ vault: own, beside: false }, ...(own.beside ?? []).map((vault) => ({ vault, beside: true }))];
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

  /** The requests about the vault that this device has open. */
  at = (held: Pick<Held, 'vaultId' | 'beside'>): VaultApi => (held.beside ? this.api.at(held.vaultId) : this.api);

  /** Finds out where this device stands. Needs the server, unless the key is here and settled. */
  async come(): Promise<Doorway> {
    const held = await this.store.load();
    if (held && !held.waiting) return { is: 'open', held };
    // It asked for one beside the account's, and never heard back
    if (held?.beside) return this.besideIt();
    const vault = await this.api.read();
    if (!isVault(vault)) {
      return { is: 'open', held: await this.setUp(held) };
    }
    if (held && held.vaultId === vault.vaultId) return { is: 'open', held: await this.settled(held) };
    // Another device was first. What was made here never locked anything that is on the server
    if (held) await this.store.clear();
    return { is: 'locked', removalDue: vault.removalDue };
  }

  /**
   * They started again without their key: a vault of their own from today,
   * beside the one that waits to be erased, with a code that counts at once.
   * `code` is there when this made it just now. Nothing is made while the
   * server can't have one.
   */
  async besideIt({ alone = false } = {}): Promise<Doorway & { code?: string }> {
    const kept = await this.store.load();
    if (kept && !kept.waiting) return { is: 'open', held: kept };
    const own = await this.api.read();
    // The earlier one is gone already
    if (!isVault(own)) {
      if (kept?.beside) await this.store.clear();
      return this.come();
    }
    if (kept) {
      const there = all(own).find(({ vault }) => vault.vaultId === kept.vaultId);
      if (there) return { is: 'open', held: await this.settled(marked(kept, there.beside)) };
    }
    // One that was made when nobody knew of the earlier vault. It never locked anything
    const mine = kept?.beside ? kept : null;
    const none = (why: NoneYet) => ({ is: 'locked' as const, removalDue: own.removalDue, why });
    if (!own.beside) return none('server');
    if (alone && !mine && own.beside.length) return none('other');
    const made = mine ? { held: mine } : await this.made(uuid().toLowerCase(), 1);
    // Nobody has seen its code until it is on the page
    const held: Held = { ...made.held, beside: true, code: 'unseen' };
    if (!mine) await this.store.save({ ...held, waiting: true });
    try {
      await this.api.write({ ...told(held), beside: true });
    } catch (error) {
      if (isCode(error, 'BESIDE_FULL')) {
        await this.store.clear();
        return none('full');
      }
      if (isCode(error, 'VAULT_REMOVED')) {
        // It had gone through, and was erased since: that number is used up for good
        await this.store.clear();
        return this.besideIt({ alone });
      }
      if (!isCode(error, 'VAULT_EXISTS')) throw error;
    }
    return { is: 'open', held: await this.settled(held), ...('code' in made ? { code: made.code } : null) };
  }
  /**
   * When the account's own vault is erased, for a device that has one beside
   * it open. `taken`: that one has taken its place. Undefined when the server
   * can't say.
   */
  async apart(held: Held): Promise<{ removalDue: string | null } | 'taken' | undefined> {
    const own = await this.api.read();
    if (!isVault(own)) return undefined;
    return own.vaultId === held.vaultId ? 'taken' : { removalDue: own.removalDue };
  }
  /** It stands beside no other any more. */
  async inPlace(held: Held): Promise<Held> {
    return this.settled(marked(held, false));
  }
  /** The earlier vault has everything that this one had. */
  async join(held: Held): Promise<Held> {
    const { left, ...now } = held;
    await this.at(held).joined(left!, held.token);
    await this.store.save(now);
    return now;
  }

  /** It stays beside this one after all. */
  async letBe({ left: _was, ...held }: Held): Promise<Held> {
    await this.store.save(held);
    return held;
  }

  private async typedBack(held: Held, typed: string): Promise<Tried | null> {
    const read = readRecoveryCode(typed);
    if (!read.ok) return read;
    const accountKey = await unwrap(this.cipher, 'recovery-wrap', recoveryKey(read.bytes, held.vaultId), held.recoveryWrap, held.vaultId, held.keyNumber).catch(() => null);
    return accountKey && (await madeFrom(this.cipher, accountKey)).token === held.token ? null : { ok: false, why: 'wrong' };
  }

  private async settled({ waiting: _was, ...held }: Held): Promise<Held> {
    await this.store.save(held);
    return held;
  }

  /** Makes the account's first key. The server wants it locked with a code, and that one goes nowhere: `firstCode` makes the first that anyone sees. */
  private async first(): Promise<Held> {
    const { held } = await this.made(uuid().toLowerCase(), 1);
    return { ...held, code: 'unseen' };
  }
  private async setUp(waiting: Held | null): Promise<Held> {
    const made = waiting ?? (await this.first());
    // Before the server knows: if the answer is lost, this device still has it
    if (!waiting) await this.store.save({ ...made, waiting: true });
    try {
      await this.api.write(told(made));
    } catch (error) {
      if (isCode(error, 'VAULT_REMOVED')) {
        // It had gone through, and was erased since: that number is used up for good
        await this.store.clear();
        return this.setUp(null);
      }
      if (!isCode(error, 'VAULT_EXISTS')) throw error;
      const there = await this.api.read();
      if (!isVault(there) || there.vaultId !== made.vaultId) {
        await this.store.clear();
        throw new Taken();
      }
    }
    return this.settled(made);
  }

  private async made(vaultId: string, keyNumber: number, before?: Held): Promise<{ held: Held; code: string }> {
    const accountKey = this.cipher.random(32);
    const code = recoveryCode(this.cipher.random(16));
    const held: Held = {
      vaultId,
      keyNumber,
      ...(await madeFrom(this.cipher, accountKey)),
      recoveryWrap: await this.wrapped(accountKey, code, vaultId, keyNumber),
      codeShown: this.now(),
      ...(before?.account ? { previousWrap: await wrap(this.cipher, 'previous-wrap', wrapKey(accountKey), fromBase64(before.account.key), vaultId, keyNumber) } : null),
      ...(this.store.keepsAccountKey ? { account: { key: toBase64(accountKey) } } : null),
    };
    return { held, code };
  }
  private wrapped(accountKey: Uint8Array, code: string, vaultId: string, keyNumber: number): Promise<string> {
    const typed = readRecoveryCode(code);
    if (!typed.ok) throw new Error('A code that does not read back');
    return wrap(this.cipher, 'recovery-wrap', recoveryKey(typed.bytes, vaultId), accountKey, vaultId, keyNumber);
  }

  // ── The first code that anyone sees ────────────────────────────────────────

  /**
   * For someone who never had a code. It takes the place of the unseen one
   * before it is shown, so what they write down counts from the first moment,
   * whatever they press next. Null when another device of theirs has made one
   * since: that one goes on counting. The password is asked for, as for any code.
   */
  async firstCode(held: Held): Promise<{ held: Held; code: string | null }> {
    if (held.code !== 'unseen') throw new Error('There is a code already');
    const code = await this.another(held, 'code');
    const { what, id, held: made } = this.coming!;
    this.coming = null;
    // Read after the change began: if the vault changes from here on, the server doesn't take it
    const { recoveryWrap } = await this.present(held);
    if (recoveryWrap !== held.recoveryWrap && recoveryWrap !== held.trying) {
      return { held: await this.theirs(held, recoveryWrap), code: null };
    }
    const before: Held = { ...held, recoveryWrap };
    if (what === 'code') {
      const { trying: _was, ...now } = made;
      return { held: await this.recoded({ ...before, trying: made.recoveryWrap }, id, { ...now, code: 'shown' }), code };
    }
    // A browser's new key gets ready first. Nobody has its code either, until `shown`
    // Cut short here, they are asked again as before: the days since they signed up go on counting
    const next: Held = { ...before, next: { id, held: { ...made, code: 'unseen', codeShown: held.codeShown } } };
    await this.store.save(next);
    return { held: next, code };
  }
  /** Nobody had a code, as far as this device knows. The lock that is there when another device of theirs has made one since. */
  async madeElsewhere(held: Held): Promise<string | null> {
    const { recoveryWrap } = await this.present(held);
    return recoveryWrap === held.recoveryWrap || recoveryWrap === held.trying ? null : recoveryWrap;
  }
  /** That one goes on counting. */
  async theirs(held: Held, recoveryWrap: string): Promise<Held> {
    const theirs = { ...plain(held), recoveryWrap };
    await this.store.save(theirs);
    return theirs;
  }
  /** A browser's new key is in place, and its code is about to be shown. */
  async shown(held: Held): Promise<Held> {
    const now: Held = { ...held, code: 'shown', codeShown: this.now() };
    await this.store.save(now);
    return now;
  }
  /** They say that they have it. Only typing it back proves it (`codeKept`). */
  async saved(held: Held): Promise<Held> {
    const now = plain(held);
    await this.store.save(now);
    return now;
  }

  /**
   * The person typed their code back. It is tried on what the server has now,
   * not on what this device remembers, and only then counts as kept.
   */
  async codeKept(held: Held, typed: string): Promise<Tried> {
    const read = readRecoveryCode(typed);
    if (!read.ok) return read;
    const vault = await this.at(held).read();
    if (!isVault(vault) || vault.vaultId !== held.vaultId || vault.keyNumber !== held.keyNumber) return { ok: false, why: 'wrong' };
    const accountKey = await this.opens(vault, read.bytes);
    if (!accountKey || (await madeFrom(this.cipher, accountKey)).token !== held.token) return { ok: false, why: 'wrong' };
    const next = { ...plain(held), codeKept: this.now() };
    await this.store.save(next);
    return { ok: true, held: next };
  }
  private opens(vault: VaultState, code: Uint8Array): Promise<Uint8Array | null> {
    return unwrap(this.cipher, 'recovery-wrap', recoveryKey(code, vault.vaultId), vault.recoveryWrap, vault.vaultId, vault.keyNumber).catch((error: unknown) => {
      if (error instanceof CannotOpen) return null;
      throw error;
    });
  }

  // ── A new device ───────────────────────────────────────────────────────────

  /**
   * `leaves`: this device has a vault beside the account's own open, and sent
   * everything it has. Opening another one with this code, it leaves that one.
   */
  async withRecoveryCode(typed: string, leaves = false): Promise<Tried> {
    const read = readRecoveryCode(typed);
    if (!read.ok) return read;
    const own = await this.api.read();
    const here = await this.store.load();
    // One code for each vault, and nothing says whose this is
    for (const one of isVault(own) ? all(own) : []) {
      const accountKey = await this.opens(one.vault, read.bytes);
      if (!accountKey) continue;
      if (here?.beside && !here.waiting && (await madeFrom(this.cipher, accountKey)).token === here.token) return { ok: false, why: 'this' };
      return { ok: true, held: await this.entered(one, accountKey, { code: recoveryCode(read.bytes), leaves }) };
    }
    return { ok: false, why: 'wrong' };
  }

  async withTransferCode(typed: string, leaves = false): Promise<Tried> {
    const read = readTransferCode(typed);
    if (!read.ok) return read;
    const own = await this.api.read();
    if (!isVault(own)) return { ok: false, why: 'wrong' };
    for (const one of all(own)) {
      const { vault, beside } = one;
      const id = idForServer(transferId(read.bytes, vault.vaultId));
      const api = beside ? this.api.at(vault.vaultId) : this.api;
      const box = await api.collect(id);
      if (!box) continue;
      const left = await openTransfer(this.cipher, transferKey(read.bytes, vault.vaultId), box, vault.vaultId, vault.keyNumber).catch(() => null);
      if (!left) return { ok: false, why: 'wrong' };
      const held = await this.entered(one, left.accountKey, { unseen: left.unseen, leaves });
      // The key is on this device: the box can go. If that doesn't get through, it goes by itself after ten minutes
      await api.collected(id).catch(() => undefined);
      return { ok: true, held };
    }
    return { ok: false, why: 'used' };
  }

  /**
   * The key that a phone left for this device after scanning it (`scan.ts`).
   * Null when it isn't the present key of this account: another account's, or
   * another key took its place in these minutes.
   */
  async withScan({ accountKey, unseen, vaultId, keyNumber }: Left, leaves = false): Promise<Held | null> {
    const own = await this.api.read();
    const one = isVault(own) ? all(own).find(({ vault }) => vault.vaultId === vaultId && vault.keyNumber === keyNumber) : null;
    return one ? this.entered(one, accountKey, { unseen, leaves }) : null;
  }

  /**
   * The account keys before this one, each locked with the one after it. A
   * restored server hands out more than one. A wrap that doesn't open isn't
   * this account's, whoever put it there, and the way ends there.
   */
  private async wayBack({ vaultId, keyNumber, previousWrap, earlierWraps }: VaultState, accountKey: Uint8Array): Promise<{ number: number; key: Uint8Array }[]> {
    const wraps = [...(previousWrap ? [{ keyNumber, previousWrap }] : []), ...(earlierWraps ?? [])];
    const found: { number: number; key: Uint8Array }[] = [];
    let key: Uint8Array | null = accountKey;
    for (let number = keyNumber; key; number--) {
      const with_: Uint8Array = wrapKey(key);
      key = null;
      for (const one of wraps) if (!key && one.keyNumber === number) key = await unwrap(this.cipher, 'previous-wrap', with_, one.previousWrap, vaultId, number).catch(() => null);
      if (key) found.push({ number: number - 1, key });
    }
    return found;
  }
  private async entered({ vault, beside }: { vault: VaultState; beside: boolean }, accountKey: Uint8Array, { code, unseen, leaves }: { code?: string; unseen?: boolean; leaves: boolean }): Promise<Held> {
    const { vaultId, keyNumber, recoveryWrap, previousWrap } = vault;
    // What was here before stays beside it until this key has opened everything
    const { old, before: _before, ...had } = (await this.store.load()) ?? ({} as Partial<Held>);
    // The one beside, too, although it is another vault: it was in use until now
    const mine = had.vaultId === vaultId ? (had as Omit<Held, 'old' | 'before'>) : null;
    const other = !mine && had.beside && !had.waiting ? (had as Omit<Held, 'old' | 'before'>) : null;
    const lower = mine && mine.keyNumber < keyNumber ? mine : null;
    const earlier: Record<number, string> = { ...mine?.earlier, ...(lower ? { [lower.keyNumber]: lower.token } : null) };
    const before: NonNullable<Held['before']> = lower ? { [lower.keyNumber]: { records: lower.records, ids: lower.ids } } : {};
    const keys: Record<number, string> = lower?.account ? { [lower.keyNumber]: lower.account.key } : {};
    for (const { number, key } of await this.wayBack(vault, accountKey)) {
      const { token, ...pair } = await madeFrom(this.cipher, key);
      earlier[number] = token;
      before[number] = pair;
      keys[number] = toBase64(key);
    }
    const held: Held = {
      vaultId,
      keyNumber,
      ...(await madeFrom(this.cipher, accountKey)),
      recoveryWrap,
      ...(previousWrap ? { previousWrap } : null),
      ...(Object.keys(earlier).length ? { earlier } : null),
      ...(Object.keys(before).length ? { before } : null),
      ...(mine ? { old: mine } : other ? { old: other } : old ? { old } : null),
      ...(beside ? { beside: true as const } : null),
      ...(other && leaves ? { left: { vaultId: other.vaultId, writeToken: other.token } } : mine?.left ? { left: mine.left } : null),
      // One who typed it has it
      ...(code ? { codeKept: this.now() } : null),
      // Nobody has one: this device asks too, and says so before signing out
      ...(unseen ? { code: 'unseen' as const } : null),
      ...(this.store.keepsAccountKey ? { account: { key: toBase64(accountKey), ...(Object.keys(keys).length ? { before: keys } : null) } } : null),
    };
    await this.store.save(held);
    return held;
  }

  /** For another device: a code that works once, for ten minutes. Only a phone can make one. */
  async leaveKey(held: Held): Promise<{ code: string; expiresAt: string }> {
    const accountKey = this.accountKeyOf(held);
    const bytes = transferBytes(this.cipher.random(13));
    const box = await lockTransfer(this.cipher, transferKey(bytes, held.vaultId), { accountKey, unseen: held.code === 'unseen' }, held.vaultId, held.keyNumber);
    const { expiresAt } = await this.at(held).leave(idForServer(transferId(bytes, held.vaultId)), box, held.token);
    return { code: transferCode(bytes), expiresAt };
  }
  /** For a device whose QR code was scanned here: the key, locked for that device alone. */
  async letIn(held: Held, theirs: Uint8Array, email: string): Promise<void> {
    const forThem = { accountKey: this.accountKeyOf(held), unseen: held.code === 'unseen', email };
    await this.at(held).letIn(scanId(theirs), await lockFor(this.cipher, theirs, forThem, held.vaultId, held.keyNumber), held.token);
  }
  private accountKeyOf(held: Held): Uint8Array {
    if (!held.account) throw new Error('Only a phone can do this');
    return fromBase64(held.account.key);
  }

  // ── Changing it ────────────────────────────────────────────────────────────

  /** Another code, or another key and its code. The server knows of it, and nobody uses it. In memory alone. */
  private coming: { what: 'code' | 'key'; id: string; held: Held; code: string } | null = null;

  /**
   * "I lost my code" (`code`) and "someone may have my key or my code" (`key`).
   * Gives a code, and changes nothing: that is for `agree`, once the person has
   * typed it back. The password is asked for here, before they write it down.
   * A browser has no account key to lock with another code, but it has every
   * entry, so there it is always another key.
   */
  async another(held: Held, what: 'code' | 'key', signOutOthers = false): Promise<string> {
    const id = this.nextId();
    let coming: NonNullable<Door['coming']>;
    if (what === 'code' && held.account) {
      const code = recoveryCode(this.cipher.random(16));
      coming = { what, id, code, held: { ...held, recoveryWrap: await this.wrapped(fromBase64(held.account.key), code, held.vaultId, held.keyNumber), codeShown: this.now() } };
    } else coming = { what: 'key', id, ...(await this.made(held.vaultId, held.keyNumber + 1, held)) };
    await this.at(held).begin({ id, signOutOthers, ...asked(coming.held) }, held.token);
    this.coming = coming;
    return coming.code;
  }
  private nextId = () => toBase64Url(this.cipher.random(16));

  /** They typed it back. From here on it counts (`code`), or gets ready beside the present one (`key`). Can be tried again after a failure. */
  async agree(held: Held, typed: string): Promise<Tried> {
    const { coming } = this;
    if (!coming) throw new Unused();
    const wrong = await this.typedBack(coming.held, typed);
    if (wrong) return wrong;
    const made = { ...plain(coming.held), codeKept: this.now() };
    let next: Held;
    if (coming.what === 'code') next = await this.recoded(held, coming.id, made);
    else {
      const { before: _before, old: _old, ...alone } = made;
      next = { ...held, next: { id: coming.id, held: alone } };
      await this.store.save(next);
    }
    this.coming = null;
    return { ok: true, held: next };
  }
  private async recoded(held: Held, id: string, made: Held): Promise<Held> {
    const { codeKept: _was, ...unsure } = held;
    // If the answer is lost, nobody can tell which code counts. So until then this device says that they have none
    await this.store.save(unsure);
    try {
      await this.at(held).take({ next: id }, held.token);
    } catch (error) {
      if (!gone(error)) throw error;
      const vault = await this.present(held);
      if (vault.recoveryWrap !== made.recoveryWrap) {
        this.coming = null;
        await this.store.save(held);
        throw new Unused();
      }
    }
    await this.store.save(made);
    return made;
  }
  /** They thought better of it, before it was typed back or after: the present key and code go on counting. */
  async stay(held: Held): Promise<Held> {
    this.coming = null;
    if (!held.next) return held;
    const now: Held = { ...held, next: { ...held.next, unused: true } };
    await this.store.save(now);
    return now;
  }

  /** The server names an older number than this device's (`over`): this device's own key gets ready again, to take the place of what is there. */
  async again(held: Held, over: number): Promise<Held> {
    const token = held.earlier?.[over];
    if (!token) throw new OlderKey();
    const { before: _before, old: _old, next: _next, ...alone } = held;
    const id = this.nextId();
    await this.at(held).begin({ id, signOutOthers: false, ...asked(held) }, token);
    const now: Held = { ...held, next: { id, held: alone } };
    await this.store.save(now);
    return now;
  }
  /** Boxes that are to take the place of the vault's. */
  ready = (held: Held, changes: { id: string; box: string }[], over?: number) => this.at(held).ready(held.next!.id, changes, this.tokenFor(held, over));
  /**
   * Everything is ready: the new key takes the place of the old one, in one
   * step on the server. `Unused` when the server no longer knows of it.
   */
  async takePlace(held: Held, ready: Ready, leaving: number, over?: number): Promise<Held> {
    const { id, held: next } = held.next!;
    try {
      await this.at(held).take({ next: id, ...ready, leaving }, this.tokenFor(held, over));
    } catch (error) {
      if (!gone(error)) throw error;
      const vault = await this.at(held).read();
      if (isVault(vault) && (await this.isOurs(vault, next))) return this.taken(held);
      throw new Unused();
    }
    return this.taken(held);
  }
  private tokenFor(held: Held, over = held.keyNumber): string {
    const token = over === held.keyNumber ? held.token : held.earlier?.[over];
    if (!token) throw new OlderKey();
    return token;
  }
  /**
   * Whether the vault has this very key. The number says nothing, because
   * another device may have made one too, and the code may be a newer one. So
   * the server compares the token. Whatever it says, no key is thrown away for it.
   */
  private async isOurs(vault: VaultState, next: Next['held']): Promise<boolean> {
    if (vault.vaultId !== next.vaultId || vault.keyNumber !== next.keyNumber) return false;
    if (vault.recoveryWrap === next.recoveryWrap) return true;
    try {
      await this.api.waits(next.vaultId, next.token);
      return true;
    } catch (error) {
      if (refuses(error)) return false;
      throw error;
    }
  }
  private async taken({ next, before: _before, old: _old, ...held }: Held): Promise<Held> {
    const made = next!.held;
    const newer = made.keyNumber > held.keyNumber;
    const earlier = { ...held.earlier, ...(newer ? { [held.keyNumber]: held.token } : null) };
    const { left } = held;
    const now: Held = { ...marked(made as Held, !!held.beside), ...(left ? { left } : null), ...(Object.keys(earlier).length ? { earlier } : null), ...(newer ? { old: held } : null) };
    await this.store.save(now);
    return now;
  }
  /** This key has opened the vault, and everything there was is here. Now what was kept beside it can go. */
  async sure(held: Held): Promise<Held> {
    if (!held.old && !held.before && !held.next?.unused) return held;
    const { old: _old, before: _before, next, ...now } = held;
    const settled: Held = { ...now, ...(next && !next.unused ? { next } : null), ...(now.account ? { account: { key: now.account.key } } : null) };
    await this.store.save(settled);
    return settled;
  }
  private async present(held: Held): Promise<VaultState> {
    const vault = await this.at(held).read();
    if (!isVault(vault)) throw new Gone();
    if (vault.vaultId !== held.vaultId) throw new OtherVault();
    if (vault.keyNumber > held.keyNumber) throw new NewerKey();
    if (vault.keyNumber < held.keyNumber) throw new OlderKey();
    return vault;
  }

  /**
   * The server and this device disagree about the vault. Puts it right where
   * that can be done without a person, and says how it stands. `refused`: the
   * server doesn't take this device for one that has the key.
   */
  async caughtUp(held: Held, refused = false): Promise<Doorway> {
    const vault = await this.at(held).read();
    if (held.beside && (!isVault(vault) || vault.vaultId !== held.vaultId)) {
      // A server that went back to the version from before it knows nothing of this one, which is still there. Nothing here changes until the next one is back
      if (isVault(vault) && !vault.beside) throw new Unknown();
      // Erased, joined with the earlier one, or lost when the server was restored. Only the server can tell, by taking it again or not
      try {
        await this.api.write({ ...told(held), beside: true });
      } catch (error) {
        if (isCode(error, 'VAULT_REMOVED')) return { is: 'erased', at: isVault(vault) ? null : vault.erased, held };
        if (!isCode(error, 'VAULT_EXISTS')) throw error;
      }
      return { is: 'open', held };
    }
    if (!isVault(vault)) {
      if (vault.erased) return { is: 'erased', at: vault.erased, held };
      // Lost when the server was restored: the same vault again, with the same key
      try {
        await this.api.write(told(held));
      } catch (error) {
        if (isCode(error, 'VAULT_REMOVED')) return { is: 'erased', at: null, held };
        throw error;
      }
      return { is: 'open', held: await this.settled(held) };
    }
    // Erased and begun again: what is here belongs to the vault that is gone, and must not get into the new one unasked
    if (vault.vaultId !== held.vaultId) return { is: 'erased', at: null, held };
    if (held.next && (await this.isOurs(vault, held.next.held))) return { is: 'open', held: await this.taken(held) };
    // Another device was first with a new key. What is here stays until that one has opened the vault
    if (vault.keyNumber > held.keyNumber || (refused && vault.keyNumber === held.keyNumber)) return { is: 'locked' };
    // Nothing goes out and nothing comes in before this device has put its own in the place of it
    if (vault.keyNumber < held.keyNumber) return { is: 'behind', held, over: vault.keyNumber };
    return { is: 'open', held: held.waiting ? await this.settled(held) : held };
  }

  /** The person signs out, or starts again: this device forgets the key. */
  forget = (): Promise<void> => this.store.clear();
}

/** Another device set the vault up at the same moment. */
export class Taken extends Error {}
class Gone extends Error {
  readonly code = 'VAULT_NOT_FOUND';
}

/** A change that the server doesn't know (any more): another device began one, it took too long, or the vault was changed meanwhile. The code just written down isn't used. */
export class Unused extends Error {
  readonly code = 'NEXT_NOT_FOUND';
}
/** The server is an earlier version than the one that this vault was made on. */
export class Unknown extends Error {
  readonly code = 'BESIDE_UNKNOWN';
}
const gone = (error: unknown) => isCode(error, 'NEXT_NOT_FOUND') || isCode(error, 'VAULT_CHANGED');
/** The two answers that say: not the key of this vault. Being signed out, a limit or no connection say nothing about it. */
export const refuses = (error: unknown) => isCode(error, 'WRITE_TOKEN_WRONG') || isCode(error, 'KEY_REPLACED');
/** Without the marks that say nobody has the code. */
const plain = <T extends Held>({ code: _code, trying: _trying, ...held }: T): Omit<T, 'code' | 'trying'> => held;
/** With the mark that it stands beside another vault, or without it. */
const marked = ({ beside: _was, ...held }: Held, beside: boolean): Held => ({ ...held, ...(beside ? { beside: true as const } : null) });
const hashOf = (token: string) => tokenHash(fromBase64(token));
const asked = ({ keyNumber, recoveryWrap, previousWrap, token }: Held) => ({ keyNumber, recoveryWrap, previousWrap: previousWrap ?? null, writeTokenHash: hashOf(token) });
const told = (held: Held) => ({ vaultId: held.vaultId, ...asked(held) });
