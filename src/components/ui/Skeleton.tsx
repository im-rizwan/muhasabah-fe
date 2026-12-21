import { useEffect } from 'react';
import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { makeStyles, useTheme } from '@/theme';

export interface SkeletonProps {
  /** Points or a percentage. Default 100%. */
  width?: DimensionValue;
  /** Points. Default 16: 12 for an overline, 28 for a title. */
  height?: number;
  /** Points. Default 8; radius-md for card blocks. */
  radius?: number;
  /** Seconds before this block starts to hush, to stagger neighbours by 0.1. */
  delay?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

// mh-hush: opacity 0.55 -> 1 over 1.6s, ease-in-out, alternating forever.
const HUSH_FROM = 0.55;
const HUSH_MS = 1600;
const EASE_IN_OUT = Easing.bezier(0.42, 0, 0.58, 1);
const DEFAULT_HEIGHT = 16;
const DEFAULT_RADIUS = 8;

/**
 * A quiet placeholder block in surface-sunken, laid out like the content it
 * stands in for. It hushes in and out (opacity only, never a shimmer) and
 * holds still under reduced motion. Hidden from assistive tech: the screen
 * announces that it is loading.
 */
export function Skeleton({ width = '100%', height = DEFAULT_HEIGHT, radius = DEFAULT_RADIUS, delay = 0, style, testID }: SkeletonProps) {
  const theme = useTheme();
  const styles = useStyles();
  const opacity = useSharedValue(theme.reduceMotion ? 1 : HUSH_FROM);

  useEffect(() => {
    if (theme.reduceMotion) {
      cancelAnimation(opacity);
      opacity.value = 1;
      return undefined;
    }
    opacity.value = HUSH_FROM;
    opacity.value = withDelay(
      Math.max(0, delay) * 1000,
      withRepeat(withTiming(1, { duration: HUSH_MS, easing: EASE_IN_OUT }), -1, true)
    );
    return () => cancelAnimation(opacity);
  }, [theme.reduceMotion, delay, opacity]);

  const hush = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={[styles.block, { width, height, borderRadius: radius }, theme.reduceMotion ? styles.still : hush, style]}
    />
  );
}

const useStyles = makeStyles((t) => ({
  block: { backgroundColor: t.colors.surfaceSunken },
  still: { opacity: 1 },
}));
