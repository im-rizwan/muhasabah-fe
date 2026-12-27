/**
 * Hijri dates, worked out on the device (flows/04: there is no API for them),
 * shared by Today's overline and Worship's month labels, so the two never
 * spell a month differently. Uses the platform's Umm al-Qura calendar where
 * Intl has it, and the tabular (arithmetic, civil epoch) calendar otherwise,
 * which can differ from it by a day at a month's end; local moon sighting may
 * differ by a day either way.
 *
 * Month spellings: the common English transliteration (as Wikipedia's Islamic
 * calendar lists them, without diacritics, ’ for the ayn), with "Dhul" for
 * Dhu al- because the design writes "Dhul Hijjah" (design-system/guide/
 * 2-patterns.md) and "Jumada al-Akhirah" (RH-Day, XX-Day-picker).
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
  'Dhul Qa’dah',
  'Dhul Hijjah',
] as const;

/** 1 = Muharram … 12 = Dhul Hijjah (wraps, so 0 is Dhul Hijjah and 13 Muharram). */
export function hijriMonthName(month: number): string {
  return HIJRI_MONTHS[(((month - 1) % 12) + 12) % 12]!;
}

export interface HijriDate {
  day: number;
  /** 1–12 */
  month: number;
  year: number;
}

/**
 * The platform's Umm al-Qura calendar; null where it has none. Made once: on a
 * phone each one takes about 10 ms to make, and Rhythm looks at hundreds of days.
 */
let umalqura: Intl.DateTimeFormat | null | undefined;
function calendar(): Intl.DateTimeFormat | null {
  if (umalqura === undefined) {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
    umalqura = f.resolvedOptions().calendar?.startsWith('islamic') ? f : null;
  }
  return umalqura;
}

function fromIntl(date: Date): HijriDate | null {
  try {
    const f = calendar();
    if (!f) return null;
    const parts = f.formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const out = { day: get('day'), month: get('month'), year: get('year') };
    return out.day >= 1 && out.day <= 30 && out.month >= 1 && out.month <= 12 && out.year > 1300 ? out : null;
  } catch {
    return null;
  }
}

/** The tabular Islamic calendar (civil epoch, 16 July 622 Julian), for the UTC calendar day of `date`. */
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

/** Days already worked out: a day's Hijri date never changes. */
const known = new Map<string, HijriDate>();
const MOST_KNOWN = 1_000;

/** The Hijri date of a calendar day ("YYYY-MM-DD", the person's own day). */
export function hijriFor(day: string): HijriDate {
  const held = known.get(day);
  if (held) return held;
  if (known.size >= MOST_KNOWN) known.clear();
  const worked = workOut(day);
  known.set(day, worked);
  return worked;
}

function workOut(day: string): HijriDate {
  // Noon UTC of that calendar day, so the conversion never slips a day
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  const utc = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12));
  return fromIntl(utc) ?? tabularHijri(utc);
}

/** "4 Rajab" */
export function hijriLabel(day: string): string {
  const h = hijriFor(day);
  return `${h.day} ${hijriMonthName(h.month)}`;
}
