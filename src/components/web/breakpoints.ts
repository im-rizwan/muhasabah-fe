import { useWindowDimensions } from 'react-native';
import { layout } from '@/theme';

/**
 * The web layout's three widths (design-system/guide/1-platforms.md, Web):
 *
 * - `compact` (under bp-medium, 600): phones. The app's own layout and its
 *   bottom tab bar.
 * - `medium` (600 to 1023): small tablets. A slim rail of icons with their
 *   names, a centred column.
 * - `expanded` (bp-expanded, 1024, and wider): laptops and desktops. The side
 *   menu, space-16 padding, content capped at content-max.
 */
export type Breakpoint = 'compact' | 'medium' | 'expanded';

export function breakpointFor(width: number): Breakpoint {
  if (width >= layout.bpExpanded) return 'expanded';
  if (width >= layout.bpMedium) return 'medium';
  return 'compact';
}

export function useBreakpoint(): Breakpoint {
  const { width } = useWindowDimensions();
  return breakpointFor(width);
}
