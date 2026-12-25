import * as Location from 'expo-location';

/**
 * The phone's compass, from true north (the magnetic one differs by up to 20 degrees and more in places). This file is
 * the iPhone's; compass.android.ts has our own module, and compass.web.ts has none.
 */
export interface Reading {
  /** Where the top of the phone points: degrees from true north, 0 up to 360. */
  heading: number;
  /** The phone itself doubts it: near metal or a magnet, or not calibrated. */
  weak: boolean;
}

export interface CompassHandlers {
  onReading: (reading: Reading) => void;
  /** There is no compass, or it stopped. */
  onNone: () => void;
}

/** An iPhone gives its compass only to an app that may know where it is (expo-location refuses it otherwise). */
export const COMPASS_NEEDS_PERMISSION: boolean = true;
export const HAS_COMPASS: boolean = true;

/** Grades from 0 to 3. An iPhone says 1 when it may be 35 degrees wrong or more, and 0 beyond 50 or when it can't tell. */
const isWeak = (grade: number): boolean => grade <= 1;

/**
 * What expo-location reports, as a reading; null when it can't be used. True north is exactly -1 until the phone knows
 * where it is. That isn't the same as "below 0": a little west of north can come out negative, and is a direction.
 */
export function toReading({ trueHeading, accuracy }: { trueHeading: number; accuracy: number }): Reading | null {
  if (!Number.isFinite(trueHeading) || trueHeading === -1) return null;
  return { heading: ((trueHeading % 360) + 360) % 360, weak: isWeak(accuracy) };
}

/** Starts the compass for a place; call what it returns to stop it. The place is for Android: an iPhone finds true north itself. */
export function startCompass(_place: { latitude: number; longitude: number }, { onReading, onNone }: CompassHandlers): () => void {
  let stopped = false;
  let watching: { remove: () => void } | null = null;
  Location.watchHeadingAsync(
    (h) => {
      const reading = stopped ? null : toReading(h);
      if (reading) onReading(reading);
    },
    () => !stopped && onNone()
  ).then(
    (subscription) => {
      if (stopped) subscription.remove();
      else watching = subscription;
    },
    // No permission after all, or an iPad without a compass
    () => !stopped && onNone()
  );
  return () => {
    stopped = true;
    watching?.remove();
  };
}
