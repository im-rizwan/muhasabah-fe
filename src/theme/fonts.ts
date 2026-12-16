import {
  Amiri_400Regular,
} from '@expo-google-fonts/amiri';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
} from '@expo-google-fonts/figtree';
import {
  Newsreader_400Regular,
  Newsreader_400Regular_Italic,
  Newsreader_500Medium,
} from '@expo-google-fonts/newsreader';
import type { FontFamilyName } from './tokens.generated';

/**
 * Every face the type scale uses. Native platforms need one family name per
 * weight/style (setting fontWeight on a custom font makes Android fall back to
 * the system face), so text picks its face through `fontFace()`.
 *
 * Newsreader: display, title-1, quote (400, 400 italic), title-2 (500).
 * Figtree: tops out at 600 by design (principles: "Figtree tops out at 600").
 * Amiri: Arabic, always 400.
 */
export const fontAssets = {
  Newsreader_400Regular,
  Newsreader_400Regular_Italic,
  Newsreader_500Medium,
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Amiri_400Regular,
} as const;

type FaceName = keyof typeof fontAssets;
export type FontWeight = 400 | 500 | 600;

const faces: Record<FontFamilyName, Partial<Record<FontWeight, { normal: FaceName; italic?: FaceName }>>> = {
  serif: {
    400: { normal: 'Newsreader_400Regular', italic: 'Newsreader_400Regular_Italic' },
    500: { normal: 'Newsreader_500Medium' },
  },
  sans: {
    400: { normal: 'Figtree_400Regular' },
    500: { normal: 'Figtree_500Medium' },
    600: { normal: 'Figtree_600SemiBold' },
  },
  arabic: {
    400: { normal: 'Amiri_400Regular' },
  },
};

/** The loaded font face for a family, weight and style. */
export function fontFace(family: FontFamilyName, weight: FontWeight = 400, italic = false): FaceName {
  const byWeight = faces[family][weight] ?? faces[family][400];
  if (!byWeight) throw new Error(`No ${family} face for weight ${weight}`);
  return (italic && byWeight.italic) || byWeight.normal;
}
