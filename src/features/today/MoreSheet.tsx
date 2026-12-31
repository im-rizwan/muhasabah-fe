import { View } from 'react-native';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { QuickLog } from '@/components/ui/QuickLog';
import { Sheet } from '@/components/ui/Sheet';
import { makeStyles } from '@/theme';
import { MORE_LOG, MORE_PLAN, PAST_TILES, QUICK_TILES, type LogTarget } from './routes';

interface MoreSheetProps {
  visible: boolean;
  /** For a day gone by: how it is called. Dhikr is counted live, and what is planned is ahead of it, so neither is there. */
  past?: string | null;
  onClose: () => void;
  /** A row was chosen: close the sheet, then go there in onClosed. */
  onChoose: (target: LogTarget) => void;
  onClosed?: () => void;
}

/** "Log something": a tile for each of the usual kinds, the rest under them, then what can be planned. */
export function MoreSheet({ visible, past, onClose, onChoose, onClosed }: MoreSheetProps) {
  const styles = useStyles();
  return (
    <Sheet visible={visible} title={past ? `Log for ${past}` : 'Log something'} onClose={onClose} onClosed={onClosed}>
      <QuickLog label="Log something" items={past ? PAST_TILES : QUICK_TILES} onSelect={(id) => onChoose(id as LogTarget)} />
      {past ? null : (
        <>
          <ListGroup>
            {MORE_LOG.map((row) => (
              <ListRow key={row.id + row.title} icon={row.icon} title={row.title} subtitle={row.subtitle} chevron onPress={() => onChoose(row.id)} />
            ))}
          </ListGroup>
          <ListGroup title="Plan">
            {MORE_PLAN.map((row) => (
              <ListRow key={row.id} icon={row.icon} title={row.title} chevron onPress={() => onChoose(row.id)} />
            ))}
          </ListGroup>
        </>
      )}
      <View style={styles.end} />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({ end: { paddingBottom: t.space[2] } }));
