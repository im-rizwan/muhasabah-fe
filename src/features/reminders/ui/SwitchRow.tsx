import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Switch, type SwitchProps } from '@/components/ui/Switch';
import { makeStyles } from '@/theme';

/** A Switch as a row of a ListGroup, with what it opens under it. `divider` is the group's. */
export function SwitchRow({ divider, children, ...props }: SwitchProps & { divider?: boolean; children?: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <Switch {...props} style={styles.switch} />
      {children ? <View style={styles.under}>{children}</View> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  switch: { maxWidth: '100%' },
  under: { paddingBottom: t.space[3] },
}));
