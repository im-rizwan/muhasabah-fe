import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Text } from '@/components/ui/Text';
import { canRemind } from '@/features/reminders/phone';
import { useReminderSettings } from '@/features/reminders/settings';
import { LOCK_SCREEN_OPTIONS } from '@/features/reminders/ui/options';
import { ReminderPreview } from '@/features/reminders/ui/ReminderPreview';
import { useTurnOn } from '@/features/reminders/ui/useTurnOn';
import { useAuthStore } from '@/store/auth';

/** After the prayer times, on the phone only, and part of the same step. Asked once; Settings has it afterwards. */
export default function Reminders() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const discreet = useReminderSettings((s) => s.settings.discreet);
  const change = useReminderSettings((s) => s.change);
  useEffect(() => useReminderSettings.getState().load(userId), [userId]);
  const next = () => router.replace('/onboarding/ahead');
  const { turnOn, notNow, asking } = useTurnOn(next);
  if (!canRemind) return <Redirect href="/onboarding/ahead" />;
  return (
    <AuthScreen
      sections
      navLabel="Your profile"
      steps={{ count: 7, filled: 5, label: 'Step 5 of 7' }}
      overline="Step 5 of 7 · Reminders"
      title="Log without opening the app"
      body="A reminder when a prayer begins, a question after it, and one in the evening for your routine. One tap answers it."
      footer={
        <>
          <Button variant="primary" size="lg" block loading={asking} onPress={() => void turnOn()}>
            Turn on reminders
          </Button>
          <Button variant="quiet" size="lg" block onPress={notNow}>
            Not now
          </Button>
        </>
      }
    >
      <ReminderPreview discreet={discreet} />
      <RadioGroup label="What a reminder says" value={discreet ? 'discreet' : 'full'} onChange={(v) => change({ discreet: v === 'discreet' })} options={LOCK_SCREEN_OPTIONS} />
      <Text color="inkMuted">About ten a day, and none about what you’ve already logged. Quiet from 10:30 PM to 7:00 AM. In Settings you can choose fewer, or many more.</Text>
    </AuthScreen>
  );
}
