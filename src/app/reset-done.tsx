import { router } from 'expo-router';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { Button } from '@/components/ui/Button';
import { homeHref } from '@/features/key/home';
import { thisDeviceName } from '@/services/user-agent';

/** Screen 41: Password changed. */
export default function ResetDone() {
  return (
    <DoneScreen
      icon="lock"
      title="Password changed"
      body={`You’re signed in on this ${thisDeviceName()}. For your safety, we’ve signed you out on your other devices.`}
      footer={
        <Button variant="primary" size="lg" block onPress={() => router.replace(homeHref())}>
          Continue to today
        </Button>
      }
    />
  );
}
