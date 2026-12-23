import { View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { LinkButton } from '@/components/ui/TextLink';
import { formatCount } from '@/features/rhythm/reports';
import { Quote } from '@/features/welcome/ui/Quote';
import { makeStyles, useTheme } from '@/theme';
import { AGE_WORDS, type Ahead } from '../logic';
import { STAGES } from '../stages';
import { AHEAD_OPACITY, LifeGrid } from './LifeGrid';

const days = (n: number) => `${formatCount(n)} ${n === 1 ? 'day' : 'days'}`;

/** What a screen reader hears in place of thousands of boxes. */
export const lifeWords = (a: Ahead): string =>
  a.left > 0
    ? `${days(a.lived)} lived, and ${days(a.left)} ahead with today the first of them, if you’re given ${AGE_WORDS}.`
    : `${days(a.lived)} lived. ${days(a.beyond)} of life given beyond ${AGE_WORDS}, today included.`;

export interface LifeViewProps {
  ahead: Ahead;
  /** Opens every day up close; left out while getting started. */
  onOpenDays?: () => void;
}

/** The number, a box for each day of it, and the words for this stage of life. */
export function LifeView({ ahead, onOpenDays }: LifeViewProps) {
  const styles = useStyles();
  const theme = useTheme();
  const past = ahead.left === 0;
  const stage = STAGES[ahead.stage];
  return (
    <>
      <Card style={styles.card}>
        <View>
          <Text variant="display" tabular>
            {formatCount(past ? ahead.beyond : ahead.left)}
          </Text>
          <Text color="inkMuted">
            {past ? `${ahead.beyond === 1 ? 'day' : 'days'} given to you beyond ${AGE_WORDS}. Today is ${ahead.beyond === 1 ? 'that day' : 'one of them'}.` : `${ahead.left === 1 ? 'day' : 'days'} ahead, if you’re given ${AGE_WORDS}. Today is ${ahead.left === 1 ? 'that day' : 'one of them'}.`}
          </Text>
        </View>
        <LifeGrid lived={ahead.lived} label={lifeWords(ahead)} />
        <View style={styles.key}>
          <Key color={theme.colors.presence3} words={`${days(ahead.lived)} lived`} />
          {past ? <Key color={theme.colors.dawn} words={`beyond ${AGE_WORDS}`} /> : <Key color={theme.colors.inkDisabled} light words={ahead.left > 1 ? 'still ahead' : 'none after today'} />}
          <Key color={theme.colors.accent} words="today" />
        </View>
        <Text variant="caption" color="inkMuted">
          Each box is one day, and each row twelve weeks.
        </Text>
        {onOpenDays ? (
          <LinkButton onPress={onOpenDays}>See every day up close</LinkButton>
        ) : null}
      </Card>
      <View style={styles.words}>
        <Text variant="title2">{stage.title}</Text>
        <Text color="inkMuted">{stage.words}</Text>
      </View>
      <Quote of={stage.quote} />
    </>
  );
}

function Key({ color, words, light }: { color: string; words: string; light?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.item}>
      <View style={[styles.box, { backgroundColor: color, opacity: light ? AHEAD_OPACITY : 1 }]} />
      <Text variant="caption" color="inkMuted" tabular>
        {words}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { padding: t.space[4], gap: t.space[4] },
  key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space[4], rowGap: t.space[1] },
  item: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  box: { width: 10, height: 10, borderRadius: 2 },
  words: { gap: t.space[2] },
}));
