import type { Goal, RoutineItem } from '@/api/routine';
import type { InsightArea, RangeInsights } from '@/api/rhythm';
import { eachDay } from '../dates';
import { nextSteps, type NextInput } from '../next';
import { headline, kpis, passedDays, trend } from '../numbers';
import { presetOptions, presetRange } from '../ranges';
import { buildReport } from '../reports';
import { dayMap } from '../shades';
import { EVERYTHING, keptBetween, reachedIn, shareLevel, showName, statesOf, tidy, wholeOf, type Show, type ShowContext } from '../show';
import { wins } from '../wins';
import { decemberInsights, emptyInsights } from '../__testutils__/insights';

const today = '2026-12-14';
const range = { start: '2026-12-01', through: today, end: '2026-12-31' };

const quran: RoutineItem = {
  id: 'q', kind: 'QURAN', name: 'Quran', refId: null, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-11-01T00:00:00.000Z',
  spans: [{ startDate: '2026-11-01', endDate: null, unit: 'PAGES', target: 2, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] }],
};
const five: RoutineItem = { ...quran, id: 'p', kind: 'PRAYERS', name: 'The five prayers', spans: [{ ...quran.spans[0]!, unit: 'PRAYERS', target: 5, prayers: ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] }] };
const goal: Goal = {
  id: 'g', kind: 'REACH', title: '100 pages: Quran', itemId: 'q', unit: 'PAGES', target: 100, startDate: '2026-11-01', endDate: null, endedOn: null, steps: [], createdAt: '2026-11-01T00:00:00.000Z', value: 47, reachedOn: null,
  milestones: [{ at: 25, title: null, reachedOn: '2026-12-04' }, { at: 50, title: null, reachedOn: null }, { at: 75, title: null, reachedOn: null }, { at: 100, title: null, reachedOn: null }],
};

type Row = NonNullable<RangeInsights['routine']>['items'][number];
const row = (id: string, name: string, kind: Row['kind'], keptDays: string[], planned = 13): Row => ({ id, name, kind, unit: kind === 'PRAYERS' ? 'PRAYERS' : 'PAGES', planned, kept: keptDays.length, amount: keptDays.length * 2, keptDays, partDays: [] });

/** December so far, with the days and the routine given. */
function december(days: Record<string, InsightArea[]>, rows: Row[] = []): RangeInsights {
  const kept = (d: string) => rows.filter((r) => r.keptDays.includes(d)).length;
  return {
    ...emptyInsights(range.start, today),
    days: eachDay(range.start, today).filter((d) => days[d] || rows.length).map((date) => ({ date, areas: days[date] ?? [], prayers: 0, quranVerses: 0, tasksDone: 0, routinePlanned: date < today ? rows.length : kept(date), routineKept: kept(date) })),
    routine: { planned: rows.reduce((n, r) => n + r.planned, 0), kept: rows.reduce((n, r) => n + r.kept, 0), items: rows },
  };
}
const ctxOf = (data: RangeInsights, over: Partial<ShowContext> = {}): ShowContext => ({ data, days: dayMap(data.days), items: [quran], goals: [goal], today, ...over });
const mix = (areas: InsightArea[], items: string[] = []): Show => ({ kind: 'mix', areas, items });

