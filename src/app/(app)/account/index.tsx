import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { useSessions } from '@/features/account/sessions';
import { goBackOr } from '@/features/navigation';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';
import { fontFace, makeStyles } from '@/theme';

// Screen 42: the initials disc is 56 across with 18pt type
const AVATAR = 56;
const AVATAR_TYPE = 18;

/** "Āʼishah Rahman" → "ĀR": first letter (with its marks) of the first and last words. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = (w: string | undefined) => w?.match(/\p{L}\p{M}*/u)?.[0] ?? '';
  const letters = words.length > 1 ? first(words[0]) + first(words[words.length - 1]) : first(words[0]);
  return letters.toLocaleUpperCase();
}

/** Screens 42–43: Account. */
export default function Account() {
  const styles = useStyles();
  const user = useAuthStore((s) => s.user);
  const sessions = useSessions();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const device = thisDeviceName();

  const signOut = async () => {
    setSigningOut(true);
    await useAuthStore.getState().signOut();
  };

  return (
    <>
      <SettingsScreen backLabel="Settings" onBack={() => goBackOr('/today')} title="Account">
        <View style={styles.profile}>
          <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text color="accentInk" style={styles.avatarText}>
              {initials(user?.displayName ?? '')}
            </Text>
          </View>
          <View style={styles.identity}>
            <Text variant="headline">{user?.displayName ?? ''}</Text>
            <Text variant="caption" color="inkMuted">
              {user?.email ?? ''}
            </Text>
          </View>
        </View>

        {/* PROPOSED: Your lists (page 12) lives in Settings, not built yet (module 13); until then it's reached from here, in ST-Settings' words */}
        <ListGroup title="Your lists" footer="Skills and intentions are kept under Growth.">
          <ListRow icon="tasks" title="Lists you log from" subtitle="Dhikr, fasts, food and more" chevron onPress={() => router.push('/settings/lists')} />
        </ListGroup>

        <ListGroup title="Sign-in and security">
          <ListRow icon="mail" title="Change email" chevron onPress={() => router.push('/account/email')} />
          <ListRow icon="lock" title="Change password" chevron onPress={() => router.push('/account/password')} />
          <ListRow
            icon="phone"
            title="Signed-in devices"
            value={sessions.data ? String(sessions.data.length) : undefined}
            chevron
            onPress={() => router.push('/account/devices')}
          />
        </ListGroup>

        <ListGroup footer="Signing out never deletes anything. Your logs and reflections stay with your account.">
          <ListRow title={`Sign out of this ${device}`} chevron onPress={() => setConfirmSignOut(true)} />
        </ListGroup>

        <ListGroup footer="Immediately and permanently removes your account and everything you’ve logged.">
          <ListRow title="Delete account" tone="danger" chevron onPress={() => router.push('/account/delete')} />
        </ListGroup>
      </SettingsScreen>

      <Sheet
        visible={confirmSignOut}
        title={`Sign out of this ${device}?`}
        onClose={signingOut ? undefined : () => setConfirmSignOut(false)}
        actions={
          <>
            <Button variant="primary" size="lg" block loading={signingOut} onPress={signOut}>
              {signingOut ? 'Signing out' : 'Sign out'}
            </Button>
            {signingOut ? null : (
              <Button size="lg" block onPress={() => setConfirmSignOut(false)}>
                Cancel
              </Button>
            )}
          </>
        }
      >
        <Text color="inkMuted">
          Everything you’ve logged is saved to your account. You’ll need your email and password to sign back in here. Your other devices stay signed in.
        </Text>
      </Sheet>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  profile: { flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fontFace('sans', 600), fontSize: AVATAR_TYPE },
  identity: { flex: 1 },
}));
