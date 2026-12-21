import type { ViewStyle } from 'react-native';
import { easing } from '@/theme';

const curve = (points: readonly number[]) => `cubic-bezier(${points.join(', ')})`;

/** ease-standard as CSS. */
export const EASE_STANDARD = curve(easing.standard);
/** ease-exit as CSS. */
export const EASE_EXIT = curve(easing.exit);

/**
 * A CSS transition for web-only components (react-native-web passes these
 * style keys through to the DOM; React Native's types don't list them).
 * Under reduced motion it is left out, so changes are instant (Motion:
 * "entrances become instant"). The page's stylesheet also zeroes every
 * transition under the browser's prefers-reduced-motion setting.
 */
export function transition(properties: readonly string[], ms: number, reduceMotion: boolean): ViewStyle {
  if (reduceMotion) return {};
  return {
    transitionProperty: properties.join(', '),
    transitionDuration: `${ms}ms`,
    transitionTimingFunction: EASE_STANDARD,
  } as unknown as ViewStyle;
}
