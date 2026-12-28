import { webcrypto } from 'node:crypto';
import { fromBase64 } from '@/vault/bytes';
import { idForServer, idKey, recordId, recordKey } from '@/vault/format';
import { webCipher } from '@/vault/webCipher';
import { FakeVault } from '../__testutils__/vaultServer';
import { Ledger, MemoryShelf } from '../ledger';
import type { DayRecord } from '../record';
import { sync, writtenFrom, type VaultKeys } from '../sync';

/**
 * One stolen copy of the database, with nothing opened: can someone tell which
 * days were quiet? People who are excused from prayer for some days a month
 * log less on those days, so a pattern in the saves would say who they are and
 * when. This is the attack of the security review (stage 1, finding 4, model
 * S9), on what the syncing really leaves on a server after a made-up year.
 *
 * The thief here knows more than a real one: which row is which day. They get
 * every row's revision and size, for the whole year.
 */
const cipher = webCipher(webcrypto as unknown as Crypto);
const VAULT = '7d444840-9dc0-11d1-b245-5ffdce74fad2';
const DAYS = 200;
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const dayAt = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 86_400_000).toISOString().slice(0, 10);

interface Life {
  starts: number[];
  away: Set<number>;
}
function lifeOf(r: () => number): Life {
  const starts: number[] = [];
  const away = new Set<number>();
  for (let d = 5 + Math.floor(r() * 20); d < DAYS - 12; d += 26 + Math.floor(r() * 5)) {
    starts.push(d);
    for (let k = 0; k < 4 + Math.floor(r() * 4); k++) away.add(d + k);
  }
  return { starts, away };
}

/** A year of someone: syncing after every single thing they log, and opening the app on quiet days too. */
async function live(seed: number, { wordy = false, reads = false, opens = () => true }: { wordy?: boolean; /** Reads the Quran on every day that isn't excused, and writes a full note about a verse of last month now and then. */ reads?: boolean; opens?: (excused: boolean, chance: number) => boolean } = {}) {
  const r = rng(seed);
  const life = lifeOf(r);
  const account = webcrypto.getRandomValues(new Uint8Array(32));
  const keys: VaultKeys = { cipher: cipher as VaultKeys['cipher'], vaultId: VAULT, keyNumber: 1, records: await cipher.key(recordKey(account)), ids: await cipher.macKey(idKey(account)) };
  const vault = new FakeVault(VAULT);
  const ledger = await Ledger.open(new MemoryShelf());
  /** Days of last month that got a note later. */
  const noted = new Set<number>();
  /** Boxes in each request that goes to the records. */
  const saves: number[] = [];
  const { save } = vault.server;
  vault.server.save = (changes, line) => {
    saves.push(changes.length);
    return save(changes, line);
  };
  let clock = 0;
  for (let n = 0; n < DAYS; n++) {
    const day = dayAt(n);
    const run = () => sync(ledger, keys, vault.server, () => day);
    const excused = life.away.has(n);
    if (!opens(excused, r())) continue;
    await run();
    // Straight into the day, and prayers as anything else: how much is logged matters here, not what
    const log = async (on: string) => {
      clock += 1;
      const entry = { id: `c${seed}x${clock}`, at: clock, changed: clock, type: 'dhikr.subhanallah', count: 33, ...(wordy ? { notes: 'w'.repeat(480) } : null) };
      const record: DayRecord = ledger.days.get(on) ?? {};
      ledger.days.set(on, { ...record, dhikr: [...(record.dhikr ?? []), entry] });
      await ledger.save();
      await run();
    };
    if (!excused) for (let p = 0; p < 5; p++) if (r() < 0.8) await log(day);
    for (let h = 0; h < 3; h++) if (r() < 0.6) await log(day);
    if (reads && !excused) {
      const row = (id: string) => ({ id, at: (clock += 1), changed: clock, surah: 67, verse: 1 + (n % 30) });
      const today: DayRecord = ledger.days.get(day) ?? {};
      ledger.days.set(day, { ...today, place: [row(`c${seed}p${n}`)], marks: r() < 0.3 ? [row(`c${seed}m${n}`)] : today.marks });
      if (n > 35 && r() < 0.15) {
        const back = n - 28 - Math.floor(r() * 7);
        const old = dayAt(back);
        noted.add(back);
        ledger.days.set(old, { ...ledger.days.get(old), verseNotes: [{ ...row(`c${seed}v${n}`), notes: 'w'.repeat(2000) }] });
      }
      await ledger.save();
      await run();
    }
    // Isha is often logged the next morning, and that changes a day that was over
    if (!excused && n > 0 && r() < 0.5) await log(dayAt(n - 1));
    // The first of the excused days is marked, in the one record that holds them all
    if (life.starts.includes(n) || (excused && !life.away.has(n + 1))) {
      ledger.aside.set('~strange/calendar/me', JSON.stringify({ changed: clock, excused: [...life.starts.filter((s) => s <= n)] }));
      ledger.aside.set('~unsettled/calendar/me', '1');
      await run();
    }
  }
  // The calendar is as large for everybody, from the first day
  expect(fromBase64(vault.rows.get(idForServer(await recordId(cipher, keys.ids as CryptoKey, 'calendar/me')))!.box)).toHaveLength(16384);
  return { life, vault, saves, noted, ids: await Promise.all(Array.from({ length: DAYS }, async (_, n) => idForServer(await recordId(cipher, keys.ids as CryptoKey, `day/${dayAt(n)}/1`)))) };
}