describe('what is shown', () => {
  it('shades a share of what was planned, and only all of it is the deepest', () => {
    expect([shareLevel(0, 5), shareLevel(1, 5), shareLevel(2, 5), shareLevel(4, 5), shareLevel(5, 5), shareLevel(1, 0)]).toEqual([0, 1, 2, 3, 4, 0]);
  });

  it('puts areas and things from the routine together on one calendar', () => {
    const data = december({ '2026-12-01': ['prayer', 'quran'], '2026-12-02': ['prayer'] }, [row('q', 'Quran', 'QURAN', ['2026-12-01'])]);
    const both = wholeOf(mix(['prayer'], ['q']), ctxOf(data));
    expect([both.level('2026-12-01'), both.level('2026-12-02'), both.level('2026-12-03')]).toEqual([4, 2, 0]);
    expect(both.words('2026-12-01')).toBe('Prayer and Quran');
    expect(both.words('2026-12-03')).toBe('nothing logged');
  });

  it('names a choice, however long', () => {
    const names = { items: [quran], goals: [goal] };
    expect(showName(EVERYTHING, names)).toBe('Everything');
    expect(showName(mix(['prayer', 'quran']), names)).toBe('Prayer and Quran');
    expect(showName(mix(['prayer', 'quran', 'dhikr', 'health'], ['q']), names)).toBe('Prayer, Quran and 3 more');
    expect(showName({ kind: 'goal', id: 'g' }, names)).toBe('100 pages: Quran');
    expect(tidy(mix([]))).toEqual(EVERYTHING);
  });

  it('draws days ahead, and days before there was an account, as neither full nor empty', () => {
    const states = statesOf(wholeOf(EVERYTHING, ctxOf(december({}))), '2026-12-01', '2026-12-31', today, '2026-12-03');
    expect(states.filter((s) => s.kind === 'before').map((s) => s.day)).toEqual(['2026-12-01', '2026-12-02']);
    expect(states.filter((s) => s.kind === 'ahead')).toHaveLength(17);
  });

  it('counts a day against what was planned that day, and today only once it is done', () => {
    const kept = ['2026-12-01', '2026-12-02', '2026-12-05'];
    expect(keptBetween(ctxOf(december({}, [row('q', 'Quran', 'QURAN', kept)])), 'q', '2026-12-01', today)).toEqual({ kept: 3, planned: 13 });
    expect(keptBetween(ctxOf(december({}, [row('q', 'Quran', 'QURAN', [...kept, today])])), 'q', '2026-12-01', today)).toEqual({ kept: 4, planned: 14 });
    // Fridays only: the days it isn't asked of never count against it
    const fridays = { ...quran, spans: [{ ...quran.spans[0]!, days: [5] }] };
    expect(keptBetween(ctxOf(december({}, [row('q', 'Quran', 'QURAN', ['2026-12-04'])]), { items: [fridays] }), 'q', '2026-12-01', today)).toEqual({ kept: 1, planned: 2 });
  });

  it('lists what was reached in the range, and nothing outside it', () => {
    expect(reachedIn([goal], range).map((r) => [r.what, r.day, r.whole])).toEqual([['A quarter of the way', '2026-12-04', false]]);
    expect(reachedIn([goal], { start: '2026-12-05', through: today })).toEqual([]);
  });
});

