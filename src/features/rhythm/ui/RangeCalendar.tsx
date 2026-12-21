import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { RhythmCalendar } from '@/components/ui/RhythmCalendar';
import { makeStyles, useTheme } from '@/theme';
import type { Filter } from '../areas';
import { addDays, dateOf, monthName, weekStart, weekday, type Day } from '../dates';
import { weeksIn } from '../ranges';
import { describeDay, type DayMap, type DayState } from '../shades';

export interface RangeCalendarProps {
  overline: string;
  title: string;
  summary: string;
  states: DayState[];
  filter: Filter;
  days: DayMap;
  today: Day;
  /** Longer than 14 weeks: drawn wider than the screen, scrolling sideways, opening on the latest weeks (RH-Year). */
  scrolls: boolean;
  onDayPress: (day: Day) => void;
  /** The largest a square grows to (the web on wide windows); see RhythmCalendar. */
  maxCell?: number | null;
}

// The web measures the space it has: the page is narrower than the window beside the side menu
const MEASURES = Platform.OS === 'web';

// RH-Year: a year is about 1180 wide, so each week's column gets ~22 points, squares as in the web reference
const WEEK_PITCH = 22;
// About the width of the weekday names ("Wed") beside the squares
const WEEKDAY_COLUMN = 40;

/**
 * A range's days as the design system's calendar, each square named and, once
 * passed, opening its day. Memoised with steady callbacks: a year is 371
 * squares, so opening a sheet or a change in the queue that leaves the days as
 * they were doesn't draw and name them all again (review-m6 note 3).
 */
export const RangeCalendar = memo(function RangeCalendar({ overline, title, summary, states, filter, days, today, scrolls, onDayPress, maxCell }: RangeCalendarProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const scroller = useRef<ScrollView>(null);
  const [box, setBox] = useState(0);
  const start = states[0]?.day ?? today;
  const end = states[states.length - 1]?.day ?? today;
  const weeks = weeksIn({ start, end });

  const levels = useMemo(() => states.map((s) => s.level), [states]);
  // Month names over the week a month begins in, for ranges that scroll (RH-Year)
  const weekLabels = useMemo(() => {
    if (!scrolls) return undefined;
    const first = weekStart(start);
    return Array.from({ length: weeks }, (_, w) => {
      const days7 = Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)).filter((d) => d >= start && d <= end);
      const opening = days7.find((d) => dateOf(d) === 1) ?? (w === 0 ? days7[0] : undefined);
      return opening ? monthName(opening).slice(0, 3) : null;
    });
  }, [scrolls, start, end, weeks]);

  // Every square's name, worked out once for these days
  const labels = useMemo(() => states.map((s) => describeDay(s, filter, days, today)), [states, filter, days, today]);
  const nameOf = useCallback((i: number) => labels[i] ?? '', [labels]);
  const press = useCallback((i: number) => onDayPress(states[i]!.day), [onDayPress, states]);

  const calendar = (
    <RhythmCalendar
      overline={overline}
      title={title}
      summary={summary}
      levels={levels}
      startOffset={weekday(start)}
      weekLabels={weekLabels}
      describeDay={nameOf}
      onDayPress={press}
      maxCell={scrolls ? undefined : (maxCell ?? undefined)}
    />
  );

  if (!scrolls) return calendar;
  const room = MEASURES && box ? box : width;
  const inner = Math.max(room - theme.space[5] * 2, weeks * WEEK_PITCH + theme.space[6] * 2 + WEEKDAY_COLUMN);
  return (
    <ScrollView
      ref={scroller}
      horizontal
      style={styles.bleed}
      contentContainerStyle={styles.scrollContent}
      // A mouse has no swipe, so the web shows where the year scrolls to
      showsHorizontalScrollIndicator={MEASURES}
      onLayout={MEASURES ? (e: LayoutChangeEvent) => setBox(e.nativeEvent.layout.width) : undefined}
      onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
    >
      <View style={{ width: inner }}>{calendar}</View>
    </ScrollView>
  );
});

const useStyles = makeStyles((t) => ({
  bleed: { marginHorizontal: -t.space[5], flexGrow: 0 },
  scrollContent: { paddingHorizontal: t.space[5] },
}));
