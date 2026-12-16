import type { DailyPrayerLog, QuranLog, ReferenceRow, Surah } from '@/api/worship';
import { memoryStorage } from '@/services/kv-storage';
import { actLogOf, FAST_COPY, GIVING_COPY, groupActs, showingCaption } from '../acts';
import {
  canLogOn,
  dayHeading,
  dayWithToday,
  lastSevenDays,
  monthRange,
  oldestLogDay,
  shiftMonth,
  shortDayValue,
  shownMonths,
  weekStart,
} from '../dates';
import {
  __setDhikrStorageForTests,
  beadPositions,
  chipTypes,
  countError,
  litBeads,
  parseCount,
  readUnsavedCount,
  roundsCaption,
  saveLabel,
  writeUnsavedCount,
} from '../dhikr';
import { __resetHijriForTests, hijriMonthName, hijriMonthSoFar, hijriSpan, tabularHijri, toHijri } from '../hijri';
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
  salahRows,
  shortTime,
  statusIdFor,
} from '../salah';
import { dayWord, typedSaveLabel } from '../ui/DhikrCountSheet';
import { sameDayText } from '../ui/ActSheet';
import { chooseType, EMPTY_OTHER_PRAYER } from '../ui/OtherPrayerSheet';
import { editTitle } from '../ui/QuranSheets';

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

  it('gives the DayStrip the last seven days, today last', () => {
    const days = lastSevenDays(NOW);
    expect(days).toHaveLength(7);
    expect(days[6]).toMatchObject({ value: '2026-12-14', weekday: 'Mon', date: '14', today: true, label: 'Mon 14 December, today' });
    expect(days[0].value).toBe('2026-12-08');
  });
});

describe('hijri', () => {
  afterEach(() => __resetHijriForTests());

  it('reads Umm al-Qura from the platform, with the tabular calendar as a fallback', () => {
    expect(toHijri(new Date(2026, 1, 18))).toEqual({ year: 1447, month: 9, day: 1 });
    expect(tabularHijri(new Date(2026, 1, 18))).toEqual({ year: 1447, month: 9, day: 1 });
    expect(hijriMonthName(7)).toBe('Rajab');
  });

  it('finds the Hijri month so far, and the months a Gregorian month spans', () => {
    expect(hijriMonthSoFar('2026-12-16')).toEqual({ startDate: '2026-12-10', endDate: '2026-12-16', month: 7, year: 1448 });
    expect(hijriSpan(new Date(2026, 11, 1), new Date(2026, 11, 31))).toBe('Jumada al-Akhirah to Rajab 1448');
  });
});

describe('salah', () => {
  const statuses: ReferenceRow[] = [
    { id: 's1', name: 'PRAYED_ON_TIME', label: 'Prayed on time', sortOrder: 1 },
    { id: 's2', name: 'PRAYED_LATE', label: 'Prayed late', sortOrder: 2 },
    { id: 's3', name: 'QADA', label: 'Made up', sortOrder: 3 },
    { id: 's4', name: 'MISSED', label: 'Missed', sortOrder: 4 },
  ];
  const times = { date: '2026-12-14', fajr: '05:37', zuhr: '12:32', asr: '15:41', maghrib: '18:03', isha: '19:31' };

  it('maps statuses both ways', () => {
    expect(statusIdFor('later', statuses)).toBe('s2');
    expect(statusIdFor('upcoming', statuses)).toBeUndefined();
  });

  it('shows logged prayers, upcoming ones today and open ones otherwise', () => {
    const logs: DailyPrayerLog[] = [{ id: 'a', prayerName: 'FAJR', prayerStatusId: 's2', date: '2026-12-14' }];
    const rows = salahRows('2026-12-14', logs, statuses, times, NOW);
    expect(rows.map((r) => [r.name, r.time, r.status])).toEqual([
      ['Fajr', '5:37', 'later'],
      ['Dhuhr', '12:32', 'upcoming'],
      ['Asr', '15:41', 'upcoming'],
      ['Maghrib', '18:03', 'upcoming'],
      ['Isha', '19:31', 'upcoming'],
    ]);
    expect(salahRows('2026-12-13', [], statuses, times, NOW).every((r) => r.status === 'open')).toBe(true);
  });

  it('shows Jumu’ah on a Friday unless Dhuhr was logged', () => {
    expect(salahRows('2026-12-11', [], statuses, times, NOW)[1].name).toBe('Jumu’ah');
    const zuhr: DailyPrayerLog[] = [{ id: 'z', prayerName: 'ZUHR', prayerStatusId: 's1', date: '2026-12-11' }];
    expect(salahRows('2026-12-11', zuhr, statuses, times, NOW)[1]).toMatchObject({ name: 'Dhuhr', status: 'prayed' });
  });

  it('words other prayers', () => {
    expect(shortTime('05:07:00')).toBe('5:07');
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
    expect(surahMeta(surahs[0])).toBe('The Cave · 110 verses · Juz 15–16');
    expect(surahMeta(surahs[2])).toBe('The Sovereignty · 30 verses · Juz 29');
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
  it('fills 33 beads, then starts again', () => {
    expect(litBeads(0)).toBe(0);
    expect(litBeads(21)).toBe(21);
    expect(litBeads(33)).toBe(33);
    expect(litBeads(34)).toBe(1);
    const beads = beadPositions(272, 14);
    expect(beads).toHaveLength(33);
    expect(beads[0].x).toBeCloseTo(136);
    expect(beads[0].y).toBeCloseTo(14);
  });

  it('counts rounds in words', () => {
    expect(roundsCaption(21)).toBe('Tap the circle to count');
    expect(roundsCaption(33)).toBe('One round of 33');
    expect(roundsCaption(100)).toBe('Three rounds of 33');
    expect(roundsCaption(33 * 20)).toBe('20 rounds of 33');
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
    expect(readUnsavedCount()).toEqual({ typeId: null, count: 0 });
    writeUnsavedCount({ typeId: 't', count: 21 });
    expect(readUnsavedCount()).toEqual({ typeId: 't', count: 21 });
    writeUnsavedCount({ typeId: null, count: 0 });
    expect(readUnsavedCount()).toEqual({ typeId: null, count: 0 });
    __setDhikrStorageForTests(null);
  });
});

describe('fasts and giving', () => {
  const act = (id: string, date: string, typeName = 'Monday or Thursday') => ({ id, date, typeId: 't', typeName });

  it('groups by this week, the rest of this month, then older months', () => {
    const groups = groupActs([act('a', '2026-12-14'), act('b', '2026-12-03'), act('c', '2026-12-10'), act('d', '2026-11-20')], NOW);
    expect(groups.map((g) => [g.title, g.items.map((i) => i.id)])).toEqual([
      ['This week', ['a']],
      ['Earlier in December', ['c', 'b']],
      ['November', ['d']],
    ]);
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
