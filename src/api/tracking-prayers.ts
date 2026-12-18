import { request } from './client';
import type { Body } from './contract';

/**
 * Daily prayers (flows/04): GET/POST /tracking/prayers/daily, PUT/DELETE by
 * id, the four statuses and the places people pray. The answers' shapes are
 * in `schemas.ts`; what the app sends is the spec's.
 */
export type { DailyPrayerLog, DailyPrayerName, Paginated, PrayerLocation, PrayerStatusName, PrayerStatusRef } from './schemas';

/** PUT /tracking/prayers/daily/{id}: any field; null clears the place, presence or note. */
export type DailyPrayerBody = Body<'PUT /tracking/prayers/daily/{id}'>;

export const trackingPrayersApi = {
  /** One day's logs (at most six: five slots, Zuhr/Jumu'ah sharing one). */
  daily: (date: string) =>
    request('GET /tracking/prayers/daily', { query: { startDate: date, endDate: date, limit: 100 } }),
  statuses: () => request('GET /reference/prayer-statuses'),
  /** Built-in places and the person's own; archived ones only with includeArchived. */
  locations: (includeArchived = false) =>
    request('GET /customization/prayer-locations', { query: includeArchived ? { includeArchived: 'true' } : {} }),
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
