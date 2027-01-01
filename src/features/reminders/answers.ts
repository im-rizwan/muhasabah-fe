import { queryClient } from '@/api/query-client';
import { routineKeys, type RoutineItem } from '@/api/routine';
import { trackingPrayerKeys, type DailyPrayerLog, type DailyPrayerName, type Paginated, type PrayerStatusRef } from '@/api/tracking-prayers';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import { creditDay, entryOf } from '@/features/routine/credit';
import { clearOwn, logOwn } from '@/features/own/mutations';
import { setDay } from '@/features/routine/mutations';
import { shiftDay, type Day } from '@/features/shared/dates';
import { savedStatuses } from '@/features/shared/prayer-statuses';
import { isFriday, localDay } from '@/features/today/date';
import { clearDailyPrayer, logDailyPrayer, noteChangeOf, updateDailyPrayer } from '@/features/today/mutations';
import { fridayPrayer, logsBySlot, STATUS_TO_API, type LoggedStatus, type Slot } from '@/features/today/prayers';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { native } from '../../../modules/reminders';
import { memory, type SavedAnswer } from './memory';
import { fewer } from './levels';
import { ownDoneOn, ownKey } from './own';
import { habitKey, prayerKey, type ActionId, type HabitTap, type TapData } from './plan';
import { readSettings, saveSettings } from './settings';
// Hears of "Fewer", so the other phones do too
import './shared';

/** An answer given on a reminder, as the phone's own part keeps it until the app has it. */
export interface Tap {
  id: string;
  item: string;
  action: ActionId | 'undo';
  /** When it was pressed (ms). */
  at: number;
  /** The account the reminder was for. */
  owner: string;
  about?: string[];
  data?: TapData;
  /** For an Undo: the answer it takes back. For a place: the answer that logged the prayer. */
  of?: string;
}

type Outcome = 'saved' | 'wait';

/** What each button that logs a prayer says of it. */
const STATUS: Partial<Record<Tap['action'], LoggedStatus>> = { prayed: 'prayed', later: 'later', madeup: 'madeUp', jumuah: 'prayed', dhuhr: 'prayed' };

/** The day as the app has it open, or, with the app closed, as it last was. */
function dayOf(date: Day, userId: string): DaySummary | undefined {
  const kept = memory.basis(userId)?.today;
  return queryClient.getQueryData<DaySummary>(trackingSummaryKeys.day(date)) ?? (kept?.date === date ? kept : undefined);
}

const itemsOf = (userId: string): readonly RoutineItem[] => queryClient.getQueryData<RoutineItem[]>(routineKeys.items) ?? memory.basis(userId)?.routine ?? [];

/** The prayer is logged already, as far as this phone knows: that log says more than a tap does, and is kept. */
function isLogged(date: Day, slot: Slot, userId: string): boolean {
  if (memory.basis(userId)?.done.includes(prayerKey(date, slot))) return true;
  const page = queryClient.getQueryData<Paginated<DailyPrayerLog>>(trackingPrayerKeys.daily(date));
  const known = [...(dayOf(date, userId)?.dailyPrayers ?? []), ...(page?.items ?? [])];
  return !!logsBySlot(known, date)[slot];
}

/** Nothing asks about it again, also in a plan made before the day's logs are read. */
function settled(tap: Tap, userId: string): Outcome {
  memory.settle(userId, tap.about ?? [], true);
  return 'saved';
}

/** Undefined while the statuses have never reached this phone: the answer stays where it is until they do. */
const statusOf = (status: LoggedStatus) => savedStatuses()?.find((s) => s.name === STATUS_TO_API[status]);

/** Blind: if another device logged it first, that log is kept as it is. */
const logOne = (date: Day, prayerName: DailyPrayerName, status: PrayerStatusRef) => outbox.enqueue(logDailyPrayer, { date, prayerName, prayerStatusId: status.id, statusName: status.name, blind: true }).clientId;

/** "All five": each that isn't logged yet, as prayed. */
function logPrayers(tap: Tap, { date, slots }: Extract<TapData, { kind: 'prayers' }>, userId: string): Outcome {
  const status = statusOf('prayed');
  if (!status) return 'wait';
  const open = slots.filter((slot) => !isLogged(date, slot, userId));
  const clientIds = open.map((slot) => logOne(date, slot === 'ZUHR' && isFriday(date) ? fridayPrayer(useAuthStore.getState().user?.sex) : slot, status));
  if (clientIds.length) memory.addAnswer(userId, { tap: tap.id, kind: 'prayers', date, clientIds });
  return settled(tap, userId);
}

