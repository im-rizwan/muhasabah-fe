import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/theme';

/** Gap between staggered entrances (principles: Motion, "70ms stagger"). */
export const ENTER_STAGGER_MS = 70;
/** Distance cards rise when arriving (principles: Motion, "fade up 8px"). */
const ENTER_RISE = 8;

interface EnterProps {
  children: ReactNode;
  /** Stagger position, like `--i` on `.mh-enter`. */
  index?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * `mh-enter`: content arriving on a screen fades up 8px over duration-slow
 * with ease-standard, staggered 70ms per index. Instant under reduced motion.
 */
export function Enter({ children, index = 0, style }: EnterProps) {
  const theme = useTheme();
  const progress = useSharedValue(theme.reduceMotion ? 1 : 0);

  useEffect(() => {
    if (theme.reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(
      index * ENTER_STAGGER_MS,
      withTiming(1, { duration: theme.duration.slow, easing: theme.easing.standard })
    );
    // Entrances run once, on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * ENTER_RISE }],
  }));

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
