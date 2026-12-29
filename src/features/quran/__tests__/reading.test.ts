import { queryClient } from '@/api/query-client';
import type { RoutineItem } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { act } from '@testing-library/react-native';
import { quranKeys, worshipApi, type QuranKept, type QuranPlace } from '@/api/worship';
import { useToastStore } from '@/components/ui/Toast';
import { today } from '@/features/shared/dates';
import { indexOf, pagesOf, PAGE_COUNT, pageStart, spanOf, VERSE_COUNT, verseAt, versesIn, wholePages } from '@/quran/places';
import { outbox } from '@/sync';
import { PlaceKeeper } from '../place';
import { nextVerse, Reading, runsOf, sightOf } from '../reading';
import { bookOf, reads, sessions } from '../__testutils__/reader';
import { unit, unitOf } from '../units';
import { loadEnglish, loadQuran } from '@/quran/text';
import { logReading, pagesWords, readingWords, spansOf, ticks } from '../readings';

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const at = (surah: number, verse: number) => indexOf({ surah, verse });
/** All of these verses on the screen, for so many seconds. A verse is ten words. */
const look = (r: Reading, seconds: number, first: number, last = first) => {
  for (let t = 0; t < seconds; t += 0.25) r.look(0.25, Array.from({ length: last - first + 1 }, (_, i) => ({ verse: first + i, from: 0, to: 1 })));
};
const reading = (words = 10) => Object.assign(new Reading(), { words: () => words });

describe('what was read', () => {
  it('goes down the page at a reader’s pace, no further than the last verse that is all there', () => {
    const r = reading();
    look(r, 4.5, at(67, 1), at(67, 4));
    expect(r.runs()).toEqual([]); // no more than a look yet
    look(r, 1, at(67, 1), at(67, 4));
    expect([r.runs(), r.here]).toEqual([[{ from: at(67, 1), to: at(67, 1) }], at(67, 2)]);
    look(r, 60, at(67, 1), at(67, 4));
    expect([r.runs(), r.here]).toEqual([[{ from: at(67, 1), to: at(67, 4) }], at(67, 5)]);
    expect([r.has(at(67, 4)), r.has(at(67, 5))]).toEqual([true, false]);
  });
  it('a verse taller than the page counts once its end was there', () => {
    const r = reading(100);
    for (let t = 0; t < 60; t += 0.25) r.look(0.25, [{ verse: at(2, 282), from: 0, to: 0.6 }]);
    expect([r.runs(), r.here]).toEqual([[], at(2, 282)]);
    for (let t = 0; t < 25; t += 0.25) r.look(0.25, [{ verse: at(2, 282), from: 0.4, to: 1 }]);
    expect([r.runs(), r.here]).toEqual([[{ from: at(2, 282), to: at(2, 282) }], at(2, 283)]);
  });
  it('somebody quicker than the usual pace loses nothing, and what was only scrolled past doesn’t count', () => {
    const quick = reading();
    for (let v = 1; v <= 20; v += 2) look(quick, 5, at(67, v), at(67, v + 1));
    // The last page is a guess, by a pace that has come close to theirs
    expect(quick.runs()).toEqual([{ from: at(67, 1), to: expect.any(Number) }]);
    expect(quick.runs()[0]!.to).toBeGreaterThanOrEqual(at(67, 19));
    const past = reading();
    for (let v = 1; v <= 60; v++) look(past, 0.5, at(55, v), at(55, v + 2));
    expect(past.runs()).toEqual([]);
    expect(past.here).toBe(at(55, 60));
  });
  it('two stretches stay two, and a verse missed in the middle of one is no break', () => {
    expect(runsOf([1, 2, 5, 9, 10])).toEqual([{ from: 1, to: 5 }, { from: 9, to: 10 }]);
    const r = reading();
    look(r, 12, at(18, 1), at(18, 2));
    for (let v = 3; v <= 60; v++) look(r, 0.25, at(18, v));
    look(r, 12, at(18, 61), at(18, 62));
    expect(r.runs()).toEqual([{ from: at(18, 1), to: at(18, 2) }, { from: at(18, 61), to: at(18, 62) }]);
  });
  it('logged or let go, only what is new counts, also when the same verses are still there', () => {
    const r = reading();
    look(r, 30, at(67, 1), at(67, 3));
    r.settle([{ from: at(67, 1), to: at(67, 3) }]);
    look(r, 30, at(67, 1), at(67, 3));
    expect(r.runs()).toEqual([]);
    look(r, 30, at(67, 3), at(67, 5));
    expect(r.runs()).toEqual([{ from: at(67, 4), to: at(67, 5) }]);
    r.settle();
    look(r, 30, at(67, 4), at(67, 5));
    expect(r.runs()).toEqual([]);
  });
  it('“I read up to here” sets the end, further or nearer', () => {
    const r = reading();
    look(r, 12, at(67, 1), at(67, 6));
    r.upTo(at(67, 6));
    expect([r.runs(), r.here]).toEqual([[{ from: at(67, 1), to: at(67, 6) }], at(67, 7)]);
    r.upTo(at(67, 4));
    expect([r.runs(), r.here]).toEqual([[{ from: at(67, 1), to: at(67, 4) }], at(67, 5)]);
    // Right after opening, too: from the verse at the top
    const soon = reading();
    look(soon, 0.5, at(67, 10), at(67, 13));
    soon.upTo(at(67, 12));
    expect(soon.runs()).toEqual([{ from: at(67, 10), to: at(67, 12) }]);
  });
  it('goes on at the next verse, over a surah’s end, and begins again after the last', () => {
    expect([verseAt(nextVerse(at(67, 15))), verseAt(nextVerse(at(67, 30))), nextVerse(VERSE_COUNT - 1)]).toEqual([{ surah: 67, verse: 16 }, { surah: 68, verse: 1 }, 0]);
    const r = reading();
    look(r, 60, at(114, 1), at(114, 6));
    expect([r.runs(), r.here]).toEqual([[{ from: at(114, 1), to: VERSE_COUNT - 1 }], VERSE_COUNT - 1]);
  });
  it('a page of the Arabic alone is shared out by its verses’ words', () => {
    const page = unitOf('pages', at(67, 1));
    const { from, to } = unit('pages', page);
    const all = sightOf([{ at: page, from: 0, to: 0.5 }], 'pages', () => 10);
    expect(all[0]).toEqual({ verse: at(67, from), from: 0, to: 1 });
    expect(all).toHaveLength(Math.ceil((to - from + 1) / 2));
  });
});

