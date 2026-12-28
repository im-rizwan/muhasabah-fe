import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme';

/** How far a page or a part of one moves as it takes another's place: enough to say which way, and no journey. */
export const ARRIVE_SHIFT = 20;

/**
 * One part of a page taking the place of another (Salah to Quran): it fades in
 * and comes from the side it stands on in the row of tabs. `from` is 1 for the
 * right, -1 for the left and 0 for no movement at all (the first one shown).
 * It plays once as it mounts, so give each part its own key. It never holds a
 * press back. Instant under reduced motion.
 */
export function Arrive({ from, style, children }: { from: -1 | 0 | 1; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const theme = useTheme();
  const still = from === 0 || theme.reduceMotion;
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) t.value = withTiming(1, { duration: theme.duration.base, easing: theme.easing.standard });
    // Once, as it mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const moving = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateX: from * ARRIVE_SHIFT * (1 - t.value) }] }));
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}
