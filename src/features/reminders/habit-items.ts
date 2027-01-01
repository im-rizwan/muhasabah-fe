import { displayTime, fromMinutes, toMinutes } from '@/features/prayer-times/time';
import { amountWords, isSimple, type DayItem } from '@/features/routine/logic';
import { islamicDay } from '@/ledger/islamic';
import { shiftDay, type Day } from '@/features/shared/dates';
import { isFriday } from '@/features/today/date';
import { habitQuestion, habitTap } from './day-items';
import { evenly, isDrink, isFood, shareBy, timesADay, windowOf, type Habit, type HabitReminder } from './fit';
import { clearAt, DAY, habitKey, isQuiet, keptFor, nudgeKey, quietAround, TODAY_URL, wallClock, type DayPlan, type PlanInput, type PlanItem } from './item';
import { askingsOn, spansOn } from './prayer-items';
import { askHabit, askShare, askSome, BUTTON, DISCREET, fastTomorrow, someLogged, WIND_DOWN } from './words';

/** Every reminder about one habit in a way of its own (fit.ts): through the day, at its times, after a prayer, and the evening before a fast. */

/** Through the day, they keep clear of everything else by this much. */
const APART = 15;
/** After the question about a prayer: that one first. */
const AFTER_ASKING = 10;
/** On a day of fasting, after breaking it. */
const AFTER_MAGHRIB = 30;
const MOST_AFTER_FAST = 3;
/** Glasses or cups that one press can add. */
const MOST_DRUNK = 4;
const LASTS = 120;
/** The evening before a fast, ahead of the evening's own question. */
const BEFORE_EVENING = 45;

export const habitOf = ({ item, credit }: DayItem): Habit => ({ kind: item.kind, unit: credit.span.unit, target: credit.target, name: item.name, part: item.part, ...(credit.span.word ? { word: credit.span.word } : null) });

/** How many habits come through the day by the level's own number: they share what a day has room for. */
export const spreading = ({ settings, routine }: Pick<PlanInput, 'settings' | 'routine'>): number =>
  routine.filter((i) => {
    const one = settings.habits[i.id];
    return !i.archivedAt && one?.way === 'SPREAD' && one.n === undefined;
  }).length;

/** What each asks for by itself: something to be done, or a share of an amount that can be logged in parts. */
const inParts = ({ credit }: DayItem): boolean => !isSimple(credit.span) && credit.span.unit !== 'STEPS';

interface Moment {
  nth: number;
  /** null: there's no good time for it on this day. */
  at: number | null;
}

/** A day someone fasts, as far as the app can tell: Ramadan, a fast of their routine, or one that is logged. */
export function isFastDay(day: Day, wanted: readonly DayItem[], today: PlanInput['today']): boolean {
  return islamicDay(day).month === 9 || wanted.some((r) => r.credit.span.ramadan || (r.item.kind === 'FASTING' && r.credit.planned)) || (today?.date === day && today.fasting.length > 0);
}

