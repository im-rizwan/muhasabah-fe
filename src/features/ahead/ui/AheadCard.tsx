import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { isHovered, usePressFade } from '@/components/web/hover';
import { useRhythmToday } from '@/features/rhythm/queries';
import { formatCount } from '@/features/rhythm/reports';
import { makeStyles } from '@/theme';
import { AGE_WORDS, aheadOf, LIFE_DAYS, type Ahead } from '../logic';
import { useTimeAhead } from '../mutations';
import { AHEAD_HREF } from '../routes';

const open = () => router.push(AHEAD_HREF);

/** "days ahead, if you’re given 63 lunar years", or the days given beyond them. */
const lineOf = (a: Ahead): string =>
  a.left > 0 ? `${a.left === 1 ? 'day' : 'days'} ahead, if you’re given ${AGE_WORDS}` : `${a.beyond === 1 ? 'day' : 'days'} given beyond ${AGE_WORDS}`;

/** The top of Rhythm: the days ahead and how much of a life is behind them, or the way in for someone who hasn't turned it on. */
export function AheadCard() {
  const styles = useStyles();
  const fade = usePressFade();
  const today = useRhythmToday();
  const { birth } = useTimeAhead();
  if (!birth) {
    return (
      <ListGroup>
        <ListRow icon="clock" title="See your life in days" subtitle={`One box for each day, if you’re given ${AGE_WORDS}`} chevron onPress={open} />
      </ListGroup>
    );
  }
  const ahead = aheadOf(birth, today);
  const n = ahead.left || ahead.beyond;
  const lived = `${formatCount(ahead.lived)} lived`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`The time ahead: ${formatCount(n)} ${lineOf(ahead)}. ${lived}`}
      onPress={open}
      style={(s) => [styles.card, fade, (s.pressed || isHovered(s)) && styles.pressed]}
    >
      <View style={styles.row}>
        <View style={styles.words}>
          <Text variant="title1" tabular>
            {formatCount(n)}
          </Text>
          <Text variant="caption" color="inkMuted">
            {lineOf(ahead)}
          </Text>
        </View>
        <Icon name="chevron-right" color="inkMuted" />
      </View>
      <View style={styles.bar}>
        <View style={[styles.lived, { width: `${Math.min(100, (ahead.lived / LIFE_DAYS) * 100)}%` }]} />
      </View>
      <Text variant="caption" color="inkMuted" tabular>
        {lived}
      </Text>
    </Pressable>
  );
}

/** One quiet line on Today, under the routine, for someone who turned it on. Today never asks anyone else. */
export function AheadLine() {
  const styles = useStyles();
  const fade = usePressFade();
  const today = useRhythmToday();
  const { birth } = useTimeAhead();
  if (!birth) return null;
  const ahead = aheadOf(birth, today);
  const n = ahead.left || ahead.beyond;
  const words = n > 1 ? `Today is one of ${formatCount(n)} ${lineOf(ahead)}` : ahead.left ? `Today completes ${AGE_WORDS}` : `Today is the first day given beyond ${AGE_WORDS}`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={words} accessibilityHint="Opens the time ahead" onPress={open} style={[styles.line, fade]}>
      <Text variant="caption" color="inkMuted" tabular style={styles.words}>
        {words}
      </Text>
      <Icon name="chevron-right" size={16} color="inkMuted" />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space[2], padding: t.space[4], backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  words: { flex: 1, minWidth: 0 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: t.colors.presence0 },
  lived: { height: '100%', backgroundColor: t.colors.presence3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], minHeight: t.size.targetMin, paddingHorizontal: t.space[1] },
}));
