import { forwardRef, useId, useState } from 'react';
import { Platform, TextInput, View, type TextInputProps } from 'react-native';
import { makeStyles, typography, useTheme } from '@/theme';
import { FocusRing } from './FieldFrame';
import { Icon } from './Icon';
import { Text } from './Text';

export interface ReflectionFieldProps extends Omit<TextInputProps, 'style' | 'multiline'> {
  /** One open, warm question in title-2 serif: "Where did you feel close to Allah today?" */
  prompt: string;
  /** A line under the prompt, e.g. "A sentence is enough." */
  hint?: string;
  /** Defaults to "Only you can see this." Always visible while someone writes. */
  privacyNote?: string;
  /** The autosave caption at the end of the privacy line, e.g. "Saved just now". */
  status?: string;
  /** Not editable (while it loads). */
  disabled?: boolean;
}

export const DEFAULT_PRIVACY_NOTE = 'Only you can see this.';

// .mh-reflect__hint: 15/22. .mh-reflect__input: at least 168px tall. Lock icon 16px.
const HINT_TEXT = 15;
const HINT_LINE = 22;
const INPUT_MIN_HEIGHT = 168;
const LOCK_SIZE = 16;
const BORDER = 1;

/**
 * The heart of the app: a private, generous writing space under a serif
 * prompt, in body-lg. No word counts, no limits, no scores; a blank reflection
 * is fine. The field fills its container up to the reading measure.
 */
export const ReflectionField = forwardRef<TextInput, ReflectionFieldProps>(function ReflectionField(
  { prompt, hint, privacyNote = DEFAULT_PRIVACY_NOTE, status, disabled, editable, onFocus, onBlur, ...input },
  ref
) {
  const theme = useTheme();
  const styles = useStyles();
  const promptId = useId();
  const [focused, setFocused] = useState(false);
  const inactive = !!disabled || editable === false;
  const ringVisible = focused && !inactive;

  return (
    <View style={styles.field}>
      <Text variant="title2" nativeID={promptId}>
        {prompt}
      </Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <View>
        <TextInput
          ref={ref}
          multiline
          accessibilityLabel={prompt}
          accessibilityLabelledBy={Platform.OS === 'android' ? promptId : undefined}
          accessibilityHint={[hint, privacyNote].filter(Boolean).join(' ')}
          accessibilityState={{ disabled: inactive }}
          editable={!inactive}
          textAlignVertical="top"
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
          style={[styles.input, ringVisible && styles.focused, inactive && styles.inactive]}
          {...input}
        />
        <FocusRing visible={ringVisible} radius={theme.radius.md} />
      </View>
      <View style={styles.foot}>
        <Icon name="lock" size={LOCK_SIZE} color="inkMuted" />
        <Text variant="caption" color="inkMuted" style={styles.privacy}>
          {privacyNote}
        </Text>
        {status ? (
          <Text variant="caption" color="inkMuted" accessibilityLiveRegion="polite" style={styles.status}>
            {status}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  field: { alignSelf: 'stretch', width: '100%', maxWidth: t.layout.readingMax, gap: t.space[3] },
  hint: { fontSize: HINT_TEXT, lineHeight: HINT_LINE, color: t.colors.inkMuted },
  input: {
    ...typography.bodyLg,
    minHeight: INPUT_MIN_HEIGHT,
    paddingVertical: t.space[4],
    paddingHorizontal: t.space[5],
    color: t.colors.ink,
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: BORDER,
    borderColor: t.colors.line,
    borderRadius: t.radius.md,
  },
  focused: { borderColor: t.colors.focusRing },
  inactive: { color: t.colors.inkMuted, backgroundColor: t.colors.surfaceSunken },
  foot: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.space[2] },
  privacy: { flexShrink: 1 },
  status: { marginLeft: 'auto' },
}));
