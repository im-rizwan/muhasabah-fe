import type { TodayPrayerTimes, PrayerTimesConfig } from '@/api/prayer-times';
import type { RoutineItem, RoutineSpan } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { coveredOn, makePlan, type PlanInput } from '../plan';
import type { HabitReminder } from '../fit';
import { atLevel } from '../levels';
import { DEFAULTS, type ReminderSettings } from '../settings';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined, clear: () => undefined }) }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/** Tuesday 22 December 2026, 07:30: before any of the day's. */
const TODAY = '2026-12-22';
const NOW = new Date(2026, 11, 22, 7, 30);
const CONFIG = { id: 'c', calculationMode: 'MANUAL', apiMethod: null, asrMethod: null, manualFajr: '05:45', manualZuhr: '12:21', manualAsr: '15:03', manualMaghrib: '17:30', manualIsha: '18:56', fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 0, lastFetchedAt: null } as PrayerTimesConfig;
const ALL = [0, 1, 2, 3, 4, 5, 6];
const span = (over: Partial<RoutineSpan> = {}): RoutineSpan => ({ startDate: '2026-12-01', endDate: null, unit: 'TIMES', target: 1, days: ALL, prayers: [], steps: [], ...over });
const habit = (id: string, name: string, over: Partial<RoutineItem>, size: Partial<RoutineSpan> = {}): RoutineItem => ({ id, kind: 'CUSTOM', name, refId: null, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z', spans: [span(size)], ...over });
const WATER = habit('w', 'Drink water', { kind: 'FOOD' }, { unit: 'COUNT', target: 16, word: 'glasses' });
const TABLETS = habit('t', 'Tablets', {}, { unit: 'COUNT', target: 3, word: 'tablets' });
const WITR = habit('v', 'Witr', { kind: 'OTHER_PRAYER', part: 'EVENING' });
const FAST = habit('f', 'Fast', { kind: 'FASTING' }, { days: [1, 4] });
const SUGAR = habit('s', 'No sugar', { kind: 'FOOD' });
const QURAN = habit('q', 'Quran', { kind: 'QURAN' }, { unit: 'PAGES', target: 2 });

const day = (over: Partial<DaySummary> = {}) => ({ date: TODAY, dailyPrayers: [], routine: [], quran: [], dhikr: [], otherPrayers: [], fasting: [], charity: [], islamicStudy: [], fitness: [], skills: [], nutrition: [], sleep: [], fitrahPractices: [], ...over }) as unknown as DaySummary;
const drunk = (amount: number, itemId = 'w') => day({ routine: [{ itemId, date: TODAY, amount, unit: 'COUNT', steps: [] }] });
const input = (routine: RoutineItem[], habits: Record<string, HabitReminder>, over: Partial<PlanInput> = {}, settings: Partial<ReminderSettings> = {}): PlanInput => ({
  now: NOW, owner: 'me', place: { latitude: null, longitude: null, timezone: null }, config: CONFIG, times: null as TodayPrayerTimes | null, routine, today: day(), done: [], skipped: [], settings: { ...DEFAULTS, on: true, habits, ...settings }, ...over,
});
const about = (of: PlanInput, id: string, date = TODAY) => makePlan(of).items.filter((i) => i.id.startsWith(`${date}/habit/${id}`) && i.away[0] === 0).sort((a, b) => (a.at < b.at ? -1 : 1));
const minutes = (at: string) => Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16));

