import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { LIST_ITEM } from '@/components/web/aria';
import { WEEK } from '@/features/routine/logic';
import { makeStyles } from '@/theme';
import { dateOf, longDay, weekPlace, type Day } from '../dates';
import type { DayState } from '../shades';
import type { Thing } from '../show';
import { Square } from './Square';

export interface WeekGridProps {
  states: readonly DayState[];
  /** The whole choice first when it has parts, then each part: one row each. */
  rows: readonly Thing[];
  today: Day;
  /** "7 to 13 December", for the list's name. */
  words: string;
  onDayPress: (day: Day) => void;
}

/** A week, one row for each thing and one square for each day. A day's name or any of its squares opens it. */
export const WeekGrid = memo(function WeekGrid({ states, rows, today, words, onDayPress }: WeekGridProps) {
  const styles = useStyles();
  return (
    <View accessibilityRole="list" accessibilityLabel={`Day by day, ${words}`} style={styles.grid}>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <View style={styles.name} />
        {states.map((s) => (
          <View key={s.day} style={styles.col}>
            <Text variant="caption" color={s.day === today ? 'accentInk' : 'inkMuted'} weight={s.day === today ? 600 : 400} align="center" maxFontSizeMultiplier={1.3} style={styles.head}>
              {`${WEEK[weekPlace(s.day)]!.letter}\n${dateOf(s.day)}`}
            </Text>
          </View>
        ))}
      </View>
      {rows.map((thing, i) => (
        <View key={thing.key} style={[styles.row, i === 1 && rows[0]!.key === 'all' && styles.divided]} {...LIST_ITEM}>
          <Text variant="caption" weight={i === 0 ? 600 : 400} style={styles.name}>
            {thing.label}
          </Text>
          {states.map((s) => {
            const level = s.kind === 'past' ? thing.level(s.day) : null;
            const name = `${longDay(s.day, today)}, ${thing.label}: ${s.kind === 'past' ? thing.words(s.day) : s.kind === 'ahead' ? 'ahead' : 'before you began'}`;
            return (
              <View key={s.day} style={styles.col}>
                {level === null ? (
                  <View accessible accessibilityRole="image" accessibilityLabel={name} style={styles.cell}>
                    <Square level={null} style={styles.square} />
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={() => onDayPress(s.day)} style={styles.cell}>
                    {({ pressed }) => <Square level={level} style={[styles.square, pressed && styles.pressed]} />}
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
});

// A name wraps under itself rather than being cut
const NAME = 84;
const CELL_MAX = 34;
const HEAD_LINE = 16;

const useStyles = makeStyles((t) => ({
  grid: { gap: t.space[1] },
  row: { flexDirection: 'row', alignItems: 'center' },
  divided: { borderTopWidth: 1, borderTopColor: t.colors.line, paddingTop: t.space[2], marginTop: t.space[1] },
  name: { width: NAME, paddingRight: t.space[2] },
  col: { flex: 1, alignItems: 'center' },
  head: { lineHeight: HEAD_LINE },
  // The space round a square belongs to it, so a finger finds it
  cell: { width: '100%', maxWidth: CELL_MAX, padding: 2 },
  square: { width: '100%', aspectRatio: 1 },
  pressed: { opacity: 0.6 },
}));
