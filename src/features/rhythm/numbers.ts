import type { InsightArea } from '@/api/rhythm';
import { amountWords, goalWords, timeLeft } from '@/features/routine/logic';
import { formatTotal } from '@/features/growth/shared/format';
import { areaInfo } from './areas';
import { addDays, eachDay, maxDay, minDay, monthEnd, monthName, rangeLength, rangeWords, weekPlace, weekStart, WEEKDAYS, type Day } from './dates';
import type { Range } from './ranges';
import { areaDetail, atMasjid, formatCount, intentionsHeld, skillsMoved } from './reports';
import { keptBetween, onlyArea, onlyItem, partsOf, reachedIn, rowOf, wholeOf, type Show, type ShowContext, type Thing } from './show';

/**
 * The numbers and charts of Rhythm, for any range and any choice. Two rules
 * hold for all of them: something is only measured against what the person
 * chose for themselves ("41 of 50"), and a range beside this one is given
 * plainly ("24 in November"), never as a rise or a fall.
 */

/** The days of a range that count: from the first day there is, up to today. */
export function passedDays(range: Pick<Range, 'start' | 'through'>, firstDay: Day | null): Day[] {
  return eachDay(firstDay ? maxDay(range.start, firstDay) : range.start, range.through);
}

/** The days a thing has something on. */
const daysOf = (thing: Thing, days: readonly Day[]) => days.filter((d) => thing.level(d) > 0).length;

// ── The sentence ─────────────────────────────────────────────────────────────

/** "You logged something on 19 of 22 days." */
export function headline(show: Show, ctx: ShowContext, days: readonly Day[]): string {
  const of = days.length;
  const word = of === 1 ? 'day' : 'days';
  const n = daysOf(wholeOf(show, ctx), days);
  if (show.kind === 'routine') {
    const { kept, planned } = keptBetween(ctx, null, days[0] ?? ctx.today, days[days.length - 1] ?? ctx.today);
    return planned > 0 ? `You did ${formatCount(kept)} of the ${formatCount(planned)} things you planned.` : 'Your routine starts to show here once you’ve kept a day of it.';
  }
  const area = onlyArea(show);
  const item = onlyItem(show, ctx.goals);
  if (item) {
    const { kept, planned } = keptBetween(ctx, item, days[0] ?? ctx.today, days[days.length - 1] ?? ctx.today);
    if (planned > 0) return `Done on ${formatCount(kept)} of ${formatCount(planned)} ${planned === 1 ? 'day' : 'days'}.`;
    return n > 0 ? `Done on ${n} ${n === 1 ? 'day' : 'days'}, none of them planned.` : 'No day of it to count here yet.';
  }
  if (area === 'tasks') return `Tasks done on ${n} of ${of} ${word}.`;
  if (area) return `${areaInfo(area).label} logged on ${n} of ${of} ${word}.`;
  if (show.kind === 'goal') return n === 1 ? 'A milestone reached on one day.' : `Milestones reached on ${n} days.`;
  if (show.kind === 'mix') return `At least one of these on ${n} of ${of} ${word}.`;
  return `You logged something on ${n} of ${of} ${word}.`;
}

// ── Key numbers ──────────────────────────────────────────────────────────────

export interface Kpi {
  key: string;
  value: string;
  /** "of 22": what the number is out of, when the person set it or the days did. */
  of?: string;
  label: string;
  /** For setting beside the range before; missing when a comparison says nothing. */
  compare?: string;
}

const count = (key: string, n: number, label: string, of?: number): Kpi => ({ key, value: formatCount(n), of: of === undefined ? undefined : `of ${formatCount(of)}`, label, compare: formatCount(n) });

/** What was kept of a plan only means something beside the plan: "111 of 150 in November". */
const ofPlan = (k: Kpi): Kpi => ({ ...k, compare: k.of === 'of 0' ? undefined : `${k.value} ${k.of}` });

