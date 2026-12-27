import { hijriFor } from '@/features/shared/hijri';
import {
  addDays,
  addMonths,
  maxDay,
  minDay,
  monthEnd,
  monthStart,
  monthTitle,
  rangeLength,
  rangeWords,
  weekStart,
  yearOf,
  type Day,
} from './dates';

/** The periods of the segmented control. Past ones are a press on Earlier away; anything else is chosen under Dates. */
export type Period = 'week' | 'month' | 'year' | 'custom';

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
  { value: 'custom', label: 'Dates' },
];

/** The custom sheet's choices (RH-Custom). */
export type Preset = 'd30' | 'm3' | 'ramadan' | 'year' | 'pick';

export interface CustomRange {
  preset: Preset;
  start: Day;
  end: Day;
}

/** What the person chose: a period and how many periods back (0 is the current one), or their own dates. */
export interface RangeChoice {
  period: Period;
  /** 0 for the current week, month or year; −1 for the one before … */
  offset: number;
  custom: CustomRange | null;
}

/** The days a view covers, and how it names them. */
export interface Range {
  period: Period;
  /** The first and last day the view draws (a whole week or month, days ahead included). */
  start: Day;
  end: Day;
  /** The last day that has happened: `end`, or today in the current period. What is read and counted. */
  through: Day;
  /** The line between the arrows (or above Change): "December 2026", "6 to 12 December", "Last 3 months". */
  heading: string;
  /** The calendar card's overline and title: "Month" / "December 2026". */
  overline: string;
  title: string;
  /** The preset a custom range came from. */
  preset?: Preset;
}

/** A range longer than this is drawn as small months, not a grid of days. */
export const DAYS_IN_GRID = 42;
/** The API reads at most 366 days at once. */
export const MAX_RANGE_DAYS = 366;

/** The last 3 months to `end`: 15 September to 14 December. */
function lastThreeMonths(end: Day): { start: Day; end: Day } {
  return { start: addDays(addMonths(end, -3), 1), end };
}

/** The range a choice covers on `today`. */
export function resolveRange(choice: RangeChoice, today: Day): Range {
  const offset = Math.min(0, Math.trunc(choice.offset) || 0);
  switch (choice.period) {
    case 'week': {
      const start = addDays(weekStart(today), offset * 7);
      const end = addDays(start, 6);
      return { period: 'week', start, end, through: minDay(end, today), heading: rangeWords(start, end, today), overline: 'Week', title: 'Each area, each day' };
    }
    case 'month': {
      const start = monthStart(addMonths(monthStart(today), offset));
      const end = monthEnd(start);
      const title = monthTitle(start);
      return { period: 'month', start, end, through: minDay(end, today), heading: title, overline: 'Month', title };
    }
    case 'year': {
      const year = String(yearOf(today) + offset);
      const start = `${year}-01-01`;
      const end = `${year}-12-31`;
      return { period: 'year', start, end, through: minDay(end, today), heading: year, overline: 'Year', title: year };
    }
    case 'custom':
    default: {
      const custom = choice.custom ?? presetRange('year', today);
      const start = custom.start;
      const end = minDay(custom.end, today);
      const words = rangeWords(start, end, today);
      const isYear = custom.preset === 'year';
      return {
        period: 'custom',
        start,
        end,
        through: end,
        heading: words,
        overline: isYear ? 'This year so far' : custom.preset === 'pick' ? 'Custom' : presetLabel(custom.preset, today),
        title: isYear ? String(yearOf(end)) : words,
        preset: custom.preset,
      };
    }
  }
}

/**
 * Earlier stops at the period holding the first day there is: the first thing
 * logged, or the day the account began. With neither known it stops a year
 * back, so it never pages into ranges that can only be empty.
 */
export function canGoEarlier(range: Range, firstDay: Day | null, today: Day): boolean {
  if (range.period === 'custom') return false;
  return range.start > (firstDay ?? earliestPickable(today));
}

/** The range just before, of the same kind: what this one is set beside. */
export function rangeBefore(choice: RangeChoice, range: Range, today: Day): Range {
  if (choice.period !== 'custom') return resolveRange({ ...choice, offset: choice.offset - 1 }, today);
  const end = addDays(range.start, -1);
  const start = addDays(end, -(rangeLength(range.start, range.end) - 1));
  return resolveRange({ period: 'custom', offset: 0, custom: { preset: 'pick', start, end } }, today);
}

/** Later is off on the current period. */
export function canGoLater(choice: RangeChoice): boolean {
  return choice.period !== 'custom' && choice.offset < 0;
}

// ── The custom sheet ───────────────────────────────────────────────────────

