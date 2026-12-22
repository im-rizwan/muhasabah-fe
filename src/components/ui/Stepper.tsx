import { AccessibilityInfo, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { makeStyles, size as sizes, useTheme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { Icon } from './Icon';
import { Text } from './Text';
import { useControllable } from './useControllable';

export interface StepperProps {
  /** What is counted ("Verses"); also the accessible name of the group and its buttons. */
  label: string;
  /** Controlled value. Leave out and use `defaultValue` to let the stepper keep its own. */
  value?: number;
  /** Defaults to `min`. */
  defaultValue?: number;
  onChange?: (value: number) => void;
  /** 1 by default. Match how people think: 1 verse, 15 minutes, 5 minutes. */
  step?: number;
  /** 0 by default. */
  min?: number;
  max?: number;
  /** Spoken unit for one: "minute". */
  unit?: string;
  /** Spoken unit for any other amount: "minutes". Defaults to `unit` with an "s". */
  unitPlural?: string;
  /** Shown after the value: "min". */
  suffix?: string;
  /** Button names, "fewer" (or "less" for steps over one) and "more" by default; "earlier" / "later" for times. */
  lessWord?: string;
  moreWord?: string;
  /** An offset: shows + and − and tints the value once it isn't zero. */
  signed?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

// .mh-stepper__value: at least 64px wide. __disc: control-sm (36) inside a target-min (48) button.
const VALUE_MIN_WIDTH = 64;
const MINUS_SIGN = '−';
// The handoff's minus.svg; icons.generated.ts doesn't carry it yet.
const MINUS_PATH = 'M5 12h14';

function MinusGlyph({ color }: { color: string }) {
  return (
    <Svg width={sizes.iconSm} height={sizes.iconSm} viewBox="0 0 24 24" fill="none" {...decorativeSvgProps}>
      <Path d={MINUS_PATH} stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** "+5 min", "−10 min", "3". */
export function formatStepperValue(v: number, signed?: boolean, suffix?: string): string {
  const n = (signed && v > 0 ? '+' : '') + String(v).replace('-', MINUS_SIGN);
  return suffix ? `${n} ${suffix}` : n;
}

/**
 * Changes a count or an amount one step at a time: 48pt − and + buttons either
 * side of the value. A button turns off at `min` or `max`, and the new value
 * is read out when it changes.
 */
export function Stepper({
  label,
  value,
  defaultValue,
  onChange,
  step = 1,
  min = 0,
  max = Infinity,
  unit,
  unitPlural,
  suffix,
  lessWord,
  moreWord = 'more',
  signed = false,
  disabled = false,
  style,
}: StepperProps) {
  const theme = useTheme();
  const styles = useStyles();
  const [v, setV] = useControllable(value, defaultValue ?? min, onChange);
  // "1 minute", "+10 minutes", "0 minutes": singular only for one.
  const unitFor = (n: number) => (unit ? ` ${Math.abs(n) === 1 ? unit : (unitPlural ?? `${unit}s`)}` : '');
  const amount = `${step === 1 ? 'one' : String(step)}${unitFor(step)}`;
  const less = lessWord ?? (step === 1 ? 'fewer' : 'less');
  const shown = formatStepperValue(v, signed, suffix);
  // Read out with the spoken unit ("15 minutes"), falling back to the suffix.
  const spoken = (n: number) => `${signed && n > 0 ? '+' : ''}${n}${unit ? unitFor(n) : suffix ? ` ${suffix}` : ''}`;
  const changed = signed && v !== 0;

  const go = (next: number) => {
    haptics.selection();
    setV(next);
    AccessibilityInfo.announceForAccessibility(spoken(next));
  };

  const button = (kind: 'less' | 'more') => {
    const atEnd = kind === 'less' ? v <= min : v >= max;
    const off = disabled || atEnd;
    const next = kind === 'less' ? Math.max(min, v - step) : Math.min(max, v + step);
    const fg = off ? theme.colors.inkDisabled : theme.colors.ink;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${amount} ${kind === 'less' ? less : moreWord}`}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => go(next)}
        android_ripple={off ? undefined : { color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE), borderless: true }}
        style={styles.button}
      >
        {({ pressed }) => (
          <View style={[styles.disc, pressed && styles.discPressed, off && styles.discOff]}>
            {kind === 'less' ? <MinusGlyph color={fg} /> : <Icon name="plus" size={sizes.iconSm} rawColor={fg} />}
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <View accessibilityLabel={label} role="group" style={[styles.row, style]}>
      {button('less')}
      <Text
        variant="headline"
        tabular
        align="center"
        color={disabled ? 'inkDisabled' : changed ? 'accentInk' : 'ink'}
        accessibilityLabel={`${label}: ${spoken(v)}`}
        style={styles.value}
      >
        {shown}
      </Text>
      {button('more')}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  button: { width: t.size.targetMin, height: t.size.targetMin, alignItems: 'center', justifyContent: 'center' },
  disc: {
    width: t.size.controlSm,
    height: t.size.controlSm,
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.line,
    backgroundColor: t.colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discPressed: { backgroundColor: t.colors.surfaceSunken },
  discOff: { backgroundColor: t.colors.surfaceSunken, borderColor: 'transparent' },
  value: { minWidth: VALUE_MIN_WIDTH },
}));
