import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { FoldRow } from '@/components/ui/FoldRow';
import { ListRow } from '@/components/ui/ListGroup';
import { makeStyles } from '@/theme';
import type { AlsoTodayRow } from './also-today';
import { SEE_ROUTES } from './routes';

/** The end of Today: anything there is no place for above, and what was logged so far, to see and to change. */
export function LogElse({ rows, first, onLog }: { rows: readonly AlsoTodayRow[]; /** Nothing was ever logged. */ first: boolean; onLog: () => void }) {
  const styles = useStyles();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card} testID="log-else">
      <ListRow icon="plus" title={first ? 'Log something' : 'Log something else'} subtitle="Dhikr, a fast, giving, study, sleep and more" chevron onPress={onLog} />
      {rows.length ? (
        <>
          <FoldRow title="Logged today" subtitle={open ? undefined : rows.map((r) => r.title).join(', ')} value={String(rows.length)} open={open} onPress={() => setOpen(!open)} divider />
          {open ? rows.map((r) => <ListRow key={r.id} icon={r.icon} title={r.title} subtitle={r.subtitle} chevron onPress={() => router.push(SEE_ROUTES[r.id])} divider />) : null}
        </>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
}));
