import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { makeStyles, useTheme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { Text } from './Text';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// The arch the web reference traces (.mh-loader): viewBox 48x56.
const ARCH = 'M8 52V24a16 16 0 0 1 32 0v28';
// Its real length: two 28-unit legs plus a half circle of radius 16. The web
// version normalises with pathLength=100; react-native-svg has no pathLength,
// so the dash pattern and offsets are scaled to this length instead.
const ARCH_LENGTH = 28 + Math.PI * 16 + 28;
const unit = (n: number) => (n / 100) * ARCH_LENGTH;
// stroke-dasharray 30 70; dashoffset animates 100 -> -100 over 2.4s (mh-trace).
const DASH = `${unit(30)} ${unit(70)}`;
const TRACE_MS = 2400;
const STROKE = 3;
const DEFAULT_SIZE = 40;

export interface LoaderProps {
  /** Width in points (height follows the 48:56 arch). Default 40. */
  size?: number;
  /** Optional words under the arch, e.g. "Waking things up". Otherwise announced as "Loading". */
  label?: string;
}

/**
 * The app's own loader: a light tracing an arch. Under reduced motion the
 * light holds still.
 */
export function Loader({ size = DEFAULT_SIZE, label }: LoaderProps) {
  const theme = useTheme();
  const styles = useStyles();
  const offset = useSharedValue(unit(100));

  useEffect(() => {
    if (theme.reduceMotion) {
      offset.value = 0;
      return undefined;
    }
    offset.value = unit(100);
    offset.value = withRepeat(withTiming(unit(-100), { duration: TRACE_MS, easing: theme.easing.standard }), -1, false);
    return () => cancelAnimation(offset);
  }, [theme.reduceMotion, theme.easing.standard, offset]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));

  return (
    <View
      style={styles.loader}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'Loading'}
      accessibilityLiveRegion="polite"
    >
      <Svg width={size} height={(size * 56) / 48} viewBox="0 0 48 56" {...decorativeSvgProps}>
        <Path d={ARCH} fill="none" stroke={theme.colors.surfaceSunken} strokeWidth={STROKE} strokeLinecap="round" />
        <AnimatedPath
          d={ARCH}
          fill="none"
          stroke={theme.colors.accent}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={DASH}
          animatedProps={animatedProps}
        />
      </Svg>
      {label ? (
        <Text variant="caption" color="inkMuted" align="center">
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  loader: { alignItems: 'center', gap: t.space[3] },
}));
