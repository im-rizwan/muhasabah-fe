import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { PixelRatio, Platform, ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { addDays, monthName, yearOf } from '@/features/rhythm/dates';
import { formatCount } from '@/features/rhythm/reports';
import { makeStyles, useTheme } from '@/theme';
import { gridHeight, gridSize, gridWidth, rowOf, type GridSize } from '../grid';
import { AGE, lifeYears, type Ahead, type LifeYear } from '../logic';
import { Boxes, tagHeight, TodayTag } from './Boxes';

/** Thirty days to a row, twelve rows to a year. */
const ACROSS = 30;
const BOX_MAX = 18;
const SHARE = 0.2;
/** A year of 354 or 355 days takes the same twelve rows. */
const YEAR_BOXES = 355;
const HEAD_LINE = 24;
const HEAD_GAP = 8;
/** A heading is one line high: it grows with the text size this far, so every year keeps one height. */
const HEAD_SCALE_MAX = 1.4;
const YEAR_GAP = 24;
const EDGE = 16;
/** Less than half a screen, so there is always page beside it to scroll by. */
const SHARE_OF_SCREEN = 0.42;
const TALL = { least: 240, most: 440 };
/** Years drawn above and below the ones in sight. */
const SPARE = 2;

export interface LifeDaysProps {
  ahead: Ahead;
  birth: string;
  width: number;
}

/**
 * Every day of a life, a year at a time, in a window that opens at today and
 * scrolls both ways: up through the days lived, down through the days ahead.
 * Only the years in and near the window are drawn.
 */
export function LifeDays({ ahead, birth, width }: LifeDaysProps) {
  const styles = useStyles();
  const { reduceMotion } = useTheme();
  const { fontScale, height: screen } = useWindowDimensions();
  const scroller = useRef<ScrollView>(null);
  const placed = useRef(0);

  const { lived } = ahead;
  const years = useMemo(() => lifeYears({ lived }), [lived]);
  const size = useMemo(() => gridSize(width, ACROSS, PixelRatio.get(), BOX_MAX, SHARE), [width]);
  const here = Math.max(0, years.findIndex((y) => lived < y.from + y.days));
  const tall = Math.round(Math.min(TALL.most, Math.max(TALL.least, screen * SHARE_OF_SCREEN)));

  // Every year is as tall as the next but this one, which has today's name in it
  const headLine = Math.ceil(HEAD_LINE * Math.min(fontScale, HEAD_SCALE_MAX));
  const one = headLine + HEAD_GAP + gridHeight(size, YEAR_BOXES) + YEAR_GAP;
  const tag = tagHeight(fontScale) + TAG_BELOW;
  const topOf = useCallback((i: number) => EDGE + i * one + (i > here ? tag : 0), [one, here, tag]);
  const whole = topOf(years.length) - YEAR_GAP + EDGE;
  const today = topOf(here) + headLine + HEAD_GAP + rowOf(size, lived - years[here]!.from) * size.pitch;
  const start = Math.max(0, Math.min(whole - tall, Math.round(today - tall / 2)));

  const seen = useCallback((y: number): [number, number] => [Math.max(0, Math.floor((y - EDGE - tag) / one) - SPARE), Math.min(years.length, Math.ceil((y + tall - EDGE) / one) + SPARE)], [tag, one, tall, years.length]);
  const [range, setRange] = useState(() => seen(start));
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = seen(e.nativeEvent.contentOffset.y);
    if (next[0] !== range[0] || next[1] !== range[1]) setRange(next);
  };
  const toToday = (animated: boolean) => scroller.current?.scrollTo({ y: start, animated });
  // Opened at today, and again if the boxes change size under it (a turned phone, another text size)
  const onSized = (_: number, height: number) => {
    if (placed.current === whole || Math.abs(height - whole) > 1) return;
    placed.current = whole;
    setRange(seen(start));
    toToday(false);
  };

  return (
    <View style={styles.days}>
      <ScrollView
        ref={scroller}
        testID="life-days"
        style={[styles.window, { height: tall }]}
        contentContainerStyle={{ height: whole }}
        nestedScrollEnabled
        persistentScrollbar
        scrollEventThrottle={32}
        onScroll={onScroll}
        onContentSizeChange={onSized}
        accessibilityLabel="Your life, year by year"
        {...(Platform.OS === 'web' ? { tabIndex: 0, role: 'group' } : null)}
      >
        {years.slice(range[0], range[1]).map((year, i) => {
          const at = range[0] + i;
          return (
            <View key={year.year} style={[styles.year, { top: topOf(at), width }]}>
              <Year year={year} birth={birth} lived={lived} size={size} headLine={headLine} />
            </View>
          );
        })}
      </ScrollView>
      <View style={styles.foot}>
        <Text variant="caption" color="inkMuted" style={styles.hint}>
          Scroll up for the days behind you, down for the days ahead
        </Text>
        <Button variant="quiet" size="sm" onPress={() => toToday(!reduceMotion)} accessibilityLabel="Go to today">
          Today
        </Button>
      </View>
    </View>
  );
}

const TAG_BELOW = 8;

interface YearProps {
  year: LifeYear;
  birth: string;
  lived: number;
  size: GridSize;
  headLine: number;
}

const Year = memo(function Year({ year, birth, lived, size, headLine }: YearProps) {
  const styles = useStyles();
  const { from, days } = year;
  const gone = lived - from;
  const here = gone >= 0 && gone < days;
  const start = addDays(birth, from);
  const split = here ? Math.min(days, (rowOf(size, gone) + 1) * size.across) : days;
  const drawing = { size, now: gone, beyond: year.year > AGE ? 0 : days, round: 1.5 };
  const words = here ? `${formatCount(gone)} days gone by, today, and ${formatCount(days - gone - 1)} after it` : gone > 0 ? `${days} days lived` : `${days} days ahead`;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Lunar year ${year.year} of your life, from ${monthName(start)} ${yearOf(start)}: ${words}`}>
      <View style={[styles.head, { height: headLine }]}>
        <Text variant="label" color={here ? 'accentInk' : 'ink'} numberOfLines={1} maxFontSizeMultiplier={HEAD_SCALE_MAX}>
          {here ? `Lunar year ${year.year}, this one` : `Lunar year ${year.year}`}
        </Text>
        <Text variant="caption" color="inkMuted" tabular numberOfLines={1} maxFontSizeMultiplier={HEAD_SCALE_MAX}>
          {`from ${monthName(start).slice(0, 3)} ${yearOf(start)}`}
        </Text>
      </View>
      <View style={{ width: gridWidth(size) }}>
        <Boxes {...drawing} from={0} to={split} />
        {here ? (
          <View style={styles.tag}>
            <TodayTag size={size} now={gone} />
          </View>
        ) : null}
        {split < days ? <Boxes {...drawing} from={split} to={days} /> : null}
      </View>
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  days: { gap: t.space[1] },
  // Edge to edge in its card, with a line above and below: the rows it cuts show that there is more
  window: { flexGrow: 0, marginHorizontal: -t.space[4], borderTopWidth: 1, borderBottomWidth: 1, borderColor: t.colors.line },
  // As wide as was measured outside the window: a scroll bar inside it must not push the boxes aside
  year: { position: 'absolute', left: t.space[4], alignItems: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], marginBottom: HEAD_GAP },
  tag: { marginBottom: TAG_BELOW },
  foot: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  hint: { flex: 1 },
}));
