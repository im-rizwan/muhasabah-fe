import type { ViewStyle } from 'react-native';

/** How the Rhythm tab lays itself out for the window it's in. */
export interface RhythmLayout {
  /** The calendar on the left, the totals and reports beside it. */
  columns: boolean;
  /** The largest a calendar square grows to, or null to fill the card. */
  maxCell: number | null;
  /** Holds the period switch to a sensible width, or null for the whole row. */
  switcher: ViewStyle | null;
  /** The area chips wrap onto a second line instead of scrolling sideways (a mouse has no swipe). */
  wrapChips: boolean;
}

const PHONE: RhythmLayout = { columns: false, maxCell: null, switcher: null, wrapChips: false };

/** On iOS and Android the tab keeps the phone layout. */
export function useRhythmLayout(): RhythmLayout {
  return PHONE;
}
