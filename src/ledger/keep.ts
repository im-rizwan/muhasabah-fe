import { create } from 'zustand';
import type { Asking, VaultApi, Waits } from '@/api/vault';
import type { Day } from '@/features/shared/dates';
import { Door, refuses, Taken, Unused, type Doorway, type NoneYet, type Tried } from '@/vault/door';
import type { Cipher } from '@/vault/format';
import { syncKeys, type Held, type KeyStore } from '@/vault/held';
import { scanId, type Left } from '@/vault/scan';
import { Ledger, NOBODY, present, ROW_KEYS, type Change, type Shelf } from './ledger';
import { localServer, type Answered, type Asked, type World } from './server';
import { dayIn } from './server/profile';
import { PLACE } from './server/quran';
import { forgetReady, hasRead, madeIt, lowered, makeReady, NewerKey, OlderKey, OtherVault, readAgain, readPast, sync, waiting, type SyncResult } from './sync';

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
 * - locked: there are records, and this device has no key to them
 * - arriving: it has the key, and is fetching the records for the first time
 * - open: everything is here
 * - erased: the person started again on another device; what is still here has to go
 */
export type Standing = 'closed' | 'asking' | 'locked' | 'arriving' | 'open' | 'erased';

export interface KeepState {
  standing: Standing;
  /** The first recovery code, from when it is made until they say that they have it, for ten minutes at most (`SHOWN_FOR`). It counts already. */
  code: string | null;
  /** `unseen`: nobody has a code. `shown`: they were shown one, and haven't said that they have it. */
  codeMark: 'unseen' | 'shown' | null;
  /** Nobody has a code, and this device came in with another's: there it can be made without a new key. */
  joined: boolean;
  /** What only this device remembers for them, as it was written down: which notes they closed (`remember`). */
  mine: string | null;
  /** They made something already: an entry, a note, a list, a habit. What signing up asks for doesn't count. */
  toLose: boolean;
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
  /** A new key is getting ready beside the present one. Until it has taken its place, the code from before counts. */
  changingKey: boolean;
  /** It waits for the person: that many records would be left behind. */
  leaving: number;
  /** The code they were last given isn't used: another device made one meanwhile, or it took too long. */
  unused: boolean;
  /** In a browser that made a new key: the server's copies don't know the new code yet. When it was made, in ms. */
  newKeyAt: number | null;
  /** The server names an older key than this device's. `here`: this device can put it right, with the password. */
  behind: 'here' | 'elsewhere' | null;
  wantsPassword: boolean;
  /** What isn't here, of what is on the server: held back, in boxes that nobody can open, or made by a newer app. */
  missing: number;
  damaged: number;
  newer: number;
  /** No room left on the server. */
  full: boolean;
  /** The server was brought back from a copy, and this device has added what was there. */
  restored: boolean;
  /**
   * They started again without a code. The earlier entries are erased on
   * `due` (null: a device with the key stopped it; left out: the server
   * hasn't said yet). `own`: what they log since is saved, in a vault beside
   * that one, and has a code of its own. Without it this device works by
   * itself and sends nothing, and `why` says what it waits for.
   */
  apart: { due?: string | null; own?: true; why?: NoneYet } | null;
}
const NOTHING: KeepState = { standing: 'closed', code: null, codeMark: null, joined: false, mine: null, toLose: false, failed: false, sending: false, waiting: 0, sentAt: null, codeKept: false, codeShown: null, hasKey: false, changingKey: false, leaving: 0, unused: false, newKeyAt: null, behind: null, wantsPassword: false, missing: 0, damaged: 0, newer: 0, full: false, restored: false, apart: null };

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
  /** Their records leave this device, so whatever the app keeps beside them does too. `again`: they go on here, from nothing. */
  forgotten?(how: { again: boolean }): void;
  /** Their records are opened here, whatever was to go when they last left. */
  back?(userId: string): void;
  now?: () => number;
}

