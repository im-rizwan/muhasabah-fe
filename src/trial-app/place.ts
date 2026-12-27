import { create } from 'zustand';
import type { AsrMethod, CalculationMethod, PrayerName } from '@/api/types';
import { calculateDay } from '@/features/onboarding/prayer-methods';
import { nights } from '@/features/pause/night';
import type { Known } from '@/features/pause/plan';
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

export function knownFrom(place: TrialPlace, day: Day): Known {
  const config = { calculationMode: 'AUTOMATIC', apiMethod: place.apiMethod, asrMethod: place.asrMethod } as unknown as PlanInput['config'];
  const basis = { place: { latitude: place.latitude, longitude: place.longitude, timezone: null }, config, times: null };
  return { prayers: { times: prayerTimes(day, basis, DAYS), done: [] }, nights: nights(day, basis, DAYS), instead: {} };
}

export function todayAt(place: TrialPlace, day: Day): Record<PrayerName, Date> {
  const { sunrise: _sunrise, ...five } = calculateDay(place.latitude, place.longitude, { apiMethod: place.apiMethod, asrMethod: place.asrMethod }, parseDay(day));
  return five;
}
