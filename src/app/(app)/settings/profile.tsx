import { useLocalSearchParams } from 'expo-router';
import { ProfileScreen } from '@/features/settings/ProfileScreen';

/** PR-Profile: Settings › Profile (/settings/profile). `?from=prayer-times` when opened from Prayer times (its back link says so). */
export default function ProfileRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <ProfileScreen from={from === 'prayer-times' ? 'prayer-times' : undefined} />;
}
