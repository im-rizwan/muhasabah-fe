import { memo } from 'react';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { makeStyles, useTheme, type ColorName } from '@/theme';
import type { SlideSim } from './day-slide';
import { CELLS, MONTH_BOTTOM, type CellKind } from './day-zoom';
import { Text } from './Text';

/** One day, as it stands among the others when DaySlide steps back from it. */
export interface DayCell {
  day: string;
  kind: CellKind;
  /** The shade Rhythm gives it; 0 for one with nothing on it, which is only lighter. */
  level: 0 | 1 | 2 | 3 | 4;
  /** "Tuesday 22 December". */
  name: string;
  /** "Tue 22 Dec". */
  short: string;
  /** "A steady day". */
  words: string;
}

interface Moving {
  sim: SharedValue<SlideSim>;
  frame: SharedValue<number>;
}

const SHADES: readonly ColorName[] = ['presence0', 'presence1', 'presence2', 'presence3', 'presence4'];

/** The days of the weeks, over the bar's own pieces: each is there once the camera has stepped back far enough. */
export function DayCells({ cells, sim, frame }: { cells: readonly DayCell[] } & Moving) {
  const theme = useTheme();
  const today = cells.reduce((last, c, k) => (c.kind === 'past' ? k : last), -1);
  return (
    <>
      {cells.slice(0, CELLS).map((c, k) => (c.kind === 'before' ? null : <Cell key={k} k={k} color={c.kind === 'ahead' ? null : theme.colors[SHADES[c.level]!]} sim={sim} frame={frame} />))}
      <Ring sim={sim} frame={frame} />
      {cells.slice(-7).map((c, col) => (
        <Letter key={col} col={col} word={c.name.slice(0, 1)} today={cells.length - 7 + col === today} sim={sim} frame={frame} />
      ))}
    </>
  );
}

const Cell = memo(function Cell({ k, color, sim, frame }: { k: number; color: string | null } & Moving) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    void frame.value;
    const { zoom } = sim.value;
    const on = zoom.on[k] ?? 0;
    if (on <= 0) return { opacity: 0 };
    return { opacity: on, width: zoom.w[k]!, height: zoom.h[k]!, borderRadius: zoom.round[k]!, transform: [{ translateX: zoom.x[k]! }, { translateY: zoom.y[k]! }] };
  });
  return <Animated.View style={[styles.cell, color ? { backgroundColor: color } : styles.ahead, place]} testID={color ? 'day-cell' : 'day-cell-ahead'} />;
});

const RING = 3;
/** Round the day that is named. */
function Ring({ sim, frame }: Moving) {
  const styles = useStyles();
  const round = useAnimatedStyle(() => {
    void frame.value;
    const { zoom } = sim.value;
    const k = zoom.sel;
    if (k < 0 || zoom.x[k] === undefined) return { opacity: 0 };
    return {
      opacity: Math.max(0, Math.min(1, (zoom.z - 0.7) / 0.3)),
      width: zoom.w[k]! + RING * 2,
      height: zoom.h[k]! + RING * 2,
      borderRadius: zoom.round[k]! + RING,
      transform: [{ translateX: zoom.x[k]! - RING }, { translateY: zoom.y[k]! - RING }],
    };
  });
  return <Animated.View style={[styles.ring, round]} />;
}

/** M T W T F S S, under the week and under the weeks. */
const Letter = memo(function Letter({ col, word, today, sim, frame }: { col: number; word: string; today: boolean } & Moving) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    void frame.value;
    const { zoom } = sim.value;
    if (zoom.x[col] === undefined) return { opacity: 0 };
    return { opacity: Math.max(0, Math.min(1, (zoom.z - 0.6) / 0.4)), width: zoom.w[col]!, transform: [{ translateX: zoom.x[col]! }] };
  });
  return (
    <Animated.View style={[styles.letter, place]}>
      <Text variant="caption" weight={today ? 600 : 500} color={today ? 'accentInk' : 'inkMuted'} align="center" maxFontSizeMultiplier={1.35}>
        {word}
      </Text>
    </Animated.View>
  );
});

const useStyles = makeStyles((t) => {
  const corner = { position: 'absolute', top: 0, left: 0 } as const;
  return {
    cell: corner,
    ahead: { borderWidth: 1.5, borderColor: t.colors.line },
    ring: { ...corner, borderWidth: 2, borderColor: t.colors.accent },
    letter: { ...corner, top: MONTH_BOTTOM + 6 },
  };
});
