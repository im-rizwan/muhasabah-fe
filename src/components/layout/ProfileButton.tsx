import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { Avatar, AVATAR_SIZE } from '@/components/ui/Avatar';
import { PROFILE_HREF } from '@/features/navigation';
import { useAuthStore } from '@/store/auth';
import { size as sizes } from '@/theme';

const ROOM = (sizes.targetMin - AVATAR_SIZE.sm) / 2;

/** The person's own initials at the top of every tab screen: their profile, account and settings. */
export function ProfileButton() {
  const name = useAuthStore((s) => s.user?.displayName ?? s.user?.email ?? '');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Your profile and settings"
      onPress={() => router.push(PROFILE_HREF)}
      // 48 to touch, drawn and spaced as the initials alone
      style={({ pressed }) => ({ padding: ROOM, margin: -ROOM, opacity: pressed ? 0.7 : 1 })}
    >
      <Avatar name={name} size="sm" />
    </Pressable>
  );
}
