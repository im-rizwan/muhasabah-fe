import { create } from 'zustand';
import type { AsrMethod, CalculationMethod, PrayerName } from '@/api/types';
import { calculateDay } from '@/features/onboarding/prayer-methods';
import type { PrayerKnown } from '@/features/pause/plan';
import { prayerTimes } from '@/features/pause/prayers';
import type { PlanInput } from '@/features/reminders/plan';
import type { Day } from '@/features/shared/dates';
import { parseDay } from '@/features/today/date';
import { createKeyValueStorage } from '@/services/kv-storage';

/** Where the trial works the prayer times out for. Only on this phone; the app has no way to send it anywhere. */
export interface TrialPlace {
  latitude: number;
  longitude: number;
  city: string;
  countryCode: string | null;
  apiMethod: CalculationMethod;
  asrMethod: AsrMethod;
}

const storage = createKeyValueStorage('trial');
const read = (): TrialPlace | null => {
  try {
    return JSON.parse(storage.getString('place') ?? 'null') as TrialPlace | null;
  } catch {
    return null;
  }
};

export const usePlace = create<{ place: TrialPlace | null; set: (place: TrialPlace) => void }>((set) => ({
  place: read(),
  set: (place) => {
    storage.set('place', JSON.stringify(place));
    set({ place });
  },
}));

const DAYS = 60;

export function knownFrom(place: TrialPlace, day: Day): PrayerKnown {
  const config = { calculationMode: 'AUTOMATIC', apiMethod: place.apiMethod, asrMethod: place.asrMethod } as unknown as PlanInput['config'];
  return { times: prayerTimes(day, { place: { latitude: place.latitude, longitude: place.longitude, timezone: null }, config, times: null }, DAYS), done: [] };
}

export function todayAt(place: TrialPlace, day: Day): Record<PrayerName, Date> {
  const { sunrise: _sunrise, ...five } = calculateDay(place.latitude, place.longitude, { apiMethod: place.apiMethod, asrMethod: place.asrMethod }, parseDay(day));
  return five;
}
