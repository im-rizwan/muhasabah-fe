import { format } from 'date-fns';
import { create } from 'zustand';
import type { Slot } from '@/features/today/prayers';
import type { Day } from '@/features/shared/dates';
import { createKeyValueStorage, type KeyValueStorage } from '@/services/kv-storage';

/**
 * How someone wants to be reminded. Kept on this phone, by account: another
 * phone has its own, and the server never hears of it.
 */
export interface ReminderSettings {
  on: boolean;
  /** They have been offered reminders on this phone, and answered. The app never asks twice. */
  offered: boolean;
  /** Says that a prayer's time has begun. Fajr's comes even in quiet hours, so it is on only for someone who chose it. */
  calls: Record<Slot, boolean>;
  /** Asks once, a while into its time, whether it was prayed. */
  prayers: Record<Slot, boolean>;
  evening: { on: boolean; at: string };
  /** Habits (routine item ids) with a time of their own, "HH:MM". The rest are in the evening. */
  habits: Record<string, string>;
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
}

/** `at`: "HH:MM", as many as it is for in a day. `named`: its name may stand on the lock screen. */
export interface OwnReminder {
  at: string[];
  named: boolean;
}

export const DEFAULTS: ReminderSettings = {
  on: false,
  offered: false,
  calls: { FAJR: false, ZUHR: true, ASR: true, MAGHRIB: true, ISHA: true },
  prayers: { FAJR: true, ZUHR: true, ASR: true, MAGHRIB: true, ISHA: true },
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
    const raw = store().getString(keyOf(userId));
    // Settings added by a later version start at their usual value
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<ReminderSettings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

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
    if (!userId) return;
    const settings = { ...get().settings, ...next, since: format(new Date(), "yyyy-MM-dd'T'HH:mm") };
    set({ settings });
    store().set(keyOf(userId), JSON.stringify(settings));
  },
}));

/** The account was deleted: nothing of it stays on the phone. */
export function forgetSettings(userId: string): void {
  store().remove(keyOf(userId));
}
