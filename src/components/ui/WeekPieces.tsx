import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { makeStyles, useTheme } from '@/theme';
import { openPiece } from './pieces';
import { Text } from './Text';

export interface WeekPiecesProps {
  /** Days done this week. */
  done: number;
  /** Days it is asked. */
  of: number;
  /** Under them: "this week". */
  label: string;
  /** They stand under a row's words, so they begin where the words do. */
  under?: boolean;
}

const WIDTH = 8;
const HEIGHT = 22;
const FILL_MS = 320;
const LEAP = 1.3;
const SETTLE = Easing.bezier(0.3, 1.7, 0.45, 1);
/** A week has no more days. */
const MOST = 7;

/** One piece for each day a week asks for, and one more for each day done past that. */
export const weekPieces = (done: number, of: number): boolean[] => Array.from({ length: Math.min(MOST, Math.max(done, of)) }, (_, k) => k < done);

/**
 * How a week goes with a habit asked so many times in it: DaySlide's pieces,
 * small. The next one fills when a day is done and empties when that is taken
 * back. The row that holds them says the same in words to a screen reader, so
 * they are hidden from it.
 */
export function WeekPieces({ done, of, label, under }: WeekPiecesProps) {
  const styles = useStyles();
  return (
    <View style={[styles.box, under && styles.under]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden testID="week-pieces">
      <View style={styles.row}>
        {weekPieces(done, of).map((full, k) => (
          <Piece key={k} full={full} />
        ))}
      </View>
      <Text variant="caption" color={done >= of ? 'accentInk' : 'inkMuted'}>
        {label}
      </Text>
    </View>
  );
}

function Piece({ full }: { full: boolean }) {
  const theme = useTheme();
  const styles = useStyles();
  const fill = useSharedValue(full ? 1 : 0);
  const leap = useSharedValue(1);
  const was = useRef(full);
  useEffect(() => {
    if (was.current === full) return;
    was.current = full;
    if (theme.reduceMotion) {
      fill.value = full ? 1 : 0;
      return;
    }
    fill.value = withTiming(full ? 1 : 0, { duration: FILL_MS, easing: theme.easing.standard });
    if (full) leap.value = withSequence(withTiming(LEAP, { duration: theme.duration.fast, easing: theme.easing.standard }), withTiming(1, { duration: FILL_MS, easing: SETTLE }));
  }, [full, fill, leap, theme]);
  const grown = useAnimatedStyle(() => ({ transform: [{ scaleY: leap.value }] }));
  const filled = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - fill.value) * HEIGHT }] }));
  return (
    <Animated.View style={[styles.piece, { backgroundColor: openPiece(theme).off }, grown]} testID={full ? 'week-piece-done' : 'week-piece-open'}>
      <Animated.View style={[styles.fill, filled]} />
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  box: { alignItems: 'center', gap: 2 },
  under: { alignItems: 'flex-start' },
  // A week runs from left to right in every layout
  row: { flexDirection: 'row', gap: t.space[1], direction: 'ltr' },
  piece: { width: WIDTH, height: HEIGHT, borderRadius: WIDTH / 2, overflow: 'hidden' },
  fill: { width: WIDTH, height: HEIGHT, backgroundColor: t.colors.accent },
}));
