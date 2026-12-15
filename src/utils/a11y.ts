import { Platform } from 'react-native';

/**
 * Props that hide decorative SVG art from assistive tech. react-native-svg
 * forwards props straight to the DOM on web, where only aria-hidden is valid.
 */
export const decorativeSvgProps: Record<string, unknown> =
  Platform.OS === 'web'
    ? { 'aria-hidden': true, focusable: 'false' }
    : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };
