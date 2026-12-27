import type { Goal, RoutineItem } from '@/api/routine';
import type { InsightArea, RangeInsights } from '@/api/rhythm';
import type { IconName } from '@/components/ui/Icon';
import type { PresenceLevel } from '@/components/ui/RhythmCalendar';
import { latestSpan, spanOn } from '@/features/routine/credit';
import { ICON_OF, itemsOf, markWords, number } from '@/features/routine/logic';
import { areaInfo, AREAS } from './areas';
<<<<<<< HEAD
import { fallsOn } from '@/ledger/falls';
=======
import { asksOn } from '@/ledger/falls';
>>>>>>> feat/own-lists
import { eachDay, longDay, type Day } from './dates';
import type { Range } from './ranges';
import { andList, everythingLevel, LOGGED_LEVEL, prayerLevel, SHADE_WORDS, type DayMap, type DayState } from './shades';

/**
 * What Rhythm is showing: everything, the routine, one goal, or any mix of
 * areas and things from the routine. Every number, chart and square on the
 * screen is worked out from this one choice, so they always agree.
 */
export type Show =
  | { kind: 'all' }
  | { kind: 'routine' }
  | { kind: 'goal'; id: string }
  | { kind: 'mix'; areas: readonly InsightArea[]; items: readonly string[] };

export const EVERYTHING: Show = { kind: 'all' };

/** One thing from the routine over a range, as the server counts it. */
export type RoutineRow = NonNullable<RangeInsights['routine']>['items'][number];

export interface ShowContext {
  data: RangeInsights;
  days: DayMap;
  /** The routine as it is planned, for which days a thing falls on. */
  items: readonly RoutineItem[];
  goals: readonly Goal[];
  today: Day;
}

/** Something with an answer for each day: how deep its square is, and what to call it. */
export interface Thing {
  key: string;
  label: string;
  icon: IconName;
  level: (day: Day) => PresenceLevel;
  /** "4 prayers", "kept", "logged": after the day in a square's name. */
  words: (day: Day) => string;
}

const plural = (n: number, one: string, many: string) => `${number(n)} ${n === 1 ? one : many}`;

/** A share of what was set out to do: the deepest shade means all of it. */
export function shareLevel(done: number, of: number): PresenceLevel {
  if (done <= 0 || of <= 0) return 0;
  const share = done / of;
  if (share >= 1) return 4;
  if (share >= 2 / 3) return 3;
  return share >= 1 / 3 ? 2 : 1;
}

export function areaThing(area: InsightArea, days: DayMap): Thing {
  const { label, icon } = areaInfo(area);
  const has = (day: Day) => !!days.get(day)?.areas.includes(area);
  if (area === 'prayer') {
    return {
      key: area,
      label,
      icon,
      level: (day) => prayerLevel(days.get(day)?.prayers ?? 0, has(day)),
      words: (day) => {
        const n = days.get(day)?.prayers ?? 0;
        return n > 0 ? plural(n, 'prayer', 'prayers') : has(day) ? 'another prayer logged' : 'nothing logged';
      },
    };
  }
  return { key: area, label, icon, level: (day) => (has(day) ? LOGGED_LEVEL : 0), words: (day) => (has(day) ? 'logged' : 'nothing logged') };
}

export function itemThing(row: RoutineRow): Thing {
  const kept = new Set(row.keptDays);
  const part = new Set(row.partDays);
  return {
    key: row.id,
    label: row.name,
    icon: ICON_OF[row.kind],
    level: (day) => (kept.has(day) ? 4 : part.has(day) ? 2 : 0),
    words: (day) => (kept.has(day) ? 'done' : part.has(day) ? 'partly done' : 'nothing logged'),
  };
}

function everythingThing(days: DayMap): Thing {
  const level = (day: Day) => everythingLevel(days.get(day)?.areas.length ?? 0);
  return { key: 'all', label: 'Everything', icon: 'rhythm', level, words: (day) => SHADE_WORDS[level(day)].toLowerCase() };
}

function routineThing(days: DayMap): Thing {
  const of = (day: Day) => ({ kept: days.get(day)?.routineKept ?? 0, planned: days.get(day)?.routinePlanned ?? 0 });
  return {
    key: 'routine',
    label: 'My routine',
    icon: 'tasks',
    level: (day) => shareLevel(of(day).kept, of(day).planned),
    words: (day) => {
      const { kept, planned } = of(day);
      return planned > 0 ? `${kept} of ${planned} done` : 'nothing planned';
    },
  };
}

