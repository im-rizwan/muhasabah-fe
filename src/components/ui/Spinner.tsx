import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { radius, useTheme } from '@/theme';

// From web-reference bundle.css (.mh-spinner): 16px ring, 2px stroke, one
// quarter open, 900ms per turn. Used only inside a loading Button.
const SPINNER_SIZE = 16;
const SPINNER_STROKE = 2;
const SPINNER_TURN_MS = 900;

/** The small in-button ring. Under reduced motion it holds still as a full, softened ring. */
export function Spinner({ color }: { color: string }) {
  const theme = useTheme();
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (theme.reduceMotion) return undefined;
    rotation.value = withRepeat(withTiming(360, { duration: SPINNER_TURN_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(rotation);
  }, [theme.reduceMotion, rotation]);

  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={[
        styles.ring,
        theme.reduceMotion
          ? { borderColor: color, opacity: 0.6 }
          : { borderColor: color, borderRightColor: 'transparent' },
        spin,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: {
    flexShrink: 0,
    width: SPINNER_SIZE,
    height: SPINNER_SIZE,
    borderRadius: radius.full,
    borderWidth: SPINNER_STROKE,
  },
});