/** Kept beside the records: this device has had all of them once, so it can open without the server. */
const HERE = '~here';
/** Kept beside them too: they started again on this device, and wait for the earlier vault to be erased. With the day, as JSON ('1' from versions before 1.3). */
const APART = '~apart';
/** In place of the day once nothing is erased any more. Never `null`: such a row is as good as none at the next start (Ledger.read). */
const STOPPED = '0';
/** This device asked for everything to be erased. If the answer is lost, it knows who did it. */
const ERASING = '~erasing';
/** When this browser made a new key, in ms. */
const NEW_KEY = '~newkey';
/** What only this device remembers for them. */
const MINE = '~mine';
/** A few taps go together, and not every phone sends in the same second after a prayer time. */
const SOON = { least: 1_000, most: 3_000 };
/** After a failure: again by itself after this long, and at once when the connection comes back. */
const AGAIN = [5_000, 15_000, 60_000, 300_000];
const LAST_TRY_MS = 4_000;
/** So long the first code can be read without the password again. As long as a code for another device. */
const SHOWN_FOR = 10 * 60_000;
/** Another device can send something while a new key gets ready. More often than this in a row, it waits for the next time. */
const MOST_TRIES = 6;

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
  private shelf: (Pick<Shelf, 'oneTab'> & { close(): Promise<void> }) | null = null;
  private inMemory = false;
  private answer: ((asked: Asked) => Promise<Answered>) | null = null;
  /** Goes up at every sign-in and sign-out: work that ends after one of them changes nothing. */
  private visit = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  /** How many records the person has agreed to go on without. */
  private without = 0;
  /** Records from before a sign-in "only until I close this tab", still in the browser because they weren't sent. */
  private leftover: string | null = null;
  /** Accounts that are to leave this device, until their key and their records are gone. One that couldn't go is tried again. */
  private readonly leaving = new Map<string, KeyStore | null>();
  /** Who signed out while something of theirs couldn't be sent, and nobody said that it may be lost. Their entries stay, locked. */
  private staying: { id: string; store: KeyStore } | null = null;
  /** Whose entries were closed here without them leaving, as when the server ended the session. "Sign out" can still come after that. */
  private shut: { id: string; store: KeyStore } | null = null;
  /** When the code in `state` was put there, and what takes it away. */
  private codeSince: { at: number; timer: ReturnType<typeof setTimeout> } | null = null;
  private readonly now: () => number;

  constructor(private readonly parts: KeepParts) {
    this.now = parts.now ?? Date.now;
  }
  private set = (change: Partial<KeepState>) => this.state.setState(change);

  // ── Signing in and out ─────────────────────────────────────────────────────

  /** Opens what this device has of the account. With its key here, that needs no server. */
  async open(account: Account, { anew = false } = {}): Promise<void> {
    if (this.account?.id === account.id) {
      this.account = account;
      return;
    }
    await this.close();
    // They're back: what is here now is theirs again
    this.leaving.delete(account.id);
    this.staying = this.shut = null;
    this.parts.back?.(account.id);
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
        this.told();
        this.set({ standing: 'open', apart: dueFrom(ledger.aside.get(APART)) });
        this.parts.changed();
        if (anew) await this.anew();
        else void this.come();
        return;
      }
      // Without the key nothing of before can be opened here, and nothing copied from it may be shown
      this.parts.forgotten?.({ again: true });
      this.set({ standing: 'asking' });
      await this.come();
    }
  }

  /** Finds out whether there is a key somewhere. Can be tried again after a failure. */
  async come(): Promise<void> {
    const { standing, apart } = this.state.getState();
    if (!this.door || !(standing === 'asking' || standing === 'locked' || apart)) return;
    // It has a key, only not the present one. The next exchange says whether that is still so
    if (this.held && standing === 'locked') return this.send();
    if (this.held) return this.lookBeside();
    const way = await this.found((door) => (apart ? door.besideIt({ alone: true }) : door.come()));
    if (way) await this.through(way);
  }
  /** Null after a failure, or when they have gone meanwhile. */
  private async found<T extends object>(ask: (door: Door) => Promise<T>): Promise<T | { is: 'locked' } | null> {
    const { visit, door } = this;
    this.set({ failed: false });
    // One after the other, and one tab at a time: two that set up the same account would each forget the other's key
    const turn = this.finding.then(() => (visit === this.visit ? this.oneTab(() => ask(door!)) : null));
    this.finding = turn.catch(() => undefined);
    try {
      const way = await turn;
      return visit === this.visit ? way : null;
    } catch (error) {
      if (visit !== this.visit) return null;
      // Another device was first by a moment
      if (error instanceof Taken) return { is: 'locked' };
      this.trouble = error;
      this.set({ failed: true });
      return null;
    }
  }
  private finding: Promise<unknown> = Promise.resolve();

  /** This device has a vault beside the account's own open. Is that still waiting to be erased, or gone, so that this one is the account's? */
  private async lookBeside(): Promise<void> {
    const way = await this.found(async (door) => ({ own: await door.apart(this.held!) }));
    const { ledger, held } = this;
    if (way && 'own' in way && ledger && held?.beside) {
      if (way.own === 'taken') {
        this.holds(await this.door!.inPlace(held));
        await ledger.turn(() => ledger.save([{ name: APART, json: null }]));
        this.set({ apart: null });
      } else if (way.own) await this.dueIs(way.own.removalDue);
    }
    return this.send();
  }
  /** So that the day is known without the internet too. A device with no room for it still says it now, and asks again at the next start. */
  private async dueIs(due: string | null, why?: NoneYet): Promise<void> {
    const { ledger, held } = this;
    const json = rowOf(due);
    this.set({ apart: { due, ...(held ? { own: true as const } : why ? { why } : null) } });
    if (ledger && ledger.aside.get(APART) !== json) await ledger.turn(() => ledger.save([{ name: APART, json }])).catch(() => undefined);
  }
  /** Another device of theirs began first, and they don't have its code: one of their own after all. */
  async beginHere(): Promise<void> {
    if (this.state.getState().apart && !this.held) await this.anew();
  }
  /** They started again without their key: a vault of their own from now on, and its code on the page. If that fails, `come` goes on with it. */
  private async anew(): Promise<void> {
    const way = await this.found(async (door) => {
      const made = await door.besideIt();
      // From here on they were shown it: the page is next
      return made.is === 'open' && made.code ? { ...made, held: await door.shown(made.held) } : made;
    });
    if (!way) return;
    await this.through(way);
    if ('code' in way && way.code) this.shows(way.code);
  }

  private async through(way: Doorway): Promise<void> {
    if (way.is === 'open') return this.enter(way.held);
    if (way.is === 'locked' && this.state.getState().apart && !this.held) {
      this.told();
      await this.dueIs(way.removalDue ?? null, way.why);
    }
    else if (way.is === 'erased' && this.ledger?.aside.get(ERASING) === '1') await this.begun();
    else {
      this.told();
      this.set({ standing: way.is === 'erased' ? 'erased' : 'locked', code: null });
    }
  }

  /** The key is here. `made`: this device made it, so there's nothing to wait for. */
  private async enter(held: Held): Promise<void> {
    const { visit } = this;
    this.held = held;
    if (this.store?.forNow && !this.inMemory) {
      const { ledger, shelf, account } = this;
      const unsent = ledger ? waiting(ledger).length : 0;
      const rows = ledger ? await ledger.turn(() => ledger.rows()) : [];
      this.ledger = null;
      await ledger?.turn(async () => shelf?.close());
      // What was logged here before goes along. It leaves the browser once it's sent
      if (unsent) this.leftover = account!.id;
      else await this.parts.removeShelf(account!.id);
      const now = await this.openLedger();
      if (unsent) await now.take(rows);
    }
    const ledger = this.ledger ?? (await this.openLedger());
    await lowered(ledger, held.vaultId, held.keyNumber);
    const marks: Change[] = [];
    // The first device there is has nothing to fetch
    if (held.codeShown && !ledger.aside.has(HERE)) marks.push({ name: HERE, json: '1' });
    if (held.beside ? !ledger.aside.has(APART) : ledger.aside.has(APART)) marks.push({ name: APART, json: held.beside ? '1' : null });
    if (marks.length) await ledger.turn(() => ledger.save(marks));
    if (visit !== this.visit) return;
    this.told();
    this.set({ standing: ledger.aside.has(HERE) ? 'open' : 'arriving', code: null, failed: false, apart: held.beside ? { ...dueFrom(ledger.aside.get(APART)), own: true } : null });
    this.parts.changed();
    void (held.beside ? this.lookBeside() : this.send());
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
    const { shelf, ledger, account, store } = this;
    if (account && store) this.shut = { id: account.id, store };
    this.timer = this.account = this.cipher = this.store = this.door = this.held = this.ledger = this.shelf = this.answer = null;
    this.failures = this.without = 0;
    this.leftover = null;
    this.state.setState(NOTHING, true);
    this.hideCode({ always: true });
    // After whatever is being written
    await ledger?.turn(async () => shelf?.close());
  }

  /**
   * The person signs out: one short last try to send, then this device forgets
   * the key and the records. False when something couldn't be sent, and nobody
   * said that it may be lost (`losing`): then everything stays, as it does for
   * a device that the server signed out. `who` is leaving: their entries may
   * be closed here already.
   *
   * Throws when the device refused to remove something. All the rest is gone
   * then, and asked again it tries what is left.
   */
  async leave({ tryFirst, losing = false, who }: { tryFirst: boolean; losing?: boolean; who?: string }): Promise<boolean> {
    const { account, store, ledger } = this;
    if (!account) {
      // Asked again after the device refused something else: that some couldn't be sent is as true as before
      if (this.staying) {
        if (!losing) return false;
        this.leaving.set(this.staying.id, this.staying.store);
        this.staying = null;
      } else if (this.shut && this.shut.id === who) {
        const { shut } = this;
        // Whether something of theirs wasn't sent is only known from the entries
        if (!losing && (await this.unsentOf(shut.id))) {
          this.staying = shut;
          return false;
        }
        this.leaving.set(shut.id, shut.store);
        this.shut = null;
      }
      this.parts.forgotten?.({ again: false });
      await this.remove();
      return true;
    }
    if (tryFirst && this.held && this.state.getState().waiting) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([this.send(), new Promise((resolve) => (timer = setTimeout(resolve, LAST_TRY_MS)))]);
      clearTimeout(timer);
    }
    // Asked of the shelf: another tab may have logged something that this one hasn't seen
    const unsent = !losing && !!ledger && !!store && (await ledger.turn(async () => waiting(ledger).length)) > 0;
    if (!unsent) this.leaving.set(account.id, store);
    else this.staying = { id: account.id, store: store! };
    // A file that couldn't be closed says so when it is to be removed
    await this.close().catch((error: unknown) => {
      if (unsent) throw error;
    });
    this.shut = null;
    if (unsent) return false;
    this.parts.forgotten?.({ again: false });
    await this.remove();
    return true;
  }

  private async unsentOf(id: string): Promise<boolean> {
    const shelf = await this.parts.openShelf(id, false);
    try {
      return waiting(await Ledger.open(shelf)).length > 0;
    } finally {
      await shelf.close();
    }
  }

  /** Their entries stay here, locked, because some couldn't be sent. */
  stays = (id: string): boolean => this.staying?.id === id;
  /** Their key and entries are to go, and something of that was refused. */
  leaves = (id: string): boolean => this.leaving.has(id);
  /** Their entries are open here. */
  has = (id: string): boolean => this.account?.id === id;

  /** What the device refused to remove of someone who left, at a later start. Whoever is signed in by then loses nothing by it. */
  async finish(id: string): Promise<void> {
    const cipher = this.parts.cipher();
    this.leaving.set(id, cipher && this.parts.keyStore(cipher, id));
    await this.remove();
  }

  /**
   * The records and the key of everyone who is to leave, each whatever becomes
   * of the other. On a phone the records first: that needs no room, and leaves
   * some for the keychain, which refuses without. In a browser both at once,
   * because the records may have to wait for another tab.
   */
  private async remove(): Promise<void> {
    const failed: unknown[] = [];
    for (const [id, store] of [...this.leaving]) {
      const records = this.parts.removeShelf(id);
      const key = (store?.keepsAccountKey ? records.catch(() => undefined) : Promise.resolve()).then(() => store?.clear());
      const refused = (await Promise.allSettled([records, key])).filter((one) => one.status === 'rejected');
      if (!refused.length) this.leaving.delete(id);
      failed.push(...refused.map((one) => one.reason as unknown));
    }
    if (failed.length) throw failed[0];
  }

  // ── Answering the app ──────────────────────────────────────────────────────

  async ask(asked: Asked): Promise<Answered> {
    const { answer, visit } = this;
    if (!answer) throw new Error('Nothing is open on this device');
    const answered = await answer(asked);
    const { ledger } = this;
    // Logged after they asked to erase everything, and before anyone knew whether that went through: not part of it
    if (asked.method !== 'GET' && answered.status < 400 && ledger?.aside.get(ERASING) === '1') await ledger.turn(() => ledger.save([{ name: ERASING, json: '2' }]));
    if (visit === this.visit && asked.method !== 'GET' && answered.status < 400) {
      this.told();
      if (asked.path !== PLACE) this.soon();
    }
    return answered;
  }

  /**
   * Something small beside their records, on this device alone: it is locked as they are, goes when they go, and is
   * never sent, nor a reason to send. `change` gets what is there now, also from another tab. Null when nobody is here.
   */
  async beside(name: `~${string}`, change: (was: string | null) => string | null): Promise<string | null> {
    const { ledger } = this;
    if (!ledger) return null;
    return ledger.turn(async () => {
      const was = ledger.aside.get(name) ?? null;
      const now = change(was);
      if (now !== was) await ledger.save([{ name, json: now }]);
      return now;
    });
  }

  /** The account, with what the person said about themselves. */
  person() {
    const account = this.account!;
    const p = this.ledger?.profile() ?? NOBODY;
    return { ...account, displayName: p.name, age: p.age, birthDate: p.born && `${p.born}T00:00:00.000Z`, sex: p.sex ?? null, timeAhead: p.timeAhead, city: p.city, country: p.country, isOnboarded: p.onboarded, latitude: p.latitude, longitude: p.longitude, timezone: p.timezone, ...(p.changed ? { updatedAt: new Date(p.changed).toISOString() } : null) };
  }

  // ── Exchanging with the server ─────────────────────────────────────────────

  private told(): void {
    const { held, ledger } = this;
    const joined = held?.code === 'unseen' && !held.codeShown;
    this.hideCode();
    this.set({
      waiting: ledger ? waiting(ledger).length : 0,
      codeKept: !!held?.codeKept, codeShown: held?.codeShown ?? (joined ? Date.parse(this.account!.createdAt) : null), codeMark: held?.code ?? null, joined,
      toLose: !!ledger && madeSomething(ledger), hasKey: !!held?.account, changingKey: !!held?.next && !held.next.unused,
      newKeyAt: Number(ledger?.aside.get(NEW_KEY)) || null,
      ...(ledger ? { mine: ledger.aside.get(MINE) ?? null } : null),
      // Gone from memory once they have it, or it doesn't count any more
      ...(held?.code === 'shown' ? null : { code: null }),
    });
  }

  private soon(ms = SOON.least + Math.random() * (SOON.most - SOON.least)): void {
    if (!this.held) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.send(), ms);
  }

  /** Why the last exchange failed. */
  trouble: unknown = null;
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
      const result = await this.oneTab(async () => {
        if (visit !== this.visit) return null;
        await this.latest();
        return this.exchanged(ledger, door);
      });
      if (visit !== this.visit || !result) return;
      this.failures = 0;
      // They asked to erase everything and never heard back. The vault is there, so that didn't arrive, and later it isn't theirs to assume
      if (ledger.aside.has(ERASING)) await ledger.turn(() => ledger.save([{ name: ERASING, json: null }]));
      if (this.state.getState().standing !== 'open' || !ledger.aside.has(HERE)) {
        await ledger.turn(() => ledger.save([{ name: HERE, json: '1' }]));
        if (visit !== this.visit) return;
        this.set({ standing: 'open' });
      }
      this.told();
      this.set({ failed: false, behind: null, missing: result.missing, damaged: result.damaged, newer: result.newer, full: result.full, ...(result.restored ? { restored: true } : null), ...(this.state.getState().waiting ? null : { sentAt: this.now() }) });
      if (this.leftover && !this.state.getState().waiting) {
        await this.parts.removeShelf(this.leftover);
        this.leftover = null;
      }
      if (result.received) this.parts.changed();
      if (this.held?.left && !this.unsure()) await this.join();
    } catch (error) {
      if (visit !== this.visit) return;
      this.trouble = error;
      this.told();
      this.set({ failed: true });
      this.soon(AGAIN[Math.min(this.failures++, AGAIN.length - 1)]);
    } finally {
      if (visit === this.visit) this.set({ sending: false });
    }
  }

  /** Whether this device may lack something that the vault has, or the vault something that is here. */
  private unsure(): boolean {
    const { standing, failed, waiting: unsent, missing, damaged, newer, full, behind, changingKey } = this.state.getState();
    return standing !== 'open' || failed || !!(unsent || missing || damaged || newer) || full || !!behind || changingKey;
  }
  /** Everything from the vault that stood beside is in this one. That one goes, and this one isn't erased any more: opening it was the answer. */
  private async join(): Promise<void> {
    const { visit } = this;
    try {
      const now = await this.oneTab(() => this.door!.join(this.held!));
      if (visit === this.visit) this.holds(now);
    } catch (error) {
      if (visit !== this.visit) return;
      // That one has another key by now, so another device of theirs goes on with it
      if (refuses(error) || codeOf(error) === 'NOT_BESIDE') return this.holds(await this.door!.letBe(this.held!));
      throw error;
    }
  }

  /** Of a browser's tabs one at a time, so that none works with a key or a cursor that another has just replaced. */
  private oneTab<T>(work: () => Promise<T>): Promise<T> {
    const { shelf } = this;
    return shelf?.oneTab ? shelf.oneTab(work) : work();
  }
  /** What another tab did meanwhile: a newer key, or one that gets ready, and the rows. */
  private async latest(): Promise<void> {
    const { held, store, ledger, visit } = this;
    if (!held || !store || store.keepsAccountKey) return;
    const kept = await store.load();
    await ledger?.turn(async () => undefined);
    if (visit !== this.visit || !kept || kept.waiting) return;
    if (kept.vaultId === held.vaultId && kept.keyNumber >= held.keyNumber) this.holds(kept);
    // It opened the earlier vault again, and what was logged in this one is on its way there
    else if (kept.vaultId !== held.vaultId && held.beside) {
      this.holds(kept);
      if (!kept.beside) this.set({ apart: null });
    }
  }

  /** Null when this device can't go on without the person. */
  private async exchanged(ledger: Ledger, door: Door, tries = 0): Promise<SyncResult | null> {
    const { visit } = this;
    const held = this.held!;
    let result: SyncResult;
    try {
      result = await this.synced(ledger, held);
      // Again, so that nothing of its own looks like another device's
      if (result.sent && this.state.getState().changingKey) result = { ...(await this.synced(ledger, held)), sent: result.sent };
    } catch (error) {
      if (tries >= MOST_TRIES || !disagrees(error)) throw error;
      const way = await door.caughtUp(held, refuses(error));
      if (visit !== this.visit) return null;
      if (way.is === 'behind') return this.putBack(ledger, door, way.over, tries);
      if (way.is !== 'open') {
        await this.through(way);
        return null;
      }
      // The answer to the last step was lost, and it had gone through
      if (way.held.keyNumber > held.keyNumber) await this.moved(ledger, way.held);
      else this.holds(way.held);
      return this.exchanged(ledger, door, tries + 1);
    }
    if (visit !== this.visit) return null;
    if (result.opened && hasRead(ledger, held.keyNumber)) this.holds(await door.sure(this.held!));
    const { next } = this.held!;
    if (!next || next.unused) return result;

    const leaving = result.missing + result.damaged + result.newer;
    if (leaving > this.without) {
      this.set({ leaving });
      return result;
    }
    const keys = syncKeys(this.cipher!, next.held as Held);
    try {
      const ready = await makeReady(ledger, keys, next.id, (changes) => door.ready(held, changes), this.today());
      const now = await door.takePlace(held, ready, leaving);
      if (visit !== this.visit) return null;
      await this.moved(ledger, now);
    } catch (error) {
      if (!(await this.stopped(ledger, door, error, tries))) return result;
    }
    return this.exchanged(ledger, door, tries + 1);
  }
  private synced = (ledger: Ledger, held: Held) => sync(ledger, syncKeys(this.cipher!, held), this.at(held).records(held.token), this.today);
  private at = (held: Held): VaultApi => (held.beside ? this.parts.api.at(held.vaultId) : this.parts.api);

  /** The new key is in place. This device made it, so it has everything. */
  private async moved(ledger: Ledger, now: Held): Promise<void> {
    await madeIt(ledger, now.vaultId, now.keyNumber);
    if (!now.account) await ledger.turn(() => ledger.save([{ name: NEW_KEY, json: String(this.now()) }]));
    this.without = 0;
    this.set({ leaving: 0, unused: false });
    this.holds(now);
  }
  /** A new key didn't take its place. Nothing has changed on the server. True: it's worth trying again now. */
  private async stopped(ledger: Ledger, door: Door, error: unknown, tries: number): Promise<boolean> {
    const code = codeOf(error);
    if (error instanceof Unused || code === 'NEXT_NOT_FOUND') {
      this.holds(await door.stay(this.held!));
      await forgetReady(ledger);
      this.set({ unused: true, leaving: 0 });
      return false;
    }
    if (code === 'RECORDS_MISSING') {
      const { present, there } = (error as { details?: { present: number; there: number } }).details ?? { present: 1, there: 0 };
      this.set({ leaving: Math.max(1, present - there) });
      return false;
    }
    if (code === 'VAULT_FULL') {
      this.set({ full: true });
      return false;
    }
    if (code === 'NEXT_CHANGED') await forgetReady(ledger);
    else if (code !== 'RECORDS_CHANGED' && code !== 'CURSOR_AHEAD') throw error;
    return tries < MOST_TRIES;
  }

  /**
   * The server names an older key: an old copy, by accident or on purpose.
   * Nothing is sent or taken in. A device that has everything makes its own key
   * ready again and puts it in place. That needs the password.
   */
  private async putBack(ledger: Ledger, door: Door, over: number, tries: number): Promise<SyncResult | null> {
    const held = this.held!;
    const can = hasRead(ledger, held.keyNumber) && !!held.earlier?.[over];
    this.set({ behind: can ? 'here' : 'elsewhere' });
    if (!can) return null;
    try {
      if (held.next?.held.keyNumber !== held.keyNumber || held.next.unused) this.holds(await door.again(held, over));
      const now = this.held!;
      const seen = await readPast(this.at(held).records(held.token));
      const ready = await makeReady(ledger, syncKeys(this.cipher!, now), now.next!.id, (changes) => door.ready(now, changes, over), this.today());
      this.holds(await door.takePlace(now, { ...ready, ...seen }, this.without, over));
      this.without = 0;
      await forgetReady(ledger);
      await readAgain(ledger);
      this.set({ behind: null, wantsPassword: false, leaving: 0 });
    } catch (error) {
      const unused = error instanceof Unused || codeOf(error) === 'NEXT_NOT_FOUND';
      if (codeOf(error) === 'CONFIRM_PASSWORD' || unused) {
        if (unused) this.holds(await door.stay(this.held!));
        this.set({ wantsPassword: true });
        return null;
      }
      if (!(await this.stopped(ledger, door, error, tries))) return null;
    }
    return this.exchanged(ledger, door, tries + 1);
  }
  private today = (): Day => dayIn(this.ledger?.profile().timezone ?? null, this.now());

  // ── What the person does with their key ────────────────────────────────────

  /** `locked`: with the recovery code, or one that another device just showed. They differ in length, so there is one place to type. */
  unlock = (typed: string, { forNow = false } = {}): Promise<Tried> => {
    // On a computer that others use: until the tab is closed
    if (this.store && !this.store.keepsAccountKey) this.store.forNow = forNow;
    return this.tried(async (door) => {
      const leaves = await this.canLeave();
      return typed.replace(/[^a-z0-9]/gi, '').length > LONGEST_TRANSFER ? door.withRecoveryCode(typed, leaves) : door.withTransferCode(typed, leaves);
    });
  };
  /** Before the earlier vault is opened again: this device has all that the one beside it has, so that one can go later (`join`). */
  private async canLeave(): Promise<boolean> {
    if (!this.held?.beside) return false;
    await this.send();
    return !this.unsure();
  }
  /** `asking` or `locked`, or after starting again here: with what a phone left after scanning this device. False when it isn't for this account as it is now. */
  async unlockScanned(left: Left, { forNow = false } = {}): Promise<boolean> {
    const { visit, door } = this;
    if (!door) return false;
    // It has the key already, from an earlier time
    const { standing, apart } = this.state.getState();
    if ((!apart || this.held?.vaultId === left.vaultId) && (standing === 'open' || standing === 'arriving')) return this.held?.vaultId === left.vaultId;
    if (this.store && !this.store.keepsAccountKey) this.store.forNow = forNow;
    const held = await door.withScan(left, await this.canLeave());
    if (!held || visit !== this.visit) return false;
    await this.enter(held);
    return true;
  }
  private async tried(work: (door: Door) => Promise<Tried>): Promise<Tried> {
    const { visit } = this;
    const tried = await work(this.door!);
    if (tried.ok && visit === this.visit) await this.enter(tried.held);
    return tried;
  }

  /**
   * The first recovery code, for someone who signed up without one. It is put
   * in `state.code` once it counts. False when another device of theirs has
   * made one since. In a browser it comes with a new key, so everything has to
   * be here and the server has to answer.
   */
  async firstCode(without = 0): Promise<boolean> {
    if (this.state.getState().code) return true;
    this.making += 1;
    try {
      return await this.makeFirst(without);
    } finally {
      this.making -= 1;
    }
  }
  /** This device is making its first code: what the server has meanwhile may be its own. */
  private making = 0;
  private async makeFirst(without: number): Promise<boolean> {
    if (this.running) await this.running;
    if (!this.held!.account) await this.allHere(without);
    const { visit } = this;
    const { door } = this;
    const code = await this.oneTab(async () => {
      await this.latest();
      try {
        const { held, code: made } = await door!.firstCode(this.held!);
        if (visit === this.visit) this.holds(held);
        return made;
      } catch (error) {
        // What it noted of a lost answer, for the next try
        const kept = await door!.kept();
        if (kept && visit === this.visit) this.holds(kept);
        throw error;
      }
    });
    if (visit !== this.visit || !code) return false;
    const token = this.held!.next?.held.token;
    if (token) {
      await this.send();
      if (visit !== this.visit) return false;
      if (this.held!.token !== token) {
        // It didn't get into place. Nobody saw the code, so nothing is lost by letting go of it
        const trouble = this.state.getState().failed ? this.trouble : null;
        await this.stay().catch(() => undefined);
        this.set({ unused: false });
        throw trouble ?? new Error('The new key did not get into place');
      }
      await this.oneTab(async () => this.holds(await this.door!.shown(this.held!)));
    }
    this.shows(code);
    return true;
  }
  /** For ten minutes at most, or until they say that they have it. */
  private shows(code: string): void {
    this.hideCode({ always: true });
    const timer = setTimeout(() => this.hideCode({ always: true }), SHOWN_FOR);
    // Nothing waits for it when the tests are done
    (timer as { unref?: () => void }).unref?.();
    this.codeSince = { at: this.now(), timer };
    this.set({ code });
  }
  /**
   * Forgets the code that is shown once its time is over. The clock is asked
   * each time the app comes to the front and at every exchange, because a
   * phone's timers stand still while the app is in the background.
   */
  hideCode({ always = false } = {}): void {
    const { codeSince } = this;
    if (!codeSince) return;
    const past = this.now() - codeSince.at;
    // A clock that was put back proves nothing
    if (!always && past >= 0 && past < SHOWN_FOR) return;
    clearTimeout(codeSince.timer);
    this.codeSince = null;
    this.set({ code: null });
  }
  /** Before saying that nobody has a code: another device may have made one. Without the internet it stays as it was. */
  async askUnseen(): Promise<void> {
    if (this.held?.code !== 'unseen' || this.making) return;
    const { visit } = this;
    await this.oneTab(async () => {
      await this.latest();
      const { held, door } = this;
      if (visit !== this.visit || held?.code !== 'unseen' || !door || this.making) return;
      const wrap = await door.madeElsewhere(held);
      if (!wrap || this.held !== held || this.making) return;
      const theirs = await door.theirs(held, wrap);
      if (visit === this.visit) this.holds(theirs);
    }).catch(() => undefined);
  }
  /** "I have it." The code goes from memory. */
  async codeSaved(): Promise<void> {
    await this.oneTab(async () => {
      await this.latest();
      this.holds(await this.door!.saved(this.held!));
    });
  }
  /**
   * Something about the app itself that only this device remembers, like a note
   * they closed: locked beside their records, never sent, and gone with them.
   * In a browser there is no other place that outlives the page.
   */
  remember(name: string, value: unknown): void {
    const { ledger } = this;
    const mine = JSON.stringify({ ...JSON.parse(this.state.getState().mine ?? '{}'), [name]: value });
    this.set({ mine });
    if (!ledger) return;
    // At once here too: whatever is told of the records before this is saved must not bring the old one back
    ledger.aside.set(MINE, mine);
    void ledger.turn(() => ledger.save([{ name: MINE, json: mine }])).catch(() => undefined);
  }
  async codeKept(typed: string): Promise<Tried> {
    return this.oneTab(async () => {
      await this.latest();
      const tried = await this.door!.codeKept(this.held!, typed);
      if (tried.ok) this.holds(tried.held);
      return tried;
    });
  }
  confirm = (password: string) => this.parts.api.confirm(password);
  leaveKey = () => this.door!.leaveKey(this.held!);
  /** A new device's QR code was scanned on this phone: who is asking to come in. */
  lookAt = (publicKey: Uint8Array): Promise<Asking> => this.parts.api.look(scanId(publicKey));
  /** No. If that doesn't get through, it runs out by itself. */
  turnAway = (publicKey: Uint8Array): Promise<void> => this.parts.api.turnAway(scanId(publicKey)).catch(() => undefined);
  /** Yes: that device gets the key, and is signed in to this account. */
  letIn = (publicKey: Uint8Array): Promise<void> => this.door!.letIn(this.held!, publicKey, this.account!.email);
  /**
   * "I lost my code" (`code`) and "someone may have it, or one of my devices"
   * (`key`). Gives a code to write down, and changes nothing before `agree`.
   * Everything has to be here for a new key: `without` is how many records the
   * person agreed to leave behind, and `Lacking` says that there are more.
   */
  async another(what: 'code' | 'key', { signOutOthers = false, without = 0 } = {}): Promise<string> {
    if (what === 'key' || !this.held!.account) await this.allHere(without);
    const code = await this.door!.another(this.held!, what, signOutOthers);
    this.set({ unused: false });
    return code;
  }
  /** Before a new key: everything the server has is on this device, but for what they agreed to leave. */
  private async allHere(without: number): Promise<void> {
    await this.send();
    const { failed, missing, damaged, newer, standing } = this.state.getState();
    if (failed || standing !== 'open') throw this.trouble ?? new Error('The server could not be reached');
    const leaving = missing + damaged + newer;
    if (leaving > without) throw new Lacking(leaving);
    this.without = leaving;
  }
  /** They typed it back. A new key then gets ready and takes the place of the old one, now or when there's a connection. */
  async agree(typed: string): Promise<Tried> {
    if (this.running) await this.running;
    try {
      const tried = await this.oneTab(async () => {
        await this.latest();
        const answer = await this.door!.agree(this.held!, typed);
        if (answer.ok) this.holds(answer.held);
        return answer;
      });
      const made = tried.ok ? tried.held.next?.held.token : undefined;
      if (made) {
        await this.send();
        // Another tab made one at the same moment, and that is the one that counts
        if (this.held && this.held.token !== made && this.held.next?.held.token !== made) this.set({ unused: true });
      }
      return tried;
    } catch (error) {
      const kept = await this.door!.kept();
      if (kept) this.holds(kept);
      if (error instanceof Unused) this.set({ unused: true });
      throw error;
    }
  }
  /** The person says how a change that waits for them goes on: without the records that aren't here, or with their password. */
  async goOn(): Promise<void> {
    this.without = Math.max(this.without, this.state.getState().leaving);
    this.set({ leaving: 0, wantsPassword: false });
    await this.send();
    if (this.state.getState().wantsPassword) throw Object.assign(new Error('The password first'), { code: 'CONFIRM_PASSWORD' });
  }
  /** They thought better of it. The key and the code from before go on counting. */
  async stay(): Promise<void> {
    const { ledger, door } = this;
    if (this.running) await this.running;
    if (!door || !ledger || !this.held) return;
    await this.oneTab(async () => {
      await this.latest();
      this.holds(await door.stay(this.held!));
      await forgetReady(ledger);
    });
    this.without = 0;
    this.set({ leaving: 0 });
  }
  private holds(held: Held): void {
    this.held = held;
    this.told();
  }

  /**
   * What shows the server that this device has the key. Undefined without it:
   * then deleting the account, or another email, waits. The key of a vault
   * beside the account's own shows nothing, because whoever knows the password
   * can make one.
   */
  async proof(): Promise<string | undefined> {
    await this.latest();
    return this.held?.beside ? undefined : this.held?.token;
  }
  /** What someone without the key asked for, and that waits. Works signed out too, with the key this device still has (`guard`). */
  async waits(): Promise<Waits | null> {
    // They opened it again a moment ago, and that ends it
    if (this.held?.left) await this.send();
    const { held } = this;
    if (!held) return null;
    const waits = await this.parts.api.waits(held.vaultId, held.token);
    return waits.removalDue || waits.emailChangeDue ? waits : null;
  }
  stop = async (): Promise<void> => this.at(this.held!).stop(this.held!.vaultId, this.held!.token);
  /** The same for a phone that the server signed out, before anyone signs in. */
  async guard(userId: string): Promise<Pick<Keep, 'waits' | 'stop'> | null> {
    const cipher = this.parts.cipher();
    const held = cipher && (await this.parts.keyStore(cipher, userId).load());
    // Without a session the server doesn't listen to the key of one beside
    if (!held || held.waiting || held.beside) return null;
    const other = new Keep(this.parts);
    other.held = held;
    return other;
  }

  /**
   * Start again: everything on the server goes, at once with the key and after
   * a wait without it. Gives the day it will happen, or null when it's done, or
   * when a device with the key has stopped it a short while ago.
   *
   * Without the key they get a new vault and a new code right away, beside the
   * one that waits (`state.code`).
   */
  async startAgain(): Promise<string | null> {
    const { ledger } = this;
    // Locked although it has a key: another one has taken its place, and this one shows the server nothing any more
    const held = this.state.getState().standing === 'locked' ? null : this.held;
    if (held) await ledger!.turn(() => ledger!.save([{ name: ERASING, json: '1' }]));
    let due: string | null = null;
    try {
      const waits = await (held ? this.at(held) : this.parts.api).remove(held?.token);
      if (!waits) {
        await this.begun();
        return null;
      }
      due = waits.removalDue;
    } catch (error) {
      // It said no. Without an answer nobody can tell, and the next exchange finds out
      if (held && isAnswer(error)) await ledger!.turn(() => ledger!.save([{ name: ERASING, json: null }]));
      // Erased since this device looked: nothing has to wait any more
      if (held || !['REMOVAL_HELD', 'VAULT_NOT_FOUND'].includes(codeOf(error) ?? '')) throw error;
    }
    if (this.held) {
      await this.clear(rowOf(due));
      return due;
    }
    await ledger!.turn(() => ledger!.save([{ name: APART, json: rowOf(due) }]));
    this.set({ standing: 'open', failed: false, apart: { due } });
    this.parts.changed();
    await this.anew();
    return due;
  }
  /**
   * Someone erased the vault on another device, and this one still has a
   * history. The person wants to keep it: it goes into the vault there is now,
   * once this device has the key to that, or into a new one.
   */
  async carryOn(): Promise<void> {
    const { store, state } = this;
    if (!store || state.getState().standing !== 'erased') return;
    const { ledger } = this;
    const marks = [ERASING, APART].filter((name) => ledger?.aside.has(name)).map((name) => ({ name, json: null }) as Change);
    if (marks.length) await ledger!.turn(() => ledger!.save(marks));
    await store.clear();
    this.held = null;
    this.set({ standing: 'asking', apart: null });
    await this.come();
  }
  /** What was erased goes from this device too, and it begins as a new one. */
  over = (): Promise<void> => this.clear(null);
  /** This device had it erased. If that vault stood beside another, that one still waits, and they get a new one beside it. */
  private begun = (): Promise<void> => this.clear(this.held?.beside ? (this.ledger?.aside.get(APART) ?? '1') : null);
  /** `apart`: as they are after starting again without their key. */
  private async clear(apart: string | null): Promise<void> {
    const { account, store } = this;
    if (!account) return;
    this.leaving.set(account.id, store);
    await this.close();
    await this.remove();
    if (apart) {
      this.parts.forgotten?.({ again: true });
      const shelf = await this.parts.openShelf(account.id, false);
      try {
        const ledger = await Ledger.open(shelf);
        await ledger.turn(() => ledger.save([{ name: APART, json: apart }]));
      } finally {
        await shelf.close();
      }
    }
    await this.open(account, { anew: !!apart });
  }
}

