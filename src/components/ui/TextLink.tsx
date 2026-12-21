import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { makeStyles, size as sizes, type TypeStyleName } from '@/theme';
import { Text } from './Text';
import { isHovered } from '@/components/web/hover';

export interface TextLinkProps {
  children: ReactNode;
  onPress: () => void;
  /** 600, like the footer "Sign in"; default inherits the variant weight. */
  strong?: boolean;
  accessibilityHint?: string;
}

/**
 * A link inside running text ("Already have an account? Sign in"): accent and
 * underlined, as `a` is in the screen HTML. Nest it inside a Text.
 */
export function InlineLink({ children, onPress, strong, accessibilityHint }: TextLinkProps) {
  const styles = useStyles();
  return (
    <Text
      accessibilityRole="link"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      color="accent"
      weight={strong ? 600 : undefined}
      style={styles.underline}
      suppressHighlighting={false}
    >
      {children}
    </Text>
  );
}

export interface LinkButtonProps extends TextLinkProps {
  variant?: TypeStyleName;
  /** Visual minimum height; the hit area is always at least target-min. */
  minHeight?: number;
  align?: 'auto' | 'left' | 'right' | 'center';
  /** Underlined like a web link (screen 26's "Forgot password?"). */
  underline?: boolean;
}

/**
 * A standalone text link, like "Forgot password?" under the password field
 * (min 32 tall, 48 to touch).
 */
export function LinkButton({ children, onPress, strong, accessibilityHint, variant = 'label', minHeight = sizes.targetMin, align, underline }: LinkButtonProps) {
  const styles = useStyles();
  const slop = Math.max(0, (sizes.targetMin - minHeight) / 2);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      hitSlop={{ top: slop, bottom: slop }}
      style={[styles.button, { minHeight }]}
    >
      {(state) => (
        <Text
          variant={variant}
          color={state.pressed || isHovered(state) ? 'accentPressed' : 'accent'}
          weight={strong ? 600 : undefined}
          align={align}
          style={underline ? styles.underline : undefined}
        >
          {children}
        </Text>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles(() => ({
  underline: { textDecorationLine: 'underline' },
  button: { justifyContent: 'center' },
}));
