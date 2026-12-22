import { View } from 'react-native';
import { router } from 'expo-router';
import { ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import type { Day } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { goalsForToday, goalState } from '../logic';
import { GOALS_HREF } from '../routes';
import { GoalRow } from './GoalCard';
import type { GoalSheets } from './useGoalSheets';

export function GoalsToday({ sheets, today }: { sheets: GoalSheets; today: Day }) {
  const styles = useStyles();
  const shown = goalsForToday(sheets.goals, today);
  if (!shown.length) return null;
  const more = sheets.goals.filter((g) => goalState(g, today) === 'open' && !shown.includes(g)).length;
  return (
    <View style={styles.section}>
      <SectionTitle>Goals</SectionTitle>
      <View style={styles.card}>
        {shown.map((g, i) => (
          <GoalRow key={g.id} goal={g} today={today} onPress={() => sheets.open(g)} divider={i > 0} />
        ))}
        {more ? <ListRow title="All your goals" value={`${more} more`} onPress={() => router.push(GOALS_HREF)} divider /> : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
}));
