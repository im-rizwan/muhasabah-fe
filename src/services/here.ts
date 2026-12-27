import * as Location from 'expo-location';

/**
 * Where the phone is, for the Qibla: exact, unlike services/location.ts, and used at once on the phone. It is never
 * kept, never sent and never given to a lookup.
 */
export interface Here {
  latitude: number;
  longitude: number;
  /** How far off it may be, in metres. */
  metres: number;
}

/** granted; ask: the phone would ask now; settings: it won't ask again; off: location is off for the whole phone. */
export type Access = 'granted' | 'ask' | 'settings' | 'off';

const accessOf = async (p: { granted: boolean; canAskAgain: boolean }): Promise<Access> =>
  // The phone's own switch is worth saying first only to someone who already lets the app know
  p.granted ? ((await Location.hasServicesEnabledAsync().catch(() => true)) ? 'granted' : 'off') : p.canAskAgain ? 'ask' : 'settings';

export const accessNow = async (): Promise<Access> => Location.getForegroundPermissionsAsync().then(accessOf, () => 'settings' as const);
export const askAccess = async (): Promise<Access> => Location.requestForegroundPermissionsAsync().then(accessOf, () => 'settings' as const);

// Someone may have flown since: a place from an hour ago is still this city, one from yesterday may not be
const RECENT_MS = 60 * 60 * 1000;
const WAIT_MS = 12_000;
/** What a place is taken to be good for when the phone doesn't say. */
const UNSAID_M = 3000;

const hereOf = ({ coords }: Location.LocationObject): Here => ({ latitude: coords.latitude, longitude: coords.longitude, metres: coords.accuracy ?? UNSAID_M });

/** Where the phone is, or null when it can't say in time. `exact` asks for the best it has: only beside Makkah does that matter. */
export async function whereAmI(exact = false): Promise<Here | null> {
  if (!exact) {
    const last = await Location.getLastKnownPositionAsync({ maxAge: RECENT_MS }).catch(() => null);
    if (last) return hereOf(last);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), WAIT_MS);
  });
  const now = Location.getCurrentPositionAsync({ accuracy: exact ? Location.Accuracy.Highest : Location.Accuracy.Balanced }).then(hereOf, () => null);
  return Promise.race([now, late]).finally(() => clearTimeout(timer));
}
