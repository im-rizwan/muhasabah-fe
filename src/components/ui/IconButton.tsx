import { Pressable, type PressableProps } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { Icon, type IconName } from './Icon';
import { isHovered, usePressFade } from '@/components/web/hover';

export interface IconButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  icon: IconName;
  /** Required: the accessible name. */
  label: string;
  variant?: 'quiet' | 'soft' | 'accent';
}

// .mh-iconbtn--soft draws a 36px disc; the hit area stays at target-min.
const SOFT_SIZE = 36;

/** An icon-only action (close, more). Always 48pt to touch, always labelled. */
export function IconButton({ icon, label, variant = 'quiet', ...rest }: IconButtonProps) {
  const theme = useTheme();
  const styles = useStyles();
  const fade = usePressFade();
  const fg = variant === 'accent' ? 'onAccent' : variant === 'soft' ? 'ink' : 'inkMuted';
  const slop = variant === 'soft' ? (theme.size.targetMin - SOFT_SIZE) / 2 : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={slop}
      android_ripple={{ color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE), borderless: true }}
      style={(state) => [
        styles.base,
        fade,
        variant === 'soft' && styles.soft,
        variant === 'accent' && styles.accent,
        (state.pressed || (!rest.disabled && isHovered(state))) && variant === 'quiet' && styles.quietPressed,
      ]}
      {...rest}
    >
      <Icon name={icon} color={fg} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  base: {
    width: t.size.targetMin,
    height: t.size.targetMin,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soft: { width: SOFT_SIZE, height: SOFT_SIZE, backgroundColor: t.colors.surfaceSunken },
  accent: { backgroundColor: t.colors.accent },
  quietPressed: { backgroundColor: t.colors.surfaceSunken },
}));
