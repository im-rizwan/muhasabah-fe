import type { ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, size as sizes, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useControllable } from './useControllable';
import { isHovered, usePressFade } from '@/components/web/hover';
import { ariaToggle } from '@/components/web/aria';

export interface ChipProps {
  /** One to four words: "Read a page", "Walk after Asr". */
  children: ReactNode;
  icon?: IconName;
  /** Controlled state. Leave out and use `defaultSelected` to let the chip keep its own. */
  selected?: boolean;
  defaultSelected?: boolean;
  onChange?: (selected: boolean) => void;
  disabled?: boolean;
  /** An accessible name when `children` isn't plain text. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

// .mh-chip .mh-icon: 18px, pulled 4px towards the edge.
const CHIP_ICON = 18;
const ICON_PULL = -4;
// Room above and below a name that wraps to a second line.
const LABEL_ROOM = 6;
// control-sm draws 36; the hit area reaches target-min (48).
const SLOP = (sizes.targetMin - sizes.controlSm) / 2;

/**
 * A small toggle for intentions, tags and filters. Selected chips gain a check,
 * an `accent-soft` fill and an `accent` border, so selection never relies on
 * colour alone. Lay chips out in a wrapping row; never scroll them sideways.
 */
export function Chip({ children, icon, selected, defaultSelected = false, onChange, disabled = false, accessibilityLabel, style }: ChipProps) {
  const theme = useTheme();
  const styles = useStyles();
  const fade = usePressFade();
  const [on, setOn] = useControllable(selected, defaultSelected, onChange);
  const fg = disabled ? 'inkDisabled' : on ? 'accentInk' : 'ink';
  const glyph: IconName | undefined = on ? 'check' : icon;

  return (
    <Pressable
      accessibilityRole="togglebutton"
      accessibilityLabel={accessibilityLabel ?? (typeof children === 'string' ? children : undefined)}
      accessibilityState={{ checked: on, disabled }}
      {...ariaToggle(on)}
      disabled={disabled}
      hitSlop={{ top: SLOP, bottom: SLOP }}
      onPress={() => {
        // A chip logs an intention: the light impact of logging (1-platforms.md: Haptics)
        if (!on) haptics.light();
        setOn(!on);
      }}
      android_ripple={disabled ? undefined : { color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE) }}
      style={(state) => [
        styles.chip,
        fade,
        on && styles.selected,
        (state.pressed || (!disabled && isHovered(state))) && !on && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {glyph ? <Icon name={glyph} size={CHIP_ICON} color={fg} style={styles.icon} /> : null}
      <Text variant="label" color={fg} style={styles.label}>
        {children}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    // A long name wraps inside its chip; it never pushes the chip off the screen
    maxWidth: '100%',
    gap: t.space[1],
    minHeight: t.size.controlSm,
    paddingVertical: LABEL_ROOM,
    paddingHorizontal: t.space[4],
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.lineStrong,
    backgroundColor: t.colors.surfaceRaised,
    overflow: 'hidden',
  },
  selected: { backgroundColor: t.colors.accentSoft, borderColor: t.colors.accent },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  disabled: { borderColor: t.colors.line },
  icon: { marginStart: ICON_PULL },
  label: { flexShrink: 1 },
}));
