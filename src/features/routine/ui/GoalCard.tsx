import { Pressable, View } from 'react-native';
import type { Goal } from '@/api/routine';
import { isHovered, usePressFade } from '@/components/web/hover';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { shortDay } from '@/features/routine/words';
import type { Day } from '@/features/shared/dates';
import { makeStyles, size as sizes, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { goalState, goalWords, nextWords, timeLeft } from '../logic';
import { GoalBar } from './GoalBar';

/** What a goal says under its name: how far, and what's left of its days. */
export function goalLines(goal: Goal, today: Day): { words: string; next: string | null } {
  const state = goalState(goal, today);
  if (state === 'reached') return { words: goalWords(goal), next: `Reached on ${shortDay(goal.reachedOn!, today)}` };
  if (state === 'letGo') return { words: goalWords(goal), next: `Let go on ${shortDay(goal.endedOn!, today)}` };
  if (state === 'over') return { words: goalWords(goal), next: `It ran until ${shortDay(goal.endDate!, today)}` };
  return { words: [goalWords(goal), timeLeft(goal, today)].filter(Boolean).join(' · '), next: nextWords(goal) };
}

export interface GoalCardProps {
  goal: Goal;
  today: Day;
  onPress: () => void;
  divider?: boolean;
}

/** One goal in a list: its name, how far it has come, and the next milestone. */
export function GoalRow({ goal, today, onPress, divider }: GoalCardProps) {
  const theme = useTheme();
  const styles = useStyles();
  const fade = usePressFade();
  const { words, next } = goalLines(goal, today);
  const reached = goalState(goal, today) === 'reached';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[goal.title, words, next].filter(Boolean).join(', ')}
      accessibilityHint="Opens the goal"
      onPress={onPress}
      android_ripple={{ color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE) }}
      style={(s) => [styles.row, fade, divider && styles.divider, (s.pressed || isHovered(s)) && styles.pressed]}
    >
      <View style={styles.head}>
        {reached ? <Icon name="check" size={sizes.iconSm} color="accent" /> : null}
        <Text style={styles.title}>{goal.title}</Text>
        <Icon name="chevron-right" size={sizes.iconSm} color="inkMuted" />
      </View>
      <GoalBar goal={goal} />
      <View>
        <Text variant="caption" color="inkMuted" tabular>
          {words}
        </Text>
        {next ? (
          <Text variant="caption" color={reached ? 'accentInk' : 'inkMuted'} tabular>
            {next}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { gap: t.space[2], paddingVertical: t.space[4], paddingHorizontal: t.space[4] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  title: { flex: 1, minWidth: 0 },
}));