describe('through the day', () => {
  it('nudges a few times, clear of the prayers and of quiet hours, and says how far they are', () => {
    const of = input([WATER], { w: { way: 'SPREAD' } }, { today: drunk(5) });
    const all = makePlan(of).items.filter((i) => i.at.startsWith(TODAY));
    const nudges = about(of, 'w');
    // 5 of 16: past the first quarter already, so that one doesn't come
    expect(nudges.map((n) => n.id.slice(-1))).toEqual(['1', '2', '3']);
    expect(nudges[0]).toMatchObject({ title: 'Drink water', body: '5 of 16 glasses so far. A good time for some more?' });
    expect(nudges[0]!.actions).toEqual([{ id: 'add:1', title: '+1 glass' }, { id: 'add:3', title: '+3 glasses' }, { id: 'skip', title: 'Enough today' }]);
    expect(nudges[0]!.said).toEqual({ 'add:1': '1 glass logged', 'add:3': '3 glasses logged' });
    for (const n of nudges) for (const other of all) if (other.id !== n.id && !other.id.includes('/habit/')) expect(Math.abs(minutes(n.at) - minutes(other.at))).toBeGreaterThanOrEqual(15);
    for (const n of nudges) expect(minutes(n.at) >= 8 * 60 && minutes(n.at) <= 21 * 60).toBe(true);
    // However far behind, never a day's worth of water in one press
    const adds = (level: 'one' | 'steady') => about(input([WATER], { w: { way: 'SPREAD' } }, {}, atLevel(level, DEFAULTS)), 'w').map((n) => n.actions.map((a) => a.id).join());
    expect(new Set([...adds('steady'), ...adds('one')])).toEqual(new Set(['add:1,add:4,skip']));
    // One line in the phone's list, whichever came last
    expect(new Set(nudges.map((n) => n.tag)).size).toBe(1);
  });

  it('is quiet once they are there or ahead, and never asks about it again in the evening', () => {
    expect(about(input([WATER], { w: { way: 'SPREAD' } }, { today: drunk(16) }), 'w')).toEqual([]);
    expect(about(input([WATER], { w: { way: 'SPREAD' } }, { today: drunk(12) }), 'w')).toHaveLength(1);
    const { items } = makePlan(input([WATER, QURAN], { w: { way: 'SPREAD' } }));
    expect(items.find((i) => i.id === `${TODAY}/evening`)!.body).toBe('Quran, 2 pages. Is it done?');
  });

  it('stops for the day at "Enough today", and tells the phone which of today’s are settled', () => {
    expect(about(input([WATER], { w: { way: 'SPREAD' } }, { skipped: [`${TODAY}/habit/w`] }), 'w')).toEqual([]);
    expect(coveredOn(TODAY, input([WATER], { w: { way: 'SPREAD' } }, { today: drunk(8) }))).toEqual([`${TODAY}/habit/w/nudge/0`, `${TODAY}/habit/w/nudge/1`]);
  });

  it('comes as often as the level someone chose says', () => {
    const count = (level: 'one' | 'steady' | 'always') => about(input([WATER], { w: { way: 'SPREAD' } }, {}, atLevel(level, DEFAULTS)), 'w').length;
    expect([count('one'), count('steady')]).toEqual([2, 4]);
    expect(count('always')).toBeGreaterThan(4);
  });

  it('says nothing of food or drink before Maghrib on a day of fasting', () => {
    const maghrib = 17 * 60 + 30;
    // A Thursday fast in the routine, one that is logged today, and Ramadan (which begins in February 2027)
    const thursday = about(input([WATER, FAST], { w: { way: 'SPREAD' } }), 'w', '2026-12-24');
    const logged = about(input([WATER], { w: { way: 'SPREAD' } }, { today: day({ fasting: [{ id: 'x' }] as never }) }), 'w');
    const ramadan = about(input([WATER], { w: { way: 'SPREAD' } }, { now: new Date(2027, 1, 15, 7, 30), today: null }), 'w', '2027-02-16');
    for (const nudges of [thursday, logged, ramadan]) {
      expect(nudges.length).toBeGreaterThan(0);
      for (const n of nudges) expect(minutes(n.at)).toBeGreaterThan(maghrib);
    }
    // Steps walked are another matter
    const steps = habit('p', 'Walk', { kind: 'MOVEMENT' }, { unit: 'WALKED', target: 8000 });
    expect(minutes(about(input([steps, FAST], { p: { way: 'SPREAD' } }), 'p', '2026-12-24')[0]!.at)).toBeLessThan(maghrib);
  });

  it('gives nothing away for someone who keeps it private', () => {
    const [first] = about(input([WATER], { w: { way: 'SPREAD' } }, { today: drunk(5) }, { discreet: true }), 'w');
    expect(first).toMatchObject({ title: 'Muhasabah', body: 'A moment for you', said: { 'add:1': 'Saved' } });
    expect(JSON.stringify([first!.title, first!.body, first!.actions, first!.said])).not.toMatch(/glass|water|16/i);
  });
});

