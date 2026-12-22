import { router } from 'expo-router';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { useRhythmToday } from '@/features/rhythm/queries';
import { formatCount } from '@/features/rhythm/reports';
import { aheadOf, MIN_AGE } from '../logic';
import { useTimeAhead } from '../mutations';

export const AHEAD_HREF = '/rhythm/ahead' as const;

/** The last row of Rhythm: a quiet way in, and the number once it is on. Not there for anyone known to be under 18. */
export function AheadRow() {
  const today = useRhythmToday();
  const { birth, age } = useTimeAhead();
  if (!birth && age !== null && age < MIN_AGE) return null;
  const ahead = birth ? aheadOf(birth, today) : null;
  return (
    <ListGroup title="The time ahead">
      <ListRow
        icon="clock"
        title={ahead?.kind === 'ahead' ? `${formatCount(ahead.left)} days` : ahead ? 'You have today' : 'If you’re given 63 years'}
        subtitle={ahead?.kind === 'ahead' ? 'If you’re given 63 years' : ahead ? undefined : 'See the days that would leave you'}
        chevron
        onPress={() => router.push(AHEAD_HREF)}
      />
    </ListGroup>
  );
}
