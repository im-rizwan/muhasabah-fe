import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import { useWaitUntil } from '@/hooks/useCodeTimer';
import { CodeCard } from './CodeCard';

/** The spare way to add a device: a code that is typed there. */
export function DeviceCode({ code, until, onDone }: { code: string; until: number; onDone: () => void }) {
  const wait = useWaitUntil(until);
  return (
    <SettingsScreen
      backLabel="Add a device"
      onBack={onDone}
      title="Type this on your other device"
      body="Update Muhasabah there first: an older version doesn’t know this code. Then sign in with your email and password, and it asks for the code."
      footer={
        <Button variant="primary" size="lg" block onPress={onDone}>
          Done
        </Button>
      }
    >
      {wait.over ? (
        <Notice icon="clock" title="This code has run out">
          Go back and make another one.
        </Notice>
      ) : (
        <CodeCard code={code} name="Code for another device" save={false} />
      )}
      {wait.over ? null : <Text color="inkMuted">It works once, for ten minutes. Don’t send it to anyone: whoever has it and your password can read what you log.</Text>}
    </SettingsScreen>
  );
}
