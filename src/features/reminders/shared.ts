import type { SharedReminders } from '@/api/reminders';
import { shiftDay, today } from '@/features/shared/dates';
import { deviceFamily } from '@/services/user-agent';
import { outbox } from '@/sync';
import { reminderFrom, type HabitReminder } from './fit';
import { habitReminders } from './habits';
import { shareReminders, type ShareVars } from './mutations';
import { ownTimes } from './own';
import { canRemind } from './phone';
import { DEFAULTS, habitsFrom, phoneId, readSettings, saveSettings, sharedOf, takeSettings, whenChanged, type OwnReminder, type ReminderSettings, type SharedSettings } from './settings';

/**
 * One way of being reminded on all of a person's devices. Each phone keeps a
 * copy, because its reminders come with the app closed; what they choose on
 * one goes to the others with their entries, locked like those.
 *
 * Whether reminders come at all is each phone's own: the phone has to be asked
 * for it, and an answer given on one is only known to another once Muhasabah
 * is open there.
 */

type Said = Record<string, unknown>;
/** What isn't a habit's or a list's. */
type General = Omit<SharedSettings, 'habits' | 'own'>;
function generalOf(settings: ReminderSettings): General {
  const { habits: _habits, own: _own, ...general } = sharedOf(settings);
  return general;
}

/** Words of a choice that this version knows. Another one, from a newer app, leaves this phone as it is. */
const CHOICES: Partial<Record<keyof General, readonly unknown[]>> = {
  details: ['prayed', 'when', 'where'],
  again: ['off', 'once', 'hour', 'half', 'quarter'],
  inDay: ['off', 'once', 'often'],
};
const isTime = (v: unknown) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isObject = (v: unknown): v is Said => !!v && typeof v === 'object' && !Array.isArray(v);

/** What the others chose, as far as this version understands it, over what is here. */
function readGeneral(how: Said, here: ReminderSettings): General {
  const next = { ...generalOf(here) } as Said;
  for (const [key, usual] of Object.entries(generalOf(DEFAULTS))) {
    const said = how[key];
    if (said === undefined) continue;
    const choices = CHOICES[key as keyof General];
    if (key === 'pausedUntil') {
      if (said === null || typeof said === 'string') next[key] = said;
    } else if (choices) {
      if (choices.includes(said)) next[key] = said;
    } else if (isObject(usual)) {
      if (!isObject(said)) continue;
      const was = next[key] as Said;
      next[key] = Object.fromEntries(Object.entries(usual).map(([k, v]) => [k, typeof said[k] === typeof v && (typeof v !== 'string' || isTime(said[k])) ? said[k] : was[k]]));
    } else if (typeof said === typeof usual) next[key] = said;
  }
  return next as unknown as General;
}

const ownFrom = (kept: unknown): OwnReminder | null =>
  isObject(kept) && Array.isArray(kept.at) && kept.at.some(isTime) ? { at: kept.at.filter(isTime) as string[], named: kept.named === true } : null;

/**
 * All of what the others have, for this phone. By the ids things have now:
 * just after a new habit was saved, what is read here may still have the one
 * it was made with, and the two would take turns for ever.
 */
export function settingsOf(shared: SharedReminders, here: ReminderSettings): SharedSettings {
  return {
    ...readGeneral(shared.how ?? {}, here),
    habits: habitReminders(habitsFrom(Object.fromEntries(shared.habits.map((r) => [r.id, r.reminder])))),
    own: ownTimes(Object.fromEntries(shared.own.flatMap(({ id, reminder }) => {
      const one = ownFrom(reminder);
      return one ? [[id, one] as const] : [];
    }))),
  };
}

/** The same contents read the same, whatever order they were written in. */
const plain = (value: unknown): string =>
  isObject(value) ? `{${Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => `${k}:${plain(value[k])}`).join(',')}}` : Array.isArray(value) ? `[${value.map(plain).join(',')}]` : JSON.stringify(value) ?? '';
const now = (settings: ReminderSettings): SharedSettings => ({ ...sharedOf(settings), habits: habitReminders(settings.habits), own: ownTimes(settings.own) });
export const differs = (settings: ReminderSettings, shared: SharedReminders): boolean => plain(now(settings)) !== plain(settingsOf(shared, settings));

// ── To the others ─────────────────────────────────────────────────────────────

const send = (vars: Omit<ShareVars, 'at'>) => void outbox.enqueue(shareReminders, { ...vars, at: Date.now() });

const rowsOf = <T extends HabitReminder | OwnReminder>(all: Record<string, T>) => Object.entries(all).map(([id, reminder]) => ({ id, reminder: { ...reminder } as Said }));
/** Those that were added, changed or taken away. */
function changedRows<T extends HabitReminder | OwnReminder>(before: Record<string, T>, after: Record<string, T>) {
  const ids = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((id) => plain(before[id]) !== plain(after[id]));
  return ids.length ? ids.map((id) => ({ id, reminder: after[id] ? ({ ...after[id] } as Said) : null })) : undefined;
}

/** Everything this phone has becomes what all of them have. */
function sendAll(userId: string): void {
  const mine = now(readSettings(userId));
  const { habits, own, ...how } = mine;
  send({ how: { ...how }, habits: rowsOf(habits), own: rowsOf(own), whole: true });
}