export interface RamadanSpan {
  year: number;
  start: Day;
  end: Day;
}

const ramadanCache = new Map<Day, RamadanSpan | null>();

/**
 * The latest Ramadan that has begun by `today` (the one under way, cut at
 * today), from the app's Hijri dates (api note 115: the app works them out).
 */
export function latestRamadan(today: Day): RamadanSpan | null {
  if (ramadanCache.has(today)) return ramadanCache.get(today)!;
  let found: RamadanSpan | null = null;
  // A Hijri year is 354 or 355 days: a Ramadan has begun within the last 385 days
  for (let i = 0; i <= 385 && !found; i++) {
    const day = addDays(today, -i);
    const h = hijriFor(day);
    if (h.month !== 9) {
      // Whole months at once: back to before this one began, and 29 days at least for each month between
      i += h.day - 1 + (((h.month - 9 + 12) % 12) - 1) * 29;
      continue;
    }
    let start = day;
    while (hijriFor(addDays(start, -1)).month === 9) start = addDays(start, -1);
    let end = day;
    while (end < today && hijriFor(addDays(end, 1)).month === 9) end = addDays(end, 1);
    found = { year: h.year, start, end };
  }
  ramadanCache.set(today, found);
  return found;
}

export function presetLabel(preset: Preset | undefined, today: Day): string {
  switch (preset) {
    case 'd30':
      return 'Last 30 days';
    case 'm3':
      return 'Last 3 months';
    case 'ramadan': {
      const r = latestRamadan(today);
      return r ? `Ramadan ${r.year}` : 'Ramadan';
    }
    case 'year':
      return 'This year so far';
    default:
      return 'Choose the dates';
  }
}

/** The days a preset covers on `today`, from day one at the earliest. */
export function presetRange(preset: Exclude<Preset, 'pick'>, today: Day, firstDay: Day | null = null): CustomRange {
  const range = wholePreset(preset, today);
  return firstDay && range.start < firstDay ? { ...range, start: minDay(firstDay, range.end) } : range;
}

function wholePreset(preset: Exclude<Preset, 'pick'>, today: Day): CustomRange {
  switch (preset) {
    case 'd30':
      return { preset, start: addDays(today, -29), end: today };
    case 'm3':
      return { preset, ...lastThreeMonths(today) };
    case 'ramadan': {
      const r = latestRamadan(today);
      return r ? { preset, start: r.start, end: r.end } : { preset: 'd30', start: addDays(today, -29), end: today };
    }
    case 'year':
    default:
      return { preset: 'year', start: `${yearOf(today)}-01-01`, end: today };
  }
}

/** The sheet's radio options, with Ramadan's dates beside it ("18 Feb to 19 Mar"). Ramadan is left out if none has begun since they did, and a longer stretch than they have been here for says so. */
export function presetOptions(today: Day, firstDay: Day | null = null): { value: Preset; label: string; meta?: string }[] {
  const latest = latestRamadan(today);
  const ramadan = latest && (!firstDay || latest.end >= firstDay) ? latest : null;
  const since = (preset: 'd30' | 'm3') => !!firstDay && wholePreset(preset, today).start < firstDay;
  return [
    { value: 'd30', label: since('d30') ? 'Since you began' : 'Last 30 days' },
    // The same days as the one above when both reach back to day one
    ...(since('d30') ? [] : [{ value: 'm3' as const, label: since('m3') ? 'Since you began' : 'Last 3 months' }]),
    ...(ramadan ? [{ value: 'ramadan' as const, label: `Ramadan ${ramadan.year}`, meta: rangeWords(ramadan.start, ramadan.end, today, true) }] : []),
    { value: 'pick', label: 'Choose the dates' },
  ];
}

/** A year back: the furthest a log can be dated, and where Rhythm begins when nothing older is known. */
export function earliestPickable(today: Day): Day {
  return addDays(today, -(MAX_RANGE_DAYS - 1));
}

export const END_BEFORE_START = 'The end date is before the start date. Choose a later one.';
export const TOO_LONG = 'That’s more than a year. Choose a year or less, or step through your years under Year.';

/** The To field's error, or null (RH-Custom-error). */
export function customRangeError(start: Day, end: Day): string | null {
  if (end < start) return END_BEFORE_START;
  return rangeLength(start, end) > MAX_RANGE_DAYS ? TOO_LONG : null;
}

/** Clamps a picked range to what can be read: never ahead of today, never more than 366 days. */
export function clampCustom(range: CustomRange, today: Day): CustomRange {
  const end = minDay(range.end, today);
  const start = maxDay(range.start, earliestPickable(end));
  return { ...range, start: minDay(start, end), end };
}
