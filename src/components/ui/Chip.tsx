import type { ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { useGlideSpot } from '@/components/glide/GlideRow';
import { makeStyles, size as sizes } from '@/theme';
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
  /** It opens something (a calendar, a field) and is no choice by itself, so gliding over a GlideRow never lets go on it. */
  opens?: boolean;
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
 * Where one of them is chosen, the row is a GlideRow: a finger can glide over
 * them, and the one it is on looks chosen, less the check, which would move the
 * others along under the finger.
 */
export function Chip({ children, icon, selected, defaultSelected = false, onChange, disabled = false, opens = false, accessibilityLabel, style }: ChipProps) {
  const styles = useStyles();
  const fade = usePressFade();
  const [on, setOn] = useControllable(selected, defaultSelected, onChange);
  const spot = useGlideSpot(on, disabled || opens ? null : () => setOn(true));
  const lit = spot.over || (on && !spot.passed);
  const fg = disabled ? 'inkDisabled' : lit ? 'accentInk' : 'ink';
  const glyph: IconName | undefined = on ? 'check' : icon;

  return (
    <Pressable
      accessibilityRole="togglebutton"
      accessibilityLabel={accessibilityLabel ?? (typeof children === 'string' ? children : undefined)}
      accessibilityState={{ checked: on, disabled }}
      {...ariaToggle(on)}
      disabled={disabled}
      hitSlop={{ top: SLOP, bottom: SLOP }}
      onLayout={spot.onLayout}
      onPress={() =>
        spot.press(() => {
          // A chip logs an intention: the light impact of logging (1-platforms.md: Haptics). In a row of choices it is felt on Android too
          if (!on) (spot.within ? haptics.land : haptics.light)();
          setOn(!on);
        })
      }
      style={(state) => [
        styles.chip,
        fade,
        lit && styles.selected,
        (state.pressed || (!disabled && isHovered(state))) && !on && !spot.passed && !spot.over && styles.pressed,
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