whenChanged((userId, before, after) => {
  if (!after.joined || after.apart) return;
  const [was, is] = [now(before), now(after)];
  const how: Said = {};
  for (const key of Object.keys(generalOf(after)) as (keyof General)[]) if (plain(was[key]) !== plain(is[key])) how[key] = is[key];
  const habits = changedRows(was.habits, is.habits);
  const own = changedRows(was.own, is.own);
  if (Object.keys(how).length || habits || own) send({ ...(Object.keys(how).length ? { how } : null), ...(habits ? { habits } : null), ...(own ? { own } : null) });
});

// ── From the others ───────────────────────────────────────────────────────────

/** A phone that hasn't made reminders for this long is in a drawer, or was given away. */
const FORGOTTEN_DAYS = 30;
const SEEN_EVERY_DAYS = 7;
export type OtherPhone = SharedReminders['phones'][number];
export const otherPhones = (shared: SharedReminders | undefined, day = today()): OtherPhone[] => {
  const mine = phoneId();
  return (shared?.phones ?? []).filter((p) => p.on && p.id !== mine && p.seen >= shiftDay(day, -FORGOTTEN_DAYS));
};
/** "your iPhone", "your Android phone and your iPad". */
export function namesOf(phones: readonly Pick<OtherPhone, 'name'>[]): string {
  const names = [...new Set(phones.map((p) => p.name))].map((n) => `your ${n === deviceFamily() ? 'other ' : ''}${n}`);
  return names.length <= 1 ? (names[0] ?? 'your other phone') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** They set this phone up before it met the others, and otherwise than those are. Nobody but them can say which it should be. */
export const hasToChoose = (settings: ReminderSettings, shared: SharedReminders | undefined): boolean =>
  canRemind && !!shared?.how && !settings.joined && !settings.apart && settings.on && !justTurnedOn(settings) && differs(settings, shared);
/** Turned on here before theirs had come, and nothing more: that is no other way of being reminded. */
const justTurnedOn = (settings: ReminderSettings): boolean => settings.turnedAt !== undefined && plain(now(settings)) === plain(now(DEFAULTS));

/**
 * Brings this phone and the others together. `ready`: what the server has is
 * here, so nothing of theirs is written over because it hadn't come yet.
 */
export function meet(userId: string, shared: SharedReminders, ready: boolean): void {
  const settings = readSettings(userId);
  if (settings.apart) return;
  if (!settings.joined) {
    // A new browser has nothing of its own, so whatever is there can come at once
    if (!ready && (canRemind || shared.how === null)) return;
    if (hasToChoose(settings, shared)) return;
    // A habit was given its reminder here before anything of theirs had come, or before any phone reminds them
    const mine = now(settings);
    const [habits, own] = [changedRows(others(mine.habits, shared.habits), mine.habits), changedRows(others(mine.own, shared.own), mine.own)];
    takeSettings(userId, { joined: true }, { quiet: true });
    if (habits || own) return send({ ...(habits ? { habits } : null), ...(own ? { own } : null) });
  }
  if (shared.how === null && ready && hasSetUp(settings)) {
    // Nobody chose anything yet, or they started again: what is here is how they want it
    return send({ how: { ...generalOf(settings) } });
  }
  // What was changed here a moment ago is in `shared` already (the queue lays it over), so whatever differs came from another device
  if (differs(settings, shared)) takeSettings(userId, settingsOf(shared, settings));
}
/** Of the reminders here, those that the others have too: what isn't among them is new to them. */
const others = <T>(mine: Record<string, T>, theirs: SharedReminders['habits']): Record<string, T> => Object.fromEntries(Object.entries(mine).filter(([id]) => theirs.some((r) => outbox.serverIdOf(r.id) === id)));
/** They have reminders here, or chose how they want them. A website, and a phone that was never asked, has said nothing. */
const hasSetUp = (settings: ReminderSettings): boolean => canRemind && (settings.on || plain(generalOf(settings)) !== plain(generalOf(DEFAULTS)));

/** This phone among the others: that it reminds them, or that another one took over. */
export function meetPhones(userId: string, shared: SharedReminders, ready: boolean): void {
  if (!canRemind || !ready) return;
  const settings = readSettings(userId);
  const row = shared.phones.find((p) => p.id === phoneId());
  if (row && !row.on && settings.on && row.changed > (settings.turnedAt ?? 0)) {
    takeSettings(userId, { on: false, movedTo: namesOf(otherPhones(shared)), turnedAt: row.changed });
    return;
  }
  const old = !!row && settings.on && row.seen < shiftDay(today(), -SEEN_EVERY_DAYS);
  if (row ? row.on !== settings.on || old : settings.on) send({ phone: { id: phoneId(), name: deviceFamily(), on: settings.on, seen: today() } });
}

// ── What they can choose ──────────────────────────────────────────────────────

/** Only this phone from now on. The others stop once Muhasabah is opened there. */
export const onlyHere = (): void => send({ phone: { id: phoneId(), name: deviceFamily(), on: true, seen: today() }, alone: true });

export function mineEverywhere(userId: string): void {
  takeSettings(userId, { joined: true, apart: undefined }, { quiet: true });
  sendAll(userId);
}
export function theirsHere(userId: string, shared: SharedReminders): void {
  takeSettings(userId, { ...settingsOf(shared, readSettings(userId)), joined: true, apart: undefined });
}
export const stayApart = (userId: string): void => saveSettings(userId, { apart: true });

/** One habit's own way, or null for with the others. */
export function setHabitReminder(userId: string, id: string, reminder: HabitReminder | null): void {
  const { [id]: was, ...rest } = habitReminders(readSettings(userId).habits);
  if (plain(was) === plain(reminder ?? undefined)) return;
  saveSettings(userId, { habits: reminder ? { ...rest, [id]: reminderFrom(reminder)! } : rest });
}
