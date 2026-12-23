import { create } from 'zustand';
import type { VaultApi, Waits } from '@/api/vault';
import type { Day } from '@/features/shared/dates';
import { Door, Taken, type Doorway, type Tried } from '@/vault/door';
import type { Cipher } from '@/vault/format';
import { syncKeys, type Held, type KeyStore } from '@/vault/held';
import { Ledger, NOBODY, type Change, type Shelf } from './ledger';
import { localServer, type Answered, type Asked, type World } from './server';
import { dayIn } from './server/profile';
import { NewerKey, OlderKey, OtherVault, sync, waiting, type SyncResult } from './sync';

/** What the server knows about a person, all of it. */
export interface Account {
  id: string;
  email: string;
  isEmailVerified: boolean;
  lastLoginAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * How this device stands with the person's records:
 * - closed: nobody is signed in
 * - asking: it has no key yet, and is finding out whether there is one. Needs the server
 * - code: a browser made the account's first key. Nothing is kept before the person has the code
 * - locked: there are records, and this device has no key to them
 * - arriving: it has the key, and is fetching the records for the first time
 * - open: everything is here
 * - erased: the person started again on another device; what is still here has to go
 */
export type Standing = 'closed' | 'asking' | 'code' | 'locked' | 'arriving' | 'open' | 'erased';

export interface KeepState {
  standing: Standing;
  /** `code` only: the recovery code, to be typed back. */
  code: string | null;
  /** The last try to reach the server failed. */
  failed: boolean;
  sending: boolean;
  /** Changes on this device that the server doesn't have yet. */
  waiting: number;
  /** When everything here was last on the server, in ms. */
  sentAt: number | null;
  /** The person showed that they have their recovery code. */
  codeKept: boolean;
  codeShown: number | null;
  /** This device can show the code, make one for another device and change the key: a phone. */
  hasKey: boolean;
  /** Records are being locked again with a new key. */
  changingKey: boolean;
  /** The key change is waiting for the person: that many records would be gone for good, or the password is wanted again. */
  leaving: number;
  wantsPassword: boolean;
  /** What the last exchange found: boxes that can't be opened, records of a newer app, no room left. */
  broken: number;
  newer: number;
  full: boolean;
  /** The server holds something back, twice in a row. */
  gaps: boolean;
  /**
   * They started again without a code. The earlier entries are erased on
   * `due` (null: a device with the key stopped it). Until then this device
   * works by itself, and sends nothing.
   */
  apart: { due: string | null } | null;
}
const NOTHING: KeepState = { standing: 'closed', code: null, failed: false, sending: false, waiting: 0, sentAt: null, codeKept: false, codeShown: null, hasKey: false, changingKey: false, leaving: 0, wantsPassword: false, broken: 0, newer: 0, full: false, gaps: false, apart: null };

export interface KeepParts {
  /** `forNow`: nothing may stay in the browser after the tab is closed. */
  openShelf(userId: string, forNow: boolean): Promise<Shelf & { close(): Promise<void> }>;
  removeShelf(userId: string): Promise<void>;
  /** Null when this build can't lock anything: then everything stays here, and nothing is sent. */
  cipher(): Cipher | null;
  keyStore(cipher: Cipher, userId: string): KeyStore;
  api: VaultApi;
  world: World;
  /** Records came in, or the person's own details may be others now. */
  changed(): void;
  now?: () => number;
}

/** Kept beside the records: this device has had all of them once, so it can open without the server. */
const HERE = '~here';
/** Kept beside them too: they started again on this device, and wait for the earlier vault to be erased. */
const APART = '~apart';
/** A few taps go together, and not every phone sends in the same second after a prayer time. */
const SOON = { least: 1_000, most: 3_000 };
/** After a failure: again by itself after this long, and at once when the connection comes back. */
const AGAIN = [5_000, 15_000, 60_000, 300_000];
const LAST_TRY_MS = 4_000;

/**
 * One person's records on this device while they're signed in: opens them,
 * answers the app's requests from them, and exchanges locked boxes with the
 * server. `here.ts` has the app's one; it has nothing of the app in it, so the
 * tests can play several devices.
 */
export class Keep {
  readonly state = create<KeepState>(() => NOTHING);
  private account: Account | null = null;
  private cipher: Cipher | null = null;
  private store: KeyStore | null = null;
  private door: Door | null = null;
  private held: Held | null = null;
  private ledger: Ledger | null = null;
  private shelf: { close(): Promise<void> } | null = null;
  private inMemory = false;
  private answer: ((asked: Asked) => Promise<Answered>) | null = null;
  /** Goes up at every sign-in and sign-out: work that ends after one of them changes nothing. */
  private visit = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  private gaps = false;
  private readonly now: () => number;