/** A new key can't take these many records along, because they aren't here. */
export class Lacking extends Error {
  constructor(readonly count: number) {
    super(`${count} records are not here`);
  }
}
/** Anything that would be gone with the key. Not what signing up asks for: who they are, and how their prayer times are worked out. */
const madeSomething = ({ days, owns, habits, goals, intentions, skills, lists, calendar }: Ledger): boolean =>
  [owns, habits, goals, intentions, skills].some((made) => made.values().length) ||
  lists.values().some((list) => present(list.items ?? []).length) ||
  calendar.values().some((c) => present(c.excused ?? []).length) ||
  days.values().some((day) => ROW_KEYS.some((key) => day[key]?.length) || Object.keys(day.ticks ?? {}).length);
/** Kept as JSON, and never `null`. */
const rowOf = (due: string | null): string => (due === null ? STOPPED : JSON.stringify(due));
/** The day as this device last heard it. */
function dueFrom(json: string | undefined): { due?: string | null } {
  const due: unknown = json === STOPPED ? null : json?.startsWith('"') ? JSON.parse(json) : undefined;
  return due === null || typeof due === 'string' ? { due } : {};
}
/** The server answered, whatever it said. */
const isAnswer = (error: unknown) => !['NETWORK_ERROR', 'TIMEOUT', 'CANCELLED', 'UNKNOWN', undefined].includes(codeOf(error)) && ((error as { status?: number }).status ?? 400) < 500;
const codeOf = (error: unknown) => (error as { code?: string } | null)?.code;
const LONGEST_TRANSFER = 24;
const CODES = new Set(['VAULT_NOT_FOUND', 'WRITE_TOKEN_WRONG', 'KEY_REPLACED', 'KEY_CHANGED']);
/** The server has another vault, another key or none, so asking again with this one is no use. */
const disagrees = (error: unknown): boolean => error instanceof OtherVault || error instanceof NewerKey || error instanceof OlderKey || CODES.has(codeOf(error) ?? '');
