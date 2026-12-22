import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { shownCount } from '@/features/lists/logic';
import { useList } from '@/features/lists/queries';
import { listHref, YOUR_LISTS_HREF } from '@/features/lists/ui/ListScreen';
import { CONNECTION_HREF, EDIT_PROFILE_HREF, goBackOr } from '@/features/navigation';
import { usePrayerTimesConfig, useTodayTimes } from '@/features/prayer-times/queries';
import { useAuthStore } from '@/store/auth';
import { useSyncStatus } from '@/sync';
import { makeStyles, size as sizes, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { connectionSummary } from './connection';
import { placeLine } from './profile';
import { useProfile } from './queries';
import { prayerTimesLine } from './summaries';

// ST-Settings: the profile row is at least 72 tall
const PROFILE_ROW_MIN = 72;

/**
 * ST-Settings: the hub behind the profile button on every tab. Profile,
 * Account (the existing account screens), Prayer times and Places you pray,
 * Your lists, and Connection. Every row opens its real screen.
 */
export function SettingsHubScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  // Keeps the account (name, place) in step with the server's
  useProfile();
  const user = useAuthStore((s) => s.user);
  const config = usePrayerTimesConfig();
  // The day's times this device already has (no fetch of its own): their source says the mode before the settings load
  const times = useTodayTimes(false);
  const places = useList('prayer-locations');
  const sync = useSyncStatus();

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
        android_ripple={{ color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE) }}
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

      <ListGroup title="You">
        <ListRow icon="family" title="Profile" subtitle="Name, age and where you live" chevron onPress={() => router.push(EDIT_PROFILE_HREF)} />
        <ListRow icon="lock" title="Account" subtitle="Email, password and devices" chevron onPress={() => router.push('/account')} />
      </ListGroup>

      <ListGroup title="Prayer">
        <ListRow icon="clock" title="Prayer times" subtitle={prayerLine} chevron onPress={() => router.push('/prayer-times')} />
        <ListRow
          icon="location"
          title="Places you pray"
          value={places.data ? String(shownCount(places.data)) : undefined}
          chevron
          // Straight from Settings: its back link reads Settings (LS-List-places)
          onPress={() => router.push(`${listHref('prayer-locations')}?from=settings`)}
        />
      </ListGroup>

      <ListGroup title="Your lists" footer="Skills and intentions are kept under Growth.">
        <ListRow icon="tasks" title="Lists you log from" subtitle="Dhikr, fasts, food and more" chevron onPress={() => router.push(YOUR_LISTS_HREF)} />
      </ListGroup>

      <ListGroup title="This app">
        <ListRow icon="globe" title="Connection" subtitle={connectionSummary(sync)} chevron onPress={() => router.push(CONNECTION_HREF)} />
      </ListGroup>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: t.space[5], gap: t.space[6] },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: sizes.targetMin, gap: t.space[4] },
  title: { flexShrink: 1 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: t.space[4], minHeight: PROFILE_ROW_MIN, borderRadius: t.radius.md },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  identity: { flex: 1, minWidth: 0 },
}));
