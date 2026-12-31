import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { FoldRow } from '@/components/ui/FoldRow';
import { ListRow } from '@/components/ui/ListGroup';
import { makeStyles } from '@/theme';
import type { AlsoTodayRow } from './also-today';
import { SEE_ROUTES } from './routes';

/** The end of Today: anything there is no place for above, and what was logged so far, to see and to change. */
export function LogElse({ rows, title, logged = 'Logged today', onLog }: { rows: readonly AlsoTodayRow[]; title: string; logged?: string; onLog: () => void }) {
  const styles = useStyles();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card} testID="log-else">
      <ListRow icon="plus" title={title} subtitle="A fast, giving, study, sleep and more" chevron onPress={onLog} />
      {rows.length ? (
        <>
          <FoldRow title={logged} subtitle={open ? undefined : rows.map((r) => r.title).join(', ')} value={String(rows.length)} open={open} onPress={() => setOpen(!open)} divider />
          {open ? rows.map((r) => <ListRow key={r.id} icon={r.icon} title={r.title} subtitle={r.subtitle} chevron onPress={() => router.push(SEE_ROUTES[r.id])} divider />) : null}
        </>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
}));
