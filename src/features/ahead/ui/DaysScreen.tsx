import { Redirect } from 'expo-router';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, PixelRatio, useWindowDimensions, View, type ListRenderItemInfo } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { BackLink } from '@/components/layout/BackLink';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { goBackOr } from '@/features/navigation';
import { addDays, monthName, yearOf } from '@/features/rhythm/dates';
import { useRhythmToday } from '@/features/rhythm/queries';
import { formatCount } from '@/features/rhythm/reports';
import { makeStyles, useTheme } from '@/theme';
import { centreOf, gaps, gridHeight, gridSize, gridWidth, stretch, type GridSize } from '../grid';
import { AGE, AGE_WORDS, aheadOf, lifeYears, type LifeYear } from '../logic';
import { useTimeAhead } from '../mutations';
import { AHEAD_HREF } from '../routes';
import { AHEAD_OPACITY } from './LifeGrid';

/** Thirty days to a row, twelve rows to a year. */
const ACROSS = 30;
const BOX_MAX = 18;
/** A year of 354 or 355 days takes the same twelve rows. */
const YEAR_BOXES = 355;
const HEAD_LINE = 24;
const HEAD_GAP = 8;
const YEAR_GAP = 24;
const LIST_TOP = 16;
/** The ring that finds today among its year. */
const RING = 11;

/**
 * /rhythm/ahead-days: every day of a life, a year at a time, opened at this
 * one. Up through the days lived, down through the days ahead. Only the years
 * on screen are drawn.
 */
export function DaysScreen() {
  const styles = useStyles();
  const { reduceMotion } = useTheme();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const today = useRhythmToday();
  const { birth } = useTimeAhead();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const list = useRef<FlatList<LifeYear>>(null);

  const ahead = useMemo(() => (birth ? aheadOf(birth, today) : null), [birth, today]);
  const years = useMemo(() => (ahead ? lifeYears(ahead) : []), [ahead]);
  const size = useMemo(() => gridSize(width, ACROSS, PixelRatio.get(), BOX_MAX), [width]);
  const lived = ahead?.lived ?? 0;
  const now = Math.max(0, years.findIndex((y) => lived < y.from + y.days));
  // Every year is as tall as the next, so the list opens at this one without measuring those before it
  const headLine = Math.ceil(HEAD_LINE * Math.min(fontScale, HEAD_SCALE_MAX));
  const length = headLine + HEAD_GAP + gridHeight(size, YEAR_BOXES) + YEAR_GAP;
  const layout = useCallback((_: unknown, index: number) => ({ length, offset: LIST_TOP + length * index, index }), [length]);
  const render = useCallback(
    ({ item }: ListRenderItemInfo<LifeYear>) => <Year year={item} birth={birth!} lived={lived} size={size} height={length} headLine={headLine} />,
    [birth, lived, size, length, headLine]
  );

  if (!ahead) return <Redirect href={AHEAD_HREF} />;
  const toToday = () => list.current?.scrollToIndex({ index: now, viewPosition: 0.3, animated: !reduceMotion });
  return (
    <View style={[styles.screen, { paddingTop: column.top ?? insets.top }, column.container]}>
      <View style={styles.nav}>
        <BackLink label="The time ahead" onPress={() => goBackOr(AHEAD_HREF)} inset="settings" />
        <View style={styles.toToday}>
          <Button variant="quiet" size="sm" onPress={toToday} accessibilityLabel="Go to today">
            Today
          </Button>
        </View>
      </View>
      <Text variant="title1" accessibilityRole="header">
        Every day
      </Text>
      <View style={styles.counts}>
        <Count n={ahead.lived} words="lived" />
        {ahead.left > 0 ? <Count n={ahead.left} words={`ahead, if you’re given ${AGE_WORDS}`} /> : <Count n={ahead.beyond} words={`given beyond ${AGE_WORDS}`} />}
      </View>
      <View testID="life-days" style={styles.list} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
        {width > 0 ? (
          <FlatList
            ref={list}
            data={years}
            keyExtractor={(y) => String(y.year)}
            renderItem={render}
            getItemLayout={layout}
            initialScrollIndex={Math.max(0, now - 1)}
            initialNumToRender={4}
            maxToRenderPerBatch={4}
            windowSize={7}
            contentContainerStyle={{ paddingBottom: insets.bottom }}
            ListHeaderComponent={<View style={{ height: LIST_TOP }} />}
            accessibilityLabel="Your life, year by year"
          />
        ) : null}
      </View>
    </View>
  );
}

