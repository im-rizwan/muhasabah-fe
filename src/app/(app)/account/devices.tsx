import { useState } from 'react';
import { View } from 'react-native';
import { authApi } from '@/api/auth';
import { changes } from '@/features/key/words';
import { keep } from '@/ledger/here';
import { hasCode } from '@/api/errors';
import { queryClient } from '@/api/query-client';
import type { Session } from '@/api/types';
import { queryKeys } from '@/api/users';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { deviceIcon, lastActive, sortSessions } from '@/features/account/devices';
import { useSessions } from '@/features/account/sessions';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { goBackOr } from '@/features/navigation';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';
import { makeStyles, size as sizes } from '@/theme';

// Screen 50: the icon disc is 40 across, holding a 20pt icon
const DISC = 40;

/** Screens 50–53: Signed-in devices. Device and last-active time only, never a location. */
export default function Devices() {
  const styles = useStyles();
  const sessions = useSessions();
  const [removing, setRemoving] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const device = thisDeviceName();
  const unsent = keep.state((k) => k.waiting);

  const remove = async (s: Session) => {
    setRemoving(s.id);
    setActionError(null);
    try {
      await authApi.revokeSession(s.id);
      toast.show({ message: `${s.deviceName} has been signed out.` });
    } catch (e) {
      // Already gone (signed out elsewhere, or expired): the list just catches up
      if (!hasCode(e, 'SESSION_NOT_FOUND')) setActionError(e);
    } finally {
      queryClient.setQueryData<Session[]>(queryKeys.sessions, (list) => list?.filter((x) => x.id !== s.id));
      void queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
      setRemoving(null);
    }
  };

  const signOutEverywhere = async () => {
    setSigningOutAll(true);
    try {
      // While this session still counts: what waits on this device goes with it otherwise
      await keep.send();
      await authApi.logoutAll();
      await useAuthStore.getState().signOut({ reason: 'everywhere', local: true });
    } catch (e) {
      setSigningOutAll(false);
      setConfirmAll(false);
      setActionError(e);
    }
  };

  const list = sessions.data ? sortSessions(sessions.data) : null;

  return (
    <>
      <SettingsScreen
        backLabel="Account"
        onBack={() => goBackOr('/account')}
        title="Signed-in devices"
        body="Don’t recognise one? Sign it out, then change your password."
      >
        {list ? (
          <View style={styles.list}>
            {list.map((s, i) => (
              <View key={s.id} style={[styles.row, i > 0 && styles.divider]}>
                <View style={styles.disc}>
                  <Icon name={deviceIcon(s)} size={sizes.iconSm} color="inkMuted" />
                </View>
                <View style={styles.text}>
                  <Text weight={600}>{s.deviceName}</Text>
                  <Text variant="caption" color="inkMuted">
                    {s.current ? 'Active now' : lastActive(s.lastUsedAt)}
                  </Text>
                </View>
                {s.current ? (
                  <View style={styles.badge}>
                    <Text variant="caption" weight={600} color="accentInk">
                      This device
                    </Text>
                  </View>
                ) : (
                  <Button size="sm" loading={removing === s.id} onPress={() => remove(s)} accessibilityLabel={`Sign out ${s.deviceName}`}>
                    Sign out
                  </Button>
                )}
              </View>
            ))}
          </View>
        ) : sessions.error ? (
          <Notice {...fallbackNotice(sessions.error)} actionLabel="Try again" onAction={() => sessions.refetch()} />
        ) : (
          <View style={styles.loading}>
            <Loader />
          </View>
        )}

        {actionError ? <Notice {...fallbackNotice(actionError)} /> : null}

        <View style={styles.all}>
          <Button variant="secondary" size="lg" block onPress={() => setConfirmAll(true)}>
            Sign out everywhere
          </Button>
          <Text variant="caption" color="inkMuted" align="center">
            Includes this {device}. Nothing you’ve logged is deleted.
          </Text>
        </View>
      </SettingsScreen>

      <Sheet
        visible={confirmAll}
        title="Sign out everywhere?"
        onClose={signingOutAll ? undefined : () => setConfirmAll(false)}
        actions={
          <>
            <Button variant="primary" size="lg" block loading={signingOutAll} onPress={signOutEverywhere}>
              {signingOutAll ? 'Signing out' : 'Sign out everywhere'}
            </Button>
            {signingOutAll ? null : (
              <Button size="lg" block onPress={() => setConfirmAll(false)}>
                Cancel
              </Button>
            )}
          </>
        }
      >
        <Text color="inkMuted">
          This signs you out right away on every device, including this {device} and any you’ve lost or shared. Nothing you’ve logged is deleted.
        </Text>
        {unsent ? (
          <Notice icon="clock" title={`${changes(unsent)} couldn’t be sent yet`}>
            {`On this ${device} they stay locked until you sign in here again.`}
          </Notice>
        ) : null}
      </Sheet>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  list: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[3], paddingHorizontal: t.space[4] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.surfaceSunken,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0 },
  // Screen 50: 2px above and below, space-2 either side
  badge: { paddingVertical: 2, paddingHorizontal: t.space[2], borderRadius: t.radius.full, backgroundColor: t.colors.accentSoft },
  loading: { alignItems: 'center', paddingVertical: t.space[6] },
  all: { gap: t.space[2] },
}));