/** Days that stand out by a number, three or more in a row below the usual: the review's guess. */
function guesses(values: number[]): number[] {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const found: number[] = [];
  for (let n = 0; n < values.length - 4; n++) {
    const four = values.slice(n, n + 4).reduce((a, b) => a + b, 0) / 4;
    if (four < mean * 0.75 && values[n]! < mean * 0.9 && n - (found.at(-1) ?? -99) > 15) found.push(n);
  }
  return found;
}
const hits = (starts: number[], found: number[]) => starts.filter((s) => found.some((g) => Math.abs(g - s) <= 1)).length;

it.each([false, true])('a stolen copy shows nothing of quiet days (long notes: %s)', async (wordy) => {
  let starts = 0;
  let right = 0;
  let usualRevisions: string | undefined;
  for (let seed = 1; seed <= 3; seed++) {
    const { life, vault, ids } = await live(seed, { wordy });
    // The days that are far enough back to have been written for the last time, and after the first busy week
    const rows = ids.map((id) => vault.rows.get(id));
    const last = DAYS - 10;
    for (let n = 0; n < last; n++) expect(rows[n]).toBeDefined();
    const revisions = rows.slice(0, last).map((row) => row!.revision);
    // One save a day, whatever was logged, and the lines on their own days: the same for everybody
    usualRevisions ??= revisions.join();
    expect(revisions.join()).toBe(usualRevisions);
    const sizes = rows.slice(0, last).map((row) => fromBase64(row!.box).length);
    const real = life.starts.filter((s) => s < last - 8 && s > 7);
    starts += real.length;
    right += hits(real, guesses(sizes));
    // From the first day that needed a larger box on, every box is as large as that
    const usual = wordy ? 16384 : 4096;
    expect(sizes.indexOf(usual)).toBeLessThan(30);
    expect(new Set(sizes.slice(sizes.indexOf(usual)))).toEqual(new Set([usual]));
  }
  expect(starts).toBeGreaterThan(10);
  expect(right).toBe(0);
}, 240_000);

