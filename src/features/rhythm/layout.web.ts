import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { layout } from '@/theme';
import type { RhythmLayout } from './layout';

/**
 * guide 1, Web, Rhythm. From a 1200px window (as Today's dashboard) the
 * calendar takes the left 5 of 12 columns and the totals and reports the
 * other 7, so a month's squares stay near the phone's size instead of
 * stretching across the page. Narrower windows keep one column, with the
 * squares held at MAX_CELL so a month doesn't grow into 100px tiles.
 * From tablet width the period switch stops at SWITCH_MAX instead of
 * spanning the page, and the area chips wrap instead of scrolling sideways.
 */
const TWO_COLUMNS_FROM = 1200;
const MAX_CELL = 48;
const SWITCH_MAX = 480;

export function useRhythmLayout(): RhythmLayout {
  const { width } = useWindowDimensions();
  const columns = width >= TWO_COLUMNS_FROM;
  const wide = width >= layout.bpMedium;
  return useMemo(() => ({ columns, maxCell: wide ? MAX_CELL : null, switcher: wide ? { width: '100%', maxWidth: SWITCH_MAX } : null, wrapChips: wide }), [columns, wide]);
}