describe('the numbers', () => {
  const days = passedDays(range, '2025-01-01');

  it('say how it went in one sentence for each kind of choice', () => {
    const data = december({ '2026-12-01': ['prayer', 'quran'], '2026-12-02': ['prayer'] }, [row('q', 'Quran', 'QURAN', ['2026-12-01', '2026-12-02'])]);
    const ctx = ctxOf(data);
    expect(headline(EVERYTHING, ctx, days)).toBe('You logged something on 2 of 14 days.');
    expect(headline({ kind: 'routine' }, ctx, days)).toBe('You did 2 of the 13 things you planned.');
    expect(headline(mix(['quran']), ctx, days)).toBe('Quran logged on 1 of 14 days.');
    expect(headline(mix([], ['q']), ctx, days)).toBe('Done on 2 of 13 days.');
    expect(headline(mix(['quran', 'prayer']), ctx, days)).toBe('At least one of these on 2 of 14 days.');
    expect(headline(EVERYTHING, ctx, [today])).toBe('You logged something on 0 of 1 day.');
  });

  it('say so when something was done on days it wasn’t planned for', () => {
    const fridays = { ...quran, spans: [{ ...quran.spans[0]!, days: [5] }] };
    const done = ctxOf(december({}, [row('q', 'Quran', 'QURAN', ['2026-12-12', '2026-12-13'])]), { items: [fridays] });
    const weekend = eachDay('2026-12-12', '2026-12-13');
    expect(headline(mix([], ['q']), done, weekend)).toBe('Done on 2 days, none of them planned.');
    expect(headline(mix([], ['q']), ctxOf(december({}, [row('q', 'Quran', 'QURAN', [])]), { items: [fridays] }), weekend)).toBe('No day of it to count here yet.');
    const week = trend(mix([], ['q']), done, { period: 'week', start: '2026-12-07', end: '2026-12-13', through: '2026-12-13', heading: '' } as never, null);
    expect(week.columns.map((c) => [c.height, c.words]).slice(4)).toEqual([[0, '0 of 1 done'], [1, 'Done, though not planned'], [1, 'Done, though not planned']]);
  });

  it('take the server’s count of something whose plan hasn’t been read', () => {
    const data = december({}, [row('q', 'Quran', 'QURAN', ['2026-12-02', '2026-12-05'])]);
    expect(headline(mix([], ['q']), ctxOf(data, { items: [] }), days)).toBe('Done on 2 of 13 days.');
  });

  it('come in pairs, and measure only against what was chosen', () => {
    const data = december({ '2026-12-01': ['prayer'] }, [row('q', 'Quran', 'QURAN', ['2026-12-01'])]);
    for (const show of [EVERYTHING, { kind: 'routine' }, { kind: 'goal', id: 'g' }, mix(['prayer']), mix(['skills']), mix([], ['q']), mix(['prayer', 'quran'])] as Show[]) {
      const list = kpis(show, ctxOf(data), range, null);
      expect(list.length % 2).toBe(0);
      expect(list.length).toBeGreaterThan(1);
    }
    expect(kpis({ kind: 'routine' }, ctxOf(data), range, null)[0]).toMatchObject({ value: '1', of: 'of 13', label: 'Things done' });
    // With no routine, nothing is said about one
    expect(kpis(EVERYTHING, ctxOf(december({ '2026-12-01': ['prayer'] })), range, null).some((k) => /routine/.test(k.label))).toBe(false);
  });

  it('name a whole year’s months by one letter, and a few months in full', () => {
    const ctx = ctxOf(december({ '2026-12-01': ['prayer'] }));
    const year = trend(EVERYTHING, ctx, { period: 'year', start: '2026-01-01', end: '2026-12-31', through: today, heading: '2026' } as never, null);
    expect(year.columns.map((c) => c.label).join('')).toBe('JFMAMJJASOND');
    expect(year.columns[0]!.title).toBe('January 2026');
    const some = trend(EVERYTHING, ctx, { period: 'custom', start: '2026-08-01', end: today, through: today, heading: '' } as never, null);
    expect(some.columns.map((c) => c.label)).toEqual(['Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
  });
});

describe('what to do next', () => {
  const input = (over: Partial<NextInput>): NextInput => ({ data: december({}), days: over.data?.days ?? [], before: undefined, beforeWords: 'in November', items: [quran], goals: [], today, firstDay: null, passed: 14, ...over });
  const all = eachDay('2026-12-01', '2026-12-13');

  it('begins with a small routine when there is none', () => {
    expect(nextSteps(input({ items: [] })).map((n) => n.kind)).toEqual(['start']);
  });

  it('never suggests doing less of the five prayers, however few were kept', () => {
    const data = { ...december({}, [row('p', 'The five prayers', 'PRAYERS', [])]), prayers: { ...decemberInsights().prayers, days: 10, byPrayer: [{ name: 'FAJR' as const, days: 2 }, { name: 'ZUHR' as const, days: 9 }] } };
    const steps = nextSteps(input({ items: [five], data }));
    expect(steps[0]).toMatchObject({ kind: 'prayer', title: 'Look after Fajr first', words: 'Logged on 2 of 14 days. One prayer steadied makes the others easier.' });
    expect(steps.some((s) => s.kind === 'lighter')).toBe(false);
  });

  it('offers a lighter size for something hard, and more of something steady', () => {
    const hard = nextSteps(input({ data: december({}, [row('q', 'Quran', 'QURAN', all.slice(0, 3))]) }));
    expect(hard).toMatchObject([{ kind: 'lighter', title: 'Make “Quran” lighter', words: 'Done on 3 of 13 days. 1 page instead of 2 pages may be easier to keep.' }]);
    // Someone who began on the 7th isn't asked about the days before it, whenever the habit says it starts
    expect(nextSteps(input({ firstDay: '2026-12-07', data: december({}, [row('q', 'Quran', 'QURAN', ['2026-12-08'])]) }))).toMatchObject([{ kind: 'lighter', words: expect.stringMatching(/^Done on 1 of 7 days\./) }]);
    const steady = nextSteps(input({ data: december({}, [row('q', 'Quran', 'QURAN', all)]) }));
    expect(steady).toMatchObject([{ kind: 'grow', title: 'Grow “Quran”' }]);
    // A few days say nothing yet
    const from = (startDate: string, target = 2) => ({ ...quran, spans: [{ ...quran.spans[0]!, startDate, target }] });
    expect(nextSteps(input({ items: [from('2026-12-10')], data: december({}, [row('q', 'Quran', 'QURAN', [])]) }))).toEqual([]);
    // Grown or made lighter today: what was done at the other size no longer speaks for it
    expect(nextSteps(input({ items: [from(today, 4)], data: december({}, [row('q', 'Quran', 'QURAN', all)]) }))).toEqual([]);
  });

  it('never offers less of what can be owed, or asks after a season’s fasts', () => {
    for (const kind of ['OTHER_PRAYER', 'FASTING', 'CHARITY'] as const) {
      expect(nextSteps(input({ items: [{ ...quran, kind }], data: december({}, [row('q', 'Mine', kind, [])]) }))).toEqual([]);
    }
    const ramadan = december(Object.fromEntries(all.map((d) => [d, ['fasting']])));
    expect(nextSteps(input({ before: ramadan }))).toEqual([]);
  });

  it('looks only at the prayers a person chose to build', () => {
    const data = { ...december({}), prayers: { ...decemberInsights().prayers, days: 14, byPrayer: [{ name: 'FAJR' as const, days: 14 }, { name: 'ZUHR' as const, days: 0 }] } };
    const fajr = { ...five, spans: [{ ...five.spans[0]!, prayers: ['FAJR' as const], target: 1 }] };
    expect(nextSteps(input({ items: [fajr], data }))).toEqual([]);
    expect(nextSteps(input({ items: [five], data }))).toMatchObject([{ kind: 'prayer' }]);
  });

  it('counts what is still on this device before calling an area quiet', () => {
    const before = december(Object.fromEntries(all.slice(0, 5).map((d) => [d, ['dhikr']])));
    const days = december({ [today]: ['dhikr'] }).days;
    expect(nextSteps(input({ before, days }))).toEqual([]);
  });

  it('points at a milestone that is close, and at an area that went quiet', () => {
    expect(nextSteps(input({ goals: [goal] }))).toMatchObject([{ kind: 'goal', goalId: 'g', words: '3 more pages to halfway.' }]);
    const before = december(Object.fromEntries(all.slice(0, 5).map((d) => [d, ['dhikr']])));
    expect(nextSteps(input({ before }))).toMatchObject([{ kind: 'quiet', area: 'dhikr', title: 'Come back to dhikr', words: 'You kept it on 5 days in November. Today is a good day to pick it up again.' }]);
  });

  it('says one thing at a time, the prayer first', () => {
    const before = december(Object.fromEntries(all.slice(0, 5).map((d) => [d, ['dhikr']])));
    const data = { ...december({}, [row('q', 'Quran', 'QURAN', [])]), prayers: { ...decemberInsights().prayers, days: 3, byPrayer: [{ name: 'FAJR' as const, days: 0 }] } };
    expect(nextSteps(input({ data, before, goals: [goal] }))).toMatchObject([{ kind: 'prayer' }]);
  });
});

describe('what went well', () => {
  const passed = eachDay(range.start, today);
  it('names the habits that held, the areas that keep coming back and the days in a row, at most three', () => {
    const data = december(Object.fromEntries(passed.map((d) => [d, ['quran', 'prayer']])), [row('q', 'Quran', 'QURAN', passed.slice(0, 11))]);
    expect(wins(ctxOf(data), passed, null)).toEqual([
      expect.objectContaining({ title: 'Quran', words: 'Done on 11 of 13 days.' }),
      expect.objectContaining({ title: 'Every day so far' }),
      expect.objectContaining({ title: 'Prayer', words: 'Logged on 14 days.' }),
    ]);
  });

  it('is glad of a first day, and says nothing rather than naming what is missing', () => {
    const first = december({ [today]: ['prayer'] });
    expect(wins(ctxOf(first, { items: [] }), [today], today)).toEqual([expect.objectContaining({ title: 'You’ve begun' })]);
    expect(wins(ctxOf(december({}), { items: [] }), passed, null)).toEqual([]);
    expect(wins(ctxOf(december({ '2026-12-02': ['tasks'] }, [row('q', 'Quran', 'QURAN', [])])), passed, null)).toEqual([]);
    // The first of a month is not a first day to someone who has been here a year
    expect(wins(ctxOf(first, { items: [] }), [today], '2025-12-01')).toEqual([]);
  });

  it('keeps a row of days going while today is still open', () => {
    const data = december(Object.fromEntries(passed.slice(-5, -1).map((d) => [d, ['tasks']])));
    expect(wins(ctxOf(data, { items: [] }), passed, null)[0]).toMatchObject({ title: '4 days in a row' });
  });
});

describe('day one', () => {
  const passed = eachDay(range.start, today);
  it('begins the chart there, with no empty columns before it', () => {
    const year = { period: 'year', start: '2026-01-01', end: '2026-12-31', through: today } as Parameters<typeof trend>[2];
    const data = december({ '2026-12-10': ['prayer'] });
    expect(trend(EVERYTHING, ctxOf(data), year, '2026-11-20').columns.map((c) => c.title)).toEqual(['20 to 30 November', 'December 2026']);
  });

  it('measures the first week by the days they were here for', () => {
    const month = { period: 'month', start: '2026-12-01', end: '2026-12-31', through: today } as Parameters<typeof trend>[2];
    const data = december({ '2026-12-05': ['prayer'], '2026-12-06': ['prayer'] });
    expect(trend(EVERYTHING, ctxOf(data), month, '2026-12-05').columns[0]).toMatchObject({ start: '2026-12-05', end: '2026-12-06', height: 1, words: '2 of 2 days' });
  });

  it('says how long a run is only when it knows', () => {
    const data = december(Object.fromEntries(passed.map((d) => [d, ['tasks']])));
    const [cut, whole] = [null, passed[0]!].map((first) => wins(ctxOf(data, { items: [] }), passed, first)[0]!.title);
    expect([cut, whole]).toEqual(['Every day so far', '14 days in a row']);
  });

  it('leaves a report’s empty months out', () => {
    const data = { ...decemberInsights(), quran: { ...decemberInsights().quran, days: 1 } };
    const year = { period: 'year', start: '2026-01-01', end: '2026-12-31', through: today } as const;
    const labels = (first: string | null) => buildReport('quran', data, year, today, first).blocks.flatMap((b) => (b.kind === 'bars' && b.title === 'By month' ? b.items.map((i) => i.label) : []));
    expect(labels(null)).toHaveLength(12);
    expect(labels('2026-10-20')).toEqual(['Oct', 'Nov', 'Dec']);
  });

  it('offers no dates from before it', () => {
    expect(presetOptions(today, '2026-12-05').map((o) => o.label)).toEqual(['Since you began', 'Choose the dates']);
    expect(presetOptions(today, '2026-11-01').map((o) => o.label)).toEqual(['Last 30 days', 'Since you began', 'Choose the dates']);
    expect(presetOptions(today, '2024-01-01')).toHaveLength(4);
    expect(presetRange('d30', today, '2026-12-05')).toMatchObject({ start: '2026-12-05', end: today });
  });
});
