import { memo } from 'react';
import { I18nManager, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { size as sizes, useTheme, type ColorName } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { iconPaths, type IconName } from './icons.generated';

export type { IconName };

export interface IconProps {
  name: IconName;
  /** 20 inside buttons, chips and rows; 24 default (icon-md); 28 in empty states. */
  size?: number;
  /** Colour token; defaults to `ink`. Ignored when `rawColor` is set. */
  color?: ColorName;
  /** A resolved colour, for icons that inherit their parent's text colour. */
  rawColor?: string;
  /** Give a label only when the icon carries meaning on its own; otherwise it is hidden from assistive tech. */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

// Directional icons mirror in right-to-left layouts; clocks, checks and the book do not.
const DIRECTIONAL = new Set<IconName>(['chevron-left', 'chevron-right']);

/** A line icon from the Muhasabah set: 24px grid, 1.5 stroke, round caps and joins. */
export const Icon = memo(function Icon({ name, size = sizes.iconMd, color = 'ink', rawColor, label, style }: IconProps) {
  const theme = useTheme();
  const stroke = rawColor ?? theme.colors[color];
  const mirror = I18nManager.isRTL && DIRECTIONAL.has(name);
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      // Icons keep their size in rows whose text wraps
      style={[{ flexShrink: 0 }, mirror ? { transform: [{ scaleX: -1 }] } : undefined, style]}
      {...(label ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: label } : decorativeSvgProps)}
    >
      <Path d={iconPaths[name]} stroke={stroke} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
});
