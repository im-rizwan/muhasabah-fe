import { forwardRef, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  View,
  type GestureResponderEvent,
  type Insets,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { makeStyles, size as sizes, typeStyles, useTheme, type Theme } from '@/theme';
import { RIPPLE_ON_ACCENT, RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';
import { Text } from './Text';
import { isHovered, usePressFade } from '@/components/web/hover';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'danger-quiet';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  children: ReactNode;
  /**
   * primary: once per view. danger: the final irreversible action only.
   * danger-quiet: red text, no fill, for a Remove or Delete at the bottom of an
   * edit sheet (one that confirms, or offers Undo). Default secondary.
   */
  variant?: ButtonVariant;
  /** lg for bottom-of-screen actions on phones. sm only where the design asks for it. */
  size?: ButtonSize;
  icon?: IconName;
  /** In-place loading: label kept, width held, presses ignored. */
  loading?: boolean;
  /** Full width. */
  block?: boolean;
  style?: StyleProp<ViewStyle>;
}

const HEIGHT: Record<ButtonSize, number> = {
  sm: sizes.controlSm,
  md: sizes.controlMd,
  lg: sizes.controlLg,
};

/** Extra hit area so every button reaches target-min (48) even when it draws smaller. */
function hitSlopFor(height: number): Insets | undefined {
  const extra = Math.max(0, (sizes.targetMin - height) / 2);
  return extra ? { top: extra, bottom: extra, left: 0, right: 0 } : undefined;
}

interface Palette {
  bg: string;
  bgPressed: string;
  fg: string;
  fgPressed: string;
  border: string;
  ripple: string;
}

function palette(theme: Theme, variant: ButtonVariant): Palette {
  const c = theme.colors;
  switch (variant) {
    case 'primary':
      return { bg: c.accent, bgPressed: c.accentPressed, fg: c.onAccent, fgPressed: c.onAccent, border: 'transparent', ripple: withAlpha(c.onAccent, RIPPLE_ON_ACCENT) };
    case 'danger':
      return { bg: c.danger, bgPressed: c.danger, fg: c.onDanger, fgPressed: c.onDanger, border: 'transparent', ripple: withAlpha(c.onDanger, RIPPLE_ON_ACCENT) };
    case 'danger-quiet':
      // .mh-btn--danger-quiet: danger text, danger-soft behind it while pressed
      return { bg: 'transparent', bgPressed: c.dangerSoft, fg: c.danger, fgPressed: c.danger, border: 'transparent', ripple: withAlpha(c.danger, RIPPLE_ON_SURFACE) };
    case 'quiet':
      return { bg: 'transparent', bgPressed: c.accentSoft, fg: c.accent, fgPressed: c.accentInk, border: 'transparent', ripple: withAlpha(c.accent, RIPPLE_ON_SURFACE) };
    case 'secondary':
    default:
      return { bg: c.surfaceRaised, bgPressed: c.surfaceSunken, fg: c.ink, fgPressed: c.ink, border: c.lineStrong, ripple: withAlpha(c.accent, RIPPLE_ON_SURFACE) };
  }
}

/**
 * The way to do something. Mirrors design-system/components/Button.md and the
 * web reference (.mh-btn): radius-sm on every platform, label style, a 20px
 * icon with space-2 gap, and an in-place loading state on surface-sunken.
 */
export const Button = forwardRef<View, ButtonProps>(function Button(
  { children, variant = 'secondary', size = 'md', icon, loading = false, block = false, disabled, style, onPress, ...rest },
  ref
) {
  const theme = useTheme();
  const styles = useStyles();
  const fade = usePressFade();
  const p = palette(theme, variant);
  const inactive = !!disabled || loading;
  const height = HEIGHT[size];

  const handlePress = (e: GestureResponderEvent) => {
    if (variant === 'primary' && Platform.OS === 'ios') haptics.light();
    onPress?.(e);
  };

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      hitSlop={hitSlopFor(height)}
      android_ripple={inactive ? undefined : { color: p.ripple, borderless: false }}
      onPress={handlePress}
      style={(state) => [
        styles.base,
        fade,
        size === 'sm' ? styles.sm : size === 'lg' ? styles.lg : styles.md,
        block && styles.block,
        { backgroundColor: state.pressed || (!inactive && isHovered(state)) ? p.bgPressed : p.bg, borderColor: p.border },
        disabled && !loading && styles.disabled,
        loading && styles.loading,
        style,
      ]}
      {...rest}
    >
      {(state) => {
        const fg = loading ? theme.colors.inkMuted : disabled ? theme.colors.inkDisabled : state.pressed || isHovered(state) ? p.fgPressed : p.fg;
        return (
          <>
            {loading ? <Spinner color={fg} /> : icon ? <Icon name={icon} size={sizes.iconSm} rawColor={fg} /> : null}
            <Text variant="label" align="center" style={[styles.label, size === 'lg' && styles.lgLabel, { color: fg }]} numberOfLines={undefined}>
              {children}
            </Text>
          </>
        );
      }}
    </Pressable>
  );
});

const useStyles = makeStyles((t) => ({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    gap: t.space[2],
    borderRadius: t.radius.sm,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sm: { minHeight: t.size.controlSm, paddingHorizontal: t.space[4] },
  md: { minHeight: t.size.controlMd, paddingHorizontal: t.space[5] },
  lg: { minHeight: t.size.controlLg, paddingHorizontal: t.space[6] },
  // Large text wraps inside the button, centred
  label: { flexShrink: 1 },
  // .mh-btn--lg sets body-size (16px) text on the label line height
  lgLabel: { fontSize: typeStyles.body.fontSize },
  block: { alignSelf: 'stretch' },
  disabled: { backgroundColor: t.colors.surfaceSunken, borderColor: 'transparent' },
  loading: { backgroundColor: t.colors.surfaceSunken, borderColor: 'transparent' },
}));
