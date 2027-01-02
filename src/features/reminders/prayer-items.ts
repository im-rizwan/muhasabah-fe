import { displayTime, fromMinutes } from '@/features/prayer-times/time';
import { isFriday } from '@/features/today/date';
import { PRAYER_LABEL, SLOTS, type Slot } from '@/features/today/prayers';
import { ALWAYS, beforeQuiet, DAY, GONE_AT, isQuiet, keptFor, prayerKey, quietAround, TODAY_URL, wallClock, WINDOW, type ActionId, type DayPlan, type DayTimes, type PlanItem, type Step, type TapData, type Then } from './item';
import type { ReminderSettings } from './settings';
import {
  askAfter, askAgain, askAll, askEach, askFajr, askFriday, askIshaLastNight, askPrayer, askRest, askWhere, beginsAt, begins, beginsFriday, BUTTON, DISCREET, logged, prayedAt, stillTime, WHOLE,
} from './words';

/** Every reminder about the five prayers: before one, when it begins, the question after it, asking again, before its time ends, and all five at once. */

/** Minutes after a prayer begins: time for the answer to be yes, and still time to pray. */
const AFTER: Record<Exclude<Slot, 'FAJR'>, number> = { ZUHR: 45, ASR: 45, MAGHRIB: 25, ISHA: 45 };
const AFTER_FRIDAY = 60;
/** Fajr is asked about after sunrise, so the question never wakes anyone. */
const AFTER_SUNRISE = 30;
/** Without a sunrise (times typed in by hand), Fajr's time is taken to be over by then. */
const FAJR_LASTS = 90;
/** A question that quiet hours would swallow comes this long before they begin, if the prayer has begun by then. */
const BEFORE_QUIET = 10;
/** Wudu, and the way to where they pray. */
const BEFORE_IT_BEGINS = 10;
/** Minutes from "Not yet" to its one reminder, and from the question to asking once more. */
const NUDGE_AFTER = 45;
const AGAIN_EVERY: Record<ReminderSettings['again'], number> = { off: 0, once: NUDGE_AFTER, hour: 60, half: 30, quarter: 15 };
/** The last useful moment for a nudge: enough to make wudu and pray. */
const NUDGE_BEFORE_END = 25;
/** Two about the same prayer keep this far apart. */
const ENDING_APART = 15;
/** How long after a prayer's time a kept question is still worth showing. */
const KEPT_FOR = 240;
/** "Where did you pray?" waits this long, and then the prayer is logged without it. */
const WHERE_LASTS = 10;
const MOST_PLACES = 3;

export interface Span {
  slot: Slot;
  start: number;
  end: number;
}

export interface Asking {
  slot: Slot;
  at: number;
  /** When its time ends. */
  end: number;
  /** Its time is over by the time it's asked. */
  over: boolean;
}

/** When each prayer's time begins and ends. Far north in summer or winter one may not exist that day: it is left out. */
export function spansOn(times: DayTimes, tomorrowFajr: number): Span[] {
  const starts: Record<Slot, number> = { FAJR: times.fajr, ZUHR: times.zuhr, ASR: times.asr, MAGHRIB: times.maghrib, ISHA: times.isha };
  const ends: Record<Slot, number> = { FAJR: times.sunrise ?? times.fajr + FAJR_LASTS, ZUHR: times.asr, ASR: times.maghrib, MAGHRIB: times.isha, ISHA: DAY + tomorrowFajr };
  return SLOTS.map(({ slot }) => ({ slot, start: starts[slot], end: ends[slot] })).filter(({ start, end }) => !Number.isNaN(start) && !Number.isNaN(end));
}

/** When each prayer of a day is asked about. */
export function askingsOn(spans: readonly Span[], friday: boolean, quiet: ReminderSettings['quiet']): Asking[] {
  return spans.map(({ slot, start, end }): Asking => {
    if (slot === 'FAJR') {
      const at = end + AFTER_SUNRISE;
      return { slot, end, over: true, at: isQuiet(at, quiet) ? quietAround(at, quiet).end : at };
    }
    const at = start + (slot === 'ZUHR' && friday ? AFTER_FRIDAY : AFTER[slot]);
    if (!isQuiet(at, quiet)) return { slot, at, end, over: at >= end };
    const hours = quietAround(at, quiet);
    const before = hours.start - BEFORE_QUIET;
    if (before >= start + BEFORE_QUIET) return { slot, at: before, end, over: false };
    // Isha that begins too late to ask about: in the morning, a little after Fajr's own question
    const after = hours.end + (slot === 'ISHA' ? BEFORE_QUIET : 0);
    return { slot, at: after, end, over: after >= end };
  });
}

