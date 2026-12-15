import { router } from 'expo-router';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { Button } from '@/components/ui/Button';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';

/** Screen 41: Password changed. */
export default function ResetDone() {
  const onboarded = useAuthStore((s) => s.user?.isOnboarded ?? true);
  return (
    <DoneScreen
      icon="lock"
      title="Password changed"
      body={`You’re signed in on this ${thisDeviceName()}. For your safety, we’ve signed you out on your other devices.`}
      footer={
        <Button variant="primary" size="lg" block onPress={() => router.replace(onboarded ? '/today' : '/onboarding/about')}>
          Continue to today
        </Button>
      }
    />
  );
}
