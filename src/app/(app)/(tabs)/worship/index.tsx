import { TabScreen } from '@/components/layout/TabScreen';
import { Text } from '@/components/ui/Text';

/** Placeholder for the Worship tab; its section modules replace it. PROPOSED copy. */
export default function Worship() {
  return (
    <TabScreen title="Worship">
      <Text color="inkMuted">Salah, Quran, dhikr, fasting and giving will live here.</Text>
    </TabScreen>
  );
}
