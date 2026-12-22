import { format } from 'date-fns';
import { dayOf, type FitnessLog, type FitnessUnit, type FitrahLog, type NutritionLog, type ReferenceRow, type SleepLog } from '@/api/growth';
import { fromDay, longDay, monthOf, shiftDay, today, type Day } from '@/features/shared/dates';
import { formatDuration, groupByDay, type DayGroup } from '../shared/format';

// ── Sleep ──────────────────────────────────────────────────────────────────────

/** The longest night the API takes (400 above it). */
export const MAX_NIGHT_MINS = 24 * 60;

/**
 * Words for the five sleep ratings. The Rating's ends say Restless and Deeply;
 * HL-Health's rows show Okay and Rested. PROPOSED: the words between.
 */
export const SLEEP_WORDS = ['Restless', 'Unsettled', 'Okay', 'Rested', 'Deeply'] as const;

export function sleepWord(quality: number | null | undefined): string | null {
  if (!quality || quality < 1 || quality > 5) return null;
  return SLEEP_WORDS[quality - 1] ?? null;
}

/** A time as the sleep sheet holds it: a local day and "HH:MM". */
export interface LocalTime {
  day: Day;
  time: string;
}

/** Local day and time to the UTC date-time the API takes ("2026-12-13T23:10:00.000Z" in London). */
export function toIso(t: LocalTime): string {
  return localDate(t).toISOString();
}

/** A local day and time as a Date, built from its parts (no reliance on how a string without a zone parses). */
export function localDate(t: LocalTime): Date {
  const [y, mo, d] = t.day.split('-').map(Number);
  const [h, mi] = t.time.split(':').map(Number);
  return new Date(y!, mo! - 1, d!, h!, mi!);
}

/** A UTC date-time from the API, as a local day and "HH:MM". */
export function fromIso(iso: string): LocalTime {
  const d = new Date(iso);
  return { day: format(d, 'yyyy-MM-dd'), time: format(d, 'HH:mm') };
}

/** "23:10", "5:20": 24 hour, like the prayer times, no leading zero on the hour. */
export function clock(time: string): string {
  const [h, m] = time.split(':');
  return `${Number(h)}:${m}`;
}

/** "23:10, Sunday 13 December" (the Went to bed and Woke up fields). */
export function timeValue(t: LocalTime): string {
  return `${clock(t.time)}, ${longDay(t.day)}`;
}

export function minutesBetween(bed: LocalTime, wake: LocalTime): number {
  return Math.round((localDate(wake).getTime() - localDate(bed).getTime()) / 60000);
}

/** A logged night's length from its UTC instants, so a night across a clock change counts the hours slept. */
export function nightMinutes(log: Pick<SleepLog, 'bedtime' | 'wakeupTime'>): number {
  return Math.round((new Date(log.wakeupTime).getTime() - new Date(log.bedtime).getTime()) / 60000);
}

/** The night's error, if any (HL-Sleep-error and the API's limits). */
export function sleepError(bed: LocalTime, wake: LocalTime, others: SleepLog[] = [], editingId: string | null = null): string | undefined {
  const mins = minutesBetween(bed, wake);
  if (mins <= 0) return 'Waking up has to come after going to bed';
  if (mins > MAX_NIGHT_MINS) return 'A night can be at most 24 hours'; // PROPOSED
  const a = localDate(bed).getTime();
  const b = localDate(wake).getTime();
  const clash = others.some((o) => o.id !== editingId && new Date(o.bedtime).getTime() < b && new Date(o.wakeupTime).getTime() > a);
  if (clash) return 'This overlaps a night you’ve already logged'; // PROPOSED: the API refuses it (409 SLEEP_OVERLAP)
  return undefined;
}

/** "6 hr 10 min of sleep" */
export function sleepHeadline(mins: number): string {
  return `${formatDuration(mins)} of sleep`;
}

/**
 * A night goes to bed on the evening before: noon or later counts as the day
 * before waking. Sleep that ends later the same day (after a night shift, or
 * 17:00 to 23:45) stays on that day, so a new log never opens as over 24 hours.
 */
export function bedDayFor(wakeDay: Day, bedTime: string, wakeTime: string): Day {
  return bedTime >= '12:00' && wakeTime <= bedTime ? shiftDay(wakeDay, -1) : wakeDay;
}

/** "Sunday night": the evening before the day they woke up (HL-Sleep-edit's title "Sleep, Sunday night"). */
export function nightName(wakeDay: Day): string {
  return `${format(fromDay(shiftDay(wakeDay, -1)), 'EEEE')} night`;
}

/** Slept and woke on one day, and not from the small hours: a nap, or sleep after a night shift. */
function byDay(bed: LocalTime, wake: LocalTime): boolean {
  return bed.day === wake.day && bed.time >= '05:00';
}

/**
 * The sleep sheet's title: HL-Log-sleep's "Last night’s sleep" while they woke
 * up today; once Woke up moves to an earlier day, PROPOSED "Sleep, Sunday
 * night" (HL-Sleep-edit's words). An edit keeps the night it was saved under.
 * Sleep in the day goes by the day: "Sleep, today", "Sleep, Sunday".
 */
export function sleepSheetTitle(draft: { id: string | null; prevDate: Day | null; bed: LocalTime; wake: LocalTime }, now: Date = new Date()): string {
  if (byDay(draft.bed, draft.wake)) return `Sleep, ${draft.wake.day === today(now) ? 'today' : format(fromDay(draft.wake.day), 'EEEE')}`;
  if (draft.id) return `Sleep, ${nightName(draft.prevDate ?? draft.wake.day)}`;
  return draft.wake.day === today(now) ? 'Last night’s sleep' : `Sleep, ${nightName(draft.wake.day)}`;
}

