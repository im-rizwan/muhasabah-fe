import type { PressableStateCallbackType, ViewStyle } from 'react-native';
import { duration, useTheme } from '@/theme';
import { transition } from './motion';

/**
 * react-native-web hands Pressable's style and children a `hovered` flag (for a
 * mouse, never a finger). Controls show the same tint as when pressed (the
 * design system's hover: surface or accent-pressed), so hover is never the
 * only sign of anything.
 */
export function isHovered(state: PressableStateCallbackType): boolean {
  return (state as PressableStateCallbackType & { hovered?: boolean }).hovered === true;
}

/** Motion, response: backgrounds and borders ease over 120ms; instant under reduced motion. */
export function usePressFade(): ViewStyle | null {
  const theme = useTheme();
  // Text colour is set on the label inside, so it changes with the press rather than fading
  return transition(['background-color', 'border-color', 'opacity'], duration.fast, theme.reduceMotion);
}
