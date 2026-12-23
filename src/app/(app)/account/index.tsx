import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { useSessions } from '@/features/account/sessions';
import { RECOVERY_HREF } from '@/features/key/home';
import { goBackOr, SETTINGS_HREF } from '@/features/navigation';
import { keep } from '@/ledger/here';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';

/** Screens 42–43: Account. The Avatar is the same as Settings' (lg, 56). */
export default function Account() {
  const styles = useStyles();
  const user = useAuthStore((s) => s.user);
  const sessions = useSessions();
  const { standing, waiting, codeKept } = keep.state();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const device = thisDeviceName();

  const signOut = async () => {
    setSigningOut(true);
    await useAuthStore.getState().signOut();
  };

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
          {standing === 'closed'
            ? 'Everything you’ve logged is saved to your account. You’ll need your email and password to sign back in here. Your other devices stay signed in.'
            : 'This device forgets your key and your entries. To open them here again you’ll need your email, your password, and your recovery code or a code from another device.'}
        </Text>
        {standing !== 'closed' && (waiting > 0 || !codeKept) ? (
          <Notice
            icon="alert"
            title={waiting > 0 ? 'Some entries are only on this device' : 'Do you still have your recovery code?'}
            {...(waiting > 0
              ? null
              : {
                  actionLabel: 'Check it first',
                  onAction: () => {
                    setConfirmSignOut(false);
                    router.push(RECOVERY_HREF);
                  },
                })}
          >
            {waiting > 0 ? 'They couldn’t be sent yet, and signing out would lose them. Try again once you’re connected.' : 'Without it, or another device that’s signed in, nobody can open what you’ve logged.'}
          </Notice>
        ) : null}
      </Sheet>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  profile: { flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  identity: { flex: 1 },
}));