const AREA_KPIS: Record<InsightArea, (ctx: ShowContext) => Kpi[]> = {
  prayer: ({ data, days }) => [
    count('prayers', data.prayers.logged, 'Prayers'),
    count('five', [...days.values()].filter((d) => d.prayers === 5).length, 'Days with all five'),
    count('masjid', atMasjid(data), 'At the masjid'),
  ],
  quran: ({ data }) => [count('verses', data.quran.verses, 'Verses'), count('surahs', data.quran.bySurah.length, 'Surahs')],
  dhikr: ({ data }) => [count('dhikr', data.dhikr.count, 'Dhikr counted'), count('kinds', data.dhikr.byType.length, 'Kinds of dhikr')],
  fasting: ({ data }) => [count('fasts', data.fasting.count, 'Fasts'), count('kinds', data.fasting.byType.length, 'Kinds of fast')],
  charity: ({ data }) => [count('gifts', data.charity.count, 'Acts of giving'), count('kinds', data.charity.byType.length, 'Ways of giving')],
  study: ({ data }) => [
    { key: 'studied', value: formatTotal(data.study.minutes), label: 'Time studied', compare: formatTotal(data.study.minutes) },
    count('sessions', data.study.sessions, 'Study sessions'),
  ],
  skills: ({ data }) => [count('skills', skillsMoved(data), 'Skills moved on')],
  health: ({ data }) => [
    count('nights', data.health.sleep.nights, 'Nights logged'),
    { key: 'moved', value: formatTotal(data.health.movement.minutes), label: 'Time moving', compare: formatTotal(data.health.movement.minutes) },
  ],
  tasks: ({ data }) => [count('tasks', data.tasks.done, 'Tasks done'), count('held', intentionsHeld(data), 'Intentions held')],
};

/** Two or four numbers for a choice: always an even count, so they sit in pairs. */
export function kpis(show: Show, ctx: ShowContext, range: Pick<Range, 'start' | 'through'>, firstDay: Day | null): Kpi[] {
  const { data } = ctx;
  const days = passedDays(range, firstDay);
  const from = days[0] ?? range.start;
  const whole = wholeOf(show, ctx);
  const reached = reachedIn(ctx.goals, range, show.kind === 'goal' ? show.id : null).length;
  const evenly = (list: Kpi[]) => (list.length % 2 ? list.slice(0, -1) : list).slice(0, 4);

  if (show.kind === 'all') {
    const { kept, planned } = keptBetween(ctx, null, from, range.through);
    return evenly([
      count('days', daysOf(whole, days), 'Days you logged', days.length),
      planned > 0 ? ofPlan(count('kept', kept, 'Of your routine done', planned)) : count('verses', data.quran.verses, 'Verses'),
      ...AREA_KPIS.prayer(ctx).slice(0, 2),
    ]);
  }
  if (show.kind === 'routine') {
    const { kept, planned } = keptBetween(ctx, null, from, range.through);
    const withPlan = days.filter((d) => (ctx.days.get(d)?.routinePlanned ?? 0) > 0);
    return [
      ofPlan(count('kept', kept, 'Things done', planned)),
      count('some', daysOf(whole, withPlan), 'Days with some of it', withPlan.length),
      count('full', withPlan.filter((d) => whole.level(d) === 4).length, 'Days with all of it'),
      count('reached', reached, reached === 1 ? 'Milestone reached' : 'Milestones reached'),
    ];
  }
  const itemId = onlyItem(show, ctx.goals);
  const goal = show.kind === 'goal' ? ctx.goals.find((g) => g.id === show.id) : undefined;
  if (goal) {
    const [value, ...rest] = goalWords(goal).split(' of ');
    const left = timeLeft(goal, ctx.today);
    const list: Kpi[] = [
      { key: 'goal', value: value!, of: `of ${rest.join(' of ')}`, label: 'So far' },
      { key: 'milestones', value: String(goal.milestones.filter((m) => m.reachedOn).length), of: `of ${goal.milestones.length}`, label: 'Milestones' },
    ];
    if (itemId) {
      const { kept, planned } = keptBetween(ctx, itemId, from, range.through);
      list.push(ofPlan(count('kept', kept, 'Days done, these dates', planned)));
      const days_ = left?.match(/^(\d+) (days? left)$/);
      if (days_) list.push({ key: 'left', value: days_[1]!, label: days_[2] === 'day left' ? 'Day left' : 'Days left' });
    }
    return evenly(list);
  }
  if (itemId) {
    const row = rowOf(data, itemId);
    const { kept, planned } = keptBetween(ctx, itemId, from, range.through);
    const words = row ? amountWords(row, row.amount) : '0 times';
    // "40 pages" is a number and what it counts; "12 h 30 min" stays whole
    const [amount, ...unit] = /^\S+ h /.test(words) ? [words, 'time'] : words.split(' ');
    return [ofPlan(count('kept', kept, 'Days done', planned)), { key: 'amount', value: amount!, label: `${unit.join(' ').replace(/^./, (c) => c.toUpperCase())} in all`, compare: amount }];
  }
  const area = onlyArea(show);
  if (area) {
    const all = [count('days', daysOf(whole, days), area === 'prayer' ? 'Days with a prayer' : 'Days', days.length), ...AREA_KPIS[area](ctx)];
    return evenly(all);
  }
  const parts = partsOf(show, ctx);
  return [
    count('any', daysOf(whole, days), 'Days with any of these', days.length),
    count('together', days.filter((d) => parts.every((p) => p.level(d) > 0)).length, parts.length === 2 ? 'Days with both' : 'Days with all of them'),
  ];
}

