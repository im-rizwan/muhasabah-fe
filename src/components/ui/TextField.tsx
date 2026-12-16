import { forwardRef, useId, useState, type ReactNode } from 'react';
import { Platform, TextInput, View, type TextInputProps } from 'react-native';
import { makeStyles, typography, useTheme } from '@/theme';
import { FieldFrame, FocusRing } from './FieldFrame';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'editable'> {
  /** Always visible; never rely on the placeholder alone. */
  label: string;
  helper?: string;
  /** Phrased as help: what will work, never "Invalid input". */
  error?: string;
  /** Shown as entered but not editable (while a form submits). */
  readOnly?: boolean;
  /** Not editable. Drawn like a normal field (screen 48); the form's button shows the state. */
  disabled?: boolean;
  /** Draws the focused state, for static previews. */
  showFocus?: boolean;
  /** A control at the end of the input, e.g. the password reveal toggle. */
  trailing?: ReactNode;
  /** Content between the input and the help line. */
  below?: ReactNode;
}

// .mh-field__input: 10px vertical padding inside a 1px border, body text.
const INPUT_PADDING_Y = 10;
const BORDER = 1;
// .mh-field__input--trail leaves 52px for the reveal toggle.
export const TRAILING_SPACE = 52;

export const TextField = forwardRef<TextInput, TextFieldProps>(function TextField(
  { label, helper, error, readOnly, disabled, showFocus, trailing, below, onFocus, onBlur, ...input },
  ref
) {
  const theme = useTheme();
  const styles = useStyles();
  const labelId = useId();
  const [focused, setFocused] = useState(false);
  const ringVisible = (focused || !!showFocus) && !disabled && !readOnly;

  return (
    <FieldFrame label={label} nativeID={labelId} helper={helper} error={error} below={below}>
      <View>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityLabelledBy={Platform.OS === 'android' ? labelId : undefined}
          accessibilityHint={error || helper}
          accessibilityState={{ disabled: !!disabled }}
          aria-invalid={!!error}
          editable={!readOnly && !disabled}
          placeholderTextColor={theme.colors.inkMuted}
          selectionColor={theme.colors.accent}
          cursorColor={theme.colors.accent}
          keyboardAppearance={theme.isDark ? 'dark' : 'light'}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            trailing ? styles.withTrailing : undefined,
            ringVisible && styles.focused,
            !!error && styles.error,
          ]}
          {...input}
        />
        <FocusRing visible={ringVisible} radius={theme.radius.sm} />
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </View>
    </FieldFrame>
  );
});

const useStyles = makeStyles((t) => ({
  input: {
    ...typography.body,
    // A fixed lineHeight misplaces single-line text on iOS; the min height keeps the box
    lineHeight: Platform.OS === 'ios' ? undefined : typography.body.lineHeight,
    minHeight: (typography.body.lineHeight as number) + INPUT_PADDING_Y * 2 + BORDER * 2,
    paddingVertical: INPUT_PADDING_Y,
    paddingHorizontal: t.space[4],
    color: t.colors.ink,
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: BORDER,
    borderColor: t.colors.lineStrong,
    borderRadius: t.radius.sm,
  },
  withTrailing: { paddingRight: TRAILING_SPACE },
  focused: { borderColor: t.colors.focusRing },
  error: { borderColor: t.colors.danger },
  trailing: { position: 'absolute', right: 2, top: 0, bottom: 0, justifyContent: 'center' },
}));
