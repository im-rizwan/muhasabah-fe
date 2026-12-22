import { View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, typeStyles, useTheme, type ColorName, type Theme } from '@/theme';
import { Text } from './Text';

export type AvatarSize = 'sm' | 'md' | 'lg';
export type AvatarTone = 'teal' | 'dawn' | 'neutral';

export interface AvatarProps {
  /** The person's name; the initials are taken from it. */
  name: string;
  /** sm 32 inline, md 48 in lists, lg 56 on account and settings screens. Default md. */
  size?: AvatarSize;
  /** Give each family member a steady tone. Default teal. */
  tone?: AvatarTone;
  /** Accessible name, when the avatar stands alone without the name beside it. Otherwise hidden. */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

// .mh-avatar: 48px at the default size (md), 32px sm, 56px lg; text 16 / 13 / 18 in 600.
// The README lists md as 40px, but the web reference draws it at 48 (and MemberSwitcher
// uses that size), so 48 it is.
export const AVATAR_SIZE: Record<AvatarSize, number> = { sm: 32, md: 48, lg: 56 };
const FONT: Record<AvatarSize, { fontSize: number; lineHeight: number }> = {
  sm: { fontSize: typeStyles.caption.fontSize, lineHeight: typeStyles.caption.lineHeight },
  md: { fontSize: typeStyles.body.fontSize, lineHeight: typeStyles.body.lineHeight },
  lg: { fontSize: typeStyles.headline.fontSize, lineHeight: typeStyles.headline.lineHeight },
};
// Initials sit in a fixed circle, so they grow with the text size only so far.
const MAX_FONT_SCALE = 1.2;

/** Up to two initials, from the first letters of the first two words. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return words
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? '')
    .join('')
    .toUpperCase();
}

export function avatarColors(theme: Theme, tone: AvatarTone): { bg: string; fg: ColorName } {
  const c = theme.colors;
  switch (tone) {
    case 'dawn':
      return { bg: c.dawnSoft, fg: 'ink' };
    case 'neutral':
      return { bg: c.surfaceSunken, fg: 'ink' };
    case 'teal':
    default:
      return { bg: c.accentSoft, fg: 'accentInk' };
  }
}

/** Initials in a circle for the person or a family member. There are no photos. */
export function Avatar({ name, size = 'md', tone = 'teal', label, style }: AvatarProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { bg, fg } = avatarColors(theme, tone);
  const d = AVATAR_SIZE[size];
  const a11y = label
    ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: label }
    : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

  return (
    <View style={[styles.circle, { width: d, height: d, backgroundColor: bg }, style]} {...a11y}>
      <Text weight={600} color={fg} style={FONT[size]} maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1}>
        {initials(name)}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  circle: {
    flexShrink: 0,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
}));