function Count({ n, words }: { n: number; words: string }) {
  const styles = useStyles();
  return (
    <View style={styles.count}>
      <Text variant="title2" tabular>
        {formatCount(n)}
      </Text>
      <Text variant="caption" color="inkMuted">
        {words}
      </Text>
    </View>
  );
}

/** A heading is one line high: it grows with the text size this far, so every year keeps one height. */
const HEAD_SCALE_MAX = 1.4;

interface YearProps {
  year: LifeYear;
  birth: string;
  lived: number;
  size: GridSize;
  height: number;
  headLine: number;
}

const Year = memo(function Year({ year, birth, lived, size, height, headLine }: YearProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { from, days } = year;
  const gone = Math.min(days, Math.max(0, lived - from));
  const here = lived >= from && lived < from + days;
  const lines = useMemo(() => gaps(size, days), [size, days]);
  const centre = centreOf(size, gone);
  const at = { cx: centre.x, cy: centre.y };
  const start = addDays(birth, from);
  const ahead = days - gone - (here ? 1 : 0);
  const when = `${monthName(start).slice(0, 3)} ${yearOf(start)}`;
  const words = here
    ? `${formatCount(gone)} days gone by, today, and ${formatCount(ahead)} after it`
    : gone
      ? `${days} days lived`
      : `${days} days ahead`;
  return (
    <View style={{ height }} accessible accessibilityRole="image" accessibilityLabel={`Lunar year ${year.year} of your life, from ${monthName(start)} ${yearOf(start)}: ${words}`}>
      <View style={[styles.head, { height: headLine }]}>
        <Text variant="label" color={here ? 'accentInk' : 'ink'} numberOfLines={1} maxFontSizeMultiplier={HEAD_SCALE_MAX}>
          {here ? `Lunar year ${year.year}, this one` : `Lunar year ${year.year}`}
        </Text>
        <Text variant="caption" color="inkMuted" tabular numberOfLines={1} maxFontSizeMultiplier={HEAD_SCALE_MAX}>
          {`from ${when}`}
        </Text>
      </View>
      <Svg width={gridWidth(size)} height={gridHeight(size, YEAR_BOXES)} style={{ overflow: 'visible' }}>
        <Path d={stretch(size, 0, gone)} fill={year.year > AGE ? theme.colors.dawn : theme.colors.presence3} />
        <Path d={stretch(size, gone + (here ? 1 : 0), days)} fill={theme.colors.inkDisabled} fillOpacity={AHEAD_OPACITY} />
        {here ? <Path d={stretch(size, gone, gone + 1)} fill={theme.colors.accent} /> : null}
        <Path d={lines} fill={theme.colors.canvas} />
        {here ? <Circle {...at} r={RING} fill="none" stroke={theme.colors.accent} strokeWidth={2} /> : null}
      </Svg>
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas, paddingHorizontal: t.space[5] },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -t.space[2] },
  // (a button keeps to the top of its row by itself)
  toToday: { justifyContent: 'center' },
  counts: { flexDirection: 'row', gap: t.space[4], paddingVertical: t.space[3], borderBottomWidth: 1, borderBottomColor: t.colors.line },
  count: { flex: 1, minWidth: 0 },
  list: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], marginBottom: HEAD_GAP },
}));
