import { View } from 'react-native';
import { makeStyles, useTheme, type ColorName } from '@/theme';
import { Card } from './Card';
import { Text } from './Text';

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

/** Presence over a season as soft squares: no streaks, no counts of misses. */
export function RhythmCalendar({ overline, title, summary, levels, dayLabel }: RhythmCalendarProps) {
  const theme = useTheme();
  const styles = useStyles();
  const weeks = Math.ceil(levels.length / 7);

  return (
    <Card overline={overline} title={title}>
      <View style={styles.grid} accessibilityRole="list" accessibilityLabel={title}>
        <View style={styles.labels} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {DAYS.map((d) => (
            <View key={d} style={styles.labelSlot}>
              <Text variant="overline" weight={400} color="inkMuted" style={styles.dayLabel}>
                {d}
              </Text>
            </View>
          ))}
        </View>
        {Array.from({ length: weeks }, (_, w) => (
          <View key={w} style={styles.week}>
            {Array.from({ length: 7 }, (_, d) => {
              const i = w * 7 + d;
              const level = levels[i];
              const future = level === null || level === undefined;
              return (
                <View
                  key={d}
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={`${dayLabel ? dayLabel(i) : `Day ${i + 1}`}: ${future ? 'ahead' : LEVEL_TEXT[level]}`}
                  style={[
                    styles.cell,
                    future ? styles.future : { backgroundColor: theme.colors[PRESENCE[level]!] },
                  ]}
                />
              );
            })}
          </View>
        ))}
      </View>
      <View style={styles.foot}>
        <Text style={styles.summary}>{summary}</Text>
        <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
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
