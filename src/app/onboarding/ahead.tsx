import { router } from 'expo-router';
import { useState } from 'react';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { aheadOf } from '@/features/ahead/logic';
import { useTimeAhead } from '@/features/ahead/mutations';
import { ABOUT } from '@/features/ahead/ui/AheadScreen';
import { useBirthForm } from '@/features/ahead/ui/BirthFields';
import { LifeView } from '@/features/ahead/ui/LifeView';
import { useRhythmToday } from '@/features/rhythm/queries';

/**
 * Just before the first routine: a life in days, for someone who wants to see
 * it. The date of birth is asked only here, with its reason, and both it and
 * the page can be skipped: Rhythm keeps the way in.
 */
export default function OnboardingAhead() {
  const today = useRhythmToday();
  const { birth: saved, turnOn } = useTimeAhead();
  // A slip in the date is put right here: the form again, over the one saved
  const [changing, setChanging] = useState(false);
  const birth = changing ? null : saved;
  const form = useBirthForm(today, (date) => {
    turnOn(date);
    setChanging(false);
  });
  const on = () => router.push('/onboarding/start');
  return (
    <AuthScreen
      sections
      navLabel="Your profile"
      steps={{ count: 7, filled: 6, label: 'Step 6 of 7' }}
      overline="Step 6 of 7 · The time ahead"
      title={birth ? 'Your days' : 'See your life in days?'}
      body={birth ? undefined : ABOUT}
      footer={
        birth ? (
          <>
            <Button variant="primary" size="lg" block onPress={on}>
              Choose what to do with them
            </Button>
            <Button variant="quiet" size="lg" block onPress={() => setChanging(true)}>
              Change the date
            </Button>
          </>
        ) : (
          <>
            <Button variant="primary" size="lg" block onPress={form.show}>
              Show me
            </Button>
            <Button variant="quiet" size="lg" block onPress={on}>
              Skip for now
            </Button>
          </>
        )
      }
    >
      {birth ? <LifeView ahead={aheadOf(birth, today)} /> : form.fields}
    </AuthScreen>
  );
}
