import { displayTime, fromMinutes, toMinutes } from '@/features/prayer-times/time';
import type { DayItem } from '@/features/routine/logic';
import { fromDay, type Day } from '@/features/shared/dates';
import { PRAYER_LABEL, SLOTS } from '@/features/today/prayers';
import { beforeQuiet, clearAt, DAY, GONE_AT, goodbyeFor, habitKey, hopeFor, isQuiet, keptFor, TODAY_URL, wallClock, WAY_BACK_URL, type DayPlan, type HabitTap, type PlanItem, type Step, type TapData } from './item';
import type { Rank } from './levels';
import {
  ALL_DONE, askHabit, askHowMany, askLaterToday, BUTTON, DISCREET, EVENING, FEW_OPEN, GOING_QUIET, GOOD_NIGHT, goodNight, greet, GREETING, HOPE, logged, NOW, room, smallTonight, stillOpen, toAvoid,
} from './words';

/** Every reminder about the day itself: good morning, the routine through the day, the evening and good night. */

/** All of these keep clear of the prayers' own by this much; with the most company there is less room. */
const APART: Record<Rank, number> = { 0: 20, 1: 20, 2: 10 };
/** Good morning comes this long after quiet hours, and good night this long before them. */
const AFTER_QUIET = 5;
const BEFORE_QUIET = 15;
/** Without quiet hours. */
const MORNING = 7 * 60;
const NIGHT = 22 * 60 + 30;
/** Where the routine goes in the day, by the part of it each thing belongs to. What belongs to none takes the first that is free. */
const PLACES = { MORNING: 8 * 60 + 30, DAY: 14 * 60, EVENING: 20 * 60 + 40 } as const;
const ANY_PLACE = [14 * 60, 17 * 60 + 10, 10 * 60 + 30, 8 * 60 + 30, 20 * 60 + 40] as const;
/** Between two prayers, for something still open; only with the most company. */
const ROOM_AT = [10 * 60 + 30, 17 * 60 + 10] as const;
const IN_AN_HOUR = 60;
/** Coming back to something by itself: a little after "In an hour" would have. */
const BACK_AFTER = 75;
const MOST_COME_BACK = 2;
const LATE_AFTER = 45;

export const habitTap = ({ item, credit }: DayItem): HabitTap => ({
  id: item.id,
  kind: item.kind,
  unit: credit.span.unit,
  target: credit.target,
  steps: credit.span.unit === 'STEPS' ? credit.span.steps.map((s) => s.id) : [],
  logged: credit.logged,
});

const inTurn = <T,>(lines: readonly T[], day: Day, by = 0): T => lines[(Math.round(fromDay(day).getTime() / 86_400_000) + by) % lines.length]!;
const none: TapData = { kind: 'none' };
const tapsOf = (day: Day, rows: readonly DayItem[]): TapData => ({ kind: 'habits', date: day, items: rows.map(habitTap) });

const DONE = { id: 'done' as const, title: BUTTON.done };
const NOT_TODAY = { id: 'skip' as const, title: BUTTON.notToday };
const IN_A_WHILE = { id: 'notyet' as const, title: BUTTON.inAnHour };
const OPEN = { id: 'open' as const, title: BUTTON.open };

// ── The evening ───────────────────────────────────────────────────────────────

/** What is still open of the routine, as one question. Null when nothing is. */
export function openStep({ day, input }: DayPlan, open: readonly DayItem[]): Step | null {
  const { discreet } = input.settings;
  const say = (body: string) => (discreet ? DISCREET : { title: EVENING, body });
  const only = open.length === 1 ? open[0]! : null;
  if (!open.length) return null;
  const asks = { about: open.map((r) => habitKey(day, r.item.id)), data: tapsOf(day, open) };
  if (only) return { ...asks, ...say(askHabit(only)), actions: [toAvoid(only) && !discreet ? { ...DONE, title: BUTTON.keptTo } : DONE, NOT_TODAY], said: { done: discreet ? 'Saved' : logged(only.item.name) } };
  return {
    ...asks,
    ...say(stillOpen(open.filter((r) => !toAvoid(r)).map((r) => r.item.name), open.filter(toAvoid).map((r) => r.item.name))),
    // Discreet, "All done" would tick things nobody named: the app shows which
    actions: discreet ? [OPEN] : [{ id: 'alldone', title: BUTTON.allDone }, OPEN],
    said: { alldone: 'All logged' },
  };
}