/** Where it was prayed, added to the log its first answer made. A prayer that was logged before that answer keeps the place it has. */
function logPlace(tap: Tap, data: Extract<TapData, { kind: 'place' }>, userId: string): Outcome {
  const place = data.places.find((p) => `at:${p.id}` === tap.action);
  const answer = memory.answers(userId).find((a) => a.tap === tap.of);
  if (!place || answer?.kind !== 'prayer') return 'saved';
  noteChangeOf(answer.clientId);
  outbox.enqueue(updateDailyPrayer, { date: answer.date, id: answer.clientId, body: { prayerLocationId: place.id }, location: place });
  memory.addAnswer(userId, { tap: tap.id, kind: 'place', date: answer.date });
  return 'saved';
}

function logPrayer(tap: Tap, data: Extract<TapData, { kind: 'prayer' }>, userId: string): Outcome {
  const { date, slot, friday } = data;
  if (isLogged(date, slot, userId)) return settled(tap, userId);
  const status = statusOf(STATUS[tap.action]!);
  if (!status) return 'wait';
  const prayerName = tap.action === 'dhuhr' ? 'ZUHR' : tap.action === 'jumuah' ? 'JUMMAH' : friday ? fridayPrayer(useAuthStore.getState().user?.sex) : slot;
  const clientId = logOne(date, prayerName, status);
  memory.addAnswer(userId, { tap: tap.id, kind: 'prayer', date, clientId });
  return settled(tap, userId);
}

function logHabits(tap: Tap, data: Extract<TapData, { kind: 'habits' }>, userId: string): Outcome {
  const { date } = data;
  const summary = dayOf(date, userId);
  const items = itemsOf(userId);
  const before: Extract<SavedAnswer, { kind: 'habits' }>['items'] = [];
  for (const habit of data.items) {
    const id = outbox.serverIdOf(habit.id);
    const item = items.find((i) => outbox.serverIdOf(i.id) === id);
    const credit = item && summary ? creditDay(item, date, summary) : null;
    if (credit?.kept) continue;
    const was = entryOf(summary, id);
    before.push({ id, amount: was?.amount ?? 0, steps: was?.steps ?? [] });
    outbox.enqueue(setDay, wholeDay(habit, id, date, credit?.logged ?? habit.logged));
  }
  if (before.length) memory.addAnswer(userId, { tap: tap.id, kind: 'habits', date, items: before });
  return settled(tap, userId);
}

/** Some of a day's amount: a glass, or the tablet of this hour. It adds to what the day has by now, whatever the reminder said. */
function logPart(tap: Tap, { date, item: habit }: Extract<TapData, { kind: 'part' }>, userId: string, n: number): Outcome {
  const id = outbox.serverIdOf(habit.id);
  setPart(userId, date, habit, id, n);
  memory.addAnswer(userId, { tap: tap.id, kind: 'part', date, id, n });
  return settled(tap, userId);
}

function setPart(userId: string, date: Day, habit: Pick<HabitTap, 'unit' | 'kind' | 'logged'>, id: string, n: number): void {
  const summary = dayOf(date, userId);
  const item = itemsOf(userId).find((i) => outbox.serverIdOf(i.id) === id);
  const was = entryOf(summary, id);
  const amount = Math.max(0, (was?.unit === habit.unit ? was.amount : 0) + n);
  const logged = (item && summary && creditDay(item, date, summary)?.logged) ?? habit.logged;
  outbox.enqueue(setDay, { itemId: id, date, amount, steps: [], unit: habit.unit, raise: n > 0, total: logged + amount, kind: habit.kind });
  memory.setEntry(userId, { itemId: id, date, amount, unit: habit.unit, steps: [] });
}

/** Each thing logged once, at the time of the press. One logged by now, here or elsewhere, isn't logged twice. */
function logThings(tap: Tap, data: Extract<TapData, { kind: 'own' }>, userId: string): Outcome {
  const { date } = data;
  const done = new Set([...(memory.basis(userId)?.done ?? []), ...ownDoneOn(date, dayOf(date, userId) ?? {})]);
  const when = new Date(tap.at);
  const t = localDay(when) === date ? `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}` : null;
  const items = data.items.flatMap((thing) => {
    const id = outbox.serverIdOf(thing.id);
    if (done.has(ownKey(date, id, thing.nth))) return [];
    const { clientId } = outbox.enqueue(logOwn, { itemId: id, listId: outbox.serverIdOf(thing.listId), date, createdAt: when.toISOString(), n: null, m: null, t, notes: null });
    return [{ id, clientId }];
  });
  if (items.length) memory.addAnswer(userId, { tap: tap.id, kind: 'own', date, items });
  return settled(tap, userId);
}

/** The habit done at its size. `raise`: a day that holds more by now, from another device, keeps it. */
function wholeDay(habit: HabitTap, itemId: string, date: Day, logged: number) {
  const steps = habit.unit === 'STEPS';
  return { itemId, date, amount: steps ? 0 : Math.max(0, habit.target - logged), steps: habit.steps, unit: habit.unit, raise: true, total: habit.target, kind: habit.kind };
}

