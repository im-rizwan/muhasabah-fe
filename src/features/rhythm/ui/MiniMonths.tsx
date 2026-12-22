import { memo, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { isHovered, usePressFade } from '@/components/web/hover';
import { LIST_ITEM } from '@/components/web/aria';
import { makeStyles } from '@/theme';
import { monthName, monthStart, monthTitle, weekPlace, yearOf, type Day } from '../dates';
import { daysLogged, daysWord, type DayState } from '../shades';
import { Square } from './Square';

export interface MiniMonthsProps {
  states: readonly DayState[];
  /** How many side by side: three on a phone, four or six on wide windows. */
  across: number;
  /** A month of the range was pressed. */
  onMonthPress: (month: Day) => void;
}

/** A year, or a few months, as small calendars: how the year went at a glance, and each month a press away. */
export const MiniMonths = memo(function MiniMonths({ states, across, onMonthPress }: MiniMonthsProps) {
  const styles = useStyles();
  const months = useMemo(() => {
    const by = new Map<Day, DayState[]>();
    for (const s of states) {
      const m = monthStart(s.day);
      // A year begins with the month they joined, and that month on its day
      if (s.kind === 'before') continue;
      const list = by.get(m);
      if (list) list.push(s);
      else by.set(m, [s]);
    }
    return [...by];
  }, [states]);
  const years = yearOf(states[0]!.day) !== yearOf(states[states.length - 1]!.day);

  return (
    <View style={styles.months} accessibilityRole="list">
      {months.map(([month, days]) => (
        <View key={month} style={[styles.slot, { width: `${100 / across}%` }]} {...LIST_ITEM}>
          <Month month={month} days={days} withYear={years} onPress={onMonthPress} />
        </View>
      ))}
    </View>
  );
});

function Month({ month, days, withYear, onPress }: { month: Day; days: DayState[]; withYear: boolean; onPress: (month: Day) => void }) {
  const styles = useStyles();
  const fade = usePressFade();
  const open = days.some((d) => d.kind === 'past');
  const n = daysLogged(days);
  const blanks = weekPlace(days[0]!.day);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${monthTitle(month)}: ${open ? daysWord(n) : 'ahead'}`}
      accessibilityHint={open ? 'Opens the month' : undefined}
      accessibilityState={{ disabled: !open }}
      disabled={!open}
      onPress={() => onPress(month)}
      style={(s) => [styles.month, fade, open && (s.pressed || isHovered(s)) && styles.pressed]}
    >
      <View style={styles.head}>
        <Text variant="caption" weight={500} color={open ? 'ink' : 'inkMuted'} maxFontSizeMultiplier={1.3} numberOfLines={1}>
          {monthName(month).slice(0, 3)}
          {withYear ? ` ${String(yearOf(month)).slice(2)}` : ''}
        </Text>
        {open && n > 0 ? (
          <Text variant="caption" color="inkMuted" tabular maxFontSizeMultiplier={1.3}>
            {n}
          </Text>
        ) : null}
      </View>
      <View style={styles.days}>
        {Array.from({ length: blanks }, (_, i) => (
          <View key={`b${i}`} style={styles.day} />
        ))}
        {days.map((d) => (
          <View key={d.day} style={styles.day}>
            <Square level={d.level} style={styles.dot} />
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  months: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1], rowGap: t.space[1] },
  slot: { padding: 2 },
  month: { padding: 6, borderRadius: t.radius.sm, gap: t.space[1] },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: t.space[1] },
  days: { flexDirection: 'row', flexWrap: 'wrap' },
  day: { width: `${100 / 7}%`, aspectRatio: 1, padding: 1 },
  dot: { flex: 1, borderRadius: 2 },
}));
