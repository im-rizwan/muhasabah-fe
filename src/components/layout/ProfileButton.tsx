import { router } from 'expo-router';
import { IconButton } from '@/components/ui/IconButton';
import { PROFILE_HREF } from '@/features/navigation';

/** The top bar's profile button on every tab screen: Settings, family and account (TD-Today). */
export function ProfileButton() {
  return <IconButton icon="family" label="Profile, family and settings" variant="soft" onPress={() => router.push(PROFILE_HREF)} />;
}
