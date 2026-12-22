import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { canRemind } from '../phone';
import { useReminderSettings } from '../settings';
import { ReminderPreview } from './ReminderPreview';
import { useTurnOn } from './useTurnOn';

/** Whether this phone has never been asked. True only once the settings are read, so nothing flashes by. */
export function useReminderOffer(): boolean {
  return useReminderSettings((s) => canRemind && s.userId !== null && !s.settings.offered && !s.settings.on);
}

/** For someone who already had the app when reminders came: one card on Today, once. */
export function ReminderOffer() {
  const { turnOn, notNow, asking } = useTurnOn();
  return (
    <Card title="Log without opening the app">
      <Text color="inkMuted">A reminder after each prayer, and one in the evening for your routine. None about what you’ve already logged.</Text>
      <ReminderPreview />
      <Button variant="primary" block loading={asking} onPress={() => void turnOn()}>
        Turn on reminders
      </Button>
      <Button variant="quiet" block onPress={notNow}>
        Not now
      </Button>
    </Card>
  );
}
