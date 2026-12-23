import * as Location from 'expo-location';

export interface Place {
  latitude: number;
  longitude: number;
  city: string | null;
  country: string | null;
  countryCode: string | null;
}

export type LocateResult = { ok: true; place: Place } | { ok: false; reason: 'denied' | 'unavailable' };

/** Two decimals: about a kilometre. */
const roughly = (degrees: number) => Math.round(degrees * 100) / 100;

/**
 * "Use my current location" (flows.md, Step 3): ask in context, then
 * reverse-geocode the city and country and keep the coordinates. A rough
 * fix is plenty for prayer times and asks for less.
 */
export async function locate(): Promise<LocateResult> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') return { ok: false, reason: 'denied' };
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
    // Prayer times and the city need about a kilometre of precision, so nothing more precise is kept, or given to
    // the phone's own lookup (Apple's or Google's)
    const latitude = roughly(position.coords.latitude);
    const longitude = roughly(position.coords.longitude);
    const [address] = await Location.reverseGeocodeAsync({ latitude, longitude }).catch(() => []);
    return {
      ok: true,
      place: {
        latitude,
        longitude,
        city: address?.city ?? address?.subregion ?? address?.district ?? null,
        country: address?.country ?? null,
        countryCode: address?.isoCountryCode ?? null,
      },
    };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

/**
 * Coordinates for a typed city, so "Calculate for me" works without the
 * device's location: the API needs latitude/longitude for AUTOMATIC mode.
 * Returns null when the platform can't geocode (e.g. offline, or on web).
 */
export async function geocode(city: string, country: string): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const [hit] = await Location.geocodeAsync(`${city}, ${country}`);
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