const theFriday = (day: string, slot: Slot) => slot === 'ZUHR' && isFriday(day);
/** When its time ends, as it is shown; null for Isha, whose end the app doesn't say. */
const untilOf = (slot: Slot, end: number) => (slot === 'ISHA' ? null : displayTime(fromMinutes(end)));
const nameOf = (slot: Slot, friday: boolean) => (friday ? 'Friday’s prayer' : PRAYER_LABEL[slot]);

// ── What can be answered ──────────────────────────────────────────────────────

/** After a prayer is logged: where it was prayed. One press more, and the log is safe without it. */
function whereFor(day: string, slot: Slot, { input }: DayPlan): Then | undefined {
  const places = (input.places ?? []).slice(0, MOST_PLACES);
  if (input.settings.details !== 'where' || input.settings.discreet || !places.length) return undefined;
  const label = PRAYER_LABEL[slot];
  return {
    on: ['prayed', 'later', 'madeup', 'jumuah', 'dhuhr'],
    items: [
      {
        title: logged(label),
        body: askWhere,
        actions: places.map((p) => ({ id: `at:${p.id}` as const, title: p.name })),
        about: [],
        said: Object.fromEntries(places.map((p) => [`at:${p.id}`, prayedAt(theFriday(day, slot) ? 'Friday prayer' : label, p)])),
        data: { kind: 'place', date: day, slot, places },
        lasts: WHERE_LASTS,
      },
    ],
  };
}

type Answers = Pick<PlanItem, 'actions' | 'said' | 'then'> & { data: TapData };

/** The buttons that log a prayer, and what each says once pressed. `simple`: only that it was prayed, at a moment when it can't be late. */
function yesTo(slot: Slot, plan: DayPlan, { simple = false, over = false } = {}): Answers {
  const { day, input } = plan;
  const { discreet, details } = input.settings;
  const friday = theFriday(day, slot);
  const label = PRAYER_LABEL[slot];
  const data: TapData = { kind: 'prayer', date: day, slot, friday };
  if (discreet) return { actions: [{ id: 'prayed', title: BUTTON.done }], said: Object.fromEntries((['prayed', 'jumuah', 'dhuhr'] as const).map((a) => [a, 'Saved'])), data };
  const then = whereFor(day, slot, plan);
  const button = (id: ActionId, title: string) => ({ id, title });
  // Jumu'ah or Dhuhr is asked on a Friday, and that takes both buttons
  const actions = friday
    ? [button('jumuah', BUTTON.jumuah), button('dhuhr', BUTTON.dhuhr)]
    : simple || details === 'prayed'
      ? [button('prayed', BUTTON.prayed)]
      : [button('prayed', BUTTON.onTime), over ? button('madeup', BUTTON.madeUp) : button('later', BUTTON.later)];
  return {
    actions,
    said: { prayed: logged(friday ? PRAYER_LABEL.JUMMAH : label), jumuah: logged(PRAYER_LABEL.JUMMAH), dhuhr: logged(PRAYER_LABEL.ZUHR), later: logged(label), madeup: logged(label) },
    ...(then && { then }),
    data,
  };
}

const NOT_YET = { id: 'notyet' as const, title: BUTTON.notYet };

// ── One reminder each ─────────────────────────────────────────────────────────

const about = (day: string, slot: Slot) => ({ tag: prayerKey(day, slot), about: [prayerKey(day, slot)], url: TODAY_URL });

/** Ten minutes before. Says the hour and not "in ten minutes", because an Android phone may bring it late. */
function beforeItem({ slot, start }: Span, plan: DayPlan): PlanItem {
  const { day, input, rank } = plan;
  const at = start - BEFORE_IT_BEGINS;
  return {
    ...about(day, slot),
    id: `${prayerKey(day, slot)}/before`,
    channel: 'company',
    at: wallClock(day, at),
    until: wallClock(day, at),
    gone: wallClock(day, start),
    away: keptFor(2, rank),
    ...(input.settings.discreet ? DISCREET : beginsAt(nameOf(slot, theFriday(day, slot)), displayTime(fromMinutes(start)))),
    actions: [],
    data: { kind: 'none' },
  };
}

/**
 * That a prayer's time has begun. Quiet hours hold back every one but Fajr's,
 * which is there only because someone chose to hear it. A phone that brings it
 * late still says something true: it goes once the question takes its place.
 */
