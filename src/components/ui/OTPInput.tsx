import { forwardRef, Fragment, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { makeStyles, textStyle, useTheme } from '@/theme';
import { Text } from './Text';

export interface OTPInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Fires when the last digit lands: submit then. */
  onComplete?: (code: string) => void;
  /** Plain words. Digits are kept so they can be checked. */
  error?: string;
  /** While verifying, or when entering is paused. */
  disabled?: boolean;
  length?: number;
  /** Accessible name. Default "Verification code". */
  label?: string;
  /** Draws the focused state in static previews. */
  showFocus?: boolean;
  autoFocus?: boolean;
}

export interface OTPInputHandle {
  focus(): void;
  blur(): void;
}

// .mh-otp__box: 60px tall, 26/32 medium tabular digits.
const BOX_HEIGHT = 60;
const DIGIT_SIZE = 26;
const DIGIT_LINE = 32;
// .mh-otp__gap: an 8x2 dash between the two groups of three.
const GROUP_GAP_WIDTH = 8;
const GROUP_GAP_HEIGHT = 2;
// .mh-otp__caret: 2x28, blinking every 1.1s.
const CARET_WIDTH = 2;
const CARET_HEIGHT = 28;
const CARET_BLINK_MS = 1100;

/**
 * Six boxes for a one-time code over one real input, so paste, autofill from
 * Mail or Messages, the number pad and screen readers all work.
 */
export const OTPInput = forwardRef<OTPInputHandle, OTPInputProps>(function OTPInput(
  { value, onChange, onComplete, error, disabled, length = 6, label = 'Verification code', showFocus, autoFocus },
  ref
) {
  const theme = useTheme();
  const styles = useStyles();
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const digits = value.replace(/\D/g, '').slice(0, length);
  const focusVisible = (focused || !!showFocus) && !disabled;

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
    blur: () => inputRef.current?.blur(),
  }));

  const handleChange = (text: string) => {
    const next = text.replace(/\D/g, '').slice(0, length);
    onChange(next);
    if (next.length === length && next !== digits) onComplete?.(next);
  };

  const activeIndex = Math.min(digits.length, length - 1);
  const boxes = Array.from({ length }, (_, i) => {
    const char = digits[i] ?? '';
    const active = focusVisible && i === activeIndex && !(digits.length === length && i !== length - 1);
    return (
      <Fragment key={i}>
        <View
          style={[
            styles.box,
            char ? styles.filled : undefined,
            active && styles.active,
            !!error && styles.error,
            disabled && styles.disabled,
          ]}
        >
          {char ? (
            <Text style={[styles.digit, disabled && { color: theme.colors.inkMuted }]}>{char}</Text>
          ) : active ? (
            <Caret />
          ) : null}
        </View>
        {length === 6 && i === 2 ? <View style={styles.groupGap} /> : null}
      </Fragment>
    );
  });

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => inputRef.current?.focus()}
        disabled={disabled}
        accessible={false}
        style={styles.boxes}
      >
        {boxes}
        <TextInput
          ref={inputRef}
          value={digits}
          onChangeText={handleChange}
          editable={!disabled}
          autoFocus={autoFocus}
          maxLength={length}
          keyboardType="number-pad"
          inputMode="numeric"
          textContentType="oneTimeCode"
          autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
          importantForAutofill="yes"
          caretHidden
          contextMenuHidden={false}
          accessibilityLabel={label}
          accessibilityHint={error}
          accessibilityValue={{ text: digits ? digits.split('').join(' ') : 'empty' }}
          accessibilityState={{ disabled: !!disabled }}
          keyboardAppearance={theme.isDark ? 'dark' : 'light'}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={styles.hiddenInput}
        />
      </Pressable>
      {error ? (
        <Text variant="caption" color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
});

function Caret() {
  const theme = useTheme();
  const styles = useStyles();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (theme.reduceMotion) return undefined;
    // steps(1) blink: visible for half the cycle, hidden for the other half
    opacity.value = withRepeat(
      withSequence(withTiming(1, { duration: CARET_BLINK_MS / 2 }), withTiming(0, { duration: 0 }), withTiming(0, { duration: CARET_BLINK_MS / 2 }), withTiming(1, { duration: 0 })),
      -1
    );
    return () => cancelAnimation(opacity);
  }, [theme.reduceMotion, opacity]);
  const blink = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.caret, blink]} />;
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: t.space[2], alignSelf: 'stretch' },
  boxes: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  box: {
    flex: 1,
    minWidth: 0,
    height: BOX_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: t.colors.lineStrong,
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.surfaceRaised,
  },
  filled: { borderColor: t.colors.inkMuted },
  // A 1px border plus a 1px focus-ring shadow reads as a 2px ring
  active: { borderColor: t.colors.focusRing, borderWidth: 2 },
  error: { borderColor: t.colors.danger },
  disabled: { backgroundColor: t.colors.surfaceSunken, borderColor: t.colors.line },
  digit: {
    ...textStyle('figure'),
    fontSize: DIGIT_SIZE,
    lineHeight: DIGIT_LINE,
    letterSpacing: 0,
    color: t.colors.ink,
  },
  groupGap: {
    width: GROUP_GAP_WIDTH,
    height: GROUP_GAP_HEIGHT,
    borderRadius: 1,
    backgroundColor: t.colors.lineStrong,
  },
  caret: { width: CARET_WIDTH, height: CARET_HEIGHT, backgroundColor: t.colors.accent },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Nothing of it is seen. With none at all, neither VoiceOver nor TalkBack finds the field, and an iPhone gives it no touch, so no Paste either
    opacity: 0.02,
    color: 'transparent',
  },
}));
