import { router, type Href } from 'expo-router';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { Text } from '@/components/ui/Text';
import { YOUR_LISTS_HREF } from '@/features/lists/ui/ListScreen';
import { ADDING, useAdding } from '@/features/key/adding';
import { ADD_DEVICE_HREF, RECOVERY_HREF } from '@/features/key/home';
import { earlier } from '@/features/key/words';
import { CONNECTION_HREF, EDIT_PROFILE_HREF, goBackOr, PAUSE_HREF, PRIVACY_HREF, REMINDERS_HREF } from '@/features/navigation';
import { usePauseLine } from '@/features/pause/line';
import { useCanPause } from '@/features/pause/phone';
import { FEATURE } from '@/features/pause/words';
import { usePrayerTimesConfig, useTodayTimes } from '@/features/prayer-times/queries';
import { PRIVACY } from '@/features/privacy/words';
import { useRemindersLine } from '@/features/reminders/line';
import { useCalendar } from '@/features/routine/queries';
import { EXCUSED_HREF } from '@/features/routine/routes';
import { excusedWords } from '@/features/routine/versions';
import { today } from '@/features/shared/dates';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { useSyncStatus } from '@/sync';
import { makeStyles, size as sizes } from '@/theme';
import { connectionSummary } from './connection';
import { placeLine } from './profile';
import { useProfile } from './queries';
import { prayerTimesLine } from './summaries';

// ST-Settings: the profile row is at least 72 tall
const PROFILE_ROW_MIN = 72;

/**
 * ST-Settings: the hub behind the profile button on every tab. Who they are
 * (their profile), then Prayer times, Reminders, Your lists, Account, Your
 * privacy and Connection.
 * Every row opens its real screen, and nothing is here twice.
 */
export function SettingsHubScreen() {
  const styles = useStyles();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  // Keeps the account (name, place) in step with the server's
  useProfile();
  const user = useAuthStore((s) => s.user);
  const config = usePrayerTimesConfig();
  // The day's times this device already has (no fetch of its own): their source says the mode before the settings load
  const times = useTodayTimes(false);
  const sync = useSyncStatus();
  const { standing, codeKept, codeMark, apart } = keep.state();
  const add = useAdding();
  const reminders = useRemindersLine();
  const pause = usePauseLine();
  const canPause = useCanPause();
  const calendar = useCalendar();
  const excused = calendar.data?.excused;

  // The email stands in only when there is no name yet; initials are only ever the name's
  const displayName = user?.displayName?.trim() ?? '';
  const name = displayName || user?.email || '';
  const place = placeLine(user);
  const profileLine = place ? `${place} · Edit your profile` : 'Edit your profile';
  const prayerLine = prayerTimesLine({
    mode: config.data?.calculationMode ?? (times.data ? (times.data.source === 'MANUAL' ? 'MANUAL' : 'AUTOMATIC') : undefined),
    city: user?.city ?? null,
    hasLocation: user?.latitude != null && user?.longitude != null,
    configError: config.error,
  });

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingTop: column.top ?? insets.top, paddingBottom: insets.bottom }, column.container]}>
      <View style={styles.titleRow}>
        <Text variant="title1" accessibilityRole="header" style={styles.title}>
          Settings
        </Text>
        {/* With the web's side menu, Settings is a place of its own, with nothing to close back to */}
        {column.wide ? null : <IconButton icon="close" label="Close settings" onPress={() => goBackOr('/today')} />}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${profileLine}`}
        onPress={() => router.push(EDIT_PROFILE_HREF)}
        style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
      >
        <Avatar name={displayName} size="lg" />
        <View style={styles.identity}>
          <Text variant="headline">{name}</Text>
          <Text variant="caption" color="inkMuted">
            {profileLine}
          </Text>
        </View>
        <Icon name="chevron-right" />
      </Pressable>

      {/* One short list: everything here is a tap away, so it needs no headings */}
      <ListGroup>
        <ListRow icon="clock" title="Prayer times" subtitle={prayerLine} chevron onPress={() => router.push('/prayer-times')} />
        <ListRow icon="bell" title="Reminders" subtitle={reminders} chevron onPress={() => router.push(REMINDERS_HREF)} />
        {canPause ? <ListRow icon="phone" title={FEATURE} subtitle={pause} chevron onPress={() => router.push(PAUSE_HREF)} /> : null}
        {excused && (user?.sex === 'FEMALE' || excused.length) ? <ListRow icon="sleep" title="Excused days" subtitle={excusedWords(calendar.data!, today())} chevron onPress={() => router.push(`${EXCUSED_HREF}?from=settings` as Href)} /> : null}
        <ListRow icon="tasks" title="Choices when you log" subtitle="Places you pray, dhikr, fasts, food and more" chevron onPress={() => router.push(YOUR_LISTS_HREF)} />
        <ListRow icon="mail" title="Account" subtitle="Email, password and devices" chevron onPress={() => router.push('/account')} />
        {add ? <ListRow icon="laptop" title="Add a device" subtitle={ADDING[add]} chevron onPress={() => router.push(ADD_DEVICE_HREF)} /> : null}
        <ListRow icon="eye-off" title="Your privacy" subtitle={PRIVACY.row} chevron onPress={() => router.push(PRIVACY_HREF)} />
        {standing === 'closed' ? null : <ListRow icon="lock" title="Recovery code" subtitle={apart && !apart.own ? earlier(apart.due) : codeMark === 'unseen' ? 'Save one, so a new device can open your entries' : codeKept ? 'Opens your entries on a new device' : 'Check that you still have it'} chevron onPress={() => router.push(RECOVERY_HREF)} />}
        <ListRow icon="globe" title="Connection" subtitle={connectionSummary(sync)} chevron onPress={() => router.push(CONNECTION_HREF)} />
      </ListGroup>
      {Platform.OS === 'web' ? <PhoneOnly>The phone app also reminds you, turns with you to the Qibla, and opens without internet. It lets you feel each page and choice as you slide over it. It can ask you before you open an app, and on Android it also shows how long you use your phone.</PhoneOnly> : null}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: t.space[5], gap: t.space[6] },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: sizes.targetMin, gap: t.space[4] },
  title: { flexShrink: 1 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: t.space[4], minHeight: PROFILE_ROW_MIN, borderRadius: t.radius.md, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, padding: t.space[4] },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  identity: { flex: 1, minWidth: 0 },
}));
