import { calculateDay } from '@/features/onboarding/prayer-methods';
import { adjustmentsOf, manualTimesOf } from '@/features/prayer-times/mutations';
import { FIVE, toMinutes } from '@/features/prayer-times/time';
import type { RoutineItem } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import type { PrayerName } from '@/api/types';
import { spanOn } from '@/features/routine/credit';
import { routineOn, type DayItem } from '@/features/routine/logic';
import { shiftDay, weekStart, type Day } from '@/features/shared/dates';
import { localDay, parseDay } from '@/features/today/date';
import { logsBySlot, SLOTS, type Slot } from '@/features/today/prayers';
import { askedOf, weekOf } from '@/ledger/calendar';
import { leftOut } from '@/ledger/falls';
import { dayItems, eveningItems, greetingItem, lateItem, nightItems, openStep, upNext } from './day-items';
import { coveredBy, eveItems, habitItems } from './habit-items';
import { clearAt, COMPANY_DAYS, DAY, habitKey, PLAN_DAYS, prayerKey, wallClock, type DayPlan, type DayTimes, type NativePlan, type PlanInput, type PlanItem } from './item';
import { rankOf } from './levels';
import { ownItemsOn } from './own';
import { prayedBy, prayerItems, wholeItem } from './prayer-items';
import { BUTTON, CHANNELS, DISCREET, nextUp } from './words';

export * from './item';

/**
 * Works out every reminder of the coming weeks: which, when, in what words and
 * with which buttons. The phone's own part (modules/reminders) only carries it
 * out, so every rule is on this side, in plain functions: here the times and
 * the days, in prayer-items.ts and day-items.ts what comes on one, and in
 * levels.ts how much.
 */

/** The evening keeps clear of the prayers by this much. */
const APART = 20;

/** Making one is slow on a phone, and a plan reads hundreds of times with it. */
const clocks = new Map<string, Intl.DateTimeFormat>();
function clockOf(zone: string): Intl.DateTimeFormat {
  const known = clocks.get(zone) ?? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone });
  clocks.set(zone, known);
  return known;
}

/** A moment's time of day where the person lives, whatever zone the phone is in. */
export function minutesIn(date: Date, zone: string | null): number {
  if (zone) {
    try {
      const m = toMinutes(clockOf(zone).format(date));
      if (!Number.isNaN(m)) return m;
    } catch {
      // A zone this phone doesn't know: its own clock
    }
  }
  return date.getHours() * 60 + date.getMinutes();
}

function calculated(day: Day, { place, config }: Pick<PlanInput, 'place' | 'config'>): Record<PrayerName | 'sunrise', number> | null {
  if (!config?.apiMethod || place.latitude === null || place.longitude === null) return null;
  const at = calculateDay(place.latitude, place.longitude, { apiMethod: config.apiMethod, asrMethod: config.asrMethod }, parseDay(day));
  return Object.fromEntries(Object.entries(at).map(([name, date]) => [name, Number.isNaN(date.getTime()) ? NaN : minutesIn(date, place.timezone)])) as Record<PrayerName | 'sunrise', number>;
}

/** The short way round the clock from one time to another. */
const shiftBetween = (from: number, to: number) => ((((to - from) % DAY) + DAY + DAY / 2) % DAY) - DAY / 2;

/** More than this between the phone's times and the server's is another method, Asr or place, not a correction. */
const MOST_CORRECTION = 20;

/**
 * A day's times. The server only gives today's, so the days ahead are worked
 * out here with the same method, moved by however much the server's own times
 * differ from this phone's for the day they name (its rounding, and the
 * person's adjustments). Times typed in by hand are the same every day.
 */
