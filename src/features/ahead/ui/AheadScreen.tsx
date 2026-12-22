import { router } from 'expo-router';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { goBackOr } from '@/features/navigation';
import { useRhythmToday } from '@/features/rhythm/queries';
import { AGE_63_REFERENCE, UNTIL_THE_LAST } from '@/features/welcome/sacred';
import { Quote } from '@/features/welcome/ui/Quote';
import { makeStyles } from '@/theme';
import { AGE, aheadOf } from '../logic';
import { useTimeAhead } from '../mutations';
import { AHEAD_DAYS_HREF } from '../routes';
import { useBirthForm } from './BirthFields';
import { LifeView } from './LifeView';

export const ABOUT = `The Prophet ﷺ died at ${AGE} (${AGE_63_REFERENCE}). This lays the same length of life over yours, one box for each day, to see how much a day weighs. It isn’t a prediction. Only Allah knows how long anyone has.`;

/**
 * /rhythm/ahead: a life in days, if a person is given sixty-three years. Asked
 * for, never shown unasked; one press hides it again and removes the date.
 * The number is true at every age, and it always ends on today, with a way to
 * use it and the way back that stays open.
 */
export function AheadScreen() {
  const styles = useStyles();
  const today = useRhythmToday();
  const { birth, turnOn, turnOff } = useTimeAhead();
  const form = useBirthForm(today, turnOn);
  if (!birth) {
    return (
      <SettingsScreen backLabel="Rhythm" onBack={() => goBackOr('/rhythm')} title="The time ahead" body={ABOUT}>
        {form.fields}
        <Button variant="primary" size="lg" block onPress={form.show}>
          Show me
        </Button>
        <Button variant="quiet" size="lg" block onPress={() => goBackOr('/rhythm')}>
          Not now
        </Button>
      </SettingsScreen>
    );
  }
  return (
    <SettingsScreen backLabel="Rhythm" onBack={() => goBackOr('/rhythm')} title="The time ahead">
      <LifeView ahead={aheadOf(birth, today)} onOpenDays={() => router.push(AHEAD_DAYS_HREF)} />
      <Button variant="primary" size="lg" block onPress={() => router.navigate('/today')}>
        Use today well
      </Button>
      <View style={styles.words}>
        <Text variant="title2">It’s never too late to turn back</Text>
        <Text color="inkMuted">A year, a month, a day or an hour: while there’s breath, there’s time.</Text>
      </View>
      <Quote of={UNTIL_THE_LAST} />
      <Text variant="caption" color="inkMuted">
        {`${ABOUT} The ${AGE} years are of the Islamic calendar: about 61 by the solar one.`}
      </Text>
      <Button variant="quiet" block onPress={turnOff}>
        Hide this and remove my date of birth
      </Button>
    </SettingsScreen>
  );
}

const useStyles = makeStyles((t) => ({
  words: { gap: t.space[2] },
}));
