import { format } from 'date-fns';
import { create } from 'zustand';
import type { Slot } from '@/features/today/prayers';
import type { Day } from '@/features/shared/dates';
import { createKeyValueStorage, type KeyValueStorage } from '@/services/kv-storage';
import { uuid } from '@/utils/uuid';
import { reminderFrom, type HabitReminder } from './fit';

/**
 * How someone wants to be reminded. This is this phone's copy, by account: it
 * is there with the app closed. The same is in the person's locked records, so
 * that their other devices have it too (shared.ts); the server can't read it.
 */
export interface ReminderSettings {
  on: boolean;
  /** They have been offered reminders on this phone, and answered. The app never asks twice. */
  offered: boolean;
  /** They know how many come and that it's theirs to choose: false only for someone whose reminders were on before there were levels. */
  told: boolean;
  /** They had the calls at each prayer's time before there were levels (1.1.0), so those aren't news. */
  hadCalls?: boolean;
  /** Says that a prayer's time has begun. Fajr's comes even in quiet hours, so it is on only for someone who chose it. */
  calls: Record<Slot, boolean>;
  /** Asks once, a while into its time, whether it was prayed. */
  prayers: Record<Slot, boolean>;
  /** One question in the evening about all of the day's prayers, in place of one after each. */
  whole: boolean;
  /** What a question about a prayer asks: whether, also when, also where. */
  details: 'prayed' | 'when' | 'where';
  /** Asks again while a prayer can be prayed and nobody has answered: never, once, or every 60, 30 or 15 minutes. */
  again: 'off' | 'once' | 'hour' | 'half' | 'quarter';
  /** Ten minutes before each prayer it calls. */
  before: boolean;
  /** A little before a prayer's time ends, if it isn't logged. */
  ending: boolean;
  /** Good morning, and what the day holds. */
  greeting: boolean;
  /** The routine during the day, and not only in the evening: each thing once, or coming back to it. */
  inDay: 'off' | 'once' | 'often';
  /** Good night, with a button for fewer tomorrow. */
  night: boolean;
  /** After an answer, says what could come next. */
  talks: boolean;
  evening: { on: boolean; at: string };
  /** Habits (routine item ids) reminded of in a way of their own. The rest are asked about together. */
  habits: Record<string, HabitReminder>;
  /** Things in the person's own lists (their ids), each with the times of its day. */
  own: Record<string, OwnReminder>;
  /** Nothing comes from `from` until `to`, except a habit at a time they chose themselves. */
  quiet: { from: string; to: string };
  /** Never names the prayer or the habit: only "A moment for you". */
  discreet: boolean;
  /** The first day reminders come again; null when not paused. */
  pausedUntil: Day | null;
  /** When reminders, or which of them come, last changed ("2026-12-22T16:27"): none from before it is shown after all. */
  since: string;

  // Between this phone and the person's others
  /** It has met what their other devices have: from then on a change goes both ways. */
  joined?: boolean;
  /** They want this phone to differ, so nothing goes either way. */
  apart?: boolean;
  /** Up to when it has what the others changed, in ms. */
  stamp?: number;
  /** When reminders were turned on or off here, in ms: what another device says of it holds if it is later. */
  turnedAt?: number;
  /** They were turned off here from another device, by its name. Said once. */
  movedTo?: string;
}

/** What is about this phone alone. All the rest is the same on each of theirs. */
const OF_THIS_PHONE = ['on', 'offered', 'told', 'hadCalls', 'since', 'joined', 'apart', 'stamp', 'turnedAt', 'movedTo'] as const;
export type SharedSettings = Omit<ReminderSettings, (typeof OF_THIS_PHONE)[number]>;
export function sharedOf(settings: ReminderSettings): SharedSettings {
  const shared: Partial<ReminderSettings> = { ...settings };
  for (const key of OF_THIS_PHONE) delete shared[key];
  return shared as SharedSettings;
}

/** `at`: "HH:MM", as many as it is for in a day. `named`: its name may stand on the lock screen. */
export interface OwnReminder {
  at: string[];
  named: boolean;
}

