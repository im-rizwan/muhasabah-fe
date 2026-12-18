import { useLocalSearchParams } from 'expo-router';
import { TasksScreen } from '@/features/growth/intentions/ui/TasksScreen';

/** IN-Tasks-days: /growth/tasks (and ?intention=<id> for one intention's tasks), a focused screen over the tabs. */
export default function Tasks() {
  const { intention } = useLocalSearchParams<{ intention?: string }>();
  return <TasksScreen intentionId={typeof intention === 'string' && intention ? intention : undefined} />;
}
