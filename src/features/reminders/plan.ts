import type { PrayerTimesConfig, TodayPrayerTimes } from '@/api/prayer-times';
import type { RoutineItem, RoutineKind, RoutineUnit } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import type { PrayerName } from '@/api/types';
import { calculateDay } from '@/features/onboarding/prayer-methods';
import { adjustmentsOf, manualTimesOf } from '@/features/prayer-times/mutations';
import { displayTime, FIVE, fromMinutes, toMinutes } from '@/features/prayer-times/time';
import { routineOn, type DayItem } from '@/features/routine/logic';
import { fromDay, shiftDay, weekStart, type Day } from '@/features/shared/dates';
import { askedOf, weekOf } from '@/ledger/calendar';
import { spanOn } from '@/features/routine/credit';
import { leftOut } from '@/ledger/falls';
import { isFriday, localDay, parseDay } from '@/features/today/date';
import { logsBySlot, PRAYER_LABEL, SLOTS, type Slot } from '@/features/today/prayers';
import { ownItemsOn, type OwnTap, type RemindedThing } from './own';
import type { ReminderSettings } from './settings';
import { ALL_DONE, askAfter, askFajr, askFriday, askHabit, askIshaLastNight, askPrayer, begins, beginsFriday, BUTTON, CHANNELS, DISCREET, EVENING, FEW_OPEN, GOING_QUIET, HOPE, logged, stillOpen, stillTime, type ChannelId } from './words';

/**
 * Works out every reminder of the coming weeks: which, when, in what words and
 * with which buttons. The phone's own part (modules/reminders) only carries it
 * out, so every rule is here, in plain functions.
 *
 * Times are minutes since the midnight a day began, and may pass 1440: an Isha
 * after midnight, or a question kept for the morning after, still belongs to
 * its day.
 */

/** Far enough that someone who only ever answers on reminders keeps getting them; each answer plans again. */
export const PLAN_DAYS = 21;

const DAY = 1440;
/** Minutes after a prayer begins: time for the answer to be yes, and still time to pray. */
const AFTER: Record<Exclude<Slot, 'FAJR'>, number> = { ZUHR: 45, ASR: 45, MAGHRIB: 25, ISHA: 45 };
const AFTER_FRIDAY = 60;
/** Fajr is asked about after sunrise, so the question never wakes anyone. */
const AFTER_SUNRISE = 30;
/** Without a sunrise (times typed in by hand), Fajr's time is taken to be over by then. */
const FAJR_LASTS = 90;
/** A question that quiet hours would swallow comes this long before they begin, if the prayer has begun by then. */
const BEFORE_QUIET = 10;
/** Android may show one this much after its `until` (WINDOW_MS in Reminders.kt), so anything said about a prayer's time stops this long before that time ends. */
const WINDOW = 10;
const NUDGE_AFTER = 45;
/** The last useful moment for a nudge: enough to make wudu and pray. */
const NUDGE_BEFORE_END = 25;
/** The evening keeps clear of the prayers by this much. */
const APART = 20;
/** How long after a prayer's time a kept question is still worth showing. */
const KEPT_FOR = 240;
/** Everything of a day has gone from the list by the next morning. */
const GONE_AT = DAY + 4 * 60;

/** Days since they last answered or opened the app: everything, then only the evening, then one last word. That a prayer has begun goes on: it asks nothing, and someone may count on it. */
const AWAY = { all: [0, 2], evening: [3, 9], last: [10, 10], always: [0, PLAN_DAYS] } as const;

// ── What the phone is given ───────────────────────────────────────────────────

/** What an answer means, handed back to the app with the tap. */
export type TapData = { kind: 'prayer'; date: Day; slot: Slot; friday: boolean } | { kind: 'habits'; date: Day; items: HabitTap[] } | { kind: 'own'; date: Day; items: OwnTap[] } | { kind: 'none' };

/** Enough to tick a habit without the routine at hand: its size when the reminder was made. */
export interface HabitTap {
  id: string;
  kind: RoutineKind;
  unit: RoutineUnit;
  target: number;
  steps: string[];
  /** Of the target, what was already logged elsewhere. */
  logged: number;
}

export type ActionId = 'prayed' | 'jumuah' | 'dhuhr' | 'notyet' | 'done' | 'alldone' | 'skip' | 'open';

interface Said {
  title: string;
  body: string;
  actions: { id: ActionId; title: string }[];
}

