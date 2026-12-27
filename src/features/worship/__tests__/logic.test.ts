import { act, renderHook } from '@testing-library/react-native';
import type { QuranLog, ReferenceRow, Surah } from '@/api/worship';
import { memoryStorage } from '@/services/kv-storage';
import { periodOf } from '@/features/shared/DiaryList';
import { actLogOf, FAST_COPY, GIVING_COPY } from '../acts';
import { showingCaption } from '@/features/shared/MonthHistory';
import {
  dayHeading,
  dayWithToday,
  hijriMonthSoFar,
  hijriSpan,
  stripDays,
  monthRange,
  oldestLogDay,
  shiftMonth,
  shortDayValue,
  shownMonths,
  weekStart,
} from '@/features/shared/dates';
import { canLogOn } from '@/features/shared/dayOne';
import {
  __setDhikrStorageForTests,
  fillsRing,
  chipTypes,
  countError,
  filledSpoken,
  pointsAround,
  ringOf,
  parseCount,
  readUnsavedCount,
  roundsCaption,
  saveLabel,
  writeUnsavedCount,
} from '../dhikr';
import {
  activityWord,
  groupByDay,
  juzCaption,
  juzFor,
  juzOptions,
  orderedActivities,
  quranRowSubtitle,
  quranStats,
  quranToast,
  searchSurahs,
  surahMeta,
  versesError,
} from '../quran';
import { useQuranDraft, emptyQuranDraft } from '../quranDraft';
import {
  inLoggedOrder,
  otherPrayerIcon,
  otherPrayersFooter,
  otherPrayerToast,
  pickerTypes,
  rakahsText,
} from '../salah';
import { dayWord, typedSaveLabel } from '../ui/DhikrCountSheet';
import { sameDayText } from '../ui/ActSheet';
import { chooseType, EMPTY_OTHER_PRAYER } from '../ui/OtherPrayerSheet';
import { editTitle } from '../ui/QuranSheets';
import { useToday } from '../ui/useToday';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

// Monday 14 December 2026, 10:00 local
const NOW = new Date(2026, 11, 14, 10, 0);

const surahs: Surah[] = [
  { number: 18, name: 'Al-Kahf', arabicName: 'x', meaning: 'The Cave', verseCount: 110, juzStart: 15, juzEnd: 16 },
  { number: 36, name: 'Ya-Sin', arabicName: 'x', meaning: 'Ya Sin', verseCount: 83, juzStart: 22, juzEnd: 23 },
  { number: 67, name: 'Al-Mulk', arabicName: 'x', meaning: 'The Sovereignty', verseCount: 30, juzStart: 29, juzEnd: 29 },
  { number: 2, name: 'Al-Baqarah', arabicName: 'x', meaning: 'The Cow', verseCount: 286, juzStart: 1, juzEnd: 3 },
];

describe('dates', () => {
  it('names days the way the screens do', () => {
    expect(dayHeading('2026-12-14', NOW)).toBe('Today');
    expect(dayHeading('2026-12-13', NOW)).toBe('Sunday 13 December');
    expect(dayWithToday('2026-12-14', NOW)).toBe('Today, Monday 14 December');
    expect(dayWithToday('2026-12-10', NOW)).toBe('Thursday 10 December');
    expect(shortDayValue('2026-12-13', NOW)).toBe('Yesterday');
    expect(shortDayValue('2026-12-01', NOW)).toBe('Tuesday 1 December');
  });

  it('opens the past year and closes days ahead', () => {
    expect(oldestLogDay(NOW)).toBe('2025-12-15');
    expect(canLogOn('2025-12-14', NOW)).toBe(false);
    expect(canLogOn('2025-12-15', NOW)).toBe(true);
    expect(canLogOn('2026-12-14', NOW)).toBe(true);
    expect(canLogOn('2026-12-15', NOW)).toBe(false);
  });

  it('builds month ranges capped at today, and the months a history shows', () => {
    expect(monthRange('2026-12', NOW)).toEqual({ startDate: '2026-12-01', endDate: '2026-12-14' });
    expect(monthRange('2026-11', NOW)).toEqual({ startDate: '2026-11-01', endDate: '2026-11-30' });
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shownMonths(3, NOW)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
  });

  it('gives the DayStrip a run of days, the last one last', () => {
    const days = stripDays('2026-12-14', 7, '2026-12-14');
    expect(days).toHaveLength(7);
    expect(days[6]).toMatchObject({ value: '2026-12-14', weekday: 'Mon', date: '14', today: true, label: 'Mon 14 December, today' });
    expect(days[0].value).toBe('2026-12-08');
  });
});

