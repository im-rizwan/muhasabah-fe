import { sunOver, type SunRules } from '@/ledger/sun';
import type { AsrMethod, CalculationMethod, ManualTimes, PrayerName } from '@/api/types';
import type { RadioOption } from '@/components/ui/RadioGroup';

/** The six methods the API accepts, worded as on screen 24. */
const METHODS: RadioOption<CalculationMethod>[] = [
  { value: 'KARACHI', label: 'University of Islamic Sciences, Karachi', description: 'Pakistan, India, Bangladesh, Afghanistan' },
  { value: 'MWL', label: 'Muslim World League', description: 'Europe, Far East, parts of the Americas' },
  { value: 'ISNA', label: 'Islamic Society of North America', description: 'United States and Canada' },
  { value: 'EGYPT', label: 'Egyptian General Authority of Survey', description: 'Africa, Syria, Lebanon, Malaysia' },
  { value: 'MAKKAH', label: 'Umm al-Qura University, Makkah', description: 'Arabian Peninsula' },
  { value: 'TEHRAN', label: 'Institute of Geophysics, Tehran', description: 'Iran and some Shia communities' },
];

// The regions each method's own description names (ISO 3166 alpha-2).
const KARACHI = ['PK', 'IN', 'BD', 'AF'];
const ISNA = ['US', 'CA'];
const MAKKAH = ['SA', 'AE', 'QA', 'BH', 'KW', 'OM', 'YE'];
const TEHRAN = ['IR'];
const EGYPT_NON_AFRICA = ['SY', 'LB', 'MY'];
const AFRICA = [
  'DZ', 'AO', 'BJ', 'BW', 'BF', 'BI', 'CV', 'CM', 'CF', 'TD', 'KM', 'CG', 'CD', 'CI', 'DJ', 'EG', 'GQ', 'ER', 'SZ', 'ET', 'GA', 'GM',
  'GH', 'GN', 'GW', 'KE', 'LS', 'LR', 'LY', 'MG', 'MW', 'ML', 'MR', 'MU', 'MA', 'MZ', 'NA', 'NE', 'NG', 'RW', 'ST', 'SN', 'SC', 'SL',
  'SO', 'ZA', 'SS', 'SD', 'TZ', 'TG', 'TN', 'UG', 'ZM', 'ZW', 'EH',
];

/** "Method suggested from country" (flows.md, Step 3). Muslim World League otherwise. */
export function suggestedMethod(countryCode: string | null | undefined): CalculationMethod {
  const code = (countryCode ?? '').toUpperCase();
  if (KARACHI.includes(code)) return 'KARACHI';
  if (ISNA.includes(code)) return 'ISNA';
  if (MAKKAH.includes(code)) return 'MAKKAH';
  if (TEHRAN.includes(code)) return 'TEHRAN';
  if (AFRICA.includes(code) || EGYPT_NON_AFRICA.includes(code)) return 'EGYPT';
  return 'MWL';
}

/** Countries where the timetables most people go by give the Hanafi Asr (for a person of knowledge to look over). */
const HANAFI = ['PK', 'IN', 'BD', 'AF'];

/** Which Asr to begin with where someone lives. A suggestion only: both are always there to choose. */
export function suggestedAsr(countryCode: string | null | undefined): AsrMethod {
  return HANAFI.includes((countryCode ?? '').toUpperCase()) ? 'HANAFI' : 'STANDARD';
}

export const ASR_NAMES: Record<AsrMethod, string> = { STANDARD: 'Shafi’i, Maliki, Hanbali', HANAFI: 'Hanafi' };

/** The two Asrs, the suggested one first and marked, each with today's time ("15:42") where it's known. */
export function asrOptions(suggested: AsrMethod, today: Record<AsrMethod, string> | null): RadioOption<AsrMethod>[] {
  const option = (value: AsrMethod): RadioOption<AsrMethod> => ({
    value,
    label: ASR_NAMES[value],
    description: `${value === 'HANAFI' ? 'The later time' : 'The earlier time'}${today ? `, ${today[value]} today` : ''}`,
    ...(value === suggested ? { meta: 'Suggested' } : null),
  });
  return suggested === 'HANAFI' ? [option('HANAFI'), option('STANDARD')] : [option('STANDARD'), option('HANAFI')];
}

/** The options with the suggestion first and marked, as on screen 24. */
export function methodOptions(suggested: CalculationMethod): RadioOption<CalculationMethod>[] {
  const first = METHODS.find((m) => m.value === suggested)!;
  return [{ ...first, meta: 'Suggested' }, ...METHODS.filter((m) => m.value !== suggested)];
}

/** The order and names the screens show. The API calls Dhuhr "zuhr". */
export const PRAYERS: { key: PrayerName; label: string }[] = [
  { key: 'fajr', label: 'Fajr' },
  { key: 'zuhr', label: 'Dhuhr' },
  { key: 'asr', label: 'Asr' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isha' },
];

/**
 * Today's times, calculated on the device for the preview (flows.md allows a
 * local calculation). Uses the device's clock and time zone, the person's
 * own location being where they are.
 */
export function calculateTimes(latitude: number, longitude: number, rules: SunRules, date = new Date()): Record<PrayerName, Date> {
  const { sunrise: _sunrise, ...five } = calculateDay(latitude, longitude, rules, date);
  return five;
}

/** A day's five times and its sunrise, where Fajr's time ends. */
export const calculateDay: (...of: Parameters<typeof sunOver>) => Record<PrayerName | 'sunrise', Date> = sunOver;

/** "5:36", "15:42": 24-hour, no leading zero, as screen 24 shows them. */
export function formatPreviewTime(date: Date): string {
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** "05:30": the API's HH:MM. */
export function toHHMM(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function hhmmToDate(hhmm: string, base = new Date()): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(base);
  d.setHours(h ?? 0, m ?? 0, 0, 0);
  return d;
}

/** Starting values for "I'll enter them": the calculated times, so people adjust rather than start blank. */
export function manualFromCalculated(times: Record<PrayerName, Date>): ManualTimes {
  return {
    fajr: toHHMM(times.fajr),
    zuhr: toHHMM(times.zuhr),
    asr: toHHMM(times.asr),
    maghrib: toHHMM(times.maghrib),
    isha: toHHMM(times.isha),
  };
}