export interface PlanItem extends Said {
  id: string;
  channel: ChannelId;
  /** The clock on the wall, "2026-12-22T16:27": it holds wherever the phone is. */
  at: string;
  /** Later than this it isn't shown any more. */
  until: string;
  /** When it leaves the list by itself. */
  gone: string;
  /** Days since the person last answered or opened the app for which it comes, both included. */
  away: readonly [number, number];
  /** What it asks about (keyOf…). Once all of it is settled, it doesn't come. */
  about: string[];
  /** Its words once some of it is settled. */
  changed?: Said;
  /** What replaces it for a moment after a press, by button (Android). */
  said?: Partial<Record<ActionId, string>>;
  /** After "Not yet": minutes until the nudge, the latest it may come, and when it leaves: with the time it speaks of. */
  nudge?: Said & { channel: ChannelId; after: number; latest: string; gone: string; said?: Partial<Record<ActionId, string>> };
  url: string;
  data: TapData;
}

export interface NativePlan {
  v: 1;
  /** Whose they are: another account's answers are never taken for this one's. */
  owner: string;
  madeAt: number;
  /** Nothing from before this moment is shown: reminders, or the ones just changed, were off then. */
  since: string;
  undo: string;
  hidden: { title: string; body: string };
  channels: readonly { id: string; name: string; description: string; headsUp: boolean }[];
  items: PlanItem[];
}

export const prayerKey = (date: Day, slot: Slot) => `${date}/${slot}`;
export const habitKey = (date: Day, id: string) => `${date}/habit/${id}`;

// ── What it is worked out from ────────────────────────────────────────────────

export interface PlanInput {
  now: Date;
  owner: string;
  settings: ReminderSettings;
  place: { latitude: number | null; longitude: number | null; timezone: string | null };
  config: PrayerTimesConfig | null;
  /** The last times the server gave, for the day they name. */
  times: TodayPrayerTimes | null;
  routine: readonly RoutineItem[];
  /** Things in the person's own lists that are for set days. */
  own?: readonly RemindedThing[];
  /** Today's logs, for how far each habit has come; null when they aren't at hand. */
  today: DaySummary | null;
  /** What is already done (doneOn). */
  done: readonly string[];
  /** Habits left for the day with "Not today" (habitKey). */
  skipped: readonly string[];
  /** Days nothing is asked about: excused days, once the app has them. */
  excused?: (day: Day) => boolean;
}

const TODAY_URL = 'muhasabah:///today';
const WAY_BACK_URL = 'muhasabah:///way-back';

const SETTLED_BY: readonly ActionId[] = ['prayed', 'jumuah', 'dhuhr'];

type DayTimes = Record<PrayerName, number> & { sunrise: number | null };

/** "2026-12-22T16:27" for minutes since the midnight `day` began. */
export function wallClock(day: Day, minutes: number): string {
  const m = Math.round(minutes);
  return `${shiftDay(day, Math.floor(m / DAY))}T${fromMinutes(m)}`;
}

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

// ── Quiet hours ───────────────────────────────────────────────────────────────

export function isQuiet(minutes: number, { from, to }: ReminderSettings['quiet']): boolean {
  const m = ((minutes % DAY) + DAY) % DAY;
  const [a, b] = [toMinutes(from), toMinutes(to)];
  if (a === b) return false;
  return a < b ? m >= a && m < b : m >= a || m < b;
}

/** When the quiet hours that hold `minutes` begin and end, on the same count. */
function quietAround(minutes: number, { from, to }: ReminderSettings['quiet']): { start: number; end: number } {
  const m = ((minutes % DAY) + DAY) % DAY;
  const base = minutes - m;
  const [a, b] = [toMinutes(from), toMinutes(to)];
  const start = m >= a ? a : a - DAY;
  const end = m < b ? b : b + DAY;
  return { start: base + start, end: base + end };
}

/** A reminder the phone held back (switched off, or asleep) isn't shown once quiet hours have begun. */
function beforeQuiet(at: number, until: number, { from, to }: ReminderSettings['quiet']): number {
  if (from === to) return until;
  const start = toMinutes(from);
  const next = start + DAY * Math.ceil((at - start + 1) / DAY);
  return Math.max(at, Math.min(until, next - 1));
}

// ── The five prayers ──────────────────────────────────────────────────────────

interface Asking {
  slot: Slot;
  at: number;
  /** When its time ends. */
  end: number;
  /** Its time is over by the time it's asked. */
  over: boolean;
}

interface Span {
  slot: Slot;
  start: number;
  end: number;
}