it('reading the Quran on all days but the quiet ones shows nothing of them either, nor do long notes on days of last month', async () => {
  let starts = 0;
  let right = 0;
  const lives: { revisions: number[]; noted: Set<number> }[] = [];
  for (let seed = 1; seed <= 3; seed++) {
    const { life, vault, ids, noted } = await live(seed, { reads: true });
    const last = DAYS - 10;
    const rows = ids.slice(0, last).map((id) => vault.rows.get(id)!);
    const sizes = rows.map((row) => fromBase64(row.box).length);
    lives.push({ revisions: rows.map((row) => row.revision), noted });
    const real = life.starts.filter((s) => s < last - 8 && s > 7);
    starts += real.length;
    right += hits(real, guesses(sizes));
    // Two of the longest notes and a day's logs are a box of the usual size: no day stands out, from the first that was larger on
    const usual = Math.max(...sizes);
    expect(new Set(sizes.slice(sizes.indexOf(usual)))).toEqual(new Set([usual]));
  }
  expect(starts).toBeGreaterThan(10);
  expect(right).toBe(0);
  // The same saves on the same days for all three, whoever read when. Only a day someone went back to shows that, as an old log put right does
  expect(lives.every((l) => l.noted.size > 5)).toBe(true);
  const shared = Array.from({ length: DAYS - 10 }, (_, n) => n).filter((n) => !lives.some((l) => l.noted.has(n)));
  expect(shared.length).toBeGreaterThan(100);
  for (const l of lives) expect(shared.map((n) => l.revisions[n])).toEqual(shared.map((n) => lives[0]!.revisions[n]));
}, 240_000);

it('opening the app less on quiet days leaves no trace of which days those were', async () => {
  for (let seed = 1; seed <= 2; seed++) {
    // The review's people: they open it on 95 of 100 usual days and 30 of 100 excused ones
    const { vault, ids, saves } = await live(seed, { opens: (excused, chance) => chance < (excused ? 0.3 : 0.95) });
    const rows = ids.map((id) => vault.rows.get(id));
    const last = rows.findLastIndex((row) => row !== undefined);
    const from = ids.findIndex((_, n) => dayAt(n) >= writtenFrom(VAULT, dayAt(last + 1)));
    expect(from).toBeGreaterThan(150);
    // Since the last line every day has the same revision, that of the last time
    expect(new Set(rows.slice(from, last + 1).map((row) => row!.revision)).size).toBe(1);
    // Before it they have a line's, a round number that doesn't say how often there was something in between
    const older = rows.slice(rows.findIndex(Boolean), from).map((row) => row!.revision);
    expect(older.filter((x) => x % 1000)).toEqual([]);
    expect(new Set(older).size).toBeLessThanOrEqual(Math.ceil(DAYS / 28));
    // How many older copies a box has tells how long ago the last time was, and the last seventh, and nothing before that
    const copies = ids.map((id) => {
      const o = vault.older.get(id);
      return [!!o?.last, !!o?.seventh, ...(o?.lines.keys() ?? [])].join();
    });
    // In stretches: before the line, before that seventh time, before the last time, and today
    const stretches = (some: string[]) => some.filter((x, n, all) => x !== all[n - 1]).length;
    expect(stretches(copies.slice(from, last + 1))).toBeLessThanOrEqual(4);
    const blocks = stretches(copies.slice(0, from));
    expect(blocks).toBeLessThanOrEqual(Math.ceil(DAYS / 28) + 2);
    // What it costs: from 8 to 36 days each time
    const daily = saves.slice(40);
    expect(Math.max(...daily)).toBeLessThan(75);
    expect(daily.reduce((a, b) => a + b, 0) / daily.length).toBeLessThan(28);
  }
}, 240_000);

it('finds nearly all of them when every change is saved as it is made, so the guess itself works', () => {
  let starts = 0;
  let right = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const r = rng(seed);
    const life = lifeOf(r);
    const saves = Array.from({ length: DAYS }, (_, n) => Array.from({ length: 8 }, (_x, i) => (i < 5 ? !life.away.has(n) && r() < 0.8 : r() < 0.6)).filter(Boolean).length);
    starts += life.starts.length;
    right += hits(life.starts, guesses(saves));
  }
  expect(right / starts).toBeGreaterThan(0.85);
});
