import { TabScreen } from '@/components/layout/TabScreen';
import { Text } from '@/components/ui/Text';

/** Placeholder for the Rhythm tab; its section modules replace it. PROPOSED copy. */
export default function Rhythm() {
  return (
    <TabScreen title="Rhythm">
      <Text color="inkMuted">Your rhythm over the weeks will live here.</Text>
    </TabScreen>
  );
}
