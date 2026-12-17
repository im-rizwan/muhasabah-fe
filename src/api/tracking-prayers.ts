import { api } from './client';

/**
 * Daily prayers (flows/04): GET/POST /tracking/prayers/daily, PUT/DELETE by
 * id, the four statuses and the places people pray. Shapes from the backend
 * (tracking and customization modules); the generated schema has none yet
 * (api notes 51, 52: later).
 */

/** The API's names. Dhuhr is ZUHR; Jumu'ah (JUMMAH) and Zuhr share one slot on a Friday. */
export type DailyPrayerName = 'FAJR' | 'ZUHR' | 'ASR' | 'MAGHRIB' | 'ISHA' | 'JUMMAH';

/** Seeded by the backend; ids are cuids, so the app matches on `name`. */
export type PrayerStatusName = 'PRAYED_ON_TIME' | 'PRAYED_LATE' | 'QADA' | 'MISSED';

export interface PrayerStatusRef {
  id: string;
  name: PrayerStatusName;
  label?: string;
  sortOrder?: number;
}

export interface PrayerLocation {
  id: string;
  name: string;
  isDefault?: boolean;
  userId?: string | null;
  usageCount?: number;
  /** Set when the person archived it (left out of the list unless includeArchived). */
  archivedAt?: string | null;
}

export interface DailyPrayerLog {
  id: string;
  prayerName: DailyPrayerName;
  prayerStatusId: string;
  prayerStatus?: Pick<PrayerStatusRef, 'id' | 'name'> | null;
  prayerLocationId?: string | null;
  prayerLocation?: Pick<PrayerLocation, 'id' | 'name'> | null;
  khushuRating?: number | null;
  /** The day the log belongs to: "YYYY-MM-DD" or "YYYY-MM-DDT00:00:00.000Z". */
  date: string;
  notes?: string | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
  limit: number;
}

export interface DailyPrayerBody {
  prayerName?: DailyPrayerName;
  prayerStatusId?: string;
  prayerLocationId?: string | null;
  khushuRating?: number | null;
  date?: string;
  notes?: string | null;
}

export const trackingPrayersApi = {
  /** One day's logs (at most six: five slots, Zuhr/Jumu'ah sharing one). */
  daily: (date: string) =>
    api.get<Paginated<DailyPrayerLog>>('/tracking/prayers/daily', { params: { startDate: date, endDate: date, limit: 100 } }),
  statuses: () => api.get<PrayerStatusRef[]>('/reference/prayer-statuses'),
  /** Built-in places and the person's own; archived ones only with includeArchived. */
  locations: (includeArchived = false) =>
    api.get<PrayerLocation[]>('/customization/prayer-locations', { params: includeArchived ? { includeArchived: true } : undefined }),
};

/**
 * The day's list uses ARCHITECTURE.md's prayer key, shared with Worship ›
 * Salah (`prayerKeys.daily` there): one cache for one day's logs, whichever
 * screen loaded it. Its data is the page GET /tracking/prayers/daily returns.
 */
export const trackingPrayerKeys = {
  all: ['prayers'] as const,
  daily: (date: string) => ['prayers', 'daily', date] as const,
  statuses: ['reference', 'prayer-statuses'] as const,
  locations: ['customization', 'prayer-locations'] as const,
};