  constructor(private readonly parts: KeepParts) {
    this.now = parts.now ?? Date.now;
  }
  private set = (change: Partial<KeepState>) => this.state.setState(change);

  // ── Signing in and out ─────────────────────────────────────────────────────

  /** Opens what this device has of the account. With its key here, that needs no server. */
  async open(account: Account): Promise<void> {
    if (this.account?.id === account.id) {
      this.account = account;
      return;
    }
    await this.close();
    const visit = ++this.visit;
    this.account = account;
    this.cipher = this.parts.cipher();
    if (!this.cipher) {
      await this.openLedger();
      if (visit === this.visit) this.set({ standing: 'open' });
      return;
    }
    this.store = this.parts.keyStore(this.cipher, account.id);
    this.door = new Door(this.cipher, this.store, this.parts.api, this.now);
    const held = await this.door.kept();
    if (visit !== this.visit) return;
    if (held && !held.waiting) await this.enter(held);
    else {
      const ledger = await this.openLedger();
      if (visit !== this.visit) return;
      if (ledger.aside.has(APART)) {
        this.set({ standing: 'open', apart: { due: null } });
        this.parts.changed();
        void this.come();
        return;
      }
      this.set({ standing: 'asking' });
      await this.come();
    }
  }

  /** Finds out whether there is a key somewhere. Can be tried again after a failure. */
  async come(): Promise<void> {
    const { standing, apart } = this.state.getState();
    if (!this.door || !(standing === 'asking' || standing === 'locked' || apart)) return;
    const { visit, door } = this;
    this.set({ failed: false });
    let way: Doorway;
    try {
      way = await door.come().catch((error: unknown) => {
        // Another device was first by a moment
        if (error instanceof Taken) return { is: 'locked' } as const;
        throw error;
      });
    } catch {
      if (visit === this.visit) this.set({ failed: true });
      return;
    }
    if (visit === this.visit) await this.through(way);
  }

  private async through(way: Doorway): Promise<void> {
    if (way.is === 'open') return this.enter(way.held);
    if (way.is === 'new') {
      this.held = way.held;
      this.set({ standing: 'code', code: way.code });
    } else if (way.is === 'locked' && this.state.getState().apart) this.set({ apart: { due: way.removalDue ?? null } });
    else this.set({ standing: way.is === 'erased' ? 'erased' : 'locked', code: null });
  }

  /** The key is here. `made`: this device made it, so there's nothing to wait for. */
  private async enter(held: Held): Promise<void> {
    const { visit } = this;
    this.held = held;
    if (this.store?.forNow && !this.inMemory) {
      const { ledger, shelf } = this;
      this.ledger = null;
      await ledger?.turn(async () => shelf?.close());
      await this.parts.removeShelf(this.account!.id);
    }
    const ledger = this.ledger ?? (await this.openLedger());
    const marks: Change[] = [];
    // The first device there is has nothing to fetch
    if (held.codeShown && !ledger.aside.has(HERE)) marks.push({ name: HERE, json: '1' });
    if (ledger.aside.has(APART)) marks.push({ name: APART, json: null });
    if (marks.length) await ledger.turn(() => ledger.save(marks));
    if (visit !== this.visit) return;
    this.told();
    this.set({ standing: ledger.aside.has(HERE) ? 'open' : 'arriving', code: null, failed: false, apart: null });
    this.parts.changed();
    void this.send();
  }

  private async openLedger(): Promise<Ledger> {
    const { account, visit } = this;
    const shelf = await this.parts.openShelf(account!.id, !!this.store?.forNow);
    const ledger = await Ledger.open(shelf);
    if (visit !== this.visit) {
      await shelf.close();
      return ledger;
    }
    this.shelf = shelf;
    this.inMemory = !!this.store?.forNow;
    this.ledger = ledger;
    this.answer = localServer({ ledger, userId: account!.id, account: () => ({ ...this.account }), world: this.parts.world, now: this.now });
    return ledger;
  }

  /** Lets go of everything in memory. The device keeps it: being signed out by the server is no reason to lose anything. */
  async close(): Promise<void> {
    this.visit += 1;
    if (this.timer) clearTimeout(this.timer);
    const { shelf, ledger } = this;
    this.timer = this.account = this.cipher = this.store = this.door = this.held = this.ledger = this.shelf = this.answer = null;
    this.failures = 0;
    this.state.setState(NOTHING, true);
    // After whatever is being written
    await ledger?.turn(async () => shelf?.close());
  }

  /** The person signs out: one short last try to send, then this device forgets the key and the records. */
  async leave({ tryFirst }: { tryFirst: boolean }): Promise<void> {
    const { account, store } = this;
    if (!account) return;
    if (tryFirst && this.held && this.state.getState().waiting) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([this.send(), new Promise((resolve) => (timer = setTimeout(resolve, LAST_TRY_MS)))]);
      clearTimeout(timer);
    }
    await this.close();
    await store?.clear();
    await this.parts.removeShelf(account.id);
  }

