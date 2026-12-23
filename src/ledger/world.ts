import { CalculationMethod as Adhan, Coordinates, HighLatitudeRule, PrayerTimes } from 'adhan';
import type { CalculationMethod } from '@/api/schemas';
import type { Day } from '@/features/shared/dates';
import { COUNTRIES } from './catalogue';
import type { World } from './server/profile';
import zones from './zones.json';

/**
 * What the app works out about a place by itself, where the server asked
 * others: its time zone, and the five prayers from the sun.
 */

const near = (aLat: number, aLon: number, bLat: number, bLon: number) => {
  const rad = Math.PI / 180;
  const h = Math.sin(((aLat - bLat) * rad) / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((aLon - bLon) * rad) / 2) ** 2;
  return Math.asin(Math.sqrt(h));
};
const ZONES = zones as Record<string, string>;
const zonesIn = (code: string) =>
  (ZONES[code] ?? '')
    .split(' ')
    .filter(Boolean)
    .map((z) => {
      const [zone, lat, lon] = z.split(':') as [string, string, string];
      return { zone, lat: Number(lat), lon: Number(lon) };
    });
/** Spellings a phone's own geocoder or an older account may have. */
const codeOf = (country: string | null) => country && COUNTRIES.find((c) => c.name.toLowerCase() === country.trim().toLowerCase())?.code;

/**
 * The zone whose main town is nearest, within the country when it's known:
 * most countries have one, and near a border another country's town may be
 * closer. The towns are the ones the time zone database lists (public domain), and
 * more in the countries with several zones.
 *
 * Most people are where their phone is, and the phone knows its zone exactly:
 * so when a town of its zone is nearly as close, the phone's zone is taken.
 */
export function zoneOf(latitude: number, longitude: number, country: string | null = null, device: string | null = deviceZone()): string {
  const code = codeOf(country);
  const within = code ? zonesIn(code) : [];
  const all = within.length ? within : Object.keys(ZONES).flatMap(zonesIn);
  let best = all[0]!;
  for (const z of all) if (near(latitude, longitude, z.lat, z.lon) < near(latitude, longitude, best.lat, best.lon)) best = z;
  const own = code ? within.filter((z) => z.zone === device) : [];
  const close = own.some((z) => near(latitude, longitude, z.lat, z.lon) < near(latitude, longitude, best.lat, best.lon) * 1.5);
  return close ? device! : best.zone;
}
function deviceZone(): string | null {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
}

const METHODS = {
  KARACHI: Adhan.Karachi,
  MWL: Adhan.MuslimWorldLeague,
  ISNA: Adhan.NorthAmerica,
  EGYPT: Adhan.Egyptian,
  MAKKAH: Adhan.UmmAlQura,
  TEHRAN: Adhan.Tehran,
} satisfies Record<CalculationMethod, () => ReturnType<typeof Adhan.Karachi>>;

/** "05:32" on the clock of that place. */
function clockIn(timezone: string | null): (at: Date) => string {
  const format = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(timezone ? { timeZone: timezone } : null) });
  return (at) => format.format(at);
}

export function skyTimes(at: { latitude: number; longitude: number; timezone: string | null }, method: CalculationMethod, day: Day) {
  const params = METHODS[method]();
  // Where the sun hardly sets in summer, as the service the server asked does it
  params.highLatitudeRule = HighLatitudeRule.TwilightAngle;
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const t = new PrayerTimes(new Coordinates(at.latitude, at.longitude), new Date(y, m - 1, d), params);
  const clock = clockIn(at.timezone);
  return { fajr: clock(t.fajr), sunrise: clock(t.sunrise), zuhr: clock(t.dhuhr), asr: clock(t.asr), maghrib: clock(t.maghrib), isha: clock(t.isha) };
}

export const WORLD: World = { zoneOf, times: skyTimes };