/** Undo, pressed after the app already had the answer. */
function takeBack(tap: Tap, userId: string, habits: (id: string) => RoutineItem | undefined): Outcome {
  const answer = memory.answers(userId).find((a) => a.tap === tap.of);
  // Once: the same Undo read again has nothing left to take back
  if (answer) memory.dropAnswer(userId, answer.tap);
  if (answer?.kind === 'prayer') outbox.enqueue(clearDailyPrayer, { date: answer.date, id: answer.clientId });
  if (answer?.kind === 'prayers') for (const id of answer.clientIds) outbox.enqueue(clearDailyPrayer, { date: answer.date, id });
  if (answer?.kind === 'own') for (const { id, clientId } of answer.items) outbox.enqueue(clearOwn, { id: clientId, itemId: id, date: answer.date });
  if (answer?.kind === 'part') {
    const item = habits(answer.id);
    const span = item && creditDay(item, answer.date, undefined)?.span;
    if (item && span) setPart(userId, answer.date, { unit: span.unit, kind: item.kind, logged: 0 }, answer.id, -answer.n);
  }
  if (answer?.kind === 'habits') {
    for (const was of answer.items) {
      const item = habits(was.id);
      const span = item && creditDay(item, answer.date, undefined)?.span;
      if (item && span) outbox.enqueue(setDay, { itemId: was.id, date: answer.date, amount: was.amount, steps: was.steps, unit: span.unit, raise: false, total: span.unit === 'STEPS' ? was.steps.length : was.amount, kind: item.kind });
    }
  }
  return 'saved';
}

/** What one answer means for the log. `wait`: it can't be saved yet, and stays with the phone. */
export function saveAnswer(tap: Tap, userId: string): Outcome {
  // Someone else's, from before this account signed in here
  if (tap.owner !== userId) return 'saved';
  if (tap.action === 'undo') {
    memory.settle(userId, tap.about ?? [], false);
    const items = itemsOf(userId);
    return takeBack(tap, userId, (id) => items.find((i) => outbox.serverIdOf(i.id) === id));
  }
  // Saved before, and the app stopped before the phone could be told
  if (memory.answers(userId).some((a) => a.tap === tap.id)) return 'saved';
  if (tap.action === 'skip') {
    // "Enough today" is about the day, and not only the one it was pressed on
    const all = tap.data?.kind === 'part' && tap.data.rest ? [habitKey(tap.data.date, outbox.serverIdOf(tap.data.item.id))] : [];
    memory.skip(userId, [...(tap.about ?? []), ...all], shiftDay(localDay(), -1));
    return 'saved';
  }
  // "In an hour" has a reminder of its own, so the one that would have come by itself doesn't
  if (tap.action === 'notyet' && tap.data?.kind === 'habits') memory.skip(userId, [`${tap.item}/again`], shiftDay(localDay(), -1));
  if (tap.action === 'fewer') {
    saveSettings(userId, fewer(readSettings(userId)));
    // Known by its tap, or read again it would go down once more
    memory.addAnswer(userId, { tap: tap.id, kind: 'level', date: localDay() });
    return 'saved';
  }
  if (tap.data?.kind === 'prayer' && STATUS[tap.action]) return logPrayer(tap, tap.data, userId);
  if (tap.data?.kind === 'prayers' && tap.action === 'all') return logPrayers(tap, tap.data, userId);
  if (tap.data?.kind === 'place') return logPlace(tap, tap.data, userId);
  if (tap.data?.kind === 'habits' && (tap.action === 'done' || tap.action === 'alldone')) return logHabits(tap, tap.data, userId);
  const added = /^add:(\d+)$/.exec(tap.action);
  if (tap.data?.kind === 'part' && added) return logPart(tap, tap.data, userId, Number(added[1]));
  if (tap.data?.kind === 'own' && (tap.action === 'done' || tap.action === 'alldone')) return logThings(tap, tap.data, userId);
  return 'saved';
}

let running: Promise<number> | null = null;

/**
 * Moves the answers given on reminders into the app's own queue, oldest first,
 * and only then tells the phone's part to let go of them. If the app stops in
 * between, they are read again: one saved before is known by its id.
 */
export function takeAnswers(userId: string): Promise<number> {
  running ??= take(userId).finally(() => {
    running = null;
  });
  return running;
}

async function take(userId: string): Promise<number> {
  if (!native) return 0;
  const taps = JSON.parse(await native.takeTaps()) as Tap[];
  const saved = taps.filter((tap) => saveAnswer(tap, userId) === 'saved').map((tap) => tap.id);
  if (saved.length) await native.ackTaps(saved);
  return saved.length;
}
