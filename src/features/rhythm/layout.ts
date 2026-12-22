import type { ViewStyle } from 'react-native';

/** How the Rhythm tab lays itself out for the window it's in. */
export interface RhythmLayout {
  /** The calendar on the left, the totals and reports beside it. */
  columns: boolean;
  /** Small months side by side in a year. */
  months: number;
  /** Holds the period switch to a sensible width, or null for the whole row. */
  switcher: ViewStyle | null;
}

const PHONE: RhythmLayout = { columns: false, months: 3, switcher: null };

/** On iOS and Android the tab keeps the phone layout. */
export function useRhythmLayout(): RhythmLayout {
  return PHONE;
}
