import { creditDay } from '@/features/routine/credit';
import type { QuranKept, QuranLog } from '@/api/worship';
import { quranKept, quranLog, quranPlace } from '@/api/schemas';
import { all, D, join, sync, T, text } from '../__testutils__/two';
import { Person } from '../__testutils__/person';

/** Places, bookmarks and notes in the Quran, and readings that know their verses: on one device and on two. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

const kept = async (p: Person) => quranKept.parse(await p.send('GET', '/quran/kept')) as QuranKept;
const place = async (p: Person, surah: number, verse: number, date: string, id?: string) => quranPlace.parse(await p.send('PUT', '/quran/place', { surah, verse, date: D(date), ...(id ? { id } : null) }));
const mark = (p: Person, verse: string, date: string, on = true) => p.send('PUT', `/quran/marks/${encodeURIComponent(verse)}`, { on, date: D(date) });
const write = (p: Person, verse: string, text_: string, date: string) => p.send('PUT', `/quran/notes/${encodeURIComponent(verse)}`, { text: text_, date: D(date) });
const refs = (rows: { surah: number; verse: number }[]) => rows.map((r) => `${r.surah}:${r.verse}`);
const read = (p: Person, body: object, date = '08') => p.send('POST', '/tracking/quran', { surahNumber: 67, quranActivityTypeId: 'RECITATION', versesCount: 15, date: D(date), ...body }) as Promise<QuranLog>;
const pair = async () => {
  const a = await Person.make(T('08'));
  const b = await Person.make(T('08'), 'b');
  join(b, all(a));
  return { a, b };
};

describe('where someone was reading', () => {
  it('goes along with them, verse by verse and day by day, and another reading begins a place of its own', async () => {
    const p = await Person.make(T('08'));
    const first = await place(p, 18, 1, '08');
    p.at = T('08', '10');
    await place(p, 18, 10, '08', first.id);
    p.at = T('09');
    const second = await place(p, 67, 1, '09');
    expect(second.id).not.toBe(first.id);
    p.at = T('10');
    await place(p, 18, 21, '10', first.id);
    const { places } = await kept(p);
    expect(places.map((x) => `${x.surah}:${x.verse} ${x.date.slice(8)}`)).toEqual(['18:21 10', '67:1 09']);
    // It left the day it was on, and that day has nothing any more
    expect(p.ledger.days.get(D('08'))?.place).toBeUndefined();
  });

  it('saves nothing when nothing changed, and never goes back to an earlier day', async () => {
    const p = await Person.make(T('09'));
    const { id } = await place(p, 2, 255, '09');
    const was = text(p);
    p.at = T('09', '11');
    await place(p, 2, 255, '09', id);
    expect(text(p)).toBe(was);
    // West over the date line
    expect(await place(p, 2, 256, '08', id)).toMatchObject({ verse: 256, date: D('09') });
  });

  it('keeps five new ones a day at most: the one left longest ago gives its place up', async () => {
    const p = await Person.make(T('08'));
    for (let n = 1; n <= 7; n++) {
      p.at = T('08', String(9 + n).padStart(2, '0'));
      await place(p, n, 1, '08');
    }
    expect(refs((await kept(p)).places)).toEqual(['7:1', '6:1', '5:1', '4:1', '3:1']);
  });

  it('refuses a verse there isn’t', async () => {
    const p = await Person.make(T('08'));
    await expect(place(p, 67, 31, '08')).rejects.toThrow();
    await expect(place(p, 115, 1, '08')).rejects.toThrow();
    await expect(mark(p, '67:31', '08')).rejects.toThrow();
  });

  it('read on on two devices: the later one is where they stopped, on both, and once', async () => {
    const { a, b } = await pair();
    const { id } = await place(a, 18, 1, '08');
    sync(a, b);
    a.at = T('09');
    await place(a, 18, 20, '09', id);
    b.at = T('10');
    await place(b, 18, 40, '10', id);
    sync(a, b);
    expect(refs((await kept(a)).places)).toEqual(['18:40']);
    expect(text(a)).toBe(text(b));
  });
});

describe('bookmarks and notes', () => {
  it('are there once for a verse, newest first, and go away again', async () => {
    const p = await Person.make(T('08'));
    await mark(p, '67:12', '08');
    p.at = T('09');
    await mark(p, '67:15', '09');
    await mark(p, '67:12', '09');
    expect(refs((await kept(p)).marks)).toEqual(['67:15', '67:12']);
    await mark(p, '67:12', '09', false);
    expect(refs((await kept(p)).marks)).toEqual(['67:15']);
  });

  it('a note keeps the day it was first written on, and an empty one is no note', async () => {
    const p = await Person.make(T('08'));
    await write(p, '67:15', '  Walk to work tomorrow.\n\nAnd look up.  ', '08');
    p.at = T('09');
    await write(p, '67:15', 'Walk to work.', '09');
    expect((await kept(p)).notes).toMatchObject([{ surah: 67, verse: 15, text: 'Walk to work.', date: D('08') }]);
    await write(p, '67:15', '   ', '09');
    expect((await kept(p)).notes).toEqual([]);
    await expect(write(p, '67:15', 'x'.repeat(2001), '09')).rejects.toThrow('2000');
  });

  it('the same verse marked and written about on two devices: one mark, and both notes to read', async () => {
    const { a, b } = await pair();
    await mark(a, '2:255', '08');
    await write(a, '2:255', 'From the phone.', '08');
    b.at = T('09');
    await mark(b, '2:255', '09');
    await write(b, '2:255', 'From the computer.', '09');
    sync(a, b);
    for (const p of [a, b]) {
      const now = await kept(p);
      expect(refs(now.marks)).toEqual(['2:255']);
      expect(now.notes.map((n) => n.text)).toEqual(['From the phone.\n\nFrom the computer.']);
    }
    // Changed or taken off after that, it is one again, everywhere
    a.at = T('10');
    await write(a, '2:255', 'Both.', '10');
    await mark(a, '2:255', '10', false);
    sync(a, b);
    expect(await kept(b)).toMatchObject({ marks: [], notes: [{ text: 'Both.' }] });
    expect(text(a)).toBe(text(b));
  });
});

it('none of it is something done: not the first day, not a day’s count, not in Rhythm', async () => {
  const p = await Person.make(T('08'));
  const habit = await p.habit({ kind: 'QURAN', name: 'Quran', unit: 'TIMES', target: 1 }, D('01'));
  await place(p, 67, 1, '08');
  await mark(p, '67:1', '08');
  await write(p, '67:1', 'x', '08');
  expect(await p.send('GET', '/tracking/summary/first-day')).toEqual({ date: null });
  expect(await p.send('GET', '/tracking/summary/days', undefined, { startDate: D('01'), endDate: D('28') })).toMatchObject({ days: [] });
  const rhythm = (await p.insights(D('01'), D('28'), D('08'))) as { days: { areas: string[] }[] };
  expect(rhythm.days.flatMap((d) => d.areas)).toEqual([]);
  expect(creditDay(await p.item(habit), D('08'), await p.day(D('08')))).toMatchObject({ amount: 0, kept: false });
});

describe('a reading that knows its verses', () => {
  it('keeps them, answers them, and leaves them out where they aren’t known', async () => {
    const p = await Person.make(T('08'));
    expect(quranLog.parse(await read(p, { fromVerse: 1, toVerse: 15 }))).toMatchObject({ fromVerse: 1, toVerse: 15, versesCount: 15, surahName: 'Al-Mulk' });
    expect(Object.keys(await read(p, {}))).not.toContain('fromVerse');
  });
  it('refuses verses that don’t fit the count or the surah', async () => {
    const p = await Person.make(T('08'));
    for (const wrong of [{ fromVerse: 1, toVerse: 14 }, { fromVerse: 5 }, { toVerse: 15 }, { fromVerse: 20, toVerse: 34 }, { fromVerse: 15, toVerse: 1 }]) await expect(read(p, wrong)).rejects.toThrow();
  });
  it('forgets them when only the count or the surah is changed, and not when anything else is', async () => {
    const p = await Person.make(T('08'));
    const { id } = await read(p, { fromVerse: 1, toVerse: 15 });
    const change = (body: object) => p.send('PUT', `/tracking/quran/${id}`, body);
    expect(await change({ quranActivityTypeId: 'REVISION', notes: 'x' })).toMatchObject({ fromVerse: 1, toVerse: 15 });
    expect(await change({ versesCount: 20, fromVerse: 1, toVerse: 20 })).toMatchObject({ toVerse: 20 });
    expect(await change({ versesCount: 10 })).not.toHaveProperty('fromVerse');
  });
  it('counts for a habit in pages, by whole ones over the day, the same in both places that count', async () => {
    const p = await Person.make(T('08'));
    const habit = await p.habit({ kind: 'QURAN', name: 'Quran', unit: 'PAGES', target: 1 }, D('01'));
    const both = async () => {
      const here = creditDay(await p.item(habit), D('08'), await p.day(D('08')))!;
      const there = (await p.insights(D('08'), D('08'), D('08'))).routine!.items.find((i) => i.id === habit);
      expect(there?.amount ?? 0).toBe(here.amount);
      return [here.amount, here.kept];
    };
    // Without its verses nobody can tell
    await read(p, { versesCount: 30 });
    expect(await both()).toEqual([0, false]);
    // Page 562 is 67:1 to 67:12
    await read(p, { versesCount: 6, fromVerse: 1, toVerse: 6 });
    expect(await both()).toEqual([0, false]);
    await read(p, { versesCount: 6, fromVerse: 7, toVerse: 12 });
    expect(await both()).toEqual([1, true]);
  });
  it('an app from before that changed the count alone: the count holds, and nothing is made up', async () => {
    const p = await Person.make(T('08'));
    const habit = await p.habit({ kind: 'QURAN', name: 'Quran', unit: 'PAGES', target: 1 }, D('01'));
    await read(p, { fromVerse: 1, toVerse: 15 });
    const record = p.ledger.days.get(D('08'))!;
    p.ledger.days.set(D('08'), { ...record, quran: [{ ...record.quran![0]!, verses: 3 }] });
    expect(creditDay(await p.item(habit), D('08'), await p.day(D('08')))).toMatchObject({ amount: 0 });
  });
});

it('three devices, in any order: nothing is lost, all end the same, and what an app doesn’t know stays', async () => {
  let seed = 7;
  const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 12; round++) {
    const people = [await Person.make(T('08')), await Person.make(T('08'), 'b'), await Person.make(T('08'), 'c')];
    // From an app newer than this one: a list, and a field of a row
    const later = { day: D('08'), mood: [{ id: 'cmood00001', at: 1, changed: 1, felt: 4 }] };
    people[0]!.ledger.days.set(later.day, { mood: later.mood, marks: [{ id: 'cmark00001', at: 1, changed: 1, surah: 1, verse: 1, colour: 'green' }] } as never);
    for (let n = 0; n < 40; n++) {
      const day = String(8 + Math.floor(n / 8)).padStart(2, '0');
      const p = people[roll(3)]!;
      p.at = T(day, String(6 + (n % 8)).padStart(2, '0'));
      const verse = 2 + roll(6);
      const places = (await kept(p)).places;
      switch (roll(6)) {
        case 0: await place(p, 67, verse, day, places[roll(places.length + 1)]?.id); break;
        case 1: await mark(p, `67:${verse}`, day, roll(3) > 0); break;
        case 2: await write(p, `67:${verse}`, roll(4) ? `note ${n}` : '', day); break;
        case 3: await read(p, { versesCount: verse, fromVerse: 1, toVerse: verse }, day); break;
        default: { const [a, b] = [p, people[roll(3)]!]; if (a !== b) sync(a, b); }
      }
    }
    for (let i = 0; i < 2; i++) { sync(people[0]!, people[1]!); sync(people[1]!, people[2]!); sync(people[0]!, people[2]!); }
    expect(new Set(people.map(text)).size).toBe(1);
    const now = await kept(people[1]!);
    expect(new Set(refs(now.marks)).size).toBe(now.marks.length);
    expect(new Set(refs(now.notes)).size).toBe(now.notes.length);
    expect(new Set(now.places.map((x) => x.id)).size).toBe(now.places.length);
    expect(people[1]!.ledger.days.get(later.day)).toMatchObject({ mood: later.mood, marks: expect.arrayContaining([expect.objectContaining({ colour: 'green' })]) });
  }
});
