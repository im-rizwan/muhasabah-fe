import { router } from 'expo-router';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { ZUMAR_53 } from '@/features/welcome/sacred';
import { Quote } from '@/features/welcome/ui/Quote';
import { goBackOr } from '@/features/navigation';

/** Behind a reminder that only encourages: the verse, whole, and one thing to do now. */
export function WayBackScreen() {
  const toToday = () => router.replace('/today');
  return (
    <SettingsScreen
      backLabel="Today"
      onBack={() => goBackOr('/today')}
      title="The way back is always open"
      footer={
        <Button variant="primary" size="lg" block onPress={toToday}>
          Begin with today
        </Button>
      }
    >
      <Quote of={ZUMAR_53} />
      <Text color="inkMuted">You can start from exactly where you are. One prayer, one page or one quiet word is a beginning.</Text>
    </SettingsScreen>
  );
}
