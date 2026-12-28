import { create } from 'zustand';
import type { Day } from '@/features/shared/dates';
import type { KeyValueStorage } from '@/services/kv-storage';
import { personalStorage, whenForgotten } from '@/services/personal';

/** What the pause offers. None of them has to be done to go on. */
export type Offer = 'breath' | 'dhikr' | 'verse' | 'words' | 'ask';

/**
 * Which apps someone wants a pause before, and what it offers. Kept locked on
 * this phone, by account, until they sign out. It isn't an entry: it is never
 * sent anywhere, not even locked, and another phone knows nothing of it.
 */
export interface PauseSettings {
  on: boolean;
  /** Package → its name, as the phone calls it. */
  apps: Record<string, string>;
  offer: Offer;
  dhikr: { name: string; times: number };
  /** Their own words to themselves. */
  words: string;
  /** Seconds before "Open" can be pressed: the same whatever is offered. */
  wait: number;
  /** Minutes of an app in a day that go by without a pause. */
  after: number;
  /** Minutes after leaving an app in which it opens again without one. */
  again: number;
  /** While a prayer is in and not logged, the pause says so first. */
  prayers: boolean;
  /** Package → minutes of it a day. Then it stays closed until tomorrow. */
  limits: Record<string, number>;
  /** Apps with only a limit: they open without a pause until then. */
  noPause: string[];
  /** One thing of their own routine, as a button on the pause. */
  instead: boolean;
  /** Pauses only between Isha and Fajr. Limits hold all day. */
  night: boolean;
  /** Only for these days, and over by itself; null all year round. */
  season: Season | null;
  /** In the evening, a line on Today: how long these apps were open. */
  evening: boolean;
  /** When it was turned on, and how long the chosen apps were open on a usual day then. */
  began: { day: Day; average: number } | null;
  /** When they last said they still want it. */
  kept: Day | null;
  /** On an iPhone: minutes an app stays open once they open it. */
  openFor: number;
}

export interface Season {
  kind: 'RAMADAN' | 'LAST_TEN';
  /** The first and the last day. */
  from: Day;
  until: Day;
}

export const DEFAULTS: PauseSettings = {
  on: false,
  apps: {},
  offer: 'breath',
  dhikr: { name: 'Subhanallah', times: 3 },
  words: '',
  wait: 5,
  after: 0,
  again: 10,
  prayers: true,
  limits: {},
  noPause: [],
  instead: false,
  night: false,
  season: null,
  evening: false,
  began: null,
  kept: null,
  openFor: 5,
};

let storage: KeyValueStorage | null = null;
const store = () => (storage ??= personalStorage('pause'));
const keyOf = (userId: string) => `settings.${userId}`;

export function readSettings(userId: string): PauseSettings {
  try {
    const raw = store().getString(keyOf(userId));
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<PauseSettings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

interface SettingsState {
  userId: string | null;
  settings: PauseSettings;
  /** Reads this account's settings; null when signed out. */
  load: (userId: string | null) => void;
  change: (next: Partial<PauseSettings>) => void;
}

export const usePauseSettings = create<SettingsState>((set, get) => ({
  userId: null,
  settings: DEFAULTS,
  load: (userId) => {
    if (userId !== get().userId) set({ userId, settings: userId ? readSettings(userId) : DEFAULTS });
  },
  change: (next) => {
    const { userId } = get();
    if (!userId) return;
    const settings = { ...get().settings, ...next };
    set({ settings });
    store().set(keyOf(userId), JSON.stringify(settings));
  },
}));

// They left, or erased what they had: also what the open app still knows, or the next change would write it down again
whenForgotten(() => usePauseSettings.setState({ settings: DEFAULTS }));
