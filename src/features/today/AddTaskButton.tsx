import { Button } from '@/components/ui/Button';
import { makeStyles } from '@/theme';

/** At the top of Today, beside what the bar is on: a task is written down before anything else is looked at. */
export function AddTaskButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  return (
    <Button variant="quiet" size="sm" icon="plus" style={styles.pill} accessibilityLabel="Task, add one" onPress={onPress} testID="today-add-task">
      Task
    </Button>
  );
}

const HEIGHT = 44;

const useStyles = makeStyles((t) => ({
  // As the Qibla's, a little further down the page. In the middle of the name and what stands under it
  pill: { alignSelf: 'center', minHeight: HEIGHT, paddingLeft: t.space[3], paddingRight: t.space[4], borderRadius: t.radius.full, borderColor: t.colors.lineStrong },
}));
