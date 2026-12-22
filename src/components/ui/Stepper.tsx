import { useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, TextInput, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { makeStyles, size as sizes, typography, useTheme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { plainDigits } from '@/utils/digits';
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
  /** The number is also a field: press it and type, for amounts too far away to step to. */
  typed?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

// .mh-stepper__value: at least 64px wide. __disc: control-sm (36) inside a target-min (48) button.
const VALUE_MIN_WIDTH = 64;
// Room for one digit of the figure, and for the caret and the padding around them.
const DIGIT_WIDTH = 11;
const DIGITS_ROOM = 28;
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
  const n = (signed && v > 0 ? '+' : '') + v.toLocaleString('en-GB').replace('-', MINUS_SIGN);
  return suffix ? `${n} ${suffix}` : n;
}

/**
 * Changes a count or an amount one step at a time: 48pt − and + buttons either
 * side of the value. A button turns off at `min` or `max`, and the new value
 * is read out when it changes. With `typed` the value can be typed too.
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
  typed = false,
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
      {typed && !disabled ? (
        <TypedValue label={label} value={v} onChange={setV} min={min} max={max} suffix={suffix} hint={spoken(v)} />
      ) : (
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
      )}
      {button('more')}
    </View>
  );
}

/**
 * The number as a field, on a hairline so it looks like one. Pressing it
 * selects what's there, so typing replaces it. The amount follows each digit:
 * what shows is what will be saved, never more than `max`.
 */
function TypedValue({ label, value, onChange, min, max, suffix, hint }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; suffix?: string; hint: string }) {
  const theme = useTheme();
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const field = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  // What was typed, kept only while it still stands for the value: an emptied field
  // stays empty, and − and + show at once even with the keyboard up
  const [text, setText] = useState<string | null>(null);
  const shown = text !== null && clamp(Number(text)) === value ? text : String(value);
  const type = (raw: string) => {
    // Whole amounts: "5.5" pasted or typed on a keyboard is 5, never 55
    const digits = plainDigits(raw).split(/[.٫]/)[0]!.replace(/\D/g, '');
    const n = Math.min(max, Number(digits));
    setText(digits ? String(n) : '');
    onChange(clamp(n));
  };
  return (
    <View style={styles.typed}>
      <TextInput
        ref={field}
        accessibilityLabel={label}
        accessibilityHint={hint}
        value={shown}
        onChangeText={type}
        onFocus={() => {
          setFocused(true);
          // iOS can miss selectTextOnFocus for a field that was tapped: typing must replace, not add digits
          if (Platform.OS === 'ios') requestAnimationFrame(() => field.current?.setSelection?.(0, shown.length));
        }}
        onBlur={() => {
          setFocused(false);
          setText(null);
        }}
        selectTextOnFocus
        hitSlop={(sizes.targetMin - sizes.controlSm) / 2}
        keyboardType="number-pad"
        inputMode="numeric"
        returnKeyType="done"
        selectionColor={theme.colors.accent}
        cursorColor={theme.colors.accent}
        keyboardAppearance={theme.isDark ? 'dark' : 'light'}
        style={[styles.input, focused && styles.inputFocused, { width: Math.max(suffix ? 0 : VALUE_MIN_WIDTH, shown.length * DIGIT_WIDTH * Math.max(1, fontScale) + DIGITS_ROOM) }]}
      />
      {suffix ? <Text variant="headline">{suffix}</Text> : null}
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
  typed: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], minWidth: VALUE_MIN_WIDTH },
  input: {
    ...typography.headline,
    // A fixed lineHeight misplaces single-line text on iOS (as in TextField)
    lineHeight: Platform.OS === 'ios' ? undefined : typography.headline.lineHeight,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    color: t.colors.ink,
    // As tall as the discs beside it, so the line sits close under the number; hitSlop makes up the 48
    minHeight: t.size.controlSm,
    paddingVertical: 0,
    paddingHorizontal: t.space[1],
    borderBottomWidth: 1,
    borderBottomColor: t.colors.lineStrong,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  inputFocused: { borderBottomWidth: 2, borderBottomColor: t.colors.focusRing },
}));
