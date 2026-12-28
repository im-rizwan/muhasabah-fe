import type { DaySummary } from '@/api/tracking-summary';
import { alsoTodayRows, loggedAnything } from '../also-today';
import { addDays, dayOf, firstName, greeting, isFriday, localDay, longDay } from '../date';

describe('days on the device', () => {
  it('formats and moves local days across months and years', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(dayOf('2026-12-14T00:00:00.000Z')).toBe('2026-12-14');
  });

  it('words the overline as the design does', () => {
    expect(longDay('2026-12-14')).toBe('Monday 14 December');
    expect(isFriday('2026-12-18')).toBe(true);
    expect(isFriday('2026-12-14')).toBe(false);
  });

  it('greets by the hour and the first name', () => {
    expect(greeting(new Date(2026, 11, 14, 8))).toBe('Good morning');
    expect(greeting(new Date(2026, 11, 14, 14))).toBe('Good afternoon');
    expect(greeting(new Date(2026, 11, 14, 20))).toBe('Good evening');
    expect(firstName('  Aisha Rahman ')).toBe('Aisha');
    expect(firstName('')).toBeNull();
    expect(firstName(null)).toBeNull();
  });
});

const empty: DaySummary = {
  date: '2026-12-14',
  dailyPrayers: [],
  otherPrayers: [],
  quran: [],
  dhikr: [],
  fasting: [],
  charity: [],
  islamicStudy: [],
  skills: [],
  fitness: [],
  nutrition: [],
  sleep: [],
  fitrahPractices: [],
  tasks: [],
  intentions: [],
};

describe('Also today', () => {
  it('words Quran and Dhikr as TD-Today, adding up the day', () => {
    const rows = alsoTodayRows({
      ...empty,
      quran: [{ id: 'q', surahName: 'Al-Kahf', surahNumber: 18, versesCount: 10 }],
      dhikr: [
        { id: 'a', count: 33, dhikrType: { id: 'i', name: 'Istighfar' } },
        { id: 'b', count: 67, dhikrType: { id: 'i', name: 'Istighfar' } },
      ],
    });
    expect(rows).toEqual([
      { id: 'quran', icon: 'quran', title: 'Quran', subtitle: 'Al-Kahf · 10 verses read' },
      { id: 'dhikr', icon: 'dhikr', title: 'Dhikr', subtitle: 'Istighfar · 100' },
    ]);
  });

  it('a first day has no rows, and a sleep reads as hours', () => {
    expect(alsoTodayRows(empty)).toEqual([]);
    const [sleep] = alsoTodayRows({ ...empty, sleep: [{ id: 's', bedtime: '2026-12-13T22:30:00Z', wakeupTime: '2026-12-14T05:45:00Z' }] });
    expect(sleep).toMatchObject({ id: 'sleep', subtitle: '7 h 15 min' });
  });

  it('anything logged (not a held intention) counts for the return banner', () => {
    expect(loggedAnything(empty)).toBe(false);
    expect(loggedAnything({ ...empty, intentions: [{ id: 'h', intentionId: 'i' }] })).toBe(false);
    // Where a habit with a number a week stands isn't one either: with one of those, nobody was ever welcomed back
    expect(loggedAnything({ ...empty, weeks: [{ itemId: 'gym', before: 0, after: 6, due: 3 }] } as typeof empty)).toBe(false);
    expect(loggedAnything({ ...empty, tasks: [{ id: 't', title: 'Call home' }] })).toBe(true);
  });
});