/** When each of a day's comes. Null when none can be placed: the habit is asked about in the evening then, with the others. */
function momentsOn(row: DayItem, reminder: HabitReminder, count: number, fasting: boolean, { day, input, times, next, taken }: DayPlan): Moment[] | null {
  const { quiet } = input.settings;
  if (reminder.way === 'TIMES') return [...reminder.at].sort().slice(0, count).map((at, nth) => ({ nth, at: toMinutes(at) }));
  if (reminder.way === 'PRAYER') {
    if (!times || !next) return null;
    const spans = spansOn(times, next.fajr);
    const asked = askingsOn(spans, isFriday(day), quiet);
    const moments = reminder.after.map((slot, nth): Moment => {
      const at = asked.find((a) => a.slot === slot)?.at;
      const start = spans.find((s) => s.slot === slot)?.start;
      if (at === undefined || start === undefined || at >= DAY) return { nth, at: null };
      if (!isQuiet(at + AFTER_ASKING, quiet)) return { nth, at: at + AFTER_ASKING };
      const last = quietAround(at + AFTER_ASKING, quiet).start - 5;
      return { nth, at: last > start && last > at - AFTER_ASKING ? last : null };
    });
    return moments.some((m) => m.at !== null) ? moments : null;
  }
  if (reminder.way !== 'SPREAD') return [];
  const window = windowOf(reminder, quiet);
  if (fasting && isFood(habitOf(row))) {
    // Nothing to eat or drink is mentioned before the fast is over
    if (!times) return [];
    window.from = Math.max(window.from, times.maghrib + AFTER_MAGHRIB);
    window.to = Math.max(window.from, quiet.from === quiet.to ? window.to : quietAround(window.from, quiet).start - APART, window.to);
    count = Math.min(count, MOST_AFTER_FAST);
  }
  let before = -1;
  return evenly(window.from, window.to, count).map((wanted, nth) => {
    const at = clearAt(wanted, taken, quiet, APART);
    if (at === null || at <= before || at < window.from - APART) return { nth, at: null };
    before = at;
    taken.push(at);
    return { nth, at };
  });
}

/** Some of it with one press: a glass, or a round number of what comes in hundreds. */
function littleOf({ credit: { span, target } }: DayItem, count: number): number {
  const share = target / count;
  if (span.unit === 'WALKED') return Math.max(500, Math.round(share / 500) * 500);
  if (span.unit === 'MINUTES') return Math.max(5, Math.round(share / 5) * 5);
  return share < 10 ? 1 : Math.ceil(share);
}

/** One of several about an amount. Its words stay true until something is logged, and then the plan is made again. */
function partItem(row: DayItem, { nth, at }: { nth: number; at: number }, reminder: HabitReminder, count: number, plan: DayPlan): PlanItem {
  const { day, input, rank } = plan;
  const { discreet } = input.settings;
  const spread = reminder.way === 'SPREAD';
  const key = nudgeKey(day, row.item.id, nth);
  const { target, amount } = row.credit;
  const share = shareBy(nth, count, target) - (nth ? shareBy(nth - 1, count, target) : 0);
  const little = Math.min(littleOf(row, count), target - amount);
  // Only through the day does one catch up: of a medicine, never more than what this time is for
  // And never more at once than one of these is for: "+12 glasses" would read as something to drink now
  const more = Math.min(shareBy(nth, count, target) - amount, Math.ceil(target / count), isDrink(habitOf(row)) ? MOST_DRUNK : Infinity, target - amount);
  const adds = spread ? [...new Set([little, ...(more > little ? [more] : [])])] : [Math.min(share, target - amount)];
  const plain = { id: `add:${adds[0]!}` as const, title: BUTTON.done };
  return {
    id: key,
    // The newest takes the place of an older one; each hour of a medicine stays until it's answered
    tag: spread ? habitKey(day, row.item.id) : key,
    ...(reminder.way === 'TIMES' ? { core: true as const } : null),
    channel: 'evening',
    at: wallClock(day, at),
    until: wallClock(day, at + LASTS),
    gone: wallClock(day, spread ? DAY : DAY + 4 * 60),
    away: keptFor(spread ? 1 : 0, rank),
    about: [key],
    ...(discreet ? DISCREET : { title: row.item.name, body: spread ? askSome(row, nth, count) : askShare(row, share) }),
    actions: [
      ...(discreet || !spread ? [plain] : adds.map((n) => ({ id: `add:${n}` as const, title: `+${amountWords(row.credit.span, n)}` }))),
      { id: 'skip', title: spread ? BUTTON.enough : BUTTON.notThisOne },
    ],
    said: Object.fromEntries(adds.map((n) => [`add:${n}`, discreet ? 'Saved' : someLogged(row, n)])),
    url: TODAY_URL,
    data: { kind: 'part', date: day, item: habitTap(row), rest: spread },
  };
}

