import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Avatar } from '@/components/ui/Avatar';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { useSessions } from '@/features/account/sessions';
import { useNoCode } from '@/features/key/KeyNeed';
import { SignOutSheet } from '@/features/key/SignOutSheet';
import { goBackOr, SETTINGS_HREF } from '@/features/navigation';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';

/** Screens 42–43: Account. The Avatar is the same as Settings' (lg, 56). */
export default function Account() {
  const styles = useStyles();
  const user = useAuthStore((s) => s.user);
  const sessions = useSessions();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const device = thisDeviceName();
  const noCode = useNoCode();

  return (
    <>
      <SettingsScreen backLabel="Settings" onBack={() => goBackOr(SETTINGS_HREF)} title="Account">
        <View style={styles.profile}>
          <Avatar name={user?.displayName ?? ''} size="lg" />
          <View style={styles.identity}>
            <Text variant="headline">{user?.displayName ?? ''}</Text>
            <Text variant="caption" color="inkMuted">
              {user?.email ?? ''}
            </Text>
          </View>
        </View>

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

        <ListGroup footer={`Your entries stay with your account. ${noCode ? 'You don’t have a recovery code yet: save one first, or only another device of yours can open them again.' : 'To open them again after signing out, you’ll need your recovery code or another device.'}`}>
          <ListRow title={`Sign out of this ${device}`} chevron onPress={() => setConfirmSignOut(true)} />
        </ListGroup>

        <ListGroup footer="Permanently removes your account and everything you’ve logged.">
          <ListRow title="Delete account" tone="danger" chevron onPress={() => router.push('/account/delete')} />
        </ListGroup>
      </SettingsScreen>

      <SignOutSheet visible={confirmSignOut} onClose={() => setConfirmSignOut(false)} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  profile: { flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  identity: { flex: 1 },
}));
