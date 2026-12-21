import { Platform, type ViewStyle } from 'react-native';
import { useBreakpoint } from '@/components/web/breakpoints';
import { layout, space } from '@/theme';

/**
 * How wide a page's content runs on the web (guide 1, Web):
 *
 * - `reading`: forms, settings, lists and focused flows, centred at
 *   reading-max (680) with calm space either side.
 * - `content`: the dashboards (Today, Rhythm), up to content-max (1120).
 *
 * Side padding follows the width: space-5 on phones (as on the phone),
 * space-8 on tablets, space-16 from bp-expanded. On iOS and Android this
 * returns nothing, so the phone layout is untouched.
 */
export type WebColumnWidth = 'reading' | 'content';

export interface WebColumn {
  /** Merge into the scroll view's contentContainerStyle, after the screen's own. */
  container: ViewStyle | null;
  /** Top padding for the page on the web (the phone's comes from the safe area). */
  top: number | null;
  /** True on tablet and desktop widths: footers follow the content instead of sitting at the window's foot. */
  wide: boolean;
}

const NONE: WebColumn = { container: null, top: null, wide: false };

const SIDE = { compact: space[5], medium: space[8], expanded: space[16] } as const;
const TOP = { compact: space[5], medium: space[10], expanded: space[12] } as const;

export function webColumnFor(bp: 'compact' | 'medium' | 'expanded', width: WebColumnWidth): WebColumn {
  const side = SIDE[bp];
  const max = width === 'content' ? layout.contentMax : layout.readingMax;
  return {
    container: { width: '100%', maxWidth: max + side * 2, alignSelf: 'center', paddingHorizontal: side },
    top: TOP[bp],
    wide: bp !== 'compact',
  };
}

export function useWebColumn(width: WebColumnWidth = 'reading'): WebColumn {
  const bp = useBreakpoint();
  if (Platform.OS !== 'web') return NONE;
  return webColumnFor(bp, width);
}