// ── A chart over time ────────────────────────────────────────────────────────

export interface Column {
  key: string;
  /** Under the column: "Mon", "1", "Jan". */
  label: string;
  /** Its dates in full: "1 to 7 December", "March 2026". */
  title: string;
  /** How tall, 0 to 1; null for days still ahead or before the first. */
  height: number | null;
  /** Its number in words: "5 of 7 days", "31 prayers". */
  words: string;
  start: Day;
  end: Day;
}

export interface Trend {
  by: 'day' | 'week' | 'month';
  columns: Column[];
}

/** Days up to two weeks, weeks up to three months, then months. */
export function trendStep(days: number): Trend['by'] {
  if (days <= 14) return 'day';
  return days <= 98 ? 'week' : 'month';
}

/** More months than this in a row, and each is one letter. */
const MONTHS_NAMED = 7;

function cut(start: Day, end: Day, by: Trend['by'], today: Day): Pick<Column, 'key' | 'label' | 'title' | 'start' | 'end'>[] {
  const out: Pick<Column, 'key' | 'label' | 'title' | 'start' | 'end'>[] = [];
  let from = start;
  while (from <= end) {
    const to = minDay(by === 'day' ? from : by === 'week' ? addDays(weekStart(from), 6) : monthEnd(from), end);
    const title = by === 'month' && rangeLength(from, to) > 27 ? `${monthName(from)} ${from.slice(0, 4)}` : rangeWords(from, to, today);
    const label = by === 'day' ? WEEKDAYS[(weekPlace(from) + 1) % 7]!.slice(0, 3) : by === 'week' ? String(Number(from.slice(8))) : monthName(from).slice(0, 3);
    out.push({ key: from, label, title, start: from, end: to });
    from = addDays(to, 1);
  }
  // Twelve names don't fit across a phone: one letter each, as on a calendar's weekdays. The full name is in its title
  return by === 'month' && out.length > MONTHS_NAMED ? out.map((c) => ({ ...c, label: c.label.slice(0, 1) })) : out;
}

/** What each column counts for a single area with an amount of its own by day. */
const AMOUNTS: Partial<Record<InsightArea, { of: 'prayers' | 'quranVerses' | 'tasksDone'; one: string; many: string }>> = {
  prayer: { of: 'prayers', one: 'prayer', many: 'prayers' },
  quran: { of: 'quranVerses', one: 'verse', many: 'verses' },
  tasks: { of: 'tasksDone', one: 'task', many: 'tasks' },
};

export function trend(show: Show, ctx: ShowContext, range: Range, firstDay: Day | null): Trend {
  const by = trendStep(rangeLength(range.start, range.end));
  const whole = wholeOf(show, ctx);
  const area = onlyArea(show);
  const amount = area ? AMOUNTS[area] : undefined;
  const item = onlyItem(show, ctx.goals);
  // It begins where they began: no empty columns, and no empty days in the first one
  const cuts = cut(firstDay ? maxDay(range.start, firstDay) : range.start, range.end, by, ctx.today);
  const lived = (c: { start: Day }) => c.start <= range.through;

  if (amount) {
    const sums = cuts.map((c) => eachDay(c.start, minDay(c.end, range.through)).reduce((n, d) => n + (ctx.days.get(d)?.[amount.of] ?? 0), 0));
    // Prayers have a full column of their own; the others are drawn beside the fullest
    const top = area === 'prayer' ? null : Math.max(1, ...sums);
    return {
      by,
      columns: cuts.map((c, i) => ({
        ...c,
        height: lived(c) ? sums[i]! / (top ?? 5 * rangeLength(c.start, c.end)) : null,
        words: `${formatCount(sums[i]!)} ${sums[i] === 1 ? amount.one : amount.many}`,
      })),
    };
  }
  return {
    by,
    columns: cuts.map((c) => {
      if (!lived(c)) return { ...c, height: null, words: 'Still ahead' };
      if (show.kind === 'routine' || item) {
        const { kept, planned } = keptBetween(ctx, item, c.start, minDay(c.end, range.through));
        if (planned) return { ...c, height: kept / planned, words: `${kept} of ${planned} done` };
        // Done on a day it wasn't planned for: the square is full, so the column is too
        const extra = item !== null && daysOf(whole, eachDay(c.start, minDay(c.end, range.through))) > 0;
        return { ...c, height: extra ? 1 : 0, words: extra ? 'Done, though not planned' : 'Nothing planned' };
      }
      const days = eachDay(c.start, minDay(c.end, range.through));
      const n = daysOf(whole, days);
      if (by === 'day') return { ...c, height: whole.level(c.start) / 4, words: whole.words(c.start) };
      return { ...c, height: n / rangeLength(c.start, c.end), words: `${n} of ${days.length} ${days.length === 1 ? 'day' : 'days'}` };
    }),
  };
}