describe('at set times', () => {
  const three: HabitReminder = { way: 'TIMES', at: ['20:00', '08:00', '14:00'] };
  it('asks for one share at each, and never for one that was missed as well', () => {
    const doses = about(input([TABLETS], { t: three }), 't');
    expect(doses.map((d) => d.at.slice(11))).toEqual(['08:00', '14:00', '20:00']);
    for (const d of doses) expect(d.actions[0]).toEqual({ id: 'add:1', title: 'Done' });
    expect(doses[1]!.body).toBe('Time for 1 tablet.');
    // The first is taken: the second says so
    const after = about(input([TABLETS], { t: three }, { today: drunk(1, 't') }), 't');
    expect(after.map((d) => [d.at.slice(11), d.body])).toEqual([['14:00', 'Time for 1 tablet. 1 of 3 tablets so far.'], ['20:00', 'Time for 1 tablet. 1 of 3 tablets so far.']]);
    // Each stays in the phone's list until it is answered
    expect(new Set(doses.map((d) => d.tag)).size).toBe(3);
  });
  it('with one time is the question there always was', () => {
    expect(about(input([QURAN], { q: { way: 'TIMES', at: ['18:40'] } }), 'q')).toMatchObject([{ id: `${TODAY}/habit/q`, body: 'Quran, 2 pages. Is it done?' }]);
  });
});

describe('beside a prayer, and before a fast', () => {
  it('comes after that prayer’s own question', () => {
    const [witr] = about(input([WITR], { v: { way: 'PRAYER', after: ['ISHA'] } }), 'v');
    expect(witr!.at).toBe(`${TODAY}T19:51`);
  });
  it('goes back to the evening where quiet hours cover all of it', () => {
    const late = { ...CONFIG, manualIsha: '23:10' };
    const { items } = makePlan(input([WITR], { v: { way: 'PRAYER', after: ['ISHA'] } }, { config: late }));
    expect(items.filter((i) => i.id.startsWith(`${TODAY}/habit/v`))).toEqual([]);
    expect(items.find((i) => i.id === `${TODAY}/evening`)!.body).toBe('Witr. Is it done?');
  });
  it('speaks of a fast the evening before, not in Ramadan, and leaves out one they say no to', () => {
    const eves = (over: Partial<PlanInput> = {}) => makePlan(input([FAST], { f: { way: 'EVE' } }, over)).items.filter((i) => i.id.endsWith('/eve'));
    // Thursday 24 and Monday 28 December
    expect(eves().slice(0, 2).map((i) => i.at.slice(0, 10))).toEqual(['2026-12-23', '2026-12-27']);
    expect(eves()[0]!.body).toContain('Fajr begins at 5:45');
    expect(eves({ skipped: ['2026-12-24/habit/f'] })[0]!.at.slice(0, 10)).toBe('2026-12-27');
    expect(eves({ now: new Date(2027, 1, 12, 7, 30), today: null })).toEqual([]);
  });
});

it('asks about something they stay away from once, when the day is nearly over', () => {
  const always = atLevel('always', DEFAULTS);
  const { items } = makePlan(input([SUGAR], {}, {}, always));
  const today = items.filter((i) => i.at.startsWith(TODAY) && JSON.stringify([i.title, i.body]).includes('No sugar') && !i.id.endsWith('/morning'));
  expect(today.map((i) => i.id)).toEqual([`${TODAY}/evening`]);
  expect(today[0]).toMatchObject({ body: 'No sugar. Did you keep to it today?', actions: [{ id: 'done', title: 'I kept to it' }, { id: 'skip', title: 'Not today' }] });
  expect(makePlan(input([QURAN, SUGAR], {})).items.find((i) => i.id === `${TODAY}/evening`)!.body).toBe('Still open today: Quran. No sugar. Did you keep to it today?');
});

it('sends nothing for one that was switched off, and nothing extra for one without a way', () => {
  const off = makePlan(input([QURAN], { q: { way: 'OFF' } })).items;
  expect(JSON.stringify(off)).not.toContain('Quran');
  expect(about(input([WATER], {}), 'w')).toEqual([]);
});
