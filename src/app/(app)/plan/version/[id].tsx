import { useLocalSearchParams } from 'expo-router';
import { VersionScreen } from '@/features/routine/ui/VersionScreen';

/** /plan/version/<id>: one version of the routine, a focused screen over the tabs. */
export default function Version() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <VersionScreen key={id} id={id} />;
}
