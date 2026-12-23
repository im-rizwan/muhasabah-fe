import type { Goal, RoutineItem, RoutineSpan } from '@/api/routine';
import { draftOfStarter, draftProblem, periodGoal, planOf } from '../draft';
import { emptyGoal, endFor, settle } from '../goalDraft';
import { amountWords, cutSpans, daysWords, doneOf, goalsForToday, goalState, goalWords, kindTarget, milestonesAt, nextSize, nextWords, pauseFrom, planFrom, progressWords, resumeFrom, routineOn, timeLeft } from '../logic';
import { STARTERS } from '../starters';

const ALL = [0, 1, 2, 3, 4, 5, 6];
const span = (startDate: string, endDate: string | null, target = 1): RoutineSpan => ({ startDate, endDate, unit: 'PAGES', target, days: ALL, prayers: [], steps: [] });
const dates = (spans: RoutineSpan[]) => spans.map((s) => [s.startDate, s.endDate, s.target]);
const item = (over: Partial<RoutineItem>): RoutineItem => ({ id: 'a', kind: 'QURAN', name: 'Quran', refId: null, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z', spans: [span('2026-12-01', null)], ...over });
const goal = (over: Partial<Goal>): Goal => ({
  id: 'g', kind: 'KEEP', title: 'Quran', itemId: 'a', unit: null, target: 25, startDate: '2026-12-01', endDate: '2026-12-30', endedOn: null, steps: [], createdAt: '2026-12-01T00:00:00.000Z', value: 9, reachedOn: null,
  milestones: milestonesAt(25).map((at) => ({ at, title: null, reachedOn: at <= 9 ? '2026-12-09' : null })), ...over,
});

describe('a plan over time (the server’s own rules)', () => {
  it('grows from a day on and leaves the past alone', () => {
    expect(dates(planFrom([span('2026-12-01', null)], '2026-12-10', { ...span('', null), target: 2 }))).toEqual([['2026-12-01', '2026-12-09', 1], ['2026-12-10', null, 2]]);
    expect(dates(planFrom([span('2026-12-10', null)], '2026-12-10', { ...span('', null), target: 2 }))).toEqual([['2026-12-10', null, 2]]);
  });
  it('pauses and goes on, twice over without change', () => {
    const paused = pauseFrom([span('2026-12-01', null)], '2026-12-10');
    expect(dates(paused)).toEqual([['2026-12-01', '2026-12-09', 1]]);
    expect(pauseFrom(paused, '2026-12-10')).toEqual(paused);
    const on = resumeFrom(paused, '2026-12-12');
    expect(dates(on)).toEqual([['2026-12-01', '2026-12-09', 1], ['2026-12-12', null, 1]]);
    expect(resumeFrom(on, '2026-12-12')).toEqual(on);
  });
  it('remembers the size of one paused on the day it began', () => {
    const paused = pauseFrom([span('2026-12-10', null, 4)], '2026-12-10');
    expect(dates(paused)).toEqual([['2026-12-10', '2026-12-09', 4]]);
    expect(dates(resumeFrom(paused, '2026-12-10'))).toEqual([['2026-12-10', null, 4]]);
  });
  it('drops what was planned after the cut', () => {
    expect(dates(cutSpans([span('2026-12-01', '2026-12-09'), span('2026-12-10', null)], '2026-12-05'))).toEqual([['2026-12-01', '2026-12-04', 1]]);
  });
});

it('puts amounts and days in words', () => {
  expect([amountWords({ unit: 'PAGES' }, 1), amountWords({ unit: 'COUNT' }, 1000), amountWords({ unit: 'STEPS' }, 4)]).toEqual(['1 page', '1,000 times', '4 adhkar']);
  expect([daysWords(ALL), daysWords([1, 4]), daysWords([5]), daysWords([1, 2, 3, 4, 5]), daysWords([0, 1, 3])]).toEqual(['Every day', 'Mondays and Thursdays', 'Fridays', 'Monday to Friday', 'Mon, Wed, Sun']);
  const s = { ...span('', null, 20), unit: 'MINUTES' as const };
  expect([0, 5, 20, 45].map((amount) => progressWords({ span: s, amount, target: 20 }))).toEqual(['20 minutes', '5 of 20 minutes', '20 minutes', '45 minutes']);
});

it('sorts the day by its parts, and leaves the five prayers to their own card', () => {
  const rows = routineOn([item({ id: 'e', part: 'EVENING' }), item({ id: 'd' }), item({ id: 'p', kind: 'PRAYERS' }), item({ id: 'm', part: 'MORNING', sortOrder: 9 }), item({ id: 'later', spans: [span('2026-12-20', null)] })], '2026-12-14', undefined);
  expect(rows.map((r) => r.item.id)).toEqual(['m', 'd', 'e']);
});

it('finds the next size up and down', () => {
  expect([nextSize('PAGES', 1, 'up'), nextSize('PAGES', 3, 'down'), nextSize('PAGES', 1, 'down'), nextSize('TIMES', 1, 'up')]).toEqual([2, 2, null, null]);
});

describe('goals', () => {
  it('leaves room for hard days', () => {
    expect([1, 3, 7, 14, 30].map((n) => kindTarget(n, 'QURAN'))).toEqual([1, 3, 6, 11, 24]);
  });
  it('never says that fewer of the five prayers is enough', () => {
    expect([1, 7, 30].map((n) => kindTarget(n, 'PRAYERS'))).toEqual([1, 7, 30]);
  });
  it('says how far, what is next and what is left', () => {
    expect(goalWords(goal({}))).toBe('9 of 25 days');
    expect(nextWords(goal({}))).toBe('4 more days to halfway');
    expect(timeLeft(goal({}), '2026-12-30')).toBe('Last day today');
    expect(timeLeft(goal({}), '2026-12-29')).toBe('1 day left');
  });
  it('knows where each one stands', () => {
    expect(goalState(goal({}), '2026-12-14')).toBe('open');
    expect(goalState(goal({}), '2026-12-31')).toBe('over');
    expect(goalState(goal({ endedOn: '2026-12-10' }), '2026-12-14')).toBe('letGo');
    expect(goalState(goal({ reachedOn: '2026-12-10', endedOn: '2026-12-11' }), '2026-12-31')).toBe('reached');
  });
  it('shows Today what just finished, then what is closest', () => {
    const far = goal({ id: 'far', value: 0 });
    const near = goal({ id: 'near', value: 12 });
    const reached = goal({ id: 'reached', reachedOn: '2026-12-13' });
    const longAgo = goal({ id: 'old', reachedOn: '2026-12-02' });
    expect(goalsForToday([far, near, longAgo, reached], '2026-12-14').map((g) => g.id)).toEqual(['reached', 'near']);
  });
  it('fills in the number of days and the name until the person changes them', () => {
    const quran = item({});
    const d = settle({ ...emptyGoal('KEEP', '2026-12-14'), itemIds: ['a'] }, [quran]);
    expect([d.title, d.target, d.endDate]).toEqual(['Quran for a month', 24, '2027-01-12']);
    expect(settle({ ...d, title: 'Mine', ownTitle: true, target: 30, ownTarget: true, endDate: endFor('week', d.startDate, null) }, [quran])).toMatchObject({ title: 'Mine', target: 7 });
  });
});

describe('what a routine starts with', () => {
  it('is ready to save, but for the ones left to write', () => {
    for (const s of STARTERS) {
      const problem = draftProblem(draftOfStarter(s));
      expect([s.id, problem?.field ?? null]).toEqual([s.id, s.own ? 'name' : null]);
    }
  });
  it('comes with a goal when it is tried for a while', () => {
    const quran = draftOfStarter(STARTERS.find((s) => s.id === 'quran')!, [], 'month');
    expect(periodGoal(quran, 'a', '2026-12-14', '')).toMatchObject({ kind: 'KEEP', itemIds: ['a'], target: 24, endDate: '2027-01-12' });
    const fast = draftOfStarter(STARTERS.find((s) => s.id === 'fast')!, [], 'fortnight');
    expect(periodGoal(fast, 'a', '2026-12-14', '')).toMatchObject({ target: 3 });
    expect(periodGoal({ ...quran, period: 'none' }, 'a', '2026-12-14', '')).toBeNull();
  });
  it('counts a list by its steps', () => {
    const list = draftOfStarter(STARTERS.find((s) => s.id === 'list')!);
    expect(planOf({ ...list, steps: [{ id: 'a', name: 'a', count: 1, refId: null }] })).toMatchObject({ target: 1, unit: 'STEPS' });
  });
});

describe('how much of today is done', () => {
  const row = (planned: boolean, kept: boolean) => ({ credit: { planned, kept } }) as Parameters<typeof doneOf>[0][number];
  it('counts what is asked, as Rhythm does: something extra is a gift, not a part of the sum', () => {
    expect(doneOf([row(true, true), row(true, false), row(false, true), row(false, false)])).toEqual({ done: 1, of: 2 });
  });
  it('says nothing of a day nothing is asked on, whatever was done', () => {
    expect(doneOf([row(false, true), row(false, false)])).toEqual({ done: 0, of: 0 });
  });
});