/** The days a list of milestones was worked through, for a goal with no routine behind it. */
function milestoneThing(goal: Goal): Thing {
  const on = new Set(goal.milestones.map((m) => m.reachedOn).filter(Boolean));
  return { key: goal.id, label: goal.title, icon: 'check', level: (day) => (on.has(day) ? 4 : 0), words: (day) => (on.has(day) ? 'a milestone' : 'nothing reached') };
}

export const rowOf = (data: RangeInsights, id: string): RoutineRow | null => data.routine?.items.find((i) => i.id === id) ?? null;

/** A thing in the routine with nothing in this range still has a name and a row. */
function rowOrBlank(ctx: ShowContext, id: string): RoutineRow | null {
  const row = rowOf(ctx.data, id);
  if (row) return row;
  const item = ctx.items.find((i) => i.id === id);
  const span = item && latestSpan(item);
  return item && span ? { id, name: item.name, kind: item.kind, unit: span.unit, ...(span.word ? { word: span.word } : null), planned: 0, kept: 0, amount: 0, keptDays: [], partDays: [] } : null;
}

/** The parts of a choice, each with a row of its own in the week and the lists. */
export function partsOf(show: Show, ctx: ShowContext): Thing[] {
  switch (show.kind) {
    case 'all':
      return AREAS.map((a) => areaThing(a.area, ctx.days));
    case 'routine':
      return (ctx.data.routine?.items ?? []).map(itemThing);
    case 'goal': {
      const goal = ctx.goals.find((g) => g.id === show.id);
      if (!goal) return [];
      const rows = itemsOf(goal).flatMap((id) => rowOrBlank(ctx, id) ?? []);
      return rows.length ? rows.map(itemThing) : [milestoneThing(goal)];
    }
    case 'mix':
      return [
        ...AREAS.filter((a) => show.areas.includes(a.area)).map((a) => areaThing(a.area, ctx.days)),
        ...show.items.flatMap((id) => {
          const row = rowOrBlank(ctx, id);
          return row ? [itemThing(row)] : [];
        }),
      ];
  }
}

/** The whole choice as one thing: the calendar's squares. */
export function wholeOf(show: Show, ctx: ShowContext): Thing {
  if (show.kind === 'all') return everythingThing(ctx.days);
  if (show.kind === 'routine') return routineThing(ctx.days);
  const parts = partsOf(show, ctx);
  if (parts.length === 1) return parts[0]!;
  const on = (day: Day) => parts.filter((p) => p.level(day) > 0);
  return {
    key: 'mix',
    label: andList(parts.map((p) => p.label)),
    icon: 'rhythm',
    level: (day) => shareLevel(on(day).length, parts.length),
    words: (day) => {
      const found = on(day);
      return found.length ? andList(found.map((p) => p.label)) : 'nothing logged';
    },
  };
}

/** "Everything", "My routine", a goal's name, "Prayer and Quran", "Prayer, Quran and 3 more". */
export function showName(show: Show, names: { items: readonly Pick<RoutineItem, 'id' | 'name'>[]; goals: readonly Pick<Goal, 'id' | 'title'>[] }): string {
  switch (show.kind) {
    case 'all':
      return 'Everything';
    case 'routine':
      return 'My routine';
    case 'goal':
      return names.goals.find((g) => g.id === show.id)?.title ?? 'A goal';
    case 'mix': {
      const all = [
        ...AREAS.filter((a) => show.areas.includes(a.area)).map((a) => a.label),
        ...show.items.map((id) => names.items.find((i) => i.id === id)?.name).filter((n): n is string => !!n),
      ];
      return all.length > 3 ? `${all.slice(0, 2).join(', ')} and ${all.length - 2} more` : andList(all);
    }
  }
}

/** A choice with nothing in it is everything. */
export function tidy(show: Show): Show {
  return show.kind === 'mix' && show.areas.length === 0 && show.items.length === 0 ? EVERYTHING : show;
}

/** The one area shown on its own, for its report and its own totals. */
export const onlyArea = (show: Show): InsightArea | null => (show.kind === 'mix' && show.areas.length === 1 && show.items.length === 0 ? show.areas[0]! : null);

