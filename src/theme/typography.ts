import { Platform, type TextProps, type TextStyle } from 'react-native';
import { fontFace, type FontWeight } from './fonts';
import { typeStyles, type TypeStyleName } from './tokens.generated';

/**
 * iOS Dynamic Type ramps, as mapped in design-system/1-platforms.md:
 * display→largeTitle, title-1→title1, title-2→title2, headline→headline,
 * body-lg/body→body, label→callout, caption→caption1, overline→caption2.
 * Styles the doc doesn't name scale with the ramp of their closest neighbour.
 */
const dynamicTypeRamps: Record<TypeStyleName, NonNullable<TextProps['dynamicTypeRamp']>> = {
  display: 'largeTitle',
  title1: 'title1',
  title2: 'title2',
  quote: 'body',
  headline: 'headline',
  bodyLg: 'body',
  body: 'body',
  label: 'callout',
  caption: 'caption1',
  overline: 'caption2',
  figure: 'title1',
  arabicVerse: 'body',
  arabicInline: 'body',
};

export function dynamicTypeRamp(variant: TypeStyleName): TextProps['dynamicTypeRamp'] {
  return Platform.OS === 'ios' ? dynamicTypeRamps[variant] : undefined;
}

/** A type style from tokens.json as a React Native text style (colour excluded). */
export function textStyle(variant: TypeStyleName, weight?: FontWeight): TextStyle {
  const t = typeStyles[variant];
  const style: TextStyle = {
    fontFamily: fontFace(t.family, weight ?? (t.fontWeight as FontWeight), t.italic),
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
  };
  // Times, counts and figures use tabular numerals (principles: Typography)
  if (variant === 'figure') style.fontVariant = ['tabular-nums'];
  // Overline is uppercase in Latin script only; Arabic text never uses this style
  if (variant === 'overline') style.textTransform = 'uppercase';
  if (t.family === 'arabic') style.writingDirection = 'rtl';
  return style;
}

/** Precomputed so components don't rebuild styles on every render. */
export const typography = Object.fromEntries(
  (Object.keys(typeStyles) as TypeStyleName[]).map((name) => [name, textStyle(name)])
) as Record<TypeStyleName, TextStyle>;