/** When each prayer's time begins and ends. Far north in summer or winter one may not exist that day: it is left out. */
export function spansOn(times: DayTimes, tomorrowFajr: number): Span[] {
  const starts: Record<Slot, number> = { FAJR: times.fajr, ZUHR: times.zuhr, ASR: times.asr, MAGHRIB: times.maghrib, ISHA: times.isha };
  const ends: Record<Slot, number> = { FAJR: times.sunrise ?? times.fajr + FAJR_LASTS, ZUHR: times.asr, ASR: times.maghrib, MAGHRIB: times.isha, ISHA: DAY + tomorrowFajr };
  return SLOTS.map(({ slot }) => ({ slot, start: starts[slot], end: ends[slot] })).filter(({ start, end }) => !Number.isNaN(start) && !Number.isNaN(end));
}

/** When each prayer of a day is asked about. */
export function askingsOn(spans: readonly Span[], friday: boolean, quiet: ReminderSettings['quiet']): Asking[] {
  return spans.flatMap(({ slot, start, end }): Asking[] => {
    if (slot === 'FAJR') {
      const at = end + AFTER_SUNRISE;
      return [{ slot, end, over: true, at: isQuiet(at, quiet) ? quietAround(at, quiet).end : at }];
    }
    const at = start + (slot === 'ZUHR' && friday ? AFTER_FRIDAY : AFTER[slot]);
    if (!isQuiet(at, quiet)) return [{ slot, at, end, over: at >= end }];
    const hours = quietAround(at, quiet);
    const before = hours.start - BEFORE_QUIET;
    if (before >= start + BEFORE_QUIET) return [{ slot, at: before, end, over: false }];
    // Isha that begins too late to ask about: in the morning, a little after Fajr's own question
    const after = hours.end + (slot === 'ISHA' ? BEFORE_QUIET : 0);
    return [{ slot, at: after, end, over: after >= end }];
  });
}

/** The buttons that log a prayer, and what the reminder says once one is pressed. */
function yesTo(slot: Slot, friday: boolean, discreet: boolean): Pick<PlanItem, 'actions' | 'said'> {
  if (discreet) return { actions: [{ id: 'prayed', title: BUTTON.done }], said: Object.fromEntries(SETTLED_BY.map((a) => [a, 'Saved'])) };
  return {
    actions: friday
      ? [
          { id: 'jumuah', title: BUTTON.jumuah },
          { id: 'dhuhr', title: BUTTON.dhuhr },
        ]
      : [{ id: 'prayed', title: BUTTON.prayed }],
    said: { prayed: logged(friday ? PRAYER_LABEL.JUMMAH : PRAYER_LABEL[slot]), jumuah: logged(PRAYER_LABEL.JUMMAH), dhuhr: logged(PRAYER_LABEL.ZUHR) },
  };
}

/**
 * That a prayer's time has begun. Quiet hours hold back every one but Fajr's,
 * which is there only because someone chose to hear it. A phone that brings it
 * late still says something true: it goes once the question takes its place.
 */
function callItem(day: Day, { slot, start, end }: Span, asked: number, input: PlanInput): PlanItem {
  const { discreet, quiet } = input.settings;
  const friday = slot === 'ZUHR' && isFriday(day);
  const gone = Math.min(asked, end, GONE_AT);
  const until = Math.max(start, gone - WINDOW);
  return {
    id: `${prayerKey(day, slot)}/begins`,
    channel: 'calls',
    at: wallClock(day, start),
    until: wallClock(day, slot === 'FAJR' ? until : beforeQuiet(start, until, quiet)),
    gone: wallClock(day, gone),
    away: AWAY.always,
    about: [prayerKey(day, slot)],
    ...(discreet ? DISCREET : friday ? beginsFriday : begins(PRAYER_LABEL[slot], slot === 'ISHA' ? null : displayTime(fromMinutes(end)))),
    ...yesTo(slot, friday, discreet),
    url: TODAY_URL,
    data: { kind: 'prayer', date: day, slot, friday },
  };
}