/** Made-up people with the real Quran before them: what the app says against what they really read. */
it('over 1,500 readings it is right about whether, what and where', async () => {
  const book = bookOf(await loadQuran(), await loadEnglish());
  let [some, asked, near, close, place, all, nothing, quiet] = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const s of sessions(1500)) {
    const r = Object.assign(new Reading(), { words: book.words });
    const { from, at: now } = reads(book, s, (sight) => r.look(0.25, sight));
    const run = r.runs().at(-1);
    all += 1;
    place += Math.abs(r.here - now) <= 2 ? 1 : 0;
    if (now === from) {
      nothing += 1;
      quiet += !run || run.from === run.to ? 1 : 0;
    } else if (s.seconds > 10) {
      some += 1;
      asked += run ? 1 : 0;
      const off = run ? Math.max(Math.abs(run.from - from), Math.abs(run.to - (now - 1))) : 99;
      near += off <= 2 ? 1 : 0;
      close += off <= 1 ? 1 : 0;
    }
  }
  const share = (n: number, of: number) => Math.round((100 * n) / of);
  expect(some).toBeGreaterThan(1000);
  expect(share(asked, some)).toBeGreaterThanOrEqual(99);
  expect(share(close, some)).toBeGreaterThanOrEqual(80);
  expect(share(near, some)).toBeGreaterThanOrEqual(94);
  expect(share(place, all)).toBeGreaterThanOrEqual(94);
  expect(share(quiet, nothing)).toBeGreaterThanOrEqual(95);
}, 60_000);

describe('its words', () => {
  it('say the verses and the pages', () => {
    expect(readingWords(at(67, 1), at(67, 15))).toBe('Al-Mulk 1 to 15');
    expect(readingWords(at(67, 15), at(67, 15))).toBe('Al-Mulk 15');
    expect(readingWords(at(67, 28), at(68, 7))).toBe('Al-Mulk 28 to Al-Qalam 7');
    expect([pagesWords(at(67, 1), at(67, 5)), pagesWords(at(67, 1), at(67, 15)), pagesWords(at(67, 1), at(68, 20))]).toEqual(['on page 562', 'on pages 562 and 563', 'on pages 562 to 565']);
  });
  it('are one entry for each surah', () => {
    expect(spansOf(at(67, 1), at(67, 15))).toEqual([{ surah: 67, from: 1, to: 15 }]);
    expect(spansOf(at(112, 3), VERSE_COUNT - 1)).toEqual([{ surah: 112, from: 3, to: 4 }, { surah: 113, from: 1, to: 5 }, { surah: 114, from: 1, to: 6 }]);
  });
});

