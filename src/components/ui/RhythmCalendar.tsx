import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, useTheme, type ColorName } from '@/theme';
import { Card } from './Card';
import { Text } from './Text';
import { LIST_ITEM } from '@/components/web/aria';

export type PresenceLevel = 0 | 1 | 2 | 3 | 4;

export interface RhythmCalendarProps {
  overline?: string;
  title: string;
  /** A kind sentence about the season, e.g. "You showed up 41 days." */
  summary: string;
  /** One entry per day from a Sunday, week by week; null for days still ahead. */
  levels: (PresenceLevel | null)[];
  /** Accessible name of each day; defaults to "Day N". */
  dayLabel?: (index: number) => string;
  /**
   * Blank slots before the first day, so a range that doesn't start on a
   * Sunday sits under its own weekday (0 to 6). `levels`, `dayLabel` and
   * `onDayPress` still count from the first day.
   */
  startOffset?: number;
  /** The whole accessible name of a day, in place of `dayLabel` and the shade's words. */
  describeDay?: (index: number, level: PresenceLevel | null) => string;
  /** Called with a day's index when a day that has passed (level not null) is pressed. */
  onDayPress?: (index: number) => void;
  /** A label over each week column, e.g. a month's name where it starts; null for none. */
  weekLabels?: (string | null)[];
  /**
   * The largest a square grows to. Wide cards (the web on tablets and
   * desktops) hold the grid to this size and centre it; leave it out to
   * fill the card, as on the phone.
   */
  maxCell?: number;
}

export interface RhythmCellProps {
  /** null: a day still ahead (outlined). */
  level: PresenceLevel | null;
  size: number;
  style?: StyleProp<ViewStyle>;
}

/** One day's square on its own, as legends and small grids draw it (web reference .mh-rhythm__cell). */
export function RhythmCell({ level, size, style }: RhythmCellProps) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: theme.radius.xs },
        level === null ? styles.future : { backgroundColor: theme.colors[PRESENCE[level]!] },
        style,
      ]}
    />
  );
}

// From the web reference (RhythmCalendar, .mh-rhythm).
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LEVEL_TEXT = ['nothing logged', 'a light day', 'a steady day', 'a full day', 'a deeply present day'];
const PRESENCE: ColorName[] = ['presence0', 'presence1', 'presence2', 'presence3', 'presence4'];
const CELL_GAP = 6;
const LEGEND_CELL = 14;
const LEGEND_CELL_RADIUS = 4;
const LEGEND_GAP = 4;
const SUMMARY_TEXT = 15;
const SUMMARY_LINE = 22;
// An estimate of the weekday names' column ("Wed" and its space-2), for holding the squares to
// maxCell; the font can move it a pixel or two, which only nudges the squares' size
const DAY_COLUMN = 34;

/** Presence over a season as soft squares: no streaks, no counts of misses. */
export function RhythmCalendar({
  overline,
  title,
  summary,
  levels,
  dayLabel,
  startOffset = 0,
  describeDay,
  onDayPress,
  weekLabels,
  maxCell,
}: RhythmCalendarProps) {
  const theme = useTheme();
  const styles = useStyles();
  const offset = Math.max(0, Math.min(6, Math.floor(startOffset)));
  const weeks = Math.ceil((levels.length + offset) / 7);
  const held = maxCell ? { width: '100%' as const, maxWidth: DAY_COLUMN + weeks * (maxCell + CELL_GAP), alignSelf: 'center' as const } : null;

  return (
    <Card overline={overline} title={title}>
      {weekLabels ? (
        <View style={[styles.monthRow, held]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          <View style={styles.labels}>
            {/* Holds the weekday column's width, so each label sits over its own week */}
            <Text variant="overline" weight={400} style={[styles.dayLabel, styles.hidden]}>
              Wed
            </Text>
          </View>
          {Array.from({ length: weeks }, (_, w) => (
            <View key={w} style={styles.week}>
              {weekLabels[w] ? (
                <Text variant="caption" color="inkMuted" numberOfLines={1} style={styles.monthLabel}>
                  {weekLabels[w]}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={[styles.grid, held]} accessibilityRole="list" accessibilityLabel={title}>
        <View style={styles.labels} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          {DAYS.map((d) => (
            <View key={d} style={styles.labelSlot}>
              <Text variant="overline" weight={400} color="inkMuted" style={styles.dayLabel}>
                {d}
              </Text>
            </View>
          ))}
        </View>
        {Array.from({ length: weeks }, (_, w) => (
          <View key={w} style={styles.week} {...LIST_ITEM}>
            {Array.from({ length: 7 }, (_, d) => {
              const i = w * 7 + d - offset;
              if (i < 0 || i >= levels.length) return <View key={d} style={styles.cell} importantForAccessibility="no" />;
              const level = levels[i];
              const future = level === null || level === undefined;
              const label = describeDay
                ? describeDay(i, future ? null : level)
                : `${dayLabel ? dayLabel(i) : `Day ${i + 1}`}: ${future ? 'ahead' : LEVEL_TEXT[level]}`;
              const cellStyle = [styles.cell, future ? styles.future : { backgroundColor: theme.colors[PRESENCE[level]!] }];
              if (onDayPress && !future) {
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    onPress={() => onDayPress(i)}
                    style={({ pressed }) => [cellStyle, pressed && styles.pressed]}
                  />
                );
              }
              return <View key={d} accessible accessibilityRole="image" accessibilityLabel={label} style={cellStyle} />;
            })}
          </View>
        ))}
      </View>
      <View style={styles.foot}>
        <Text style={styles.summary}>{summary}</Text>
        <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          <Text variant="caption" color="inkMuted" style={styles.legendStart}>
            Quiet
          </Text>
          {PRESENCE.map((p) => (
            <View key={p} style={[styles.legendCell, { backgroundColor: theme.colors[p] }]} />
          ))}
          <Text variant="caption" color="inkMuted" style={styles.legendEnd}>
            Present
          </Text>
        </View>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: 'row', gap: CELL_GAP },
  labels: { gap: CELL_GAP },
  labelSlot: { flex: 1, justifyContent: 'center' },
  // .mh-rhythm__day: 12/16 ink-muted, regular weight, not uppercase
  dayLabel: { textTransform: 'none', letterSpacing: 0, paddingRight: t.space[2] },
  week: { flex: 1, gap: CELL_GAP },
  cell: { width: '100%', aspectRatio: 1, borderRadius: t.radius.xs },
  future: { backgroundColor: 'transparent', borderWidth: 1, borderColor: t.colors.line },
  pressed: { opacity: 0.7 },
  monthRow: { flexDirection: 'row', gap: CELL_GAP, marginBottom: -t.space[2] },
  // A month's name may run over the next weeks' columns
  monthLabel: { position: 'absolute', left: 0, width: 64 },
  hidden: { opacity: 0 },
  foot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    rowGap: t.space[2],
    columnGap: t.space[4],
    paddingTop: t.space[4],
    borderTopWidth: 1,
    borderTopColor: t.colors.line,
  },
  summary: { fontSize: SUMMARY_TEXT, lineHeight: SUMMARY_LINE },
  legend: { flexDirection: 'row', alignItems: 'center', gap: LEGEND_GAP },
  // The first and last legend squares sit space-1 further from the words
  legendStart: { marginRight: t.space[1] },
  legendEnd: { marginLeft: t.space[1] },
  legendCell: { width: LEGEND_CELL, height: LEGEND_CELL, borderRadius: LEGEND_CELL_RADIUS },
}));
