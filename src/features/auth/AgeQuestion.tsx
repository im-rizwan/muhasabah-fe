import { router } from 'expo-router';
import { useState } from 'react';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { Button } from '@/components/ui/Button';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Text } from '@/components/ui/Text';
import { goBackOr } from '@/features/navigation';
import { NOT_OFFERED } from './agreement';

type Age = 'under' | 'adult';
const AGES: { value: Age; label: string }[] = [
  { value: 'under', label: 'Under 18' },
  { value: 'adult', label: '18 or over' },
];

/**
 * Somebody said "Under 18" since the app was opened. In memory alone, so that
 * nothing about a child is ever kept or sent, and long enough that going back
 * doesn't ask again at once, which would only teach them the other answer.
 */
let under = false;
export const saidUnder = (): boolean => under;
export const __forgetAgeForTests = (): void => void (under = false);

/**
 * Before the email address and the password, so that somebody under 18 is
 * never asked for either. It doesn't say which answer is needed.
 */
export function AgeQuestion({ onAdult, onUnder }: { onAdult: () => void; onUnder: () => void }) {
  const [age, setAge] = useState<Age | null>(null);
  const go = () => {
    if (age === 'adult') return onAdult();
    under = true;
    onUnder();
  };
  return (
    <AuthScreen navLabel="Your age" onBack={() => goBackOr('/welcome')} title="How old are you?" body="We ask this before you make an account.">
      <RadioGroup label="How old are you?" options={AGES} value={age} onChange={setAge} />
      <Button variant="primary" size="lg" block disabled={!age} onPress={go}>
        Continue
      </Button>
      <Text variant="caption" color="inkMuted">
        {NOT_OFFERED}
      </Text>
    </AuthScreen>
  );
}

/** A kind no. Nothing was sent, and nothing is kept. */
export function TooYoung() {
  return (
    <DoneScreen
      icon="clock"
      title="Muhasabah is for adults for now"
      body="You have to be 18 or over to make an account. Nothing you told us was saved."
      footer={
        <Button variant="primary" size="lg" block onPress={() => router.replace('/welcome')}>
          Back to the start
        </Button>
      }
    />
  );
}
