import { useRouter } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { REMINDERS_HREF } from '@/features/navigation';
import { SLOTS } from '@/features/today/prayers';
import { levelOf } from '../levels';
import { canRemind } from '../phone';
import { useReminderSettings, type ReminderSettings } from '../settings';

/** What comes now that didn't when they turned reminders on. */
function added(s: ReminderSettings) {
  return { calls: !s.hadCalls && SLOTS.some(({ slot }) => slot !== 'FAJR' && s.calls[slot]), where: s.details === 'where' && !s.discreet };
}

/** Whether someone's reminders do more than when they turned them on, and nobody has said so yet. */
export function useReminderNews(): boolean {
  return useReminderSettings(({ userId, settings }) => {
    const { calls, where } = added(settings);
    return canRemind && userId !== null && settings.on && !settings.told && (calls || where);
  });
}

/** For someone whose reminders were on before there were levels: what changed, once, with the way back. */
export function ReminderNews() {
  const router = useRouter();
  const { settings, change } = useReminderSettings();
  const { calls, where } = added(settings);
  const what = [calls ? 'say when a prayer’s time begins' : null, where ? 'ask where you prayed once you say you have' : null].filter(Boolean).join(', and ');

  function choose() {
    change({ told: true });
    router.push(REMINDERS_HREF);
  }

  /** As it was: whether each prayer was prayed, and the evening. Fajr's own call is one they chose, and so are all of them once they had them. */
  function goBack() {
    change({ ...(settings.hadCalls ? null : { calls: { FAJR: settings.calls.FAJR, ZUHR: false, ASR: false, MAGHRIB: false, ISHA: false } }), details: 'prayed' });
  }

  return (
    <Card title="Your reminders do more now">
      <Text color="inkMuted">{`They ${what}.${levelOf(settings) === 'steady' ? ' That’s about ten a day.' : ''} You choose how many, from one or two a day to company all day.`}</Text>
      <Button variant="primary" block onPress={choose}>
        Choose how many
      </Button>
      <Button variant="quiet" block onPress={() => change({ told: true })}>
        Keep them like this
      </Button>
      <Button variant="quiet" block onPress={goBack}>
        Go back to how it was
      </Button>
    </Card>
  );
}
