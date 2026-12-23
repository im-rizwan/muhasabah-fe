import { write } from '@/api/endpoint';
import { prayerTimesKeys, type Adjustments, type PrayerConfigBody, type PrayerTimesConfig, type TodayPrayerTimes } from '@/api/prayer-times';
import type { PrayerName } from '@/api/types';
import { trackingSummaryKeys } from '@/api/tracking-summary';
import { defineOfflineMutation } from '@/sync';
import { FIVE, shiftTime } from './time';

const MANUAL_FIELD = {
  fajr: 'manualFajr',
  zuhr: 'manualZuhr',
  asr: 'manualAsr',
  maghrib: 'manualMaghrib',
  isha: 'manualIsha',
} as const satisfies Record<PrayerName, keyof PrayerTimesConfig>;

/**
 * PUT /prayer-times/config: the mode switch, a method, or the five hand-entered
 * times (all five every time; nothing is sent until all five are filled).
 * Switching to Calculated clears hand-entered times; adjustments are kept (api
 * notes 43, 47). A 400 (no location) drops the write and rolls back.
 */
export const savePrayerConfig = defineOfflineMutation<PrayerConfigBody, PrayerTimesConfig>({
  key: 'prayerTimes.config',
  request: (v) => write('PUT /prayer-times/config', { body: v }),
  optimistic: [
    {
      queryKey: () => prayerTimesKeys.config,
      update: (old, v) => {
        const config = old as PrayerTimesConfig | undefined;
        if (!config) return old;
        if (v.calculationMode === 'AUTOMATIC') {
          return {
            ...config,
            calculationMode: 'AUTOMATIC',
            apiMethod: v.apiMethod,
            asrMethod: v.asrMethod ?? config.asrMethod,
            manualFajr: null,
            manualZuhr: null,
            manualAsr: null,
            manualMaghrib: null,
            manualIsha: null,
          };
        }
        const manual = Object.fromEntries(FIVE.map(({ key }) => [MANUAL_FIELD[key], v.manualTimes[key]]));
        return { ...config, calculationMode: 'MANUAL', apiMethod: null, ...manual };
      },
    },
    {
      // Hand-entered times are today's times straight away
      queryKey: () => prayerTimesKeys.today,
      update: (old, v) => {
        const today = old as TodayPrayerTimes | undefined;
        if (!today || v.calculationMode !== 'MANUAL') return old;
        return { ...today, ...v.manualTimes, source: 'MANUAL', sunrise: null, stale: false };
      },
    },
  ],
  invalidate: () => [prayerTimesKeys.all, trackingSummaryKeys.all],
});

export interface AdjustVars {
  adjustments: Adjustments;
  /** Today's calculated times (before any adjustment), so today's card shows the new times at once. */
  calculated: Record<PrayerName, string> | null;
}

/** PATCH /prayer-times/adjustments: −15 to +15 minutes each, calculated times only. */
export const savePrayerAdjustments = defineOfflineMutation<AdjustVars, PrayerTimesConfig>({
  key: 'prayerTimes.adjustments',
  request: (v) => write('PATCH /prayer-times/adjustments', { body: v.adjustments }),
  optimistic: [
    {
      queryKey: () => prayerTimesKeys.config,
      update: (old, v) => (old ? { ...(old as PrayerTimesConfig), ...v.adjustments } : old),
    },
    {
      queryKey: () => prayerTimesKeys.today,
      update: (old, v) => {
        const today = old as TodayPrayerTimes | undefined;
        if (!today || !v.calculated) return old;
        const shifted = Object.fromEntries(FIVE.map(({ key }) => [key, shiftTime(v.calculated![key], v.adjustments[`${key}Adjustment`])]));
        return { ...today, ...shifted };
      },
    },
  ],
  invalidate: () => [prayerTimesKeys.all],
});

/** The adjustments in a config, by prayer. */
export function adjustmentsOf(config: PrayerTimesConfig | undefined): Record<PrayerName, number> {
  return {
    fajr: config?.fajrAdjustment ?? 0,
    zuhr: config?.zuhrAdjustment ?? 0,
    asr: config?.asrAdjustment ?? 0,
    maghrib: config?.maghribAdjustment ?? 0,
    isha: config?.ishaAdjustment ?? 0,
  };
}

/** Today's calculated times: what /today shows, less each adjustment (api note 46: /today is adjusted). */
export function calculatedTimes(today: Pick<TodayPrayerTimes, PrayerName> | undefined, config: PrayerTimesConfig | undefined) {
  if (!today || !config) return null;
  const adj = adjustmentsOf(config);
  return Object.fromEntries(FIVE.map(({ key }) => [key, shiftTime(today[key], -adj[key])])) as Record<PrayerName, string>;
}

export function manualTimesOf(config: PrayerTimesConfig | undefined): Record<PrayerName, string | null> {
  return {
    fajr: config?.manualFajr ?? null,
    zuhr: config?.manualZuhr ?? null,
    asr: config?.manualAsr ?? null,
    maghrib: config?.manualMaghrib ?? null,
    isha: config?.manualIsha ?? null,
  };
}
