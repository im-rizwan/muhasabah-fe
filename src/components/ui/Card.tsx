import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles } from '@/theme';
import { Text } from './Text';

export interface CardProps {
  children?: ReactNode;
  overline?: string;
  title?: string;
  /** A trailing control in the header. */
  action?: ReactNode;
  /** default (surface), raised (surface-raised), quiet (transparent). */
  tone?: 'default' | 'raised' | 'quiet';
  style?: StyleProp<ViewStyle>;
}

/** A grouped piece of content on a surface (web reference .mh-card). */
export function Card({ children, overline, title, action, tone = 'default', style }: CardProps) {
  const styles = useStyles();
  return (
    <View style={[styles.card, tone === 'raised' && styles.raised, tone === 'quiet' && styles.quiet, style]}>
      {overline || title || action ? (
        <View style={styles.head}>
          <View style={styles.headText}>
            {overline ? (
              <Text variant="overline" color="inkMuted" style={styles.overline}>
                {overline}
              </Text>
            ) : null}
            {title ? (
              <Text variant="title2" accessibilityRole="header">
                {title}
              </Text>
            ) : null}
          </View>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.line,
    borderRadius: t.radius.md,
    padding: t.space[6],
    gap: t.space[4],
  },
  raised: { backgroundColor: t.colors.surfaceRaised },
  quiet: { backgroundColor: 'transparent' },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: t.space[4] },
  headText: { flexShrink: 1 },
  overline: { marginBottom: t.space[1] },
}));
