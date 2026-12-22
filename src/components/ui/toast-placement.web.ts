import { useWindowDimensions, type ViewStyle } from 'react-native';
import { RAIL_WIDTH } from '@/components/web/SideNav';
import { layout } from '@/theme';

const EDGE = 24;
// On a phone-width page the toast keeps to the page's own margin
const EDGE_PHONE = 16;

/**
 * Toast README, Platforms: "Web: bottom start, 24px from the edges". Beside
 * the side menu or the rail the toast starts at the content's edge, never over
 * them; on phones it is centred over the tab bar, as in the app
 * (the tabs register how high that is).
 */
export function useToastPlacement(): ViewStyle {
  const { width } = useWindowDimensions();
  if (width < layout.bpMedium) return { left: EDGE_PHONE, right: EDGE_PHONE, bottom: EDGE };
  const menu = width >= layout.bpExpanded ? layout.sidebarWidth : RAIL_WIDTH;
  return { left: EDGE + menu, right: EDGE, bottom: EDGE, alignItems: 'flex-start' };
}