function prayerItem(day: Day, ask: Asking, input: PlanInput): PlanItem {
  const { slot, at, end, over } = ask;
  const friday = slot === 'ZUHR' && isFriday(day);
  const label = PRAYER_LABEL[slot];
  const { discreet, quiet } = input.settings;
  const words = slot === 'FAJR' ? askFajr : friday ? askFriday : over ? (slot === 'ISHA' && at >= DAY ? askIshaLastNight : askAfter(label)) : askPrayer(label);
  const { actions: yes, said } = yesTo(slot, friday, discreet);
  const latest = isQuiet(end - NUDGE_BEFORE_END, quiet) ? Math.min(end - NUDGE_BEFORE_END, quietAround(end - NUDGE_BEFORE_END, quiet).start - 1) : end - NUDGE_BEFORE_END;
  return {
    id: prayerKey(day, slot),
    channel: 'prayers',
    at: wallClock(day, at),
    until: wallClock(day, beforeQuiet(at, over ? at + KEPT_FOR : Math.max(at, Math.min(end - 1 - WINDOW, GONE_AT)), quiet)),
    gone: wallClock(day, Math.max(GONE_AT, over ? at + KEPT_FOR : 0)),
    away: AWAY.all,
    about: [prayerKey(day, slot)],
    ...(discreet ? DISCREET : words),
    actions: [...yes, { id: 'notyet', title: BUTTON.notYet }],
    said,
    ...(over
      ? {}
      : {
          nudge: {
            channel: 'nudges' as const,
            after: NUDGE_AFTER,
            latest: wallClock(day, latest),
            gone: wallClock(day, Math.min(end, GONE_AT)),
            ...(discreet ? DISCREET : stillTime(friday ? 'Friday’s prayer' : label, slot === 'ISHA' ? null : displayTime(fromMinutes(end)))),
            // One yes and no second "Not yet": it asks nothing twice
            actions: yes,
            said,
          },
        }),
    url: TODAY_URL,
    data: { kind: 'prayer', date: day, slot, friday },
  };
}

// ── The evening, and habits at a time of their own ────────────────────────────

const habitTap = ({ item, credit }: DayItem): HabitTap => ({
  id: item.id,
  kind: item.kind,
  unit: credit.span.unit,
  target: credit.target,
  steps: credit.span.unit === 'STEPS' ? credit.span.steps.map((s) => s.id) : [],
  logged: credit.logged,
});

const inTurn = <T,>(lines: readonly T[], day: Day): T => lines[Math.round(fromDay(day).getTime() / 86_400_000) % lines.length]!;

/** The evening's time, moved in five-minute steps to keep clear of the prayers and out of quiet hours. */
export function eveningAt(wanted: string, askings: readonly number[], quiet: ReminderSettings['quiet']): number | null {
  const from = toMinutes(wanted);
  const clear = (m: number) => !isQuiet(m, quiet) && askings.every((a) => Math.abs(a - m) >= APART);
  for (let by = 0; by <= 180; by += 5) {
    if (from + by < DAY && clear(from + by)) return from + by;
    if (clear(from - by)) return from - by;
  }
  return null;
}

function eveningItems(day: Day, at: number, open: readonly DayItem[], complete: boolean, input: PlanInput): PlanItem[] {
  const { discreet, quiet } = input.settings;
  const base = { channel: 'evening' as const, at: wallClock(day, at), until: wallClock(day, beforeQuiet(at, at + 120, quiet)), gone: wallClock(day, GONE_AT) };
  const say = (body: string) => (discreet ? DISCREET : { title: EVENING, body });
  const none: TapData = { kind: 'none' };
  const hope = { ...base, ...say(inTurn(HOPE, day)), actions: [], about: [], url: WAY_BACK_URL, data: none };
  const done = { ...say(inTurn(ALL_DONE, day)), actions: [] };

  let tonight: PlanItem;
  const id = `${day}/evening`;
  if (open.length === 1) {
    const only = open[0]!;
    tonight = {
      ...base,
      id,
      away: AWAY.all,
      ...say(askHabit(only)),
      actions: [
        { id: 'done', title: BUTTON.done },
        { id: 'skip', title: BUTTON.notToday },
      ],
      said: { done: discreet ? 'Saved' : logged(only.item.name) },
      about: [habitKey(day, only.item.id)],
      url: TODAY_URL,
      data: { kind: 'habits', date: day, items: [habitTap(only)] },
    };
  } else if (open.length) {
    tonight = {
      ...base,
      id,
      away: AWAY.all,
      ...say(stillOpen(open.map((r) => r.item.name))),
      // Discreet, "All done" would tick things nobody named: the app shows which
      actions: discreet
        ? [{ id: 'open', title: BUTTON.open }]
        : [
            { id: 'alldone', title: BUTTON.allDone },
            { id: 'open', title: BUTTON.open },
          ],
      said: { alldone: 'All logged' },
      about: open.map((r) => habitKey(day, r.item.id)),
      changed: { ...say(FEW_OPEN), actions: [{ id: 'open', title: BUTTON.open }] },
      url: TODAY_URL,
      data: { kind: 'habits', date: day, items: open.map(habitTap) },
    };
  } else if (complete) {
    tonight = { ...base, id, away: AWAY.all, ...done, about: [], url: TODAY_URL, data: none };
  } else {
    tonight = { ...hope, id, away: AWAY.all };
  }
  return [tonight, { ...hope, id: `${day}/hope`, away: AWAY.evening }, 
    // Not where the prayers go on being called: it says that nothing more will come
    ...(SLOTS.some(({ slot }) => input.settings.calls[slot]) ? [] : [{ ...hope, ...say(GOING_QUIET), id: `${day}/last`, away: AWAY.last }]),
  ];
}

