import { useWindowDimensions, type ViewStyle } from 'react-native';
import { layout } from '@/theme';

const EDGE = 24;

/**
 * Toast README, Platforms: "Web: bottom start, 24px from the edges". From
 * bp-medium the side menu takes the start, so the toast starts at the content
 * area's edge, never over the menu.
 */
export function useToastPlacement(): ViewStyle {
  const { width } = useWindowDimensions();
  const start = EDGE + (width >= layout.bpMedium ? layout.sidebarWidth : 0);
  return { left: start, right: EDGE, bottom: EDGE, alignItems: 'flex-start' };
}
