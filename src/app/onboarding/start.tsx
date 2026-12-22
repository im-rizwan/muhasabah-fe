import { router } from 'expo-router';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { useStartRoutine } from '@/features/routine/ui/StartScreen';

/**
 * The last step: one to three small things to begin with, so Today opens with
 * something to tick. The account is already set up by now, so skipping (or
 * closing the app here) loses nothing.
 */
export default function Start() {
  const done = () => router.replace('/today');
  const routine = useStartRoutine({ onDone: done });
  return (
    <AuthScreen
      sections
      navLabel="Your profile"
      steps={{ count: 6, filled: 6, label: 'Step 6 of 6' }}
      overline="Step 6 of 6 · Your routine"
      title="What would you like to begin with?"
      body="Pick one to three things you could keep even on a hard day. You can change them, or add more, whenever you like."
      footer={
        <>
          <Button variant="primary" size="lg" block disabled={routine.count === 0} loading={routine.waiting} onPress={routine.start}>
            {routine.startLabel}
          </Button>
          <Button variant="quiet" size="lg" block onPress={done}>
            Skip for now
          </Button>
        </>
      }
    >
      {routine.content}
    </AuthScreen>
  );
}
