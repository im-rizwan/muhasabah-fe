import type { Theme } from '@/theme';
import { withAlpha } from '@/utils/color';

/**
 * A piece of the day or the week that isn't done yet, and the same one while
 * it is chosen: the line's own colour, thinned to sit quietly on the page.
 * Never a warning.
 */
export function openPiece(theme: Theme): { off: string; on: string } {
  const [off, on] = theme.id === 'dark' ? [0.44, 0.84] : theme.id === 'contrast' ? [0.45, 0.85] : [0.27, 0.56];
  return { off: withAlpha(theme.colors.lineStrong, off), on: withAlpha(theme.colors.lineStrong, on) };
}