function callItem({ slot, start, end }: Span, asked: number, plan: DayPlan): PlanItem {
  const { day, input } = plan;
  const { discreet, quiet } = input.settings;
  const gone = Math.min(asked, end, GONE_AT);
  const until = Math.max(start, gone - WINDOW);
  return {
    ...about(day, slot),
    id: `${prayerKey(day, slot)}/begins`,
    core: true,
    channel: 'calls',
    at: wallClock(day, start),
    until: wallClock(day, slot === 'FAJR' ? until : beforeQuiet(start, until, quiet)),
    gone: wallClock(day, gone),
    away: ALWAYS,
    ...(discreet ? DISCREET : theFriday(day, slot) ? beginsFriday : begins(PRAYER_LABEL[slot], untilOf(slot, end))),
    ...yesTo(slot, plan, { simple: true }),
  };
}

function questionItem({ slot, at, end, over }: Asking, plan: DayPlan): PlanItem {
  const { day, input, rank } = plan;
  const { discreet, quiet, again } = input.settings;
  const friday = theFriday(day, slot);
  const label = PRAYER_LABEL[slot];
  const words = slot === 'FAJR' ? askFajr : friday ? askFriday : over ? (slot === 'ISHA' && at >= DAY ? askIshaLastNight : askAfter(label)) : askPrayer(label);
  const yes = yesTo(slot, plan, { over });
  const latest = isQuiet(end - NUDGE_BEFORE_END, quiet) ? Math.min(end - NUDGE_BEFORE_END, quietAround(end - NUDGE_BEFORE_END, quiet).start - 1) : end - NUDGE_BEFORE_END;
  return {
    ...about(day, slot),
    id: prayerKey(day, slot),
    core: true,
    channel: 'prayers',
    at: wallClock(day, at),
    until: wallClock(day, beforeQuiet(at, over ? at + KEPT_FOR : Math.max(at, Math.min(end - 1 - WINDOW, GONE_AT)), quiet)),
    gone: wallClock(day, Math.max(GONE_AT, over ? at + KEPT_FOR : 0)),
    away: keptFor(0, rank),
    ...(discreet ? DISCREET : words),
    ...yes,
    actions: [...yes.actions, NOT_YET],
    // Where it asks again by itself, "Not yet" needs no reminder of its own
    ...(over || again !== 'off'
      ? {}
      : {
          nudge: {
            channel: 'nudges' as const,
            after: NUDGE_AFTER,
            latest: wallClock(day, latest),
            gone: wallClock(day, Math.min(end, GONE_AT)),
            ...(discreet ? DISCREET : stillTime(nameOf(slot, friday), untilOf(slot, end))),
            // One yes and no second "Not yet": it asks nothing twice
            actions: yes.actions,
            said: yes.said,
            ...(yes.then && { then: yes.then }),
          },
        }),
  };
}

/** The question again, for as long as there is time to pray and nobody answered. */
function againItems({ slot, at: asked, end, over }: Asking, plan: DayPlan): PlanItem[] {
  const { day, input, rank } = plan;
  const { again, quiet, discreet } = input.settings;
  const every = AGAIN_EVERY[again];
  if (!every || over) return [];
  const yes = yesTo(slot, plan);
  const last = beforeQuiet(asked, end - NUDGE_BEFORE_END, quiet);
  const out: PlanItem[] = [];
  for (let at = asked + every; at <= last && (again !== 'once' || !out.length); at += every) {
    out.push({
      ...about(day, slot),
      id: `${prayerKey(day, slot)}/again${out.length ? out.length + 1 : ''}`,
      channel: 'nudges',
      at: wallClock(day, at),
      until: wallClock(day, Math.max(at, Math.min(last, at + every) - WINDOW)),
      gone: wallClock(day, Math.min(end, GONE_AT)),
      away: keptFor(again === 'once' ? 1 : 2, rank),
      ...(discreet ? DISCREET : askAgain(nameOf(slot, theFriday(day, slot)), untilOf(slot, end))),
      ...yes,
      actions: [...yes.actions, NOT_YET],
    });
  }
  return out;
}

/** Enough time left for wudu and the prayer. */
function endingItem({ slot, end }: Span, plan: DayPlan): PlanItem {
  const { day, input, rank } = plan;
  const at = end - NUDGE_BEFORE_END;
  return {
    ...about(day, slot),
    id: `${prayerKey(day, slot)}/ending`,
    channel: 'nudges',
    at: wallClock(day, at),
    until: wallClock(day, at + NUDGE_BEFORE_END - WINDOW - 5),
    gone: wallClock(day, end),
    away: keptFor(2, rank),
    ...(input.settings.discreet ? DISCREET : stillTime(nameOf(slot, theFriday(day, slot)), untilOf(slot, end))),
    ...yesTo(slot, plan),
  };
}