export const DEFAULTS: ReminderSettings = {
  on: false,
  offered: false,
  told: false,
  calls: { FAJR: false, ZUHR: true, ASR: true, MAGHRIB: true, ISHA: true },
  prayers: { FAJR: true, ZUHR: true, ASR: true, MAGHRIB: true, ISHA: true },
  whole: false,
  details: 'where',
  again: 'off',
  before: false,
  ending: false,
  greeting: false,
  inDay: 'off',
  night: false,
  talks: false,
  evening: { on: true, at: '21:00' },
  habits: {},
  own: {},
  quiet: { from: '22:30', to: '07:00' },
  discreet: false,
  pausedUntil: null,
  since: '',
};

let storage: KeyValueStorage | null = null;
const store = () => (storage ??= createKeyValueStorage('reminders'));
const keyOf = (userId: string) => `settings.${userId}`;

export function readSettings(userId: string): ReminderSettings {
  try {
    return settingsFrom(store().getString(keyOf(userId)));
  } catch {
    return DEFAULTS;
  }
}

/** What a phone kept, by this version or an earlier one. */
export function settingsFrom(raw: string | undefined): ReminderSettings {
  try {
    // Settings added by a later version start at their usual value
    if (!raw) return DEFAULTS;
    const kept = JSON.parse(raw) as Partial<ReminderSettings>;
    return { ...DEFAULTS, ...kept, habits: habitsFrom(kept.habits), ...(kept.calls && kept.told === undefined ? { hadCalls: true } : null) };
  } catch {
    return DEFAULTS;
  }
}

/** Before there were ways, a habit only had a time. */
export const habitsFrom = (kept: Record<string, unknown> | undefined): ReminderSettings['habits'] =>
  Object.fromEntries(Object.entries(kept ?? {}).flatMap(([id, one]) => {
    const reminder = reminderFrom(one);
    return reminder ? [[id, reminder] as const] : [];
  }));

/** What the person's other devices know this one by. It says nothing about the phone. */
const PHONE = 'settings.~phone';
export function phoneId(): string {
  const known = store().getString(PHONE);
  if (known) return known;
  const made = uuid();
  store().set(PHONE, made);
  return made;
}

type Told = (userId: string, before: ReminderSettings, after: ReminderSettings) => void;
let told: Told | null = null;
/** Hears of every change made here (shared.ts). */
export const whenChanged = (listener: Told): void => void (told = listener);

interface SettingsState {
  userId: string | null;
  settings: ReminderSettings;
  /** Reads this account's settings; null when signed out. */
  load: (userId: string | null) => void;
  change: (next: Partial<ReminderSettings>) => void;
}

export const useReminderSettings = create<SettingsState>((set, get) => ({
  userId: null,
  settings: DEFAULTS,
  load: (userId) => {
    if (userId !== get().userId) set({ userId, settings: userId ? readSettings(userId) : DEFAULTS });
  },
  change: (next) => {
    const { userId } = get();
    if (userId) saveSettings(userId, next);
  },
}));

/** A change for this account, on the screen or, after an answer on a reminder, without one. Whoever makes one knows the choice is there. */
export function saveSettings(userId: string, next: Partial<ReminderSettings>): void {
  const before = readSettings(userId);
  const after = { ...before, told: true, ...next, ...(next.on === undefined ? null : { turnedAt: Date.now(), movedTo: undefined }) };
  keep(userId, after);
  told?.(userId, before, readSettings(userId));
}

/** What came from another device, or is only about how this one stands with them: nobody is told. `quiet`: nothing that comes is different. */
export function takeSettings(userId: string, next: Partial<ReminderSettings>, { quiet = false } = {}): void {
  const before = readSettings(userId);
  keep(userId, { ...before, ...next }, quiet ? before.since : undefined);
}

function keep(userId: string, next: ReminderSettings, since = format(new Date(), "yyyy-MM-dd'T'HH:mm")): void {
  const settings = { ...next, since };
  store().set(keyOf(userId), JSON.stringify(settings));
  if (useReminderSettings.getState().userId === userId) useReminderSettings.setState({ settings });
}
