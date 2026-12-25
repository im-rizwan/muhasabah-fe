import type { Access, Here } from './here';

/** The browser's own place, used at once and never kept or sent (see here.ts). */
export type { Access, Here } from './here';

const TIMEOUT_MS = 12_000;

const known = (): boolean => typeof navigator !== 'undefined' && !!navigator.geolocation;

/** Browsers ask by themselves when the place is read. Not every one can say beforehand. */
export async function accessNow(): Promise<Access> {
  if (!known()) return 'settings';
  const state = await navigator.permissions?.query({ name: 'geolocation' }).then((p) => p.state, () => 'prompt');
  return state === 'granted' ? 'granted' : state === 'denied' ? 'settings' : 'ask';
}

export async function askAccess(): Promise<Access> {
  if (!known()) return 'settings';
  return new Promise((resolve) =>
    // 1 is PERMISSION_DENIED; anything else was allowed, whether a place came of it or not
    navigator.geolocation.getCurrentPosition(() => resolve('granted'), (e) => resolve(e.code === 1 ? 'settings' : 'granted'), { timeout: TIMEOUT_MS, maximumAge: Infinity })
  );
}

export async function whereAmI(exact = false): Promise<Here | null> {
  if (!known()) return null;
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, metres: coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: exact, timeout: TIMEOUT_MS, maximumAge: exact ? 0 : 60 * 60 * 1000 }
    )
  );
}
