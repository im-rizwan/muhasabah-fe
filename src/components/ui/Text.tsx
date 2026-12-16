import { forwardRef } from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import {
  dynamicTypeRamp,
  fontFace,
  typeStyles,
  typography,
  useTheme,
  type ColorName,
  type FontWeight,
  type TypeStyleName,
} from '@/theme';

export interface TextProps extends RNTextProps {
  /** A type style from tokens.json. Defaults to `body`. */
  variant?: TypeStyleName;
  /** A colour token. Defaults to `ink`; nested text inherits its parent's colour. */
  color?: ColorName;
  /** Weight override within the variant's family, e.g. 600 for an emphasised word. */
  weight?: FontWeight;
  align?: TextStyle['textAlign'];
  /** Tabular numerals, for times and counts. */
  tabular?: boolean;
}

/**
 * All text in the app. Scales with the system text size (Dynamic Type on iOS,
 * font scale on Android); line heights scale with it so diacritics never clip.
 */
export const Text = forwardRef<RNText, TextProps>(function Text(
  { variant = 'body', color, weight, align, tabular, style, ...rest },
  ref
) {
  const theme = useTheme();
  const isArabic = typeStyles[variant].family === 'arabic';
  const overrides: TextStyle = {};
  if (color) overrides.color = theme.colors[color];
  if (weight) {
    const t = typeStyles[variant];
    overrides.fontFamily = fontFace(t.family, weight, t.italic);
  }
  if (align) overrides.textAlign = align;
  if (tabular) overrides.fontVariant = ['tabular-nums'];

  return (
    <RNText
      ref={ref}
      dynamicTypeRamp={dynamicTypeRamp(variant)}
      // Screen readers switch to an Arabic voice for Arabic text (3-accessibility.md)
      accessibilityLanguage={isArabic ? 'ar' : undefined}
      style={[typography[variant], color ? undefined : { color: theme.colors.ink }, overrides, style]}
      {...rest}
    />
  );
});

/**
 * Inline emphasis inside a paragraph (`<strong>` in the designs): the same
 * family in 600 and `ink`, inheriting size and line height from its parent.
 */
export function Strong({ children, variant = 'body' }: { children: React.ReactNode; variant?: TypeStyleName }) {
  const theme = useTheme();
  const t = typeStyles[variant];
  return (
    <RNText style={{ fontFamily: fontFace(t.family, 600, t.italic), color: theme.colors.ink }}>{children}</RNText>
  );
}