describe('pages', () => {
  it('every page is one, and the whole Quran is 604, however it is cut', () => {
    for (let p = 1; p <= PAGE_COUNT; p++) {
      const [from, to] = [indexOf(pageStart(p)), p < PAGE_COUNT ? indexOf(pageStart(p + 1)) - 1 : VERSE_COUNT - 1];
      expect(wholePages(spansOf(from, to).reduce((n, s) => n + pagesOf(s.surah, s.from, s.to), 0))).toBe(1);
    }
    let all = 0;
    for (let s = 1; s <= 114; s++) for (let v = 1; v <= versesIn(s); v += 7) all += pagesOf(s, v, Math.min(versesIn(s), v + 6));
    expect(wholePages(all)).toBe(604);
    expect(all).toBeCloseTo(604, 6);
  });
  it('verses count only while they are as many as the entry says', () => expect([spanOf(15, 1, 15), spanOf(14, 1, 15), spanOf(15, null, null), spanOf(15, 1, undefined)]).toEqual([{ from: 1, to: 15 }, null, null, null]));
});

describe('today’s routine', () => {
  const item = (more: object) => ({ id: 'q', kind: 'QURAN', name: 'Quran, one page a day', refId: null, part: 'ANY', spans: [{ startDate: '2026-01-01', endDate: null, unit: 'PAGES', target: 1, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [], ...more }] }) as unknown as RoutineItem;
  const summary = (quran: object[] = []) => ({ date: today(), dailyPrayers: [], quran, routine: [] }) as unknown as DaySummary;
  it('says what it finishes, and nothing that is done already or still isn’t', () => {
    const full = spansOf(at(67, 1), at(67, 15));
    expect(ticks([item({})], today(), summary(), full)).toEqual(['Quran, one page a day']);
    expect(ticks([item({ target: 2 })], today(), summary(), full)).toEqual([]);
    expect(ticks([item({})], today(), summary(), spansOf(at(67, 1), at(67, 5)))).toEqual([]);
    expect(ticks([item({})], today(), summary([{ id: 'x', surahName: '', surahNumber: 67, versesCount: 12, fromVerse: 1, toVerse: 12 }]), full)).toEqual([]);
    expect(ticks([item({})], today(), undefined, full)).toEqual([]);
  });
});

describe('logging it', () => {
  const sent = () => (outbox as unknown as { enqueue: jest.Mock }).enqueue.mock.calls.map(([d, v]) => [d.key, v]);
  afterEach(() => jest.restoreAllMocks());
  it('is an entry for each surah, and one Undo for all', () => {
    let n = 0;
    jest.spyOn(outbox, 'enqueue').mockImplementation((() => ({ clientId: `c${++n}`, entryId: 'e', method: 'POST' })) as never);
    logReading([{ from: at(67, 28), to: at(68, 7) }], 'RECITATION');
    expect(sent()).toEqual([
      ['worship.quran.log', expect.objectContaining({ surahNumber: 67, surahName: 'Al-Mulk', fromVerse: 28, toVerse: 30, versesCount: 3, juzzNumber: 29, date: today() })],
      ['worship.quran.log', expect.objectContaining({ surahNumber: 68, fromVerse: 1, toVerse: 7, versesCount: 7 })],
    ]);
    expect(useToastStore.getState().current).toMatchObject({ message: 'Al-Mulk 28 to Al-Qalam 7 logged', action: 'Undo' });
    useToastStore.getState().current!.onAction!();
    expect(sent().slice(2)).toEqual([['worship.quran.clear', { id: 'c1', date: today() }], ['worship.quran.clear', { id: 'c2', date: today() }]]);
  });
});