// ── Days of the week ─────────────────────────────────────────────────────────

export interface WeekdayShare {
  /** 0 = Monday … 6 = Sunday. */
  place: number;
  name: string;
  share: number;
  words: string;
}

/** Needs three of each weekday before a pattern means anything. */
const ENOUGH_DAYS = 21;

/** How each day of the week goes; null before there is enough to tell. */
export function weekdays(show: Show, ctx: ShowContext, days: readonly Day[]): WeekdayShare[] | null {
  if (days.length < ENOUGH_DAYS || (show.kind === 'goal' && !onlyItem(show, ctx.goals))) return null;
  const whole = wholeOf(show, ctx);
  const item = onlyItem(show, ctx.goals);
  const planned = show.kind === 'routine' || item !== null;
  const shares = Array.from({ length: 7 }, (_, place): WeekdayShare => {
    const mine = days.filter((d) => weekPlace(d) === place);
    const name = WEEKDAYS[(place + 1) % 7]!;
    if (planned) {
      const sum = mine.map((d) => keptBetween(ctx, item, d, d)).reduce((a, b) => ({ kept: a.kept + b.kept, planned: a.planned + b.planned }), { kept: 0, planned: 0 });
      return { place, name, share: sum.planned ? sum.kept / sum.planned : 0, words: sum.planned ? `${sum.kept} of ${sum.planned} done` : 'nothing planned' };
    }
    // How full the days were, not only whether something was logged: with a full log every weekday would look alike
    const share = mine.reduce((n, d) => n + whole.level(d) / 4, 0) / mine.length;
    return { place, name, share, words: `${daysOf(whole, mine)} of ${mine.length} logged` };
  });
  return shares.some((s) => s.share > 0) ? shares : null;
}

/** "Fridays are your fullest", or that the week is even. */
export function weekdayWords(shares: readonly WeekdayShare[]): string {
  const sorted = [...shares].sort((a, b) => b.share - a.share);
  const top = sorted[0]!;
  if (top.share - sorted[sorted.length - 1]!.share < 0.12) return 'Your week is even, day to day';
  const next = sorted[1]!;
  return top.share - next.share < 0.04 ? `${top.name}s and ${next.name}s are your fullest` : `${top.name}s are your fullest`;
}

// ── One by one ───────────────────────────────────────────────────────────────

export interface PartRow {
  thing: Thing;
  share: number;
  words: string;
  /** What was done in it, for an area: "151 verses", "6 nights · 4 hr moved". */
  detail?: string;
  /** What pressing it shows on its own. */
  show: Show;
}

/** Each part of the choice with how often it was there, fullest first; empty when there is only one. */
export function partRows(show: Show, ctx: ShowContext, days: readonly Day[]): PartRow[] {
  const parts = partsOf(show, ctx);
  if (parts.length < 2) return [];
  const rows = parts.map((thing): PartRow => {
    const isArea = rowOf(ctx.data, thing.key) === null && !ctx.items.some((i) => i.id === thing.key);
    if (isArea) {
      const n = daysOf(thing, days);
      return { thing, share: days.length ? n / days.length : 0, words: `${n} ${n === 1 ? 'day' : 'days'}`, detail: areaDetail(ctx.data, thing.key as InsightArea), show: { kind: 'mix', areas: [thing.key as InsightArea], items: [] } };
    }
    const { kept, planned } = keptBetween(ctx, thing.key, days[0] ?? ctx.today, days[days.length - 1] ?? ctx.today);
    return { thing, share: planned ? kept / planned : 0, words: planned ? `${kept} of ${planned}` : 'Not planned', show: { kind: 'mix', areas: [], items: [thing.key] } };
  });
  const shown = show.kind === 'all' ? rows.filter((r) => r.share > 0) : rows;
  return shown.sort((a, b) => b.share - a.share);
}
