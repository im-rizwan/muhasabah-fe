import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { authApi } from '@/api/auth';
import { hasCode } from '@/api/errors';
import { queryClient } from '@/api/query-client';
import type { Session } from '@/api/types';
import { queryKeys } from '@/api/users';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { deviceIcon, lastActive, sortSessions } from '@/features/account/devices';
import { useSessionsNow } from '@/features/account/sessions';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { ADD_DEVICE_HREF } from '@/features/key/home';
import { useNoCode } from '@/features/key/KeyNeed';
import { SignOutSheet } from '@/features/key/SignOutSheet';
import { goBackOr } from '@/features/navigation';
import { keep } from '@/ledger/here';
import { thisDeviceName } from '@/services/user-agent';
import { makeStyles, size as sizes } from '@/theme';

// Screen 50: the icon disc is 40 across, holding a 20pt icon
const DISC = 40;

/** Screens 50–53: Signed-in devices. Device and last-active time only, never a location. */
export default function Devices() {
  const styles = useStyles();
  const sessions = useSessionsNow();
  const [removing, setRemoving] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const device = thisDeviceName();
  const noCode = useNoCode();
  const canAdd = keep.state((s) => s.hasKey && (!s.apart || !!s.apart.own));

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

        {canAdd ? (
          <Button variant="secondary" size="lg" block icon="plus" onPress={() => router.push(ADD_DEVICE_HREF)}>
            Add a device
          </Button>
        ) : null}

        <View style={styles.all}>
          <Button variant="secondary" size="lg" block onPress={() => setConfirmAll(true)}>
            Sign out everywhere
          </Button>
          <Text variant="caption" color="inkMuted" align="center">
            Includes this {device}. {noCode ? 'You don’t have a recovery code yet: save one first, or only another device of yours can open your entries again.' : 'To open your entries again you’ll need your recovery code.'}
          </Text>
        </View>
      </SettingsScreen>

      <SignOutSheet everywhere visible={confirmAll} onClose={() => setConfirmAll(false)} />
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