describe('where they are', () => {
  const saved: string[] = [];
  const done = () => act(async () => void (await jest.advanceTimersByTimeAsync(0)));
  const place = (id: string, surah: number, verse: number): QuranPlace => ({ id, surah, verse, date: today(), changed: 1 });
  let verses = 0;
  /** Looked at four times a second. `read`: a verse more was read meanwhile. */
  const stay = async (k: PlaceKeeper, seconds: number, verse: number, read = false) => {
    if (read) verses += 1;
    for (let t = 0; t < seconds; t += 0.25) {
      k.look(verse, verses, false);
      await jest.advanceTimersByTimeAsync(250);
    }
  };
  const shown = () => queryClient.getQueryData<QuranKept>(quranKeys.kept)!.places.map((p) => `${p.surah}:${p.verse}`);
  beforeEach(() => {
    jest.useFakeTimers();
    verses = 0;
    saved.length = 0;
    queryClient.clear();
    let n = 0;
    jest.spyOn(worshipApi, 'saveQuranPlace').mockImplementation(async ({ id, ...body }) => {
      const name = id ?? `made${++n}`;
      saved.push(`${name} ${body.surah}:${body.verse}`);
      return place(name, body.surah, body.verse);
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    queryClient.clear();
  });

  it('a verse opened and left again moves nothing', async () => {
    const k = new PlaceKeeper([place('a', 67, 16)], at(2, 255));
    await stay(k, 30, at(2, 255));
    k.leave();
    await done();
    expect(saved).toEqual([]);
  });
  it('a verse longer than the page that was scrolled in is where they are, though it isn’t read', async () => {
    const k = new PlaceKeeper([place('a', 67, 16)], at(2, 282));
    k.look(at(2, 282), 0, true);
    k.leave();
    await done();
    expect(saved).toEqual(['made1 2:282']);
  });
  it('moved on by one verse and left at once, it is there, and the next screen shows it before it is saved', async () => {
    queryClient.setQueryData(quranKeys.kept, { places: [place('a', 67, 16)], marks: [], notes: [] });
    const k = new PlaceKeeper([place('a', 67, 16)], at(67, 16));
    await stay(k, 0.25, at(67, 16));
    k.look(at(67, 17), 0, true);
    k.leave();
    expect(shown()).toEqual(['67:17']);
    await done();
    expect(saved).toEqual(['a 67:17']);
  });
  it('somewhere new it is a place of its own, once, and the one before stays', async () => {
    queryClient.setQueryData(quranKeys.kept, { places: [place('a', 67, 16)], marks: [], notes: [] });
    const k = new PlaceKeeper([place('a', 67, 16)], at(18, 1));
    await stay(k, 6, at(18, 1), true);
    await stay(k, 1, at(18, 2));
    await stay(k, 6, at(18, 3));
    k.leave();
    await done();
    expect(saved).toEqual(['made1 18:1', 'made1 18:2', 'made1 18:3']);
    expect(shown()).toEqual(['18:3', '67:16']);
  });
  it('gone far off by a stroke, what is on the way is no place, and where they read stays one', async () => {
    const k = new PlaceKeeper([place('a', 2, 10)], at(2, 10));
    await stay(k, 6, at(2, 12), true);
    for (let v = 50; v < 280; v += 12) await stay(k, 0.5, at(2, v));
    await done();
    expect(saved).toEqual(['a 2:12']);
    await stay(k, 3, at(2, 280));
    k.leave();
    await done();
    expect(saved).toEqual(['a 2:12', 'made1 2:280']);
    // And back again it is the first that goes on
    await stay(k, 6, at(2, 13), true);
    await done();
    expect(saved.at(-1)).toBe('a 2:13');
  });
  it('is written at most every five seconds', async () => {
    const k = new PlaceKeeper([place('a', 67, 1)], at(67, 1));
    for (let v = 1; v <= 30; v++) await stay(k, 1, at(67, v));
    expect(saved.length).toBeLessThanOrEqual(6);
    k.leave();
    await done();
    expect(saved.at(-1)).toBe('a 67:30');
  });
  it('a save that fails is tried again, and stops nobody', async () => {
    jest.spyOn(worshipApi, 'saveQuranPlace').mockRejectedValueOnce(new Error('no'));
    const k = new PlaceKeeper([place('a', 67, 1)], at(67, 1));
    await stay(k, 1, at(67, 2));
    expect(saved).toEqual([]);
    await stay(k, 6, at(67, 2));
    expect(saved).toEqual(['a 67:2']);
  });
});
