import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { Goal } from '@/api/routine';
import { makeStyles, useTheme } from '@/theme';
import { goalProgress } from '../logic';

const HEIGHT = 10;
const DOT = 6;

/**
 * How far a goal has come, with a mark where each milestone is: a mark fills
 * once it's reached. Drawn beside words that say the same, so it is hidden
 * from screen readers. It only moves forward on screen.
 */
export function GoalBar({ goal }: { goal: Goal }) {
  const theme = useTheme();
  const styles = useStyles();
  const share = goalProgress(goal);
  const shown = useSharedValue(share);
  useEffect(() => {
    shown.value = theme.reduceMotion || share <= shown.value ? share : withTiming(share, { duration: theme.duration.slow * 2, easing: theme.easing.standard });
  }, [share, shown, theme]);
  const fill = useAnimatedStyle(() => ({ width: `${shown.value * 100}%` }));
  return (
    <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Animated.View style={[styles.fill, fill]} />
      {goal.milestones.slice(0, -1).map((m) => (
        <View key={m.at} style={[styles.dot, { left: `${(m.at / goal.target) * 100}%` }, m.at <= goal.value ? styles.dotReached : null]} />
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  track: { height: HEIGHT, borderRadius: t.radius.full, backgroundColor: t.colors.surfaceSunken, overflow: 'hidden', justifyContent: 'center' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  dot: { position: 'absolute', width: DOT, height: DOT, marginLeft: -DOT / 2, borderRadius: t.radius.full, backgroundColor: t.colors.lineStrong },
  dotReached: { backgroundColor: t.colors.onAccent },
}));
