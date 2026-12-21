import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { RhythmCell } from '@/components/ui/RhythmCalendar';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { AREAS, type Filter } from '../areas';
import { dateOf, weekdayShort, type Day } from '../dates';
import { weekRow, type DayMap, type DayState } from '../shades';
import { LIST_ITEM } from '@/components/web/aria';

// RH-Week: 72-wide names, seven 28 squares
const NAME_WIDTH = 72;
const CELL = 28;
// 28 + 8 each side: the 44-point touch target around each square
const REACH = 8;
const HEAD_LINE = 16;

export interface WeekGridProps {
  states: DayState[];
  days: DayMap;
  today: Day;
  /** "6 to 12 December", for the group's name. */
  words: string;
  onDayPress: (day: Day) => void;
}

/** RH-Week: "Each area, each day": the day's overall shade, then each area by day. Memoised like RangeCalendar. */
export const WeekGrid = memo(function WeekGrid({ states, days, today, words, onDayPress }: WeekGridProps) {
  const styles = useStyles();
  const rows: { filter: Filter; name: string }[] = [{ filter: 'all', name: 'All' }, ...AREAS.map((a) => ({ filter: a.area, name: a.label }))];
  return (
    <Card overline="Week" title="Each area, each day">
      <View accessibilityRole="list" accessibilityLabel={`Each area by day, ${words}`} style={styles.grid}>
        <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          <View style={styles.name} />
          {states.map((s) => (
            <View key={s.day} style={styles.col}>
              <Text variant="caption" color="inkMuted" align="center" style={styles.head}>
                {`${weekdayShort(s.day)}\n${dateOf(s.day)}`}
              </Text>
            </View>
          ))}
        </View>
        {rows.map((r, i) => (
          <View key={r.filter} style={[styles.row, i === 1 && styles.divided]} {...LIST_ITEM}>
            <Text variant={r.filter === 'all' ? 'label' : 'caption'} style={styles.name} numberOfLines={1}>
              {r.name}
            </Text>
            {weekRow(states, r.filter, days, today).map((c) => (
              <View key={c.day} style={styles.col}>
                {c.level === null ? (
                  <View accessible accessibilityRole="image" accessibilityLabel={c.label}>
                    <RhythmCell level={null} size={CELL} />
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={c.label} onPress={() => onDayPress(c.day)} hitSlop={REACH}>
                    {({ pressed }) => <RhythmCell level={c.level} size={CELL} style={pressed && styles.pressed} />}
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
    </Card>
  );
});

const useStyles = makeStyles((t) => ({
  grid: { gap: t.space[2] },
  row: { flexDirection: 'row', alignItems: 'center' },
  // The line under "All": the recipe's full-width rule, space-1 either side
  divided: { borderTopWidth: 1, borderTopColor: t.colors.line, paddingTop: t.space[2] + t.space[1], marginTop: t.space[1] },
  name: { width: NAME_WIDTH },
  col: { flex: 1, alignItems: 'center' },
  head: { lineHeight: HEAD_LINE },
  pressed: { opacity: 0.7 },
}));