const minuteOf = (day: string, item: PlanItem) => (item.at.slice(0, 10) > day ? DAY : 0) + Number(item.at.slice(11, 13)) * 60 + Number(item.at.slice(14));

/** All that comes about the prayers of a day, but for the one question about all of them. Notes when, in `plan.taken`. */
export function prayerItems(plan: DayPlan): PlanItem[] {
  const { day, input, times, next, taken } = plan;
  if (!times) return [];
  const { calls, prayers, quiet, before, ending } = input.settings;
  const spans = spansOn(times, next?.fajr ?? times.fajr);
  const askings = askingsOn(spans, isFriday(day), quiet).filter((a) => prayers[a.slot]);
  const out: PlanItem[] = [];
  for (const span of spans) {
    const asking = askings.find((a) => a.slot === span.slot);
    const called = calls[span.slot] && (span.slot === 'FAJR' || !isQuiet(span.start, quiet));
    if (called && before && span.slot !== 'FAJR' && !isQuiet(span.start - BEFORE_IT_BEGINS, quiet)) out.push(beforeItem(span, plan));
    if (called) out.push(callItem(span, asking?.at ?? span.end, plan));
    if (!asking && !called) continue;
    const asked = asking ? [questionItem(asking, plan), ...againItems(asking, plan)] : [];
    out.push(...asked);
    // Fajr's only for someone who is woken for it; Isha's end isn't said anywhere
    const at = span.end - NUDGE_BEFORE_END;
    const last = Math.max(span.start, ...asked.map((x) => minuteOf(day, x)).filter((m) => m < span.end));
    if (ending && span.slot !== 'ISHA' && (span.slot === 'FAJR' ? called : !isQuiet(at, quiet)) && at - last >= ENDING_APART) out.push(endingItem(span, plan));
  }
  taken.push(...out.map((x) => minuteOf(day, x)));
  return out;
}

// ── All five at once ──────────────────────────────────────────────────────────

/** The prayers whose time has come, long enough ago to ask about them at `at`. */
export function prayedBy(at: number, { times, next, day, input }: DayPlan): Slot[] {
  if (!times) return [];
  return askingsOn(spansOn(times, next?.fajr ?? times.fajr), isFriday(day), input.settings.quiet).filter((a) => a.at <= at).map((a) => a.slot);
}

/**
 * For someone who wants one moment and not five: "Did you pray all five
 * today?", and one by one in the same place for a day that wasn't all.
 * `rest`: what follows once the prayers are answered.
 */
export function wholeItem(at: number, slots: readonly Slot[], rest: readonly Step[], plan: DayPlan): PlanItem {
  const { day, input, rank } = plan;
  const { discreet, quiet } = input.settings;
  const done = slots.filter((slot) => input.done.includes(prayerKey(day, slot)));
  const each: Step[] = slots.map((slot) => {
    const { then: _where, ...yes } = yesTo(slot, plan);
    return { ...askEach(PRAYER_LABEL[slot]), ...yes, actions: [...yes.actions, NOT_YET], about: [prayerKey(day, slot)] };
  });
  const open = { id: 'open' as const, title: BUTTON.open };
  const then: Then = { on: ['all', 'one'], items: [...each, ...rest] };
  const said = { all: WHOLE.said };
  const one = { id: 'one' as const, title: BUTTON.oneByOne };
  const asks = { title: WHOLE.title, body: done.length ? askRest : askAll(slots.length === SLOTS.length) };
  const all = { id: 'all' as const, title: done.length ? BUTTON.theRest : slots.length === SLOTS.length ? BUTTON.allFive : BUTTON.allOfThem };
  return {
    id: `${day}/whole`,
    core: true,
    channel: 'prayers',
    at: wallClock(day, at),
    until: wallClock(day, beforeQuiet(at, at + 120, quiet)),
    gone: wallClock(day, GONE_AT),
    away: keptFor(0, rank),
    about: slots.map((slot) => prayerKey(day, slot)),
    url: TODAY_URL,
    data: { kind: 'prayers', date: day, slots: [...slots] },
    ...(discreet
      ? { ...DISCREET, actions: [open] }
      : {
          ...asks,
          actions: [all, one, { id: 'notyet' as const, title: BUTTON.askLater }],
          changed: { title: WHOLE.title, body: askRest, actions: [{ id: 'all' as const, title: BUTTON.theRest }, one, { id: 'notyet' as const, title: BUTTON.askLater }] },
          said,
          then,
          nudge: { channel: 'nudges' as const, after: NUDGE_AFTER, latest: wallClock(day, beforeQuiet(at, at + 120, quiet)), gone: wallClock(day, GONE_AT), ...asks, actions: [all, one], said, then },
        }),
  };
}
