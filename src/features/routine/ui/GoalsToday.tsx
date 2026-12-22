import { View } from 'react-native';
import { router } from 'expo-router';
import type { Goal } from '@/api/routine';
import { ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { shiftDay, type Day } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { goalState, nextMilestone } from '../logic';
import { GOALS_HREF } from '../routes';
import { GoalRow } from './GoalCard';
import type { GoalSheets } from './useGoalSheets';

/** How many goals Today has room for. */
const SHOWN = 2;
/** A goal just reached, or whose days have just gone by, stays this long: there is something to see or decide. */
const NEWS_DAYS = 2;

/** What Today shows of the goals: anything that just finished, then the ones closest to their next milestone. */
export function goalsForToday(goals: readonly Goal[], today: Day): Goal[] {
  const since = shiftDay(today, -NEWS_DAYS);
  const news = goals.filter((g) => {
    const state = goalState(g, today);
    return (state === 'reached' && g.reachedOn! >= since) || (state === 'over' && g.endDate! >= since);
  });
  const left = (g: Goal) => ((nextMilestone(g)?.at ?? g.target) - g.value) / g.target;
  const open = goals.filter((g) => goalState(g, today) === 'open' && g.startDate <= today).sort((a, b) => left(a) - left(b));
  return [...news, ...open].slice(0, SHOWN);
}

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
