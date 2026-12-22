import { Platform, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { fontFace, makeStyles, size as sizes, typeStyles, useTheme, type Theme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { isHovered, usePressFade } from '@/components/web/hover';
import { LIST_ITEM } from '@/components/web/aria';

/**
 * prayed: on time. later: prayed after its time. madeUp: a missed prayer made
 * up later (qada); it looks like `later` (flows/04: a fourth look would be a
 * design-system change). missed: not prayed. open: its time has come.
 * upcoming: not yet, and not interactive.
 */
export type PrayerStatus = 'prayed' | 'later' | 'madeUp' | 'missed' | 'open' | 'upcoming';

export interface PrayerLogItem {
  name: string;
  /** The prayer's name in Arabic, shown beside it (from the API, never typed). */
  arabic?: string;
  /** Local time, already formatted, e.g. "05:12". */
  time: string;
  status: PrayerStatus;
}

export interface PrayerLogProps {
  prayers: PrayerLogItem[];
  /** A tap on a circle: the next status in the cycle, for the row at `index`. */
  onChange?: (index: number, status: PrayerStatus) => void;
  /** A tap on the rest of the row (name, status, time): open the details sheet. */
  onRowPress?: (index: number) => void;
  /** Accessible name of the list. Default "Salah today". */
  label?: string;
}

/** Each state has a word as well as a mark, so nothing relies on colour. */
export const PRAYER_STATUS_TEXT: Record<PrayerStatus, string> = {
  prayed: 'Prayed',
  later: 'Prayed later',
  madeUp: 'Made up',
  missed: 'Not prayed · make up when you can',
  open: 'Log when ready',
  upcoming: 'Upcoming',
};

/** The same words as screen readers say them (3-accessibility.md: "Asr: Not prayed, make up when you can. Change"). */
export const PRAYER_STATUS_SPOKEN: Record<PrayerStatus, string> = {
  ...PRAYER_STATUS_TEXT,
  missed: 'Not prayed, make up when you can',
};

const MARK_ICON: Partial<Record<PrayerStatus, IconName>> = { prayed: 'check', later: 'clock', madeUp: 'clock' };

/**
 * The circle cycles Log when ready → Prayed → Prayed later → Not prayed, then
 * through the three logged states again (flows/04: "the circle still cycles
 * three"); clearing a log back to Log when ready happens in the details sheet.
 */
export function nextPrayerStatus(status: PrayerStatus): PrayerStatus {
  switch (status) {
    case 'open':
      return 'prayed';
    case 'prayed':
      return 'later';
    case 'later':
    case 'madeUp':
      return 'missed';
    case 'missed':
      return 'prayed';
    case 'upcoming':
    default:
      return status;
  }
}

// .mh-prayer: rows at least 64px. .mh-prayer__mark: a 36px circle inside a 48px
// target (a 6px transparent border pulled back with -6px margins), 1.5px ring.
const ROW_MIN_HEIGHT = 64;
const MARK = 36;
const MARK_RING = 1.5;
const MARK_PULL = (sizes.targetMin - MARK) / 2;
// .mh-prayer__ar: Amiri 18/24. .mh-prayer__time: 15/20.
const AR_TEXT = 18;
const AR_LINE = 24;
const TIME_TEXT = 15;
const TIME_LINE = 20;
// mh-pop: scale 0.85 -> 1.06 at 60% -> 1 (the 6% settle of a logged mark).
const POP_FROM = 0.85;
const POP_PEAK = 1.06;
const POP_PEAK_AT = 0.6;
// An upcoming circle is a faint outline, quieter than an open one but still
// there: the hairline `line` all but vanished on the dark surface (1.3:1), so
// it takes the strong line at a little over half strength (about 2:1).
const UPCOMING_RING_ALPHA = 0.55;

/** The outline of a prayer that hasn't come yet, here and on the day arc. */
export function upcomingRing(theme: Theme): string {
  return withAlpha(theme.colors.lineStrong, UPCOMING_RING_ALPHA);
}

function markStyle(theme: Theme, status: PrayerStatus) {
  const c = theme.colors;
  switch (status) {
    case 'prayed':
      return { backgroundColor: c.accent, borderColor: c.accent, icon: c.onAccent };
    case 'later':
    case 'madeUp':
      return { backgroundColor: c.accentSoft, borderColor: c.accent, icon: c.accentInk };
    case 'missed':
      return { backgroundColor: c.surfaceSunken, borderColor: c.lineStrong, icon: c.onAccent };
    case 'upcoming':
      return { backgroundColor: 'transparent', borderColor: upcomingRing(theme), icon: c.onAccent };
    case 'open':
    default:
      return { backgroundColor: 'transparent', borderColor: c.lineStrong, icon: c.onAccent };
  }
}

/**
 * The five daily prayers as a calm, private checklist. Tap the circle to log
 * and to cycle through honest states; tap the row for details. Never red,
 * never crosses: a missed prayer points to a way back.
 *
 * Controlled: each row shows `prayers[i].status` and nothing else. A tap on a
 * circle calls onChange with the next status; the screen updates its data at
 * once (optimistic) and puts the old status back if saving fails. Without
 * onChange the circles show the status but can't be pressed.
 */
export function PrayerLog({ prayers, onChange, onRowPress, label }: PrayerLogProps) {
  const styles = useStyles();

  const cycle = (i: number) => {
    const cur = prayers[i]?.status;
    if (!cur || cur === 'upcoming' || !onChange) return;
    if (Platform.OS === 'ios') haptics.light();
    onChange(i, nextPrayerStatus(cur));
  };

  return (
    <View style={styles.list} accessibilityRole="list" accessibilityLabel={label ?? 'Salah today'}>
      {prayers.map((p, i) => (
        <PrayerRow
          key={`${p.name}-${i}`}
          prayer={p}
          divider={i > 0}
          onMark={onChange ? () => cycle(i) : undefined}
          onRowPress={onRowPress ? () => onRowPress(i) : undefined}
        />
      ))}
    </View>
  );
}

interface PrayerRowProps {
  prayer: PrayerLogItem;
  divider: boolean;
  /** Missing when the log is read-only (no onChange). */
  onMark?: () => void;
  onRowPress?: () => void;
}

function PrayerRow({ prayer, divider, onMark, onRowPress }: PrayerRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const fade = usePressFade();
  const status = prayer.status;
  const upcoming = status === 'upcoming';
  const logged = status === 'prayed' || status === 'later' || status === 'madeUp';
  const mark = markStyle(theme, status);
  const icon = MARK_ICON[status];
  const scale = useSharedValue(1);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const pressMark = () => {
    const next = nextPrayerStatus(status);
    const willShowIcon = next === 'prayed' || next === 'later' || next === 'madeUp';
    if (willShowIcon && !theme.reduceMotion) {
      const d = theme.duration.base;
      scale.value = withSequence(
        withTiming(POP_FROM, { duration: 0 }),
        withTiming(POP_PEAK, { duration: d * POP_PEAK_AT, easing: theme.easing.standard }),
        withTiming(1, { duration: d * (1 - POP_PEAK_AT), easing: theme.easing.standard })
      );
    }
    onMark?.();
  };

  const spoken = PRAYER_STATUS_SPOKEN[status];
  const circle = (
    <View style={[styles.mark, { backgroundColor: mark.backgroundColor, borderColor: mark.borderColor }, status === 'prayed' && styles.markFilled]}>
      {icon ? (
        <Animated.View style={pop}>
          <Icon name={icon} size={sizes.iconSm} rawColor={mark.icon} />
        </Animated.View>
      ) : null}
    </View>
  );
  const text = (
    <>
      <View style={styles.text}>
        <View style={styles.nameLine}>
          <Text style={[styles.name, upcoming && styles.nameUpcoming]}>{prayer.name}</Text>
          {prayer.arabic ? (
            <Text variant="arabicInline" color="inkMuted" style={styles.arabic}>
              {prayer.arabic}
            </Text>
          ) : null}
        </View>
        <Text variant="caption" color={logged ? 'accentInk' : 'inkMuted'}>
          {PRAYER_STATUS_TEXT[status]}
        </Text>
      </View>
      <Text tabular style={styles.time}>
        {prayer.time}
      </Text>
    </>
  );

  return (
    <View style={[styles.row, divider && styles.divider]} {...LIST_ITEM}>
      {onMark ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${prayer.name}: ${spoken}${upcoming ? '' : '. Change'}`}
          accessibilityState={{ disabled: upcoming }}
          disabled={upcoming}
          onPress={pressMark}
          android_ripple={
            upcoming ? undefined : { color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE), borderless: true, radius: sizes.targetMin / 2 }
          }
          style={styles.markTarget}
        >
          {circle}
        </Pressable>
      ) : (
        // Read-only: the state is still spoken, with no action to offer.
        <View accessible accessibilityLabel={`${prayer.name}: ${spoken}`} style={styles.markTarget}>
          {circle}
        </View>
      )}
      {onRowPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${prayer.name}, ${prayer.time}, ${spoken}`}
          accessibilityHint="Opens the details"
          accessibilityState={{ disabled: upcoming }}
          disabled={upcoming}
          onPress={onRowPress}
          android_ripple={upcoming ? undefined : { color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE) }}
          style={(state) => [styles.rowTarget, fade, (state.pressed || isHovered(state)) && styles.rowPressed]}
        >
          {text}
        </Pressable>
      ) : (
        <View style={styles.rowTarget}>{text}</View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  list: {
    alignSelf: 'stretch',
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.line,
    borderRadius: t.radius.md,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[4],
    minHeight: ROW_MIN_HEIGHT,
    paddingLeft: t.space[4],
  },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  markTarget: {
    width: sizes.targetMin,
    height: sizes.targetMin,
    margin: -MARK_PULL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    width: MARK,
    height: MARK,
    borderRadius: t.radius.full,
    borderWidth: MARK_RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markFilled: { borderWidth: 0 },
  // The rest of the row is its own target, so it reaches the row's edges.
  rowTarget: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[4],
    paddingVertical: t.space[3],
    paddingRight: t.space[4],
  },
  rowPressed: { backgroundColor: t.colors.surfaceSunken },
  text: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.space[2] },
  // .mh-prayer__name: 16/24 in 600; upcoming names drop to ink-muted 500.
  name: { fontFamily: fontFace('sans', 600) },
  nameUpcoming: { fontFamily: fontFace('sans', 500), color: t.colors.inkMuted },
  arabic: { fontSize: AR_TEXT, lineHeight: AR_LINE },
  time: {
    fontSize: TIME_TEXT,
    lineHeight: TIME_LINE,
    fontFamily: fontFace('sans', typeStyles.body.fontWeight),
    color: t.colors.inkMuted,
  },
}));