export function timesOn(day: Day, input: Pick<PlanInput, 'place' | 'config' | 'times'>): DayTimes | null {
  const { config, times } = input;
  if (config?.calculationMode === 'MANUAL' || (!config && times?.source === 'MANUAL')) {
    const typed = config ? manualTimesOf(config) : times!;
    const five = FIVE.map(({ key }) => toMinutes(typed[key]));
    return five.some(Number.isNaN) ? null : ordered(Object.fromEntries(FIVE.map(({ key }, i) => [key, five[i]])) as Record<PrayerName, number>, null);
  }
  if (times && times.date === day && times.source === 'API') return ordered(Object.fromEntries(FIVE.map(({ key }) => [key, toMinutes(times[key])])) as Record<PrayerName, number>, times.sunrise ? toMinutes(times.sunrise) : null);
  const raw = calculated(day, input);
  if (!raw) return null;
  const same = times?.source === 'API' ? calculated(times.date, input) : null;
  const own = adjustmentsOf(config ?? undefined);
  const moved = (name: PrayerName) => {
    const by = same && times ? shiftBetween(same[name], toMinutes(times[name])) : own[name];
    return raw[name] + (Math.abs(by) <= MOST_CORRECTION ? by : own[name]);
  };
  return ordered(Object.fromEntries(FIVE.map(({ key }) => [key, moved(key)])) as Record<PrayerName, number>, raw.sunrise);
}

/** Isha after midnight belongs to the day before it: counted past 1440. */
function ordered(five: Record<PrayerName, number>, sunrise: number | null): DayTimes {
  const isha = five.isha < five.maghrib ? five.isha + DAY : five.isha;
  return { ...five, isha, sunrise: sunrise !== null && !Number.isNaN(sunrise) ? sunrise : null };
}

// ── The whole plan ────────────────────────────────────────────────────────────

/** Everything a day's logs show as done: what no reminder asks about again. */
export function doneOn(day: Day, summary: DaySummary, routine: readonly RoutineItem[]): string[] {
  const slots = Object.keys(logsBySlot(summary.dailyPrayers ?? [], day)) as Slot[];
  const kept = routineOn(routine, day, summary).filter((r) => r.credit.kept);
  return [...slots.map((s) => prayerKey(day, s)), ...kept.map((r) => habitKey(day, r.item.id))];
}

export function makePlan(input: PlanInput): NativePlan {
  const { now, settings } = input;
  const today = localDay(now);
  const known = new Map<Day, DayTimes | null>();
  const timesOf = (day: Day) => {
    if (!known.has(day)) known.set(day, timesOn(day, input));
    return known.get(day)!;
  };
  // Yesterday's, too: an Isha asked about in the morning, or one still in its time after midnight
  const first = shiftDay(today, -1);
  const items: PlanItem[] = [];
  const talk: NonNullable<NativePlan['talk']> = [];
  const rank = rankOf(settings);
  if (settings.on) {
    for (let i = 0; i <= PLAN_DAYS; i += 1) {
      const day = shiftDay(first, i);
      if (settings.pausedUntil && day < settings.pausedUntil) continue;
      // Before the excused days: a medicine is taken on those too
      items.push(...ownItemsOn(day, input, PLAN_DAYS));
      if (input.excused?.(day)) continue;
      const near = i < COMPANY_DAYS;
      const one = itemsOn({ day, input, rank, times: timesOf(day), next: timesOf(shiftDay(day, 1)), taken: [] }, day === today, near);
      items.push(...one.items);
      if (near && settings.talks && !settings.discreet) talk.push(...upNext(one.open).map((r) => ({ day, about: [habitKey(day, r.item.id)], body: nextUp(r) })));
    }
  }
  return {
    v: 1,
    owner: input.owner,
    madeAt: now.getTime(),
    undo: BUTTON.undo,
    hidden: DISCREET,
    channels: CHANNELS,
    since: settings.since,
    ...(talk.length && { talk }),
    // The last day's stay in it, so one still in the list can be answered
    items: items.filter((x) => x.gone > wallClock(today, now.getHours() * 60 + now.getMinutes())),
  };
}

/** Of a day's nudges, those that what is logged by now has settled. */
export const coveredOn = (day: Day, input: PlanInput): string[] => (input.today?.date === day ? coveredBy(day, routineOn(input.routine, day, input.today), input) : []);

