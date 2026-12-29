import { create } from 'zustand';
import type { KeyValueStorage } from '@/services/kv-storage';
import { personalStorage, whenForgotten } from '@/services/personal';
import { native } from '../../../modules/pause';

/** What stands on the question page. None of it has to be done to go on. */
export const OFFERS = ['breath', 'dhikr', 'verse', 'words'] as const;
export type Offer = (typeof OFFERS)[number];

/**
 * What someone chose for their apps, and what the question page shows. Kept locked on
 * this phone, by account, until they sign out. It isn't an entry: it is never
 * sent anywhere, not even locked, and another phone knows nothing of it.
 */
export interface PauseSettings {
  /** False: every app opens as usual, and what they chose is remembered. */
  on: boolean;
  /** Package → its name, as the phone calls it. These ask first, unless they have a limit. */
  apps: Record<string, string>;
  /** Package → minutes of it a day. Then it stays closed until tomorrow. */
  limits: Record<string, number>;
  offer: Offer;
  dhikr: { name: string; times: number };
  /** Their own words to themselves. */
  words: string;
  /** While a prayer is in and not logged, the page says so first. */
  prayers: boolean;
  /** In the evening, how long the phone was used, on Today. */
  line: boolean;
  /** With Apple's Screen Time: minutes an app stays open once they open it. */
  openFor: number;
}

export const DEFAULTS: PauseSettings = {
  on: false,
  apps: {},
  limits: {},
  offer: 'breath',
  dhikr: { name: 'Subhanallah', times: 3 },
  words: '',
  prayers: true,
  line: true,
  openFor: 5,
};

/** As they were kept until 1.2: a pause and a limit could stand together, or neither, and there was a fifth thing to show. */
interface Older extends Omit<Partial<PauseSettings>, 'offer'> {
  offer?: string;
  noPause?: string[];
}

export function fromOlder({ noPause = [], ...kept }: Older): PauseSettings {
  const limits = Object.fromEntries(Object.entries(kept.limits ?? {}).filter(([id, minutes]) => minutes > 0 && id in (kept.apps ?? {})));
  const apps = Object.fromEntries(Object.entries(kept.apps ?? {}).filter(([id]) => id in limits || !noPause.includes(id)));
  const offer = OFFERS.find((o) => o === kept.offer) ?? DEFAULTS.offer;
  // On an iPhone the apps are chosen in Shortcuts, so none are known here
  const on = !!kept.on && (!native || Object.keys(apps).length > 0);
  const all = { ...DEFAULTS, ...kept, on, apps, limits, offer };
  return Object.fromEntries(Object.keys(DEFAULTS).map((key) => [key, all[key as keyof PauseSettings]])) as unknown as PauseSettings;
}

let storage: KeyValueStorage | null = null;
const store = () => (storage ??= personalStorage('pause'));
const keyOf = (userId: string) => `settings.${userId}`;

export function readSettings(userId: string): PauseSettings {
  try {
    const raw = store().getString(keyOf(userId));
    return raw ? fromOlder(JSON.parse(raw) as Older) : DEFAULTS;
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
