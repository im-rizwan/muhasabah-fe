import { useLocalSearchParams } from 'expo-router';
import { ExcusedScreen } from '@/features/routine/ui/ExcusedScreen';

/** /plan/excused: days nothing is asked on, a focused screen over the tabs (?from=settings: Back goes there). */
export default function Excused() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <ExcusedScreen from={from === 'settings' ? 'settings' : undefined} />;
}