/** Where the week stands on a day of it for what is asked so many times a week, as far as today tells. */
function weekStands({ today, routine }: PlanInput, day: Day, item: RoutineItem) {
  const week = weekOf(item, day, () => false);
  if (!week || !today || weekStart(today.date) !== weekStart(day)) return week;
  const before = today.weeks?.find((w) => w.itemId === item.id)?.before ?? 0;
  const kept = day > today.date && routineOn(routine, today.date, today).some((r) => r.item.id === item.id && r.credit.kept);
  return { ...week, before: before + (kept ? 1 : 0) };
}

/** What one day holds. The prayers have their times first, then what someone chose a time for, and the rest finds room between them. */
function itemsOn(plan: DayPlan, isToday: boolean, near: boolean): { items: PlanItem[]; open: DayItem[] } {
  const { day, input, taken } = plan;
  const { settings } = input;
  const items = prayerItems(plan);

  // What this week has enough of already isn't asked about on the rest of its days
  const weeks = new Map(input.routine.map((item) => [item.id, spanOn(item, day)?.excused ? null : weekStands(input, day, item)]));
  const wanted = routineOn(input.routine, day, isToday ? (input.today ?? undefined) : undefined).filter(({ item, credit }) => {
    if (leftOut(item.kind, day, credit.span.ramadan)) return false;
    const week = weeks.get(item.id);
    return week ? week.before < week.of : credit.planned;
  });
  // The evening asks after what is so many times a week only once the week gets too short for it; a reminder of its own comes on every day that is left
  const planned = wanted.filter((r) => {
    const week = weeks.get(r.item.id);
    return !week || askedOf(week, false);
  });
  const isDone = (r: DayItem) => r.credit.kept || input.done.includes(habitKey(day, r.item.id));
  const isOpen = (r: DayItem) => !isDone(r) && !input.skipped.includes(habitKey(day, r.item.id));
  // Those at a time of their own first: the ones through the day find room around them
  const inWays = wanted.filter((r) => settings.habits[r.item.id] && isOpen(r)).sort((a, b) => Number(settings.habits[a.item.id]!.way === 'SPREAD') - Number(settings.habits[b.item.id]!.way === 'SPREAD'));
  const byThemselves = new Set<string>();
  for (const row of inWays) {
    const own = habitItems(row, settings.habits[row.item.id]!, wanted, plan);
    if (!own) continue;
    byThemselves.add(row.item.id);
    items.push(...own);
  }

  const open = planned.filter((r) => isOpen(r) && !byThemselves.has(r.item.id));
  const tomorrow = shiftDay(day, 1);
  items.push(...eveItems(routineOn(input.routine.filter((i) => settings.habits[i.id]?.way === 'EVE'), tomorrow, undefined), plan));
  if (settings.evening.on) {
    const at = clearAt(toMinutes(settings.evening.at), taken, settings.quiet, APART);
    if (at !== null) {
      taken.push(at);
      const slots = settings.whole ? prayedBy(at, plan) : [];
      const step = openStep(plan, open);
      const whole = slots.some((slot) => !input.done.includes(prayerKey(day, slot))) ? wholeItem(at, slots, step ? [step] : [], plan) : null;
      const complete = isToday && planned.length > 0 && planned.every(isDone) && SLOTS.every(({ slot }) => !(settings.prayers[slot] || slots.includes(slot)) || input.done.includes(prayerKey(day, slot)));
      items.push(...eveningItems(at, open, complete, whole, plan));
      const late = near && settings.inDay === 'often' ? lateItem(at, open, plan) : null;
      if (late) items.push(late);
    }
  }
  const greeting = settings.greeting && (near || settings.whole) ? greetingItem(planned.filter(isOpen), plan) : null;
  if (greeting) items.push(greeting);
  if (near) {
    if (settings.inDay !== 'off') items.push(...dayItems(open, plan));
    items.push(...nightItems(plan));
  }
  return { items: items.filter((x) => !input.skipped.includes(x.id)), open };
}
