import { requireOptionalNativeModule } from 'expo';
import type { CompassHandlers, Reading } from './compass';

/**
 * Android's compass, from our own small module (modules/compass). expo-location's takes the grade of whichever sensor
 * spoke last, so a steady hand can pass for a good compass, and it needs the location permission, which Android itself
 * doesn't ask for a compass. Ours needs only a place, the saved city if need be, to know true north there.
 */
export type { CompassHandlers, Reading } from './compass';

interface HeadingEvent {
  /** Degrees from true north. */
  heading: number;
  /** The magnetic sensor's own grade: 3 good, 2 fair, 1 needs calibrating, 0 and below can't be used. */
  grade: number;
  /** How strong the field is here, and how strong the earth's should be, in microteslas. */
  field: number;
  earthField: number;
}

const native = requireOptionalNativeModule<{
  start(latitude: number, longitude: number): boolean;
  stop(): void;
  addListener(event: 'onHeading', listener: (e: HeadingEvent) => void): { remove(): void };
}>('Compass');

export const COMPASS_NEEDS_PERMISSION: boolean = false;
export const HAS_COMPASS: boolean = native !== null;

// Walls and tables change the field a little everywhere. Half as strong or half as strong again is something close by.
const FIELD_LOW = 0.5;
const FIELD_HIGH = 1.5;

export function toReading({ heading, grade, field, earthField }: HeadingEvent): Reading | null {
  if (!Number.isFinite(heading)) return null;
  // Before the magnetic sensor has spoken there is no field to compare
  const share = field > 0 && earthField > 0 ? field / earthField : 1;
  return { heading: ((heading % 360) + 360) % 360, weak: grade <= 1 || share < FIELD_LOW || share > FIELD_HIGH };
}

export function startCompass({ latitude, longitude }: { latitude: number; longitude: number }, { onReading, onNone }: CompassHandlers): () => void {
  if (!native) {
    onNone();
    return () => undefined;
  }
  const subscription = native.addListener('onHeading', (e) => {
    const reading = toReading(e);
    if (reading) onReading(reading);
  });
  if (!native.start(latitude, longitude)) onNone();
  return () => {
    subscription.remove();
    native.stop();
  };
}
