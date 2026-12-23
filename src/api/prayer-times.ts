import { request } from './client';
import type { AsrMethod, CalculationMethod } from './schemas';
import type { ManualTimes, PrayerName } from './types';

/**
 * Prayer times (flows/03). The answers' shapes are in `schemas.ts`
 * (`prayerTimesConfig`, `todayPrayerTimes`).
 *
 * - Times are "HH:MM", 24-hour, in the person's own time zone (api note 45).
 * - /today returns the adjusted times (note 46); calculated = shown − adjustment.
 * - 404: not set up. 400: no location (calculated), or manual times missing.
 *   503: the calculation service is down and nothing is cached for today; with
 *   times cached it answers 200 with `stale: true` instead (note 48).
 */
export type { PrayerTimesConfig, TodayPrayerTimes } from './schemas';

export type Adjustments = Record<`${PrayerName}Adjustment`, number>;

export type PrayerConfigBody =
  | { calculationMode: 'AUTOMATIC'; apiMethod: CalculationMethod; asrMethod?: AsrMethod }
  | { calculationMode: 'MANUAL'; manualTimes: ManualTimes };

export const prayerTimesApi = {
  config: () => request('GET /prayer-times/config'),
  today: () => request('GET /prayer-times/today'),
  /** Pull to refresh (calculated only): skips the server's cache. */
  refresh: () => request('POST /prayer-times/refresh'),
};

export const prayerTimesKeys = {
  all: ['prayer-times'] as const,
  config: ['prayer-times', 'config'] as const,
  today: ['prayer-times', 'today'] as const,
};