/** All of a day's about one habit in a way of its own. Null: it is asked about with the others. */
export function habitItems(row: DayItem, reminder: HabitReminder, wanted: readonly DayItem[], plan: DayPlan): PlanItem[] | null {
  const { day, input, rank } = plan;
  const { settings } = input;
  if (reminder.way === 'EVE') return null;
  const { target, amount } = row.credit;
  const id = row.item.id;
  const count = timesADay(reminder, target, settings, spreading(input));
  const moments = momentsOn(row, reminder, count, reminder.way === 'SPREAD' && isFastDay(day, wanted, input.today), plan);
  if (!moments) return null;
  const many = moments.length;
  return moments.flatMap(({ nth, at }): PlanItem[] => {
    if (at === null) return [];
    const key = nudgeKey(day, id, nth);
    if (input.done.includes(key) || input.skipped.includes(key)) return [];
    if (many > 1 && inParts(row)) return amount >= shareBy(nth, many, target) ? [] : [partItem(row, { nth, at }, reminder, many, plan)];
    if (reminder.way !== 'SPREAD') plan.taken.push(at);
    const words = row.item.kind === 'SLEEP' ? WIND_DOWN : askHabit(row);
    const one = { ...habitQuestion(row, at, words, plan), id: many > 1 ? key : habitKey(day, id), channel: 'evening' as const, away: keptFor(0, rank), ...(reminder.way === 'TIMES' && many > 1 ? { core: true as const } : null) };
    if (row.item.kind !== 'SLEEP') return [one];
    // It can't be done yet: the morning after says how long it was
    const { nudge: _none, ...bed } = one;
    return [{ ...bed, actions: [{ id: 'skip', title: BUTTON.notToday }] }];
  });
}

/** Of today's, those that ask for what is logged by now: the phone takes away any that are still in its list. */
export function coveredBy(day: Day, rows: readonly DayItem[], input: PlanInput): string[] {
  return rows.flatMap((row) => {
    const reminder = input.settings.habits[row.item.id];
    if (!reminder) return [];
    const count = timesADay(reminder, row.credit.target, input.settings, spreading(input));
    return Array.from({ length: count }, (_, nth) => nth)
      .filter((nth) => row.credit.kept || (count > 1 && inParts(row) && row.credit.amount >= shareBy(nth, count, row.credit.target)))
      .map((nth) => nudgeKey(day, row.item.id, nth));
  });
}

/** The evening before each fast that is reminded of so: time to plan suhoor, or to say that it won't be tomorrow. */
export function eveItems(tomorrows: readonly DayItem[], plan: DayPlan): PlanItem[] {
  const { day, input, rank, next, taken } = plan;
  const { settings } = input;
  const tomorrow = shiftDay(day, 1);
  // All of Ramadan is fasted: nobody needs to be told each evening
  if (islamicDay(tomorrow).month === 9 || input.excused?.(tomorrow)) return [];
  return tomorrows.flatMap((row): PlanItem[] => {
    const key = habitKey(tomorrow, row.item.id);
    if (settings.habits[row.item.id]?.way !== 'EVE' || !row.credit.planned || row.credit.week || row.credit.span.ramadan || input.skipped.includes(key)) return [];
    const at = clearAt(toMinutes(settings.evening.at) - BEFORE_EVENING, taken, settings.quiet, APART);
    if (at === null) return [];
    taken.push(at);
    return [
      {
        id: `${habitKey(day, row.item.id)}/eve`,
        channel: 'evening',
        at: wallClock(day, at),
        until: wallClock(day, at + LASTS),
        gone: wallClock(day, DAY + 4 * 60),
        away: keptFor(0, rank),
        about: [key],
        ...(settings.discreet ? DISCREET : { title: row.item.name, body: fastTomorrow(next && !Number.isNaN(next.fajr) ? displayTime(fromMinutes(next.fajr)) : null) }),
        actions: [{ id: 'skip', title: BUTTON.notThisTime }],
        url: TODAY_URL,
        data: { kind: 'none' },
      },
    ];
  });
}
