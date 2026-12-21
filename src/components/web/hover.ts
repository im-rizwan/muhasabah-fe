import type { PressableStateCallbackType, ViewStyle } from 'react-native';

/**
 * Hover for Pressables (web-build/PLAN.md C1). On the phone nothing hovers, so
 * this file returns false and no style; hover.web.ts is the web's.
 */
export function isHovered(_state: PressableStateCallbackType): boolean {
  return false;
}

/** The 120ms colour change a control makes as it's pressed or hovered. */
export function usePressFade(): ViewStyle | null {
  return null;
}
