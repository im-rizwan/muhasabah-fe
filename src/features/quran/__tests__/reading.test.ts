import { queryClient } from '@/api/query-client';
import type { RoutineItem } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { quranKeys, worshipApi, type QuranPlace } from '@/api/worship';
import { useToastStore } from '@/components/ui/Toast';
import { today } from '@/features/shared/dates';
import { indexOf, pagesOf, PAGE_COUNT, pageStart, spanOf, VERSE_COUNT, verseAt, versesIn, wholePages } from '@/quran/places';
import { outbox } from '@/sync';
import { PlaceKeeper } from '../place';
import { nextVerse, Reading } from '../reading';
import { logReading, pagesWords, readingWords, spansOf, ticks } from '../readings';

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const at = (surah: number, verse: number) => indexOf({ surah, verse });
const look = (r: Reading, seconds: number, first: number, last = first) => {
  for (let i = 0; i < seconds; i++) r.look(first, last);
};

describe('what was read', () => {
  it('is from the first verse that stayed to the last', () => {
    const r = new Reading();
    for (let v = 1; v <= 13; v++) look(r, 4, at(67, v), at(67, v + 2));
    expect(r.read()).toEqual({ from: at(67, 1), to: at(67, 15) });
  });
  it('is nothing after a look around', () => {
    const r = new Reading();
    look(r, 10, at(2, 255));
    expect(r.read()).toBeNull();
    // Scrolling past a whole surah, a second for each verse
    for (let v = 1; v <= 60; v++) look(r, 1, at(55, v));
    expect(r.read()).toBeNull();
  });
  it('leaves out what was scrolled past on the way, and takes the stretch they spent longest on', () => {
    const r = new Reading();
    look(r, 16, at(18, 1), at(18, 3));
    for (let v = 4; v <= 60; v++) look(r, 1, at(18, v));
    for (let v = 61; v <= 70; v++) look(r, 5, at(18, v));
    expect(r.read()).toEqual({ from: at(18, 61), to: at(18, 70) });
  });
  it('a short verse gone by between two looks is no break', () => {
    const r = new Reading();
    for (const v of [1, 2, 4, 5, 8]) look(r, 5, at(74, v));
    expect(r.read()).toEqual({ from: at(74, 1), to: at(74, 5) });
  });
  it('is asked about once, until they read on', () => {
    const r = new Reading();
    look(r, 20, at(67, 1));
    r.clear();
    expect(r.read()).toBeNull();
    look(r, 20, at(67, 1));
    expect(r.read()).toBeNull();
    look(r, 20, at(67, 2));
    expect(r.read()).toEqual({ from: at(67, 1), to: at(67, 2) });
  });
  it('goes on at the next verse, over a surah’s end, and begins again after the last', () => {
    expect([verseAt(nextVerse(at(67, 15))), verseAt(nextVerse(at(67, 30))), nextVerse(VERSE_COUNT - 1)]).toEqual([{ surah: 67, verse: 16 }, { surah: 68, verse: 1 }, 0]);
  });
});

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
    logReading(at(67, 28), at(68, 7), 'RECITATION');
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
  const saved: { surah: number; verse: number; id?: string }[] = [];
  const done = () => new Promise((r) => setTimeout(r, 0));
  const place = (id: string, surah: number, verse: number): QuranPlace => ({ id, surah, verse, date: today(), changed: 1 });
  const stay = (k: PlaceKeeper, seconds: number, top: number) => {
    for (let i = 0; i < seconds; i++) k.look(top);
  };
  beforeEach(() => {
    saved.length = 0;
    queryClient.clear();
    jest.spyOn(worshipApi, 'saveQuranPlace').mockImplementation(async ({ id, ...body }) => {
      saved.push({ surah: body.surah, verse: body.verse, ...(id ? { id } : null) });
      return place(id ?? 'new', body.surah, body.verse);
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    queryClient.clear();
  });

  it('a verse looked up doesn’t move it; reading there begins a place of its own, which goes on', async () => {
    const k = new PlaceKeeper([place('a', 67, 16)], at(2, 255));
    stay(k, 8, at(2, 255));
    k.leave();
    await done();
    expect(saved).toEqual([]);
    stay(k, 3, at(2, 255));
    await done();
    stay(k, 6, at(2, 256));
    k.leave();
    await done();
    expect(saved).toEqual([{ surah: 2, verse: 255 }, { surah: 2, verse: 256, id: 'new' }]);
  });
  it('opened near a place, that one goes on, soon', async () => {
    const k = new PlaceKeeper([place('b', 18, 20), place('a', 67, 16)], at(67, 14));
    stay(k, 2, at(67, 14));
    await done();
    expect(saved).toEqual([{ surah: 67, verse: 14, id: 'a' }]);
    // At most every five seconds, and what is left when they go
    for (let v = 15; v <= 17; v++) stay(k, 2, at(67, v));
    await done();
    expect(saved).toHaveLength(2);
    stay(k, 2, at(67, 19));
    k.leave();
    await done();
    expect(saved[saved.length - 1]).toEqual({ surah: 67, verse: 19, id: 'a' });
  });
  it('logged to a verse, it is at the next one, and the screens that show it know at once', async () => {
    queryClient.setQueryData(quranKeys.kept, { places: [place('b', 18, 20), place('a', 67, 1)], marks: [], notes: [] });
    const k = new PlaceKeeper([place('a', 67, 1)], at(67, 1));
    k.moveTo(nextVerse(at(67, 15)));
    k.leave();
    await done();
    expect(saved).toEqual([{ surah: 67, verse: 16, id: 'a' }]);
    expect(queryClient.getQueryData(quranKeys.kept)).toMatchObject({ places: [{ id: 'a', verse: 16 }, { id: 'b' }] });
  });
  it('a save that fails is tried again with the next verse, and stops nobody', async () => {
    jest.spyOn(worshipApi, 'saveQuranPlace').mockRejectedValueOnce(new Error('no'));
    const k = new PlaceKeeper([place('a', 67, 1)], at(67, 1));
    stay(k, 2, at(67, 1));
    await done();
    stay(k, 5, at(67, 1));
    await done();
    expect(saved).toEqual([{ surah: 67, verse: 1, id: 'a' }]);
  });
});
