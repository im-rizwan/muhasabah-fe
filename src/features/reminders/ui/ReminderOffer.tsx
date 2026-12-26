import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { canRemind } from '../phone';
import { useReminderSettings } from '../settings';
import { useTurnOn } from './useTurnOn';

/** Whether this phone has never been asked. True only once the settings are read, so nothing flashes by. */
export function useReminderOffer(): boolean {
  return useReminderSettings((s) => canRemind && s.userId !== null && !s.settings.offered && !s.settings.on);
}

/** Whether this phone's settings are read, so the answer above won't change by itself. */
export function useRemindersRead(): boolean {
  return useReminderSettings((s) => !canRemind || s.userId !== null);
}

/** For someone who already had the app when reminders came: one card on Today, once. Small, so the day itself stays in sight. */
export function ReminderOffer() {
  const { turnOn, notNow, asking } = useTurnOn();
  return (
    <Card title="Log without opening the app">
      <Text color="inkMuted">The phone says when a prayer begins, then asks “Have you prayed Asr?”, and one tap logs it. About ten a day, none about what’s already logged.</Text>
      <Button variant="primary" block loading={asking} onPress={() => void turnOn()}>
        Turn on reminders
      </Button>
      <Button variant="quiet" block onPress={notNow}>
        Not now
      </Button>
    </Card>
  );
}