/** `complete`: everything chosen for today is done. `tonight`: another question in its place. */
export function eveningItems(at: number, open: readonly DayItem[], complete: boolean, tonight: PlanItem | null, plan: DayPlan): PlanItem[] {
  const { day, input, rank } = plan;
  const { discreet, quiet, calls } = input.settings;
  const say = (body: string) => (discreet ? DISCREET : { title: EVENING, body });
  const base = { channel: 'evening' as const, at: wallClock(day, at), until: wallClock(day, beforeQuiet(at, at + 120, quiet)), gone: wallClock(day, GONE_AT), tag: `${day}/evening` };
  const hope = { ...base, ...say(inTurn(HOPE, day)), actions: [], about: [], url: WAY_BACK_URL, data: none };
  const step = openStep(plan, open);
  const usual = { ...base, id: `${day}/evening`, core: true as const, away: keptFor(0, rank) };
  const first: PlanItem =
    tonight ??
    (step
      ? { ...usual, ...step, url: TODAY_URL, ...(open.length > 1 && { changed: { ...say(FEW_OPEN), actions: [OPEN] } }) }
      : complete
        ? { ...usual, ...say(inTurn(ALL_DONE, day)), actions: [], about: [], url: TODAY_URL, data: none }
        : { ...hope, ...usual });
  return [
    first,
    { ...hope, id: `${day}/hope`, away: hopeFor(rank) },
    // Not where the prayers go on being called: it says that nothing more will come
    ...(SLOTS.some(({ slot }) => calls[slot]) ? [] : [{ ...hope, ...say(GOING_QUIET), id: `${day}/last`, away: goodbyeFor(rank) }]),
  ];
}

/** Once more, for what is left. */
export function lateItem(evening: number, all: readonly DayItem[], plan: DayPlan): PlanItem | null {
  // "Even a little" means nothing of what they stay away from
  const open = all.filter((r) => !toAvoid(r));
  const { day, input, rank, taken } = plan;
  const step = openStep(plan, open);
  const at = clearAt(evening + LATE_AFTER, taken, input.settings.quiet, APART[rank]);
  if (!step || at === null || at <= evening) return null;
  taken.push(at);
  return {
    ...step,
    ...(input.settings.discreet ? DISCREET : { title: EVENING, body: smallTonight(open) }),
    ...(open.length > 1 && !input.settings.discreet && { changed: { title: EVENING, body: FEW_OPEN, actions: [OPEN] } }),
    id: `${day}/evening/again`,
    tag: `${day}/evening`,
    channel: 'nudges',
    at: wallClock(day, at),
    until: wallClock(day, beforeQuiet(at, at + 60, input.settings.quiet)),
    gone: wallClock(day, GONE_AT),
    away: keptFor(2, rank),
    url: TODAY_URL,
  };
}

// ── The routine ───────────────────────────────────────────────────────────────

/** A question about one thing from the routine, and once more an hour after "In an hour". */
export function habitQuestion(row: DayItem, at: number, body: string, { day, input }: DayPlan) {
  const { discreet, quiet } = input.settings;
  const key = habitKey(day, row.item.id);
  const said = { done: discreet ? 'Saved' : logged(row.item.name) };
  // At a time they chose inside quiet hours, there is no "in an hour"
  const latest = isQuiet(at, quiet) ? at : beforeQuiet(at, at + 180, quiet);
  return {
    tag: key,
    about: [key],
    at: wallClock(day, at),
    until: wallClock(day, at + 180),
    gone: wallClock(day, GONE_AT),
    ...(discreet ? DISCREET : { title: row.item.name, body }),
    actions: [DONE, IN_A_WHILE, NOT_TODAY],
    said,
    nudge: { channel: 'nudges' as const, after: IN_AN_HOUR, latest: wallClock(day, latest), gone: wallClock(day, GONE_AT), ...(discreet ? DISCREET : { title: row.item.name, body: askHabit(row) }), actions: [DONE, NOT_TODAY], said },
    url: TODAY_URL,
    data: tapsOf(day, [row]),
  };
}

/** What suits "now" and "next": a fast is kept until Maghrib, a night's sleep is over, and staying away from something takes the whole day. */
const suitsNow = (r: DayItem) => r.item.kind !== 'FASTING' && r.item.kind !== 'SLEEP' && !toAvoid(r);
/** What could come next after an answer, whatever the hour: nothing that belongs to the morning, and the evening's last. */
export const upNext = (open: readonly DayItem[]): DayItem[] => [...open.filter((r) => suitsNow(r) && ['ANY', 'DAY'].includes(r.item.part)), ...open.filter((r) => suitsNow(r) && r.item.part === 'EVENING')];

