import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { isHovered, usePressFade } from '@/components/web/hover';
import { useRhythmToday } from '@/features/rhythm/queries';
import { makeStyles } from '@/theme';
import { aheadOf, LIFE_DAYS } from '../logic';
import { useTimeAhead } from '../mutations';
import { AHEAD_HREF } from '../routes';
import { daysWords, lifeWords, lineOf, TITLE, titleOf } from '../words';
import { BEYOND_OPACITY, BoxKey } from './Boxes';

const open = () => router.push(AHEAD_HREF);

/** The top of Rhythm: how much of sixty-three years is behind and ahead, or the way in for someone who hasn't turned it on. */
export function AheadCard() {
  const styles = useStyles();
  const fade = usePressFade();
  const today = useRhythmToday();
  const { birth } = useTimeAhead();
  if (!birth) {
    return (
      <ListGroup>
        <ListRow icon="clock" title={TITLE} subtitle="Your life as boxes: lived, today and ahead" chevron onPress={open} />
      </ListGroup>
    );
  }
  const ahead = aheadOf(birth, today);
  const past = ahead.left === 0;
  const all = Math.max(LIFE_DAYS, ahead.lived + 1);
  const part = (days: number) => `${(days / all) * 100}%` as const;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titleOf(ahead)}. ${lifeWords(ahead)}`}
      onPress={open}
      style={(s) => [styles.card, fade, (s.pressed || isHovered(s)) && styles.pressed]}
    >
      <View style={styles.row}>
        <Text variant="headline" style={styles.words}>
          {titleOf(ahead)}
        </Text>
        <Icon name="chevron-right" color="inkMuted" />
      </View>
      <View style={styles.bar}>
        <View style={[styles.lived, { width: part(Math.min(ahead.lived, LIFE_DAYS)) }]} />
        {past ? <View style={[styles.beyond, { width: part(ahead.lived - LIFE_DAYS) }]} /> : null}
        <View style={styles.today} />
      </View>
      <View style={styles.keys}>
        <BoxKey kind="lived" name="Lived" words={daysWords(ahead.lived)} />
        {past ? <BoxKey kind="beyond" name="Given beyond" words={daysWords(ahead.beyond)} /> : <BoxKey kind="ahead" name="Ahead" words={daysWords(ahead.left)} />}
      </View>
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
  const words = lineOf(aheadOf(birth, today));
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
  card: { gap: t.space[3], padding: t.space[4], backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  words: { flex: 1, minWidth: 0 },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', borderWidth: 1, borderColor: t.colors.lineStrong },
  lived: { backgroundColor: t.colors.presence3 },
  beyond: { backgroundColor: t.colors.dawn, opacity: BEYOND_OPACITY },
  today: { width: 3, backgroundColor: t.colors.dawn },
  keys: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: t.space[4], rowGap: t.space[1] },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], minHeight: t.size.targetMin, paddingHorizontal: t.space[1] },
}));