describe('hijri months (the calendar is src/features/shared/hijri.ts)', () => {
  it('finds the Hijri month so far, and the months a Gregorian month spans', () => {
    expect(hijriMonthSoFar('2026-12-16')).toEqual({ startDate: '2026-12-10', endDate: '2026-12-16', month: 7, year: 1448 });
    expect(hijriMonthSoFar('2026-12-10')).toEqual({ startDate: '2026-12-10', endDate: '2026-12-10', month: 7, year: 1448 });
    expect(hijriSpan(new Date(2026, 11, 1), new Date(2026, 11, 31))).toBe('Jumada al-Akhirah to Rajab 1448');
    // Across a Hijri year, spelled as Today spells it
    expect(hijriSpan(new Date(2026, 5, 1), new Date(2026, 5, 30))).toBe('Dhul Hijjah 1447 to Muharram 1448');
  });
});

describe('other prayers', () => {
  it('words other prayers', () => {
    expect(otherPrayerIcon('Witr')).toBe('moon');
    expect(otherPrayerIcon('Duha')).toBe('salah');
    expect(rakahsText(1)).toBe('1 rakah');
    expect(rakahsText(null)).toBeUndefined();
    expect(otherPrayerToast('Witr', 3)).toBe('Witr logged, 3 rakahs');
    expect(otherPrayerToast('Istikhara', null)).toBe('Istikhara logged');
    const types = ['Sunnah', 'Witr', 'Duha', 'Tahajjud', 'Istikhara'].map((name, i) => ({ id: `t${i}`, name, isDefault: true, requiresRakahCount: true }));
    expect(otherPrayersFooter(types)).toBe('Sunnah, Witr, Duha, Tahajjud, or any prayer you add yourself.');
    expect(otherPrayersFooter([])).toBe('Any prayer you add yourself.');
  });

  it('hides archived types from pickers unless the log uses one', () => {
    const types = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B', archivedAt: '2026-12-01' },
    ];
    expect(pickerTypes(types).map((t) => t.id)).toEqual(['a']);
    expect(pickerTypes(types, types[1]).map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('lists other prayers oldest first', () => {
    const logs = [{ id: '2' }, { id: '1' }] as never[];
    expect(inLoggedOrder(logs).map((l: { id: string }) => l.id)).toEqual(['1', '2']);
  });

  it('starts a counted prayer at 2 rakahs and drops the count for one that isn’t counted', () => {
    const counted = chooseType(EMPTY_OTHER_PRAYER, { id: 'w', name: 'Witr', requiresRakahCount: true });
    expect(counted).toMatchObject({ typeId: 'w', rakahs: 2, requiresRakahCount: true });
    expect(chooseType({ ...counted, rakahs: 3 }, { id: 'd', name: 'Duha', requiresRakahCount: true }).rakahs).toBe(3);
    expect(chooseType(counted, { id: 'i', name: 'Istikhara', requiresRakahCount: false }).rakahs).toBeNull();
  });
});

describe('quran', () => {
  const activities: ReferenceRow[] = [
    { id: 'l', name: 'LISTENING', label: 'Listening', sortOrder: 6 },
    { id: 'r', name: 'RECITATION', label: 'Recitation', sortOrder: 1 },
    { id: 'm', name: 'MEMORIZATION', label: 'Memorization', sortOrder: 2 },
    { id: 'x', name: 'SOMETHING_NEW', label: 'Something new', sortOrder: 9 },
  ];

  it('uses the app’s words and order for activities', () => {
    expect(orderedActivities(activities).map(activityWord)).toEqual(['Reading', 'Memorising', 'Listening', 'Something new']);
  });

  it('searches surahs by number, name and meaning', () => {
    expect(searchSurahs(surahs, '67').map((s) => s.number)).toEqual([67]);
    expect(searchSurahs(surahs, 'kahf').map((s) => s.number)).toEqual([18]);
    expect(searchSurahs(surahs, 'al-m').map((s) => s.number)).toEqual([67]);
    expect(searchSurahs(surahs, 'cow').map((s) => s.number)).toEqual([2]);
    expect(searchSurahs(surahs, '  ')).toHaveLength(4);
  });

  it('describes a surah and checks the verse count', () => {
    expect(surahMeta(surahs[0])).toBe('The Cave · 110 verses · Juz\u00A015\u2060–\u206016');
    expect(surahMeta(surahs[2])).toBe('The Sovereignty · 30 verses · Juz\u00A029');
    expect(versesError(40, surahs[2])).toBe('Al-Mulk has 30 verses');
    expect(versesError(30, surahs[2])).toBeUndefined();
  });

  it('suggests and keeps the juz inside the surah', () => {
    expect(juzOptions(surahs[3])).toEqual([1, 2, 3]);
    expect(juzOptions(undefined)).toHaveLength(30);
    expect(juzFor(surahs[0], 16)).toBe(16);
    expect(juzFor(surahs[0], 2)).toBe(15);
    expect(juzCaption(surahs[0])).toBe('Al-Kahf runs across Juz 15 and 16. Pick the one you read in.');
    expect(juzCaption(surahs[3])).toBe('Al-Baqarah runs across Juz 1 to 3. Pick the one you read in.');
    expect(juzCaption(surahs[2])).toBe('Al-Mulk is in Juz 29.');
  });

  const log = (id: string, date: string, surahNumber: number, versesCount: number, juzzNumber: number | null = null): QuranLog => ({
    id,
    date: `${date}T00:00:00.000Z`,
    surahNumber,
    surahName: surahs.find((s) => s.number === surahNumber)!.name,
    quranActivityTypeId: 'm',
    versesCount,
    juzzNumber,
  });

  it('adds up and groups logs', () => {
    const logs = [log('a', '2026-12-14', 18, 10), log('b', '2026-12-13', 67, 30, 29), log('c', '2026-12-13', 18, 5)];
    expect(quranStats(logs)).toEqual({ verses: 45, surahs: 2 });
    expect(groupByDay(logs, NOW).map((g) => [g.title, g.items.length])).toEqual([
      ['Today', 1],
      ['Sunday 13 December', 2],
    ]);
    expect(quranRowSubtitle(logs[1], activities[2])).toBe('Memorising · 30 verses · Juz 29');
    expect(quranToast(10, 'Al-Kahf')).toBe('10 verses of Al-Kahf logged');
  });

  it('keeps the Log reading form while the surah is chosen', () => {
    const draft = { ...emptyQuranDraft('2026-12-14'), surahNumber: 18 };
    useQuranDraft.getState().park(draft);
    useQuranDraft.getState().chooseSurah(67);
    expect(useQuranDraft.getState().take()).toEqual({ draft: { ...draft, surahNumber: 67 }, surahChanged: true });
    expect(useQuranDraft.getState().take()).toBeNull();
  });

  it('titles an edit by the day it was read', () => {
    expect(editTitle({ prevDate: null, date: new Date().toISOString().slice(0, 10) })).toMatch(/^A reading, /);
    expect(editTitle({ prevDate: '2026-12-13', date: '2026-12-13' })).toBe('A reading, Sunday 13 December');
  });
});

describe('dhikr', () => {
  it('has a point for each of the number chosen, then starts again', () => {
    expect(ringOf(0, 33)).toMatchObject({ points: 33, lit: 0, rounds: 1, share: 0 });
    expect(ringOf(21, 33)).toMatchObject({ points: 33, lit: 21 });
    expect(ringOf(33, 33)).toMatchObject({ points: 33, lit: 33, full: 1, share: 1 });
    expect(ringOf(34, 33)).toMatchObject({ points: 33, lit: 1 });
    expect(ringOf(34, 100)).toMatchObject({ points: 100, lit: 34, rounds: 1 });
    expect(ringOf(1, 1)).toMatchObject({ points: 1, lit: 1 });
    const at = pointsAround(272, 14, 100);
    expect(at).toHaveLength(100);
    expect(at[0]!.x).toBeCloseTo(136);
    expect(at[0]!.y).toBeCloseTo(14);
  });

  it('goes round in hundreds past a hundred, so one count is always one point', () => {
    expect(ringOf(0, 1000)).toMatchObject({ points: 100, lit: 0, rounds: 10, full: 0 });
    expect(ringOf(100, 1000)).toMatchObject({ lit: 100, full: 1 });
    expect(ringOf(101, 1000)).toMatchObject({ lit: 1, full: 1 });
    expect(ringOf(1000, 1000)).toMatchObject({ lit: 100, full: 10, share: 1 });
    expect(ringOf(1001, 1000)).toMatchObject({ lit: 1, full: 0 });
    // The last round has only what is left
    expect(ringOf(301, 313)).toMatchObject({ points: 13, lit: 1, rounds: 4, full: 3 });
    expect(ringOf(313, 313)).toMatchObject({ points: 13, lit: 13, full: 4, share: 1 });
  });

  it('fills the circle at the number, and at each hundred on the way', () => {
    expect([0, 32, 33, 34, 66].map((n) => fillsRing(n, 33))).toEqual([false, false, true, false, true]);
    expect([33, 99, 100].map((n) => fillsRing(n, 100))).toEqual([false, false, true]);
    expect([100, 250, 300, 312, 313].map((n) => fillsRing(n, 313))).toEqual([true, false, true, false, true]);
    expect(filledSpoken(66, 33)).toBe('Two rounds of 33');
    expect(filledSpoken(200, 1000)).toBe('200 of 1,000');
  });

  it('says how far it goes, then counts rounds in words', () => {
    expect(roundsCaption(0, 100)).toBe('Tap the circle to count to 100');
    expect(roundsCaption(21, 33)).toBe('of 33');
    expect(roundsCaption(33, 33)).toBe('One round of 33');
    expect(roundsCaption(100, 33)).toBe('Three rounds of 33');
    expect(roundsCaption(33 * 20, 33)).toBe('20 rounds of 33');
    expect(roundsCaption(1000, 1000)).toBe('One round of 1,000');
  });

  it('labels Save and checks a typed number', () => {
    expect(saveLabel(0, 'Istighfar')).toBe('Save');
    expect(saveLabel(21, 'Istighfar')).toBe('Save 21 Istighfar');
    expect(parseCount('1,000')).toBe(1000);
    expect(parseCount('12a')).toBeNull();
    expect(countError(0)).toBe('Count at least 1');
    expect(countError(100001)).toBe('Up to 100,000 at a time');
    expect(countError(5)).toBeUndefined();
    expect(typedSaveLabel(1000, 'Istighfar')).toBe('Save 1,000 Istighfar');
    expect(typedSaveLabel(0, 'Istighfar')).toBe('Save Istighfar');
    expect(dayWord('2026-12-14', NOW)).toBe('today');
    expect(dayWord('2026-12-10', NOW)).toBe('Thursday 10 December');
  });

  it('keeps archived dhikr out of the chips', () => {
    expect(chipTypes([{ id: 'a', name: 'A', isDefault: true }, { id: 'b', name: 'B', isDefault: false, archivedAt: 'x' }]).map((t) => t.id)).toEqual(['a']);
  });

  it('keeps an unsaved count on the device', () => {
    __setDhikrStorageForTests(memoryStorage());
    expect(readUnsavedCount()).toEqual({ typeId: null, typeName: null, count: 0 });
    writeUnsavedCount({ typeId: 't', count: 21 });
    expect(readUnsavedCount()).toEqual({ typeId: 't', typeName: null, count: 21 });
    writeUnsavedCount({ typeId: null, count: 0 });
    expect(readUnsavedCount()).toEqual({ typeId: null, typeName: null, count: 0 });
    __setDhikrStorageForTests(null);
  });
});

describe('fasts and giving', () => {
  const act = (id: string, date: string, typeName = 'Monday or Thursday') => ({ id, date, typeId: 't', typeName });

  it('files a day under this week, the rest of this month, then its month, with the year once it isn’t this one', () => {
    expect(['2026-12-14', '2026-12-13', '2026-12-10', '2026-11-20', '2025-12-28'].map((d) => periodOf(d, NOW))).toEqual([
      'This week',
      'Earlier in December',
      'Earlier in December',
      'November',
      'December 2025',
    ]);
    // The week began in December: the list opens on January alone, so it doesn't claim the week
    const newYear = new Date(2027, 0, 1, 12);
    expect(['2027-01-01', '2026-12-31', '2026-12-20'].map((d) => periodOf(d, newYear))).toEqual(['This month', 'December 2026', 'December 2026']);
    // Logged before flying west
    expect(periodOf('2026-12-15', NOW)).toBe('This week');
    expect(showingCaption(['2026-12', '2026-11'])).toBe('Showing December and November');
    expect(showingCaption(['2026-12', '2026-11', '2026-10'])).toBe('Showing December, November and October');
  });

  it('reads a log’s type from the log or the list', () => {
    expect(actLogOf({ id: '1', date: '2026-12-14T00:00:00.000Z', fastingTypeId: 'f', fastingType: { name: 'Arafah' } }, [])).toEqual({
      id: '1',
      typeId: 'f',
      typeName: 'Arafah',
      date: '2026-12-14',
      notes: null,
    });
    expect(actLogOf({ id: '2', date: '2026-12-14', charityTypeId: 'c' }, [{ id: 'c', name: 'Sadaqah' }]).typeName).toBe('Sadaqah');
  });

  it('words toasts, titles and the same-day notice', () => {
    expect(FAST_COPY.loggedToast('Arafah', '2026-12-14', NOW)).toBe('Fast logged for today');
    expect(FAST_COPY.loggedToast('Arafah', '2026-12-10', NOW)).toBe('Fast logged');
    expect(FAST_COPY.monthStat('2026-12')).toBe('Fasts in December');
    expect(FAST_COPY.editTitle('Arafah', 'Monday 7 December')).toBe('Monday 7 December');
    expect(GIVING_COPY.editTitle('Sadaqah', 'Sunday 13 December')).toBe('Sadaqah, Sunday 13 December');
    expect(sameDayText(act('a', '2026-12-14'), NOW)).toBe(
      'You logged Monday or Thursday for today. Open it to change it, or log a second fast if you meant to.'
    );
  });
});

describe('useToday (review-m3 note 13)', () => {
  afterEach(() => jest.useRealTimers());

  it('moves on to the new day just after midnight', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 14, 23, 59, 50) });
    const { result, unmount } = await renderHook(() => useToday());
    expect(result.current).toBe('2026-12-14');
    await act(async () => jest.advanceTimersByTime(15_000));
    expect(result.current).toBe('2026-12-15');
    await unmount();
  });
});
