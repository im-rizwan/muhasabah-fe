import type { ReactNode } from 'react';
import { View } from 'react-native';
import { makeStyles } from '@/theme';
import { Text } from './Text';

// .mh-field__input focus: a 2px focus-ring outline 1px outside the field.
export const FOCUS_RING_WIDTH = 2;
export const FOCUS_RING_GAP = 1;

interface FieldFrameProps {
  label: string;
  /** id for the label, so the control can be described by it. */
  nativeID?: string;
  helper?: string;
  error?: string;
  /** Content between the control and the help line (PasswordField requirements). */
  below?: ReactNode;
  children: ReactNode;
}

/**
 * Shared anatomy of every field (web reference .mh-field): a visible label,
 * the control, then one help line that turns into the error in `danger`.
 * Errors are announced when they appear.
 */
export function FieldFrame({ label, nativeID, helper, error, below, children }: FieldFrameProps) {
  const styles = useStyles();
  const help = error || helper;
  return (
    <View style={styles.field}>
      <Text variant="label" nativeID={nativeID}>
        {label}
      </Text>
      {children}
      {below}
      {help ? (
        <Text
          variant="caption"
          color={error ? 'danger' : 'inkMuted'}
          accessibilityLiveRegion={error ? 'polite' : 'none'}
          accessibilityRole={error ? 'alert' : undefined}
        >
          {help}
        </Text>
      ) : null}
    </View>
  );
}

/** The 2px ring drawn 1px outside a focused control, without moving layout. */
export function FocusRing({ visible, radius }: { visible: boolean; radius: number }) {
  const styles = useStyles();
  if (!visible) return null;
  const inset = -(FOCUS_RING_WIDTH + FOCUS_RING_GAP);
  return (
    <View
      pointerEvents="none"
      style={[styles.ring, { top: inset, left: inset, right: inset, bottom: inset, borderRadius: radius - inset }]}
    />
  );
}

const useStyles = makeStyles((t) => ({
  field: { gap: t.space[2], alignSelf: 'stretch' },
  ring: { position: 'absolute', borderWidth: FOCUS_RING_WIDTH, borderColor: t.colors.focusRing },
}));