function habitItem(day: Day, at: number, row: DayItem, input: PlanInput): PlanItem {
  const { discreet } = input.settings;
  return {
    id: habitKey(day, row.item.id),
    channel: 'evening',
    at: wallClock(day, at),
    until: wallClock(day, at + 180),
    gone: wallClock(day, GONE_AT),
    away: AWAY.all,
    about: [habitKey(day, row.item.id)],
    ...(discreet ? DISCREET : { title: row.item.name, body: askHabit(row) }),
    actions: [
      { id: 'done', title: BUTTON.done },
      { id: 'skip', title: BUTTON.notToday },
    ],
    said: { done: discreet ? 'Saved' : logged(row.item.name) },
    url: TODAY_URL,
    data: { kind: 'habits', date: day, items: [habitTap(row)] },
  };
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
  if (settings.on) {
    for (let i = 0; i <= PLAN_DAYS; i += 1) {
      const day = shiftDay(first, i);
      if (settings.pausedUntil && day < settings.pausedUntil) continue;
      // Before the excused days: a medicine is taken on those too
      items.push(...ownItemsOn(day, input, PLAN_DAYS));
      if (input.excused?.(day)) continue;
      items.push(...itemsOn(day, input, timesOf(day), timesOf(shiftDay(day, 1)), day === today));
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
    // The last day's stay in it, so one still in the list can be answered
    items: items.filter((x) => x.gone > wallClock(today, now.getHours() * 60 + now.getMinutes())),
  };
}

/** Where the week stands on a day of it for what is asked so many times a week, as far as today tells. */
function weekStands({ today, routine }: PlanInput, day: Day, item: RoutineItem) {
  const week = weekOf(item, day, () => false);
  if (!week || !today || weekStart(today.date) !== weekStart(day)) return week;
  const before = today.weeks?.find((w) => w.itemId === item.id)?.before ?? 0;
  const kept = day > today.date && routineOn(routine, today.date, today).some((r) => r.item.id === item.id && r.credit.kept);
  return { ...week, before: before + (kept ? 1 : 0) };
}

function itemsOn(day: Day, input: PlanInput, times: DayTimes | null, next: DayTimes | null, isToday: boolean): PlanItem[] {
  const { settings } = input;
  const out: PlanItem[] = [];
  const spans = times ? spansOn(times, next?.fajr ?? times.fajr) : [];
  const askings = askingsOn(spans, isFriday(day), settings.quiet).filter((a) => settings.prayers[a.slot]);
  const calls = spans.filter(({ slot, start }) => settings.calls[slot] && (slot === 'FAJR' || !isQuiet(start, settings.quiet)));
  out.push(...calls.map((c) => callItem(day, c, askings.find((a) => a.slot === c.slot)?.at ?? c.end, input)));
  out.push(...askings.map((a) => prayerItem(day, a, input)));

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
  const open = planned.filter((r) => !isDone(r) && !input.skipped.includes(habitKey(day, r.item.id)));
  const own = wanted.filter((r) => settings.habits[r.item.id] && !isDone(r) && !input.skipped.includes(habitKey(day, r.item.id)));
  out.push(...own.map((r) => habitItem(day, toMinutes(settings.habits[r.item.id]), r, input)));

  if (settings.evening.on) {
    const at = eveningAt(
      settings.evening.at,
      [...calls.map((c) => c.start), ...askings.map((a) => a.at)],
      settings.quiet
    );
    const complete = isToday && planned.length > 0 && planned.every(isDone) && SLOTS.every(({ slot }) => !settings.prayers[slot] || input.done.includes(prayerKey(day, slot)));
    if (at !== null) out.push(...eveningItems(day, at, open.filter((r) => !settings.habits[r.item.id]), complete, input));
  }
  return out;
}
