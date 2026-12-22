import type { RoutineEntry, RoutineItem, RoutineSpan } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { creditDay, spanOn } from '../credit';

const DAY = '2026-12-14'; // a Monday
const span = (over: Partial<RoutineSpan> = {}): RoutineSpan => ({ startDate: '2026-12-01', endDate: null, unit: 'PAGES', target: 2, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [], ...over });
const item = (kind: RoutineItem['kind'], over: Partial<RoutineSpan> = {}, refId: string | null = null): RoutineItem => ({
  id: 'a', kind, name: 'x', refId, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z', spans: [span(over)],
});
const day = (over: Partial<DaySummary> = {}): DaySummary => ({
  date: DAY, dailyPrayers: [], otherPrayers: [], quran: [], dhikr: [], fasting: [], charity: [], islamicStudy: [], skills: [], fitness: [], nutrition: [], sleep: [], fitrahPractices: [], tasks: [], intentions: [], routine: [], ...over,
});
const entry = (over: Partial<RoutineEntry> = {}): RoutineEntry => ({ itemId: 'a', date: DAY, amount: 0, unit: 'PAGES', steps: [], ...over });
const named = (id: string) => ({ id, name: id });

it('covers only the days of its spans', () => {
  const it_ = { spans: [span({ endDate: '2026-12-05' }), span({ startDate: '2026-12-10', target: 5 })] };
  expect(spanOn(it_, '2026-11-30')).toBeNull();
  expect(spanOn(it_, '2026-12-05')?.target).toBe(2);
  expect(spanOn(it_, '2026-12-07')).toBeNull();
  expect(spanOn(it_, '2027-01-01')?.target).toBe(5);
});

it('adds what was ticked to what was logged, in the same unit', () => {
  const verses = item('QURAN', { unit: 'VERSES', target: 12 });
  const summary = day({ quran: [{ id: 'q', surahName: '', surahNumber: 1, versesCount: 10 }], routine: [entry({ unit: 'VERSES', amount: 2 })] });
  expect(creditDay(verses, DAY, summary)).toMatchObject({ amount: 12, logged: 10, kept: true });
  // Pages can't be told from verses, so a log doesn't fill them in
  expect(creditDay(item('QURAN'), DAY, summary)).toMatchObject({ amount: 0, logged: 0, kept: false });
});

it('leaves out an amount ticked in another unit', () => {
  expect(creditDay(item('QURAN', { unit: 'MINUTES' }), DAY, day({ routine: [entry({ amount: 5 })] }))).toMatchObject({ amount: 0, kept: false });
});

it('counts one kind of dhikr, or any', () => {
  const dhikr = [{ id: '1', count: 60, dhikrType: named('i') }, { id: '2', count: 40, dhikrType: named('s') }];
  expect(creditDay(item('DHIKR', { unit: 'COUNT', target: 100 }, 'i'), DAY, day({ dhikr }))).toMatchObject({ amount: 60, kept: false });
  expect(creditDay(item('DHIKR', { unit: 'COUNT', target: 100 }), DAY, day({ dhikr }))).toMatchObject({ amount: 100, kept: true });
  // "Morning adhkar", done or not: some dhikr logged in the day doesn't say it was done
  expect(creditDay(item('DHIKR', { unit: 'TIMES', target: 1 }), DAY, day({ dhikr }))).toMatchObject({ amount: 0 });
});

it('ticks a step whose dhikr was logged often enough', () => {
  const steps = [{ id: 'a', name: 'a', count: 33, refId: 's' }, { id: 'b', name: 'b', count: 33, refId: 'i' }, { id: 'c', name: 'c', count: 1, refId: null }];
  const list = item('DHIKR', { unit: 'STEPS', target: 3, steps });
  const summary = day({ dhikr: [{ id: '1', count: 33, dhikrType: named('s') }, { id: '2', count: 10, dhikrType: named('i') }], routine: [entry({ unit: 'STEPS', steps: ['c'] })] });
  expect(creditDay(list, DAY, summary)).toMatchObject({ steps: ['a', 'c'], logged: 1, amount: 2, kept: false });
});

it('counts the chosen prayers that were prayed, Jumu’ah as Dhuhr', () => {
  const prayer = (id: string, prayerName: 'FAJR' | 'JUMMAH' | 'ISHA', name: 'PRAYED_ON_TIME' | 'MISSED') => ({ id, prayerName, prayerStatusId: name, prayerStatus: { id: name, name }, date: DAY, notes: null });
  const summary = day({ dailyPrayers: [prayer('1', 'FAJR', 'MISSED'), prayer('2', 'JUMMAH', 'PRAYED_ON_TIME'), prayer('3', 'ISHA', 'PRAYED_ON_TIME')] });
  expect(creditDay(item('PRAYERS', { unit: 'PRAYERS', target: 2, prayers: ['FAJR', 'ZUHR'] }), DAY, summary)).toMatchObject({ amount: 1, kept: false });
});

it('knows the days it falls on', () => {
  expect(creditDay(item('FASTING', { unit: 'TIMES', target: 1, days: [1, 4] }), DAY, day())?.planned).toBe(true);
  expect(creditDay(item('FASTING', { unit: 'TIMES', target: 1, days: [1, 4] }), '2026-12-15', day())?.planned).toBe(false);
});

it('counts only minutes of movement as minutes', () => {
  const fitness = [{ id: '1', quantity: 20, quantityUnit: 'minutes', fitnessActivity: named('w') }, { id: '2', quantity: 5, quantityUnit: 'km', fitnessActivity: named('w') }];
  expect(creditDay(item('MOVEMENT', { unit: 'MINUTES', target: 15 }), DAY, day({ fitness }))).toMatchObject({ amount: 20, kept: true });
  expect(creditDay(item('MOVEMENT', { unit: 'TIMES', target: 1 }), DAY, day({ fitness }))).toMatchObject({ amount: 2 });
});
