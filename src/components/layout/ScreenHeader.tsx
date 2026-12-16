import type { ReactNode } from 'react';
import { View } from 'react-native';
import { makeStyles } from '@/theme';
import { Text } from '../ui/Text';

export interface ScreenHeaderProps {
  overline?: string;
  title: string;
  /** Plain text or Text with nested Strong / InlineLink. */
  body?: ReactNode;
  align?: 'left' | 'center';
}

/** Overline, title-1 and an ink-muted body, space-2 apart (every auth screen's header). */
export function ScreenHeader({ overline, title, body, align = 'left' }: ScreenHeaderProps) {
  const styles = useStyles();
  const textAlign = align === 'center' ? 'center' : undefined;
  return (
    <View style={styles.header}>
      {overline ? (
        <Text variant="overline" color="inkMuted" align={textAlign}>
          {overline}
        </Text>
      ) : null}
      <Text variant="title1" accessibilityRole="header" align={textAlign}>
        {title}
      </Text>
      {body ? (
        <Text color="inkMuted" align={textAlign}>
          {body}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  header: { gap: t.space[2] },
}));
