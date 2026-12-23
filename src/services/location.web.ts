/**
 * Places on the web (web-build/PLAN.md, A6). Browsers have no geocoder of their
 * own, so:
 *
 * - "Use my current location": the browser's geolocation (it asks), then the
 *   city and country from BigDataCloud's free reverse lookup, which is made
 *   for browser use and needs no key.
 * - A typed city: its coordinates from Open-Meteo's free geocoding search
 *   (no key, open to browsers), keeping only a match in the chosen country.
 *
 * Only the typed city and country, or the coordinates, go to those services;
 * never the account. When a lookup fails the screen says so calmly, as on the
 * phone offline. Same exports as location.ts.
 */
export interface Place {
  latitude: number;
  longitude: number;
  city: string | null;
  country: string | null;
  countryCode: string | null;
}

export type LocateResult = { ok: true; place: Place } | { ok: false; reason: 'denied' | 'unavailable' };

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const REVERSE_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
const TIMEOUT_MS = 10000;

async function getJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function position(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(Object.assign(new Error('unavailable'), { code: 2 }));
      return;
    }
    // A rough fix is plenty for prayer times and asks for less
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: TIMEOUT_MS, maximumAge: 10 * 60 * 1000 });
  });
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

export async function locate(): Promise<LocateResult> {
  let coords: GeolocationCoordinates;
  try {
    coords = (await position()).coords;
  } catch (error) {
    // 1 is PERMISSION_DENIED
    return { ok: false, reason: (error as { code?: number }).code === 1 ? 'denied' : 'unavailable' };
  }
  // The city and prayer times need about a kilometre of precision, so nothing more precise is kept or sent
  const latitude = Math.round(coords.latitude * 100) / 100;
  const longitude = Math.round(coords.longitude * 100) / 100;
  let city: string | null = null;
  let country: string | null = null;
  let countryCode: string | null = null;
  try {
    const data = (await getJson(`${REVERSE_URL}?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`)) as Record<string, unknown>;
    city = text(data.city) ?? text(data.locality) ?? text(data.principalSubdivision);
    country = text(data.countryName);
    countryCode = text(data.countryCode);
  } catch {
    // The coordinates are what prayer times need; the person can type the city
  }
  return { ok: true, place: { latitude, longitude, city, country, countryCode } };
}

interface GeocodeHit {
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
}

const same = (a: string | undefined, b: string) => !!a && a.localeCompare(b, 'en', { sensitivity: 'base' }) === 0;

export async function geocode(city: string, country: string): Promise<{ latitude: number; longitude: number } | null> {
  const name = city.trim();
  if (!name) return null;
  try {
    const data = (await getJson(`${GEOCODE_URL}?name=${encodeURIComponent(name)}&count=10&language=en&format=json`)) as { results?: GeocodeHit[] };
    const hits = (data.results ?? []).filter((h) => Number.isFinite(h.latitude) && Number.isFinite(h.longitude));
    // Open-Meteo lists the larger places first; keep the first in the chosen country
    const hit = hits.find((h) => same(h.country, country) || same(h.country_code, country)) ?? null;
    return hit ? { latitude: hit.latitude, longitude: hit.longitude } : null;
  } catch {
    return null;
  }
}

/** "18.52° N, 73.86° E", as on screen 23. */
export function formatCoordinates(latitude: number, longitude: number): string {
  const lat = `${Math.abs(latitude).toFixed(2)}° ${latitude >= 0 ? 'N' : 'S'}`;
  const lng = `${Math.abs(longitude).toFixed(2)}° ${longitude >= 0 ? 'E' : 'W'}`;
  return `${lat}, ${lng}`;
}
