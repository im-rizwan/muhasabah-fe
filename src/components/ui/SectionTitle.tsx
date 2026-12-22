import type { ReactNode } from 'react';
import { View } from 'react-native';
import { makeStyles } from '@/theme';
import { Text } from './Text';

export interface SectionTitleProps {
  children: string;
  /** Quiet words at the end of the line, e.g. "2 of 5". */
  note?: string;
  /** A quiet control at the end of the line, e.g. a small Add button. */
  action?: ReactNode;
}

/**
 * The one heading over a card, a list or a group of controls: sentence case,
 * label size in 600, inset to line up with the words inside the card. Screens
 * use it for every section, so a page has a title and one quiet level under it.
 */
export function SectionTitle({ children, note, action }: SectionTitleProps) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text variant="label" weight={600} accessibilityRole="header" style={styles.title}>
        {children}
      </Text>
      {note ? (
        <Text variant="caption" color="inkMuted" tabular>
          {note}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space[3], paddingHorizontal: t.space[1] },
  title: { flexShrink: 1 },
}));
