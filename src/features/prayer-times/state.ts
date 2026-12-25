import type { PrayerTimesConfig } from '@/api/prayer-times';
import type { CalculationMethod, CalculationMode, PrayerName } from '@/api/types';
import { timesProblem } from './queries';
import { adjustmentLabel, clockOf, displayTime, FIVE, timeParts, toMinutes } from './time';

/** Which of PT-Settings' states to draw. */
export type PageKind = 'loading' | 'notSet' | 'noLocation' | 'calculated' | 'manual' | 'error';

export interface PageInput {
  /** A mode picked on this screen and not sent yet (calculated without a city, by hand with times missing). */
  localMode: CalculationMode | null;
  config: PrayerTimesConfig | undefined;
  configError: unknown;
  timesError: unknown;
  hasTimes: boolean;
  hasLocation: boolean;
  /** The config query is paused: offline, so it waits for the connection rather than loading. */
  configPaused?: boolean;
  /** Where the times on hand came from (the device's copy works offline): API or MANUAL. */
  timesSource?: 'API' | 'MANUAL';
}

export function pageKind({ localMode, config, configError, timesError, hasTimes, hasLocation, configPaused, timesSource }: PageInput): PageKind {
  if (localMode === 'MANUAL') return 'manual';
  if (localMode === 'AUTOMATIC') return hasLocation ? 'calculated' : 'noLocation';
  const configProblem = timesProblem(configError);
  if (configProblem === 'notSet') return 'notSet';
  if (!config && !configError && configPaused) {
    // Offline before the settings ever loaded: draw the times this device has, in
    // the mode they came from, rather than a skeleton that waits for the network
    if (hasTimes) return timesSource === 'MANUAL' ? 'manual' : 'calculated';
    return 'error';
  }
  if (!config) return configError ? 'error' : 'loading';
  if (config.calculationMode === 'MANUAL') return 'manual';
  const problem = timesProblem(timesError, config.calculationMode);
  if (problem === 'notSet') return 'notSet';
  if (problem === 'noLocation' && !hasTimes) return 'noLocation';
  return 'calculated';
}

/** The five columns on the "Today in Pune" card: "5:38" over "AM", with "+2" under them. */
export function cardColumns(times: Record<PrayerName, string> | undefined, adjustments: Record<PrayerName, number>) {
  return FIVE.map(({ key, label }) => ({ key, label, at: displayTime(times?.[key]), ...timeParts(times?.[key]), adj: adjustmentLabel(adjustments[key]) }));
}

/**
 * "Calculated · updated at 6:02 AM · pull down to update", or "· last updated at 6:02" when the times are old.
 * Without `pulls` (the web, which has an Update button instead of the gesture) the hint is left off.
 */
export function footnote(lastFetchedAt: string | null | undefined, stale: boolean, pulls = true): string {
  const at = clockOf(lastFetchedAt);
  if (stale || !pulls) return at ? `Calculated · ${stale ? 'last ' : ''}updated at ${at}` : 'Calculated'; // PROPOSED without a time
  return at ? `Calculated · updated at ${at} · pull down to update` : 'Calculated · pull down to update'; // PROPOSED without a time
}

/** PT-Service-down's body. */
export function serviceDownBody(at: string, fromEarlierDay: boolean): string {
  if (fromEarlierDay) return 'Yesterday’s times, usually within a minute or two.';
  if (!at) return 'They’ll update by themselves.'; // PROPOSED: nothing worked out to name
  return `Showing the times worked out at ${at} today. They’ll update by themselves.`;
}

/** "2 adjusted", or nothing. */
export function adjustedCount(adjustments: Record<PrayerName, number>): string {
  const n = FIVE.filter(({ key }) => adjustments[key] !== 0).length;
  return n ? `${n} adjusted` : '';
}

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];

/** PT-Manual-incomplete: "Add Isha to finish" under each empty field, and the Notice's title. */
export function missingManual(times: Record<PrayerName, string | null>) {
  const missing = FIVE.filter(({ key }) => !times[key]);
  return {
    missing,
    complete: missing.length === 0,
    // "One time to go" is the design's; the plurals are PROPOSED in the same pattern
    title: missing.length === 1 ? 'One time to go' : `${COUNT_WORDS[missing.length]} times to go`,
  };
}

/** The method to calculate with when switching to calculated: the last one, else the one suggested for the country. */
export function methodForSwitch(
  last: CalculationMethod | null | undefined,
  suggested: CalculationMethod
): CalculationMethod {
  return last ?? suggested;
}

const LABEL = Object.fromEntries(FIVE.map(({ key, label }) => [key, label])) as Record<PrayerName, string>;

/**
 * Hand-entered times out of order, by field, as the server refuses them (422,
 * update-config.dto.ts): Fajr, Dhuhr, Asr and Maghrib in that order within the
 * day, and Isha after Maghrib or after midnight and before Fajr (high
 * latitudes in summer). Checked before saving, so the field can say why
 * instead of the write being refused and rolled back. Empty while a time is
 * missing. Words PROPOSED: the design has no copy for this.
 */
export function manualOrderErrors(times: Record<PrayerName, string | null>): Partial<Record<PrayerName, string>> {
  const out: Partial<Record<PrayerName, string>> = {};
  const m = Object.fromEntries(FIVE.map(({ key }) => [key, toMinutes(times[key])])) as Record<PrayerName, number>;
  if (FIVE.some(({ key }) => Number.isNaN(m[key]))) return out;
  const order: PrayerName[] = ['fajr', 'zuhr', 'asr', 'maghrib'];
  for (let i = 1; i < order.length; i++) {
    const key = order[i]!;
    const before = order[i - 1]!;
    if (m[key] <= m[before]) out[key] = `${LABEL[key]} needs to be after ${LABEL[before]}`;
  }
  if (m.isha <= m.maghrib && m.isha >= m.fajr) out.isha = 'Isha needs to be after Maghrib';
  return out;
}
