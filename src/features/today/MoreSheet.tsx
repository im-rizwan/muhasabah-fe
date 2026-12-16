import { View } from 'react-native';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { MORE_LOG, MORE_PLAN, type LogTarget } from './routes';

interface MoreSheetProps {
  visible: boolean;
  onClose: () => void;
  /** A row was chosen: close the sheet, then go there in onClosed. */
  onChoose: (target: LogTarget) => void;
  onClosed?: () => void;
}

/** TD-More: "Log something else", everything that isn't a tile on Today. */
export function MoreSheet({ visible, onClose, onChoose, onClosed }: MoreSheetProps) {
  const styles = useStyles();
  return (
    <Sheet visible={visible} title="Log something else" onClose={onClose} onClosed={onClosed}>
      <Text variant="caption" color="inkMuted">
        The tiles on Today are the ones you use most. Everything else is here.
      </Text>
      <ListGroup title="Log">
        {MORE_LOG.map((row) => (
          <ListRow key={row.id + row.title} icon={row.icon} title={row.title} subtitle={row.subtitle} chevron onPress={() => onChoose(row.id)} />
        ))}
      </ListGroup>
      <ListGroup title="Plan">
        {MORE_PLAN.map((row) => (
          <ListRow key={row.id} icon={row.icon} title={row.title} chevron onPress={() => onChoose(row.id)} />
        ))}
      </ListGroup>
      <View style={styles.end} />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({ end: { paddingBottom: t.space[2] } }));