  // ── Answering the app ──────────────────────────────────────────────────────

  async ask(asked: Asked): Promise<Answered> {
    const { answer, visit } = this;
    if (!answer) throw new Error('Nothing is open on this device');
    const answered = await answer(asked);
    if (visit === this.visit && asked.method !== 'GET' && answered.status < 400) {
      this.told();
      this.soon();
    }
    return answered;
  }

  /** The account, with what the person said about themselves. */
  person() {
    const account = this.account!;
    const p = this.ledger?.profile() ?? NOBODY;
    return { ...account, displayName: p.name, age: p.age, birthDate: p.born && `${p.born}T00:00:00.000Z`, timeAhead: p.timeAhead, city: p.city, country: p.country, isOnboarded: p.onboarded, latitude: p.latitude, longitude: p.longitude, timezone: p.timezone, ...(p.changed ? { updatedAt: new Date(p.changed).toISOString() } : null) };
  }

  // ── Exchanging with the server ─────────────────────────────────────────────

  private told(): void {
    const { held, ledger } = this;
    this.set({
      waiting: ledger ? waiting(ledger).length : 0,
      codeKept: !!held?.codeKept, codeShown: held?.codeShown ?? null, hasKey: !!held?.account, changingKey: !!held?.previous,
    });
  }

  private soon(ms = SOON.least + Math.random() * (SOON.most - SOON.least)): void {
    if (!this.held) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.send(), ms);
  }

  private running: Promise<void> | null = null;
  private more = false;
  /** Sends and fetches. One at a time; asked while one runs, it runs once more after it. Never throws. */
  send(): Promise<void> {
    if (!this.held || !this.ledger) return Promise.resolve();
    if (this.running) {
      this.more = true;
      return this.running;
    }
    const run = async () => {
      do {
        this.more = false;
        await this.exchange();
      } while (this.more);
    };
    return (this.running = run().finally(() => (this.running = null)));
  }

  private async exchange(): Promise<void> {
    const { visit, ledger, door } = this;
    if (!ledger || !door || !this.held) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.set({ sending: true });
    try {
      const result = await this.exchanged(ledger, door);
      if (visit !== this.visit || !result) return;
      this.failures = 0;
      const { gaps } = this;
      this.gaps = result.gaps;
      if (this.state.getState().standing === 'arriving' || !ledger.aside.has(HERE)) {
        await ledger.turn(() => ledger.save([{ name: HERE, json: '1' }]));
        if (visit !== this.visit) return;
        this.set({ standing: 'open' });
      }
      this.told();
      this.set({ failed: false, gaps: result.gaps && gaps, full: result.full, newer: result.newer, broken: result.broken, ...(this.state.getState().waiting ? null : { sentAt: this.now() }) });
      if (result.received) this.parts.changed();
    } catch {
      if (visit !== this.visit) return;
      this.told();
      this.set({ failed: true });
      this.soon(AGAIN[Math.min(this.failures++, AGAIN.length - 1)]);
    } finally {
      if (visit === this.visit) this.set({ sending: false });
    }
  }

  /** Null when this device can't go on without the person. */
  private async exchanged(ledger: Ledger, door: Door, again = false): Promise<SyncResult | null> {
    const { visit } = this;
    const held = this.held!;
    try {
      const result = await sync(ledger, syncKeys(this.cipher!, held), this.parts.api.records(held.token), () => this.today());
      if (held.previous && visit === this.visit) {
        try {
          const { held: next, leaving } = await door.ended(held, result);
          this.held = next;
          this.set({ leaving, wantsPassword: false });
        } catch (error) {
          // Longer ago than five minutes: the person finishes it in Settings
          if (codeOf(error) !== 'CONFIRM_PASSWORD') throw error;
          this.set({ wantsPassword: true });
        }
      }
      return result;
    } catch (error) {
      if (again || !disagrees(error)) throw error;
      const way = await door.caughtUp(held);
      if (visit !== this.visit) return null;
      if (way.is !== 'open') {
        await this.through(way);
        return null;
      }
      this.held = way.held;
      return this.exchanged(ledger, door, true);
    }
  }
  private today = (): Day => dayIn(this.ledger?.profile().timezone ?? null, this.now());

  // ── What the person does with their key ────────────────────────────────────

  /** `code`: they typed it back. */
  begin = (typed: string): Promise<Tried> => this.tried((door) => door.begin(this.held!, typed));
  /** `locked`: with the recovery code, or one that another device just showed. They differ in length, so there is one place to type. */
  unlock = (typed: string, { forNow = false } = {}): Promise<Tried> => {
    // On a computer that others use: until the tab is closed
    if (this.store && !this.store.keepsAccountKey) this.store.forNow = forNow;
    return this.tried((door) => (typed.replace(/[^a-z0-9]/gi, '').length > LONGEST_TRANSFER ? door.withRecoveryCode(typed) : door.withTransferCode(typed)));
  };
  private async tried(work: (door: Door) => Promise<Tried>): Promise<Tried> {
    const { visit } = this;
    const tried = await work(this.door!);
    if (tried.ok && visit === this.visit) await this.enter(tried.held);
    return tried;
  }

  /** The recovery code, right after it was made. This device doesn't keep it. */
  recoveryCode = (): string | null => this.door?.code() ?? null;
  async codeKept(typed: string): Promise<Tried> {
    const tried = await this.door!.codeKept(this.held!, typed);
    if (tried.ok) this.holds(tried.held);
    return tried;
  }
  confirm = (password: string) => this.parts.api.confirm(password);
  leaveKey = () => this.door!.leaveKey(this.held!);
  /** Another recovery code. A phone locks the key with it. A browser can't, so it gives one to type back in `replace`. */
  async newCode(): Promise<void> {
    try {
      if (this.held!.account) this.holds(await this.door!.newCode(this.held!));
      else this.other = (await this.door!.another()).held;
    } catch (error) {
      const kept = await this.door!.kept();
      if (kept) this.holds(kept);
      throw error;
    }
  }
  private other: Held | null = null;
  /** A browser: they typed the new code back. Everything goes up again, into a vault with that code. */
  async replace(typed: string): Promise<Tried> {
    if (this.running) await this.running;
    const tried = await this.door!.replace(this.held!, this.other!, typed);
    if (tried.ok) {
      this.other = null;
      this.holds(tried.held);
      await this.send();
    }
    return tried;
  }
  async newKey(): Promise<void> {
    // Everything that waits goes under the old key first, so that less has to be joined later
    await this.send();
    this.holds(await this.door!.newKey(this.held!));
    void this.send();
  }
  /** Ends a key change where the person has to: the password is wanted, or boxes that nobody can open go for good (`leaving`). */
  async finishKey(): Promise<void> {
    const { leaving, newer, full } = this.state.getState();
    const { held, leaving: left } = await this.door!.ended(this.held!, { damaged: leaving, newer, full } as SyncResult, leaving > 0);
    this.holds(held);
    this.set({ leaving: left, wantsPassword: false });
  }
  private holds(held: Held): void {
    this.held = held;
    this.told();
  }

  /** What someone without the key asked for, and that waits. Works signed out too, with the key this device still has (`guard`). */
  async waits(): Promise<Waits | null> {
    const { held } = this;
    if (!held) return null;
    const waits = await this.parts.api.waits(held.vaultId, held.token);
    return waits.removalDue || waits.emailChangeDue ? waits : null;
  }
  stop = async (): Promise<void> => this.parts.api.stop(this.held!.vaultId, this.held!.token);
  /** The same for a phone that the server signed out, before anyone signs in. */
  async guard(userId: string): Promise<Pick<Keep, 'waits' | 'stop'> | null> {
    const cipher = this.parts.cipher();
    const held = cipher && (await this.parts.keyStore(cipher, userId).load());
    if (!held || held.waiting) return null;
    const other = new Keep(this.parts);
    other.held = held;
    return other;
  }

  /**
   * Start again: everything on the server goes, at once with the key and after
   * a wait without it. Gives the day it will happen, or null when it's done.
   */
  async startAgain(): Promise<string | null> {
    const { ledger } = this;
    const waits = await this.parts.api.remove(this.held?.token);
    if (waits) {
      await ledger!.turn(() => ledger!.save([{ name: APART, json: '1' }]));
      this.set({ standing: 'open', apart: { due: waits.removalDue } });
      this.parts.changed();
      return waits.removalDue;
    }
    await this.over();
    return null;
  }
  /** What was erased goes from this device too, and it begins as a new one. */
  async over(): Promise<void> {
    const { account, store } = this;
    if (!account) return;
    await this.close();
    await store?.clear();
    await this.parts.removeShelf(account.id);
    await this.open(account);
  }
}

const codeOf = (error: unknown) => (error as { code?: string } | null)?.code;
const LONGEST_TRANSFER = 24;
const CODES = new Set(['VAULT_NOT_FOUND', 'WRITE_TOKEN_REFUSED', 'KEY_CHANGED']);
/** The server has another vault, another key or none, so asking again with this one is no use. */
const disagrees = (error: unknown): boolean => error instanceof OtherVault || error instanceof NewerKey || error instanceof OlderKey || CODES.has(codeOf(error) ?? '');
