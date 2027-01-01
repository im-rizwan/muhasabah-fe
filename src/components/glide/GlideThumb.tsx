import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { GlidePlace } from './glide';
import { FROM_LEFT, type GlideThumbValues } from './useGlide';

export interface GlideThumbProps {
  glide: GlideThumbValues;
  /** Any of the row's places: they are all as large. */
  place: GlidePlace;
  /** How much larger it is while a finger has it. */
  grows?: number;
  /** It stretches on its way to a choice that was tapped. */
  stretches?: boolean;
  style: StyleProp<ViewStyle>;
  testID?: string;
}

/** What lies under the chosen one in a row of equal places, and goes with the finger. */
export function GlideThumb({ glide, place, grows = 0, stretches = false, style, testID }: GlideThumbProps) {
  const { goal, gap, lift, seen, far, way } = glide;
  const { w } = place;
  const moved = useAnimatedStyle(() => {
    const large = 1 + grows * lift.value;
    const long = stretches ? 1 + far.value * 4 * way.value * (1 - way.value) : 1;
    return { opacity: seen.value, transform: [{ translateX: goal.value + gap.value - w / 2 }, { scaleX: large * long }, { scaleY: large }] };
  });
  return <Animated.View pointerEvents="none" style={[style, { position: 'absolute', top: place.y, width: w, bottom: place.y }, FROM_LEFT, moved]} testID={testID} />;
}
