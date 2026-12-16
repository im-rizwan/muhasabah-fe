import { parseDay } from './date';

/**
 * The Hijri date for the overline, worked out on the device (flows/04: no API
 * for it). Uses the platform's Umm al-Qura calendar where Intl has it, and the
 * tabular (arithmetic) calendar otherwise; local moon sighting may differ by a
 * day either way.
 */
export const HIJRI_MONTHS = [
  'Muharram',
  'Safar',
  'Rabi’ al-Awwal',
  'Rabi’ al-Thani',
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  'Sha’ban',
  'Ramadan',
  'Shawwal',
  'Dhu al-Qi’dah',
  'Dhu al-Hijjah',
];

export interface HijriDate {
  day: number;
  /** 1–12 */
  month: number;
  year: number;
}

function fromIntl(date: Date): HijriDate | null {
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
    if (!f.resolvedOptions().calendar?.startsWith('islamic')) return null;
    const parts = f.formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const out = { day: get('day'), month: get('month'), year: get('year') };
    return out.day >= 1 && out.day <= 30 && out.month >= 1 && out.month <= 12 && out.year > 1300 ? out : null;
  } catch {
    return null;
  }
}

/** The tabular Islamic calendar (civil epoch, 16 July 622 Julian). */
export function tabularHijri(date: Date): HijriDate {
  const jd = Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000) + 2440588;
  const days = jd - 1948440 + 10632;
  const n = Math.floor((days - 1) / 10631);
  const rest = days - 10631 * n + 354;
  const j =
    Math.floor((10985 - rest) / 5316) * Math.floor((50 * rest) / 17719) + Math.floor(rest / 5670) * Math.floor((43 * rest) / 15238);
  const r = rest - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const month = Math.floor((24 * r) / 709);
  const day = r - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { day, month, year };
}

export function hijriFor(day: string): HijriDate {
  // Noon UTC of the local calendar day, so the conversion never slips a day
  const d = parseDay(day);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12));
  return fromIntl(utc) ?? tabularHijri(utc);
}

/** "4 Rajab" */
export function hijriLabel(day: string): string {
  const h = hijriFor(day);
  return `${h.day} ${HIJRI_MONTHS[h.month - 1]}`;
}
