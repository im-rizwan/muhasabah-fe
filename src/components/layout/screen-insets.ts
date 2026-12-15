import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@/theme';

/**
 * The screen pictures are drawn at 390x844 with a 54px top (a 47pt status bar
 * plus a little air) and a 40px bottom (the 34pt home indicator plus a little
 * air). On a device we use the real insets plus space-2, which gives the same
 * result on that iPhone and stays correct on others; on devices without
 * insets the screen keeps space-6 at the bottom and space-5 at the top.
 */
export function useScreenInsets(): { top: number; bottom: number } {
  const insets = useSafeAreaInsets();
  return {
    top: Math.max(insets.top + space[2], space[5]),
    bottom: Math.max(insets.bottom + space[2], space[6]),
  };
}
