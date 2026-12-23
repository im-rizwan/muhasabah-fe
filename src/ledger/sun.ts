import { CalculationMethod as Adhan, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';
import type { AsrMethod, CalculationMethod } from '@/api/schemas';

const METHODS = {
  KARACHI: Adhan.Karachi,
  MWL: Adhan.MuslimWorldLeague,
  ISNA: Adhan.NorthAmerica,
  EGYPT: Adhan.Egyptian,
  MAKKAH: Adhan.UmmAlQura,
  TEHRAN: Adhan.Tehran,
} satisfies Record<CalculationMethod, () => ReturnType<typeof Adhan.Karachi>>;

/** How a person's times are worked out: the angles for Fajr and Isha, and which Asr. Null is a choice never made, the usual Asr. */
export interface SunRules {
  apiMethod: CalculationMethod;
  asrMethod: AsrMethod | null;
}

/**
 * The five prayers and the sunrise of `date`'s calendar day somewhere. The one
 * place the app works them out: the times on screen, the preview, past days
 * and the reminders all come from here, so they can't disagree.
 */
export function sunOver(latitude: number, longitude: number, { apiMethod, asrMethod }: SunRules, date: Date) {
  const params = METHODS[apiMethod]();
  // Where the sun hardly sets in summer, as the service the server asked does it
  params.highLatitudeRule = HighLatitudeRule.TwilightAngle;
  // Asr begins when a shadow has grown by its object's length, or for Hanafis by twice that
  params.madhab = asrMethod === 'HANAFI' ? Madhab.Hanafi : Madhab.Shafi;
  const t = new PrayerTimes(new Coordinates(latitude, longitude), date, params);
  return { fajr: t.fajr, sunrise: t.sunrise, zuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}
