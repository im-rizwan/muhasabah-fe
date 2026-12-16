import { api } from './client';
import type { CalculationMethod, CalculationMode, ManualTimes, PrayerName } from './types';

/**
 * Prayer times (flows/03). Shapes from the backend's prayer-times module
 * (route JSDoc and service), which the generated schema doesn't model.
 *
 * - Times are "HH:MM", 24-hour, in the person's own time zone (api note 45).
 * - /today returns the adjusted times (note 46); calculated = shown − adjustment.
 * - 404: not set up. 400: no location (calculated), or manual times missing.
 *   503: the calculation service is down and nothing is cached for today; with
 *   times cached it answers 200 with `stale: true` instead (note 48).
 */
export interface PrayerTimesConfig {
  id: string;
  calculationMode: CalculationMode;
  apiMethod: CalculationMethod | null;
  manualFajr: string | null;
  manualZuhr: string | null;
  manualAsr: string | null;
  manualMaghrib: string | null;
  manualIsha: string | null;
  fajrAdjustment: number;
  zuhrAdjustment: number;
  asrAdjustment: number;
  maghribAdjustment: number;
  ishaAdjustment: number;
  /** When times were last worked out by the calculation service (ISO). */
  lastFetchedAt: string | null;
}

export interface TodayPrayerTimes extends Record<PrayerName, string> {
  /** YYYY-MM-DD, the person's own day. */
  date: string;
  sunrise: string | null;
  tomorrowFajr: string | null;
  /** The Dhuhr time on Fridays, null on other days. */
  jumuah: string | null;
  timezone: string | null;
  stale: boolean;
  source: 'API' | 'MANUAL';
}

export type Adjustments = Record<`${PrayerName}Adjustment`, number>;

export type PrayerConfigBody =
  | { calculationMode: 'AUTOMATIC'; apiMethod: CalculationMethod }
  | { calculationMode: 'MANUAL'; manualTimes: ManualTimes };

export const prayerTimesApi = {
  config: () => api.get<PrayerTimesConfig>('/prayer-times/config'),
  today: () => api.get<TodayPrayerTimes>('/prayer-times/today'),
  /** Pull to refresh (calculated only): skips the server's cache. */
  refresh: () => api.post<TodayPrayerTimes>('/prayer-times/refresh'),
};

export const prayerTimesKeys = {
  all: ['prayer-times'] as const,
  config: ['prayer-times', 'config'] as const,
  today: ['prayer-times', 'today'] as const,
};
