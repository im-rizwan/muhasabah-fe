import type { TodayPrayerTimes } from '@/api/prayer-times';
import type { KeyValueStorage } from '@/services/kv-storage';
import { personalStorage } from '@/services/personal';
import { useAuthStore } from '@/store/auth';

/**
 * The last prayer times this device was given, so Today and Settings still
 * show times when the server can't work them out (503 with nothing cached on
 * the server, flows/03) or the app opens offline. Stamped with the account
 * they belong to, so another person signing in on this device never sees them.
 */
const KEY = 'today-times';

let storage: KeyValueStorage | null = null;
function store(): KeyValueStorage {
  storage ??= personalStorage('prayer-times');
  return storage;
}

export interface SavedTimes {
  times: TodayPrayerTimes;
  /** When the device got them (ms). */
  savedAt: number;
  userId: string | null;
}

const currentUser = () => useAuthStore.getState().user?.id ?? null;

export const timesCache = {
  get(): SavedTimes | null {
    try {
      const raw = store().getString(KEY);
      const saved = raw ? (JSON.parse(raw) as SavedTimes) : null;
      return saved && saved.userId === currentUser() ? saved : null;
    } catch {
      return null;
    }
  },
  set(times: TodayPrayerTimes, now = Date.now()): void {
    try {
      store().set(KEY, JSON.stringify({ times, savedAt: now, userId: currentUser() } satisfies SavedTimes));
    } catch {
      // A cache: losing it only means no fallback times
    }
  },
  clear(): void {
    store().remove(KEY);
  },
};