/** HL-Logged: "Sleep logged for last night", or "… for Sunday night"; for sleep in the day "… for today" or "… for Sunday". */
export function sleepLoggedToast(bed: LocalTime, wake: LocalTime, now: Date = new Date()): string {
  const wakeDay = wake.day;
  if (byDay(bed, wake)) return `Sleep logged for ${wakeDay === today(now) ? 'today' : format(fromDay(wakeDay), 'EEEE')}`;
  return wakeDay === today(now) ? 'Sleep logged for last night' : `Sleep logged for ${nightName(wakeDay)}`;
}

// ── Movement ───────────────────────────────────────────────────────────────────

/** LOW = Light, MEDIUM = Moderate, HIGH = Hard (flows/10). */
export const INTENSITY_LABELS: Record<string, string> = { LOW: 'Light', MEDIUM: 'Moderate', HIGH: 'Hard' };
export const INTENSITY_ORDER = ['LOW', 'MEDIUM', 'HIGH'] as const;

export function intensityLabel(row: Pick<ReferenceRow, 'name'> | null | undefined): string | null {
  return row ? (INTENSITY_LABELS[row.name] ?? null) : null;
}

const UNIT_ONE: Record<FitnessUnit, string> = { minutes: 'minute', km: 'km', laps: 'lap', steps: 'step', reps: 'rep' };

/** "30 minutes", "1 lap", "5 km", or the bare number when no unit was given. */
export function amountText(quantity: number, unit: FitnessUnit | null | undefined): string {
  const n = quantity.toLocaleString('en-GB');
  if (!unit) return n;
  return `${n} ${quantity === 1 ? UNIT_ONE[unit] : unit}`;
}

/** What they typed for food, in their own words; a bare "3" gets a word, so it says what it counts. */
export function foodAmount(typed: string | null | undefined): string | undefined {
  const words = typed?.trim();
  if (!words) return undefined;
  return /^\p{Nd}+$/u.test(words) ? `Amount: ${words}` : words;
}

/** The Counted in choices: "Minutes, km, laps, steps or reps". */
export const UNIT_LABELS: Record<FitnessUnit, string> = { minutes: 'Minutes', km: 'km', laps: 'Laps', steps: 'Steps', reps: 'Reps' };

/** Minutes moved in the month that holds `now` (only logs counted in minutes can be added up). */
export function minutesMovedThisMonth(logs: FitnessLog[], now: Date = new Date()): number {
  const month = monthOf(today(now));
  return logs.filter((l) => l.quantityUnit === 'minutes' && monthOf(dayOf(l.date)) === month).reduce((sum, l) => sum + l.quantity, 0);
}

// ── Fitrah ─────────────────────────────────────────────────────────────────────

export function fitrahNames(log: FitrahLog): string[] {
  return log.practices.map((p) => p.practice?.name).filter((n): n is string => !!n);
}

/** HL-Log-fitrah's button: "Save 2 practices". */
export function fitrahSaveLabel(count: number): string {
  if (count === 0) return 'Save';
  return count === 1 ? 'Save 1 practice' : `Save ${count} practices`;
}

// ── The day list ───────────────────────────────────────────────────────────────

export type HealthRow =
  | { kind: 'sleep'; id: string; day: Day; log: SleepLog }
  | { kind: 'move'; id: string; day: Day; log: FitnessLog }
  | { kind: 'food'; id: string; day: Day; log: NutritionLog }
  | { kind: 'fitrah'; id: string; day: Day; log: FitrahLog };

/** One row per thing logged, newest day first; within a day sleep, movement, food, then fitrah (HL-Health). */
export function healthGroups(
  data: { sleep?: SleepLog[]; fitness?: FitnessLog[]; nutrition?: NutritionLog[]; fitrah?: FitrahLog[] },
  now: Date = new Date()
): DayGroup<HealthRow>[] {
  const rows: HealthRow[] = [
    ...(data.sleep ?? []).map((log) => ({ kind: 'sleep' as const, id: log.id, day: dayOf(log.date), log })),
    ...(data.fitness ?? []).map((log) => ({ kind: 'move' as const, id: log.id, day: dayOf(log.date), log })),
    ...(data.nutrition ?? []).map((log) => ({ kind: 'food' as const, id: log.id, day: dayOf(log.date), log })),
    ...(data.fitrah ?? []).map((log) => ({ kind: 'fitrah' as const, id: log.id, day: dayOf(log.date), log })),
  ];
  return groupByDay(rows, (r) => r.day, now);
}

/** The words that are there, with a dot between: "50 minutes · Light". */
const dotted = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ') || undefined;

/** A row's words: what it was, then how much and how it went, as Quran and Study say theirs. */
export function rowText(r: HealthRow): { title: string; subtitle?: string } {
  switch (r.kind) {
    case 'sleep': {
      const bed = fromIso(r.log.bedtime);
      const wake = fromIso(r.log.wakeupTime);
      const word = sleepWord(r.log.sleepQuality);
      return {
        title: 'Sleep',
        subtitle: dotted(formatDuration(nightMinutes(r.log)), `${clock(bed.time)} to ${clock(wake.time)}`, word),
      };
    }
    case 'move':
      return {
        title: r.log.fitnessActivity?.name ?? '',
        subtitle: dotted(amountText(r.log.quantity, r.log.quantityUnit), intensityLabel(r.log.fitnessIntensity)),
      };
    case 'food':
      return { title: r.log.nutritionFood?.name ?? '', subtitle: foodAmount(r.log.quantity) };
    case 'fitrah':
      return { title: 'Fitrah', subtitle: fitrahNames(r.log).join(', ') };
  }
}
