import { Redirect, useLocalSearchParams } from 'expo-router';
import { tasksHref } from '@/features/growth/intentions/ui/usePlan';

/** Tasks lived here before Plan had a tab of its own: an old link still opens them. */
export default function OldTasks() {
  const { intention } = useLocalSearchParams<{ intention?: string }>();
  return <Redirect href={tasksHref(typeof intention === 'string' && intention ? intention : undefined)} />;
}
