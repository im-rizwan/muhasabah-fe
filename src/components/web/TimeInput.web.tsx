import { useId, useState, type CSSProperties } from 'react';
import { View } from 'react-native';
import { FieldFrame } from '@/components/ui/FieldFrame';
import { fontFace, typography, useTheme } from '@/theme';
import type { TimeInputProps } from './TimeInput';

export type { TimeInputProps } from './TimeInput';

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * A time field on the web: the browser's own time input (keyboard entry,
 * arrow keys, and the browser's picker), drawn as the design's TextField
 * (label above, surface-raised box, line-strong border, radius-sm, the 2px
 * focus ring, danger border and help on error). It reports only whole, valid
 * "HH:MM" times, in 24-hour form whatever the browser shows.
 */
export function TimeInput({ label, value, onChange, helper, error, autoFocus }: TimeInputProps) {
  const theme = useTheme();
  const id = useId();
  const [focused, setFocused] = useState(false);
  const body = typography.body;
  const style: CSSProperties = {
    boxSizing: 'border-box',
    width: '100%',
    minHeight: (body.lineHeight as number) + 22,
    padding: `10px ${theme.space[4]}px`,
    fontFamily: fontFace('sans', 400),
    fontSize: body.fontSize,
    lineHeight: `${body.lineHeight}px`,
    fontVariantNumeric: 'tabular-nums',
    color: theme.colors.ink,
    backgroundColor: theme.colors.surfaceRaised,
    border: `1px solid ${error ? theme.colors.danger : focused ? theme.colors.focusRing : theme.colors.lineStrong}`,
    borderRadius: theme.radius.sm,
    outline: focused ? `2px solid ${theme.colors.focusRing}` : 'none',
    outlineOffset: 1,
    colorScheme: theme.isDark ? 'dark' : 'light',
    appearance: 'none',
  };
  return (
    <FieldFrame label={label} helper={helper} error={error}>
      <View>
        <input
          id={id}
          type="time"
          aria-label={label}
          aria-invalid={!!error || undefined}
          value={HHMM.test(value) ? value : ''}
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            const next = e.currentTarget.value.slice(0, 5);
            // A cleared field reports '' so the screen can't save the time it held before
            if (next === '' || HHMM.test(next)) onChange(next);
          }}
          style={style}
        />
      </View>
    </FieldFrame>
  );
}