/** The rest through the day, each at an hour that suits it. Five at most: with more, the others wait for the evening. */
export function dayItems(open: readonly DayItem[], plan: DayPlan): PlanItem[] {
  const { day, input, rank, taken, times } = plan;
  const { quiet, inDay, discreet } = input.settings;
  const free = new Set<number>(ANY_PLACE);
  const fitting = open.filter(suitsNow);
  const placed: { row: DayItem; at: number }[] = [];
  const put = (row: DayItem, wanted: number | undefined) => {
    if (wanted === undefined || !free.delete(wanted)) return;
    const at = clearAt(wanted, taken, quiet, APART[rank]);
    if (at === null) return;
    taken.push(at);
    placed.push({ row, at });
  };
  for (const row of fitting) if (row.item.part !== 'ANY') put(row, PLACES[row.item.part]);
  for (const row of fitting) if (row.item.part === 'ANY') put(row, ANY_PLACE.find((m) => free.has(m)));
  placed.sort((a, b) => a.at - b.at);

  const out: PlanItem[] = placed.map(({ row, at }, i) => ({
    ...habitQuestion(row, at, inTurn(NOW, day, i)(row), plan),
    id: `${habitKey(day, row.item.id)}/now`,
    channel: 'evening',
    away: keptFor(1, rank),
  }));
  // The evening gathers what is left of them, so by then these are out of the way
  const evening = Math.max(toMinutes(input.settings.evening.at), ...placed.map((p) => p.at + BACK_AFTER));
  const swept = (items: PlanItem[]) => (input.settings.evening.on ? items.map((x) => ({ ...x, gone: wallClock(day, evening), until: x.until < wallClock(day, evening) ? x.until : wallClock(day, evening) })) : items);
  if (inDay !== 'often') return swept(out);

  for (const { row, at: first } of placed.slice(0, MOST_COME_BACK)) {
    const at = clearAt(first + BACK_AFTER, taken, quiet, APART[rank]);
    if (at === null || at <= first) continue;
    taken.push(at);
    // Called off by "In an hour", which has its own (answers.ts)
    out.push({ ...habitQuestion(row, at, askLaterToday(row), plan), id: `${habitKey(day, row.item.id)}/now/again`, channel: 'nudges', away: keptFor(2, rank) });
  }
  for (const wanted of ROOM_AT) {
    const row = fitting.find((r) => r.item.part === 'ANY') ?? fitting.find((r) => r.item.part === 'DAY');
    if (!free.has(wanted) || !row || !times) continue;
    const at = clearAt(wanted, taken, quiet, APART[rank]);
    const ahead = SLOTS.map(({ slot, key }) => ({ slot, start: times[key] })).find((p) => at !== null && p.start > at);
    if (at === null || !ahead) continue;
    taken.push(at);
    out.push({
      ...habitQuestion(row, at, room(row, PRAYER_LABEL[ahead.slot], displayTime(fromMinutes(ahead.start))), plan),
      ...(discreet ? DISCREET : { title: row.item.name }),
      id: `${habitKey(day, row.item.id)}/room/${wanted}`,
      until: wallClock(day, Math.max(at, ahead.start - 20)),
      channel: 'company',
      away: keptFor(2, rank),
    });
  }
  return swept(out);
}

// ── Good morning, good night ──────────────────────────────────────────────────

export function greetingItem(rows: readonly DayItem[], plan: DayPlan): PlanItem | null {
  const { day, input, rank, taken } = plan;
  const { quiet, discreet, whole } = input.settings;
  const at = clearAt((quiet.from === quiet.to ? MORNING : toMinutes(quiet.to)) + AFTER_QUIET, taken, quiet, APART[rank]);
  if (at === null) return null;
  taken.push(at);
  return {
    id: `${day}/morning`,
    channel: 'company',
    at: wallClock(day, at),
    until: wallClock(day, at + 120),
    gone: wallClock(day, 12 * 60),
    away: keptFor(whole ? 0 : 1, rank),
    about: rows.map((r) => habitKey(day, r.item.id)),
    ...(discreet ? DISCREET : { title: GREETING, body: greet(rows.map((r) => r.item.name)) }),
    actions: [],
    url: TODAY_URL,
    data: none,
  };
}

/** The last of the day, and the way to fewer of them. For someone who has been silent a while, only that question. */
export function nightItems(plan: DayPlan): PlanItem[] {
  const { day, input, rank, next } = plan;
  const { quiet, discreet, night } = input.settings;
  if (!rank) return [];
  const at = (quiet.from === quiet.to ? NIGHT : toMinutes(quiet.from)) - BEFORE_QUIET;
  // Quiet hours that begin after midnight: the end of the day comes first
  const when = at < 12 * 60 ? DAY - BEFORE_QUIET : at;
  const base = { channel: 'company' as const, at: wallClock(day, when), until: wallClock(day, beforeQuiet(when, when + 30, quiet)), gone: wallClock(day, GONE_AT), about: [], url: 'muhasabah:///settings/reminders', data: { kind: 'level' as const } };
  const fajr = next && !Number.isNaN(next.fajr) ? displayTime(fromMinutes(next.fajr)) : null;
  const asks = Array.from({ length: rank }, (_, i) => keptFor(0, (i + 1) as Rank)[1] - 3);
  const out: PlanItem[] = asks.map((away, i) => ({
    ...base,
    id: `${day}/level${i || ''}`,
    away: [away, away] as const,
    ...(discreet ? DISCREET : askHowMany),
    actions: [
      { id: 'keep', title: BUTTON.keepThem },
      { id: 'fewer', title: BUTTON.fewer },
    ],
  }));
  if (night) {
    out.push({
      ...base,
      id: `${day}/night`,
      away: [0, asks[0]! - 1] as const,
      ...(discreet ? DISCREET : { title: GOOD_NIGHT, body: goodNight(fajr) }),
      actions: [
        { id: 'keep', title: BUTTON.keep },
        { id: 'fewer', title: BUTTON.fewerTomorrow },
      ],
    });
  }
  return out;
}