/** The one thing from the routine shown on its own, or behind a goal. */
export function onlyItem(show: Show, goals: readonly Goal[]): string | null {
  if (show.kind === 'mix') return show.items.length === 1 && show.areas.length === 0 ? show.items[0]! : null;
  const goal = show.kind === 'goal' ? goals.find((g) => g.id === show.id) : undefined;
  return goal && itemsOf(goal).length === 1 ? itemsOf(goal)[0]! : null;
}

/** Every day of a range, shaded for a thing. */
export function statesOf(thing: Thing, start: Day, end: Day, today: Day, firstDay: Day | null): DayState[] {
  return eachDay(start, end).map((day) => {
    if (day > today) return { day, level: null, kind: 'ahead' };
    if (firstDay && day < firstDay) return { day, level: null, kind: 'before' };
    return { day, level: thing.level(day), kind: 'past' };
  });
}

/** A square's whole name: "Thursday 10 December: a full day", "…, Prayer: 4 prayers", "…: ahead". */
export function nameDay(state: DayState, thing: Thing, today: Day): string {
  const when = longDay(state.day, today);
  if (state.kind === 'ahead') return `${when}: ahead`;
  return thing.key === 'all' ? `${when}: ${thing.words(state.day)}` : `${when}, ${thing.label}: ${thing.words(state.day)}`;
}

// ── The routine on a day ─────────────────────────────────────────────────────

/** Whether a thing in the routine fell on a day, by the server's rule: today counts once it is kept. */
function plannedOn(item: RoutineItem | undefined, row: RoutineRow, day: Day, today: Day): boolean {
  if (!item) return row.keptDays.includes(day);
  if (row.askedDays && spanOn(item, day)?.perWeek) return row.askedDays.includes(day);
  const span = spanOn(item, day);
<<<<<<< HEAD
  if (!span || span.excused || !fallsOn(span, day)) return false;
=======
  if (!span || !asksOn(item.kind, span, day)) return false;
>>>>>>> feat/own-lists
  return day < today || row.keptDays.includes(day);
}

export interface KeptOf {
  kept: number;
  planned: number;
}

/** Kept of planned between two days, for a thing in the routine or for all of it. */
export function keptBetween(ctx: ShowContext, id: string | null, start: Day, end: Day): KeptOf {
  if (id === null) {
    let kept = 0;
    let planned = 0;
    for (const [day, d] of ctx.days) {
      if (day < start || day > end) continue;
      kept += d.routineKept ?? 0;
      planned += d.routinePlanned ?? 0;
    }
    return { kept, planned };
  }
  const row = rowOf(ctx.data, id);
  if (!row) return { kept: 0, planned: 0 };
  const item = ctx.items.find((i) => i.id === id);
  // Its plan hasn't been read (offline, or on its way): the whole range is as the server counted it
  if (!item && end >= ctx.data.endDate && !row.keptDays.some((d) => d < start)) return { kept: row.kept, planned: row.planned };
  let kept = 0;
  let planned = 0;
  for (const day of eachDay(start, end)) {
    if (!plannedOn(item, row, day, ctx.today)) continue;
    planned += 1;
    if (row.keptDays.includes(day)) kept += 1;
  }
  return { kept, planned };
}

// ── Milestones ───────────────────────────────────────────────────────────────

export interface Reached {
  key: string;
  goalId: string;
  title: string;
  /** What was reached: "The goal", "Halfway", or the milestone's own name. */
  what: string;
  day: Day;
  whole: boolean;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The milestones and goals reached in a range, newest first. */
export function reachedIn(goals: readonly Goal[], range: Pick<Range, 'start' | 'through'>, onlyGoal: string | null = null): Reached[] {
  const inside = (day: Day | null): day is Day => day !== null && day >= range.start && day <= range.through;
  return goals
    .filter((g) => onlyGoal === null || g.id === onlyGoal)
    .flatMap((g) =>
      g.milestones.flatMap((m): Reached[] => {
        if (!inside(m.reachedOn)) return [];
        const whole = m.at >= g.target;
        return [{ key: `${g.id}-${m.at}`, goalId: g.id, title: g.title, what: whole ? 'Goal reached' : (m.title ?? (g.target <= 4 ? `${m.at} of ${g.target}` : capital(markWords(m.at, g.target)))), day: m.reachedOn, whole }];
      })
    )
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : Number(b.whole) - Number(a.whole)));
}
