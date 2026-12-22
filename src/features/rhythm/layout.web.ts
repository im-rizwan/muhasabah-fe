import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { layout } from '@/theme';
import type { RhythmLayout } from './layout';

/**
 * guide 1, Web, Rhythm. From a 1200px window (as Today's dashboard) the
 * calendar and the chart take the left half and the numbers the right, both
 * starting under the range's line. Narrower windows keep one column. From
 * tablet width a year sits four months across, and the period switch stops at
 * SWITCH_MAX instead of spanning the page.
 */
const TWO_COLUMNS_FROM = 1200;
const SWITCH_MAX = 480;

export function useRhythmLayout(): RhythmLayout {
  const { width } = useWindowDimensions();
  const columns = width >= TWO_COLUMNS_FROM;
  const wide = width >= layout.bpMedium;
  return useMemo(() => ({ columns, months: wide && !columns ? 4 : 3, switcher: wide ? { width: '100%', maxWidth: SWITCH_MAX } : null }), [columns, wide]);
}
