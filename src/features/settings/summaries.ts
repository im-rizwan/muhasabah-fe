import { isApiError } from '@/api/errors';
import type { CalculationMode } from '@/api/types';

/** PROPOSED: the row's line before the mode is known, so the row keeps its height (no guess at the mode). */
export const PRAYER_TIMES_UNKNOWN = 'How your times are worked out';

/**
 * The Prayer times row's subtitle on Settings: "Calculated for Pune"
 * (ST-Settings). The other words are PROPOSED, in the Prayer times screen's
 * own terms (PT-Not-set, PT-No-location, "I’ll enter them").
 */
export function prayerTimesLine({
  mode,
  city,
  hasLocation,
  configError,
}: {
  mode: CalculationMode | undefined;
  city: string | null;
  /** Coordinates saved: calculated times need them. */
  hasLocation: boolean;
  configError: unknown;
}): string {
  if (!mode) return isApiError(configError) && configError.status === 404 ? 'Not set up yet' : PRAYER_TIMES_UNKNOWN;
  if (mode === 'MANUAL') return 'Times you enter';
  return city && hasLocation ? `Calculated for ${city}` : 'Add your city to calculate times';
}
