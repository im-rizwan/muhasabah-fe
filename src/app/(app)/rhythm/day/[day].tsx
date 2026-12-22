import { Redirect, useLocalSearchParams } from 'expo-router';
import { isDay } from '@/features/rhythm/dates';
import { DayScreen } from '@/features/rhythm/ui/DayScreen';

/** /rhythm/day/2026-12-10: everything about one past day. Anything that isn't a day goes back to Rhythm. */
export default function RhythmDay() {
  const { day } = useLocalSearchParams<{ day?: string }>();
  return isDay(day) ? <DayScreen day={day} /> : <Redirect href="/rhythm" />;
}
