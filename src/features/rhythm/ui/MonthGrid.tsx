import { memo, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { LIST_ITEM } from '@/components/web/aria';
import { makeStyles } from '@/theme';
import { WEEK } from '@/features/routine/logic';
import { dateOf, monthName, weekPlace, type Day } from '../dates';
import type { DayState } from '../shades';
import { nameDay, type Thing } from '../show';
import { Square } from './Square';

export interface MonthGridProps {
  states: readonly DayState[];
  thing: Thing;
  today: Day;
  onDayPress: (day: Day) => void;
}

/**
 * A month, or a few weeks, as a calendar: Monday to Sunday across, each day's
 * number over its square. A day that has come opens; the days ahead are
 * outlined.
 */
export const MonthGrid = memo(function MonthGrid({ states, thing, today, onDayPress }: MonthGridProps) {
  const styles = useStyles();
  const weeks = useMemo(() => {
    const blanks: null[] = Array.from({ length: weekPlace(states[0]!.day) }, () => null);
    const cells = [...blanks, ...states];
    while (cells.length % 7) cells.push(null);
    return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  }, [states]);
  // Dates that run over two months say where the second begins
  const across = states[0]!.day.slice(0, 7) !== states[states.length - 1]!.day.slice(0, 7);

  return (
    <View style={styles.grid}>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        {WEEK.map((d) => (
          <Text key={d.day} variant="caption" color="inkMuted" align="center" maxFontSizeMultiplier={1.4} style={styles.cell}>
            {d.letter}
          </Text>
        ))}
      </View>
      <View accessibilityRole="list" style={styles.weeks}>
        {weeks.map((week, w) => (
          <View key={w} style={styles.week} {...LIST_ITEM}>
            {week.map((state, i) => {
              // Nothing is drawn before day one
              if (!state || state.kind === 'before') return <View key={i} style={styles.cell} />;
              const isToday = state.day === today;
              const date = dateOf(state.day);
              const inside = (pressed: boolean) => (
                <>
                  <Text
                    variant="caption"
                    tabular
                    align="center"
                    maxFontSizeMultiplier={1.4}
                    weight={isToday ? 600 : 400}
                    color={isToday ? 'accentInk' : 'inkMuted'}
                    numberOfLines={1}
                  >
                    {across && date === 1 ? monthName(state.day).slice(0, 3) : date}
                  </Text>
                  <Square level={state.level} style={[styles.square, isToday && styles.today, pressed && styles.pressed]} />
                </>
              );
              const name = nameDay(state, thing, today);
              return state.kind === 'past' ? (
                <Pressable key={state.day} accessibilityRole="button" accessibilityLabel={name} onPress={() => onDayPress(state.day)} style={styles.cell}>
                  {({ pressed }) => inside(pressed)}
                </Pressable>
              ) : (
                <View key={state.day} accessible accessibilityRole="image" accessibilityLabel={name} style={styles.cell}>
                  {inside(false)}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
});

const SQUARE_HEIGHT = 28;

const useStyles = makeStyles((t) => ({
  grid: { gap: t.space[1] },
  weeks: { gap: t.space[1] },
  week: { flexDirection: 'row', gap: t.space[1] },
  // The number, its square and the space around them make a 48-point target
  cell: { flex: 1, minWidth: 0, gap: 2, paddingVertical: 1 },
  square: { height: SQUARE_HEIGHT },
  today: { borderWidth: 2, borderColor: t.colors.accent },
  pressed: { opacity: 0.6 },
}));
