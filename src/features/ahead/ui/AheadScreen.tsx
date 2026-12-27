import { router } from 'expo-router';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { goBackOr } from '@/features/navigation';
import { useRhythmToday } from '@/features/rhythm/queries';
import { UNTIL_THE_LAST } from '@/features/welcome/sacred';
import { Quote } from '@/features/welcome/ui/Quote';
import { makeStyles } from '@/theme';
import { aheadOf } from '../logic';
import { useTimeAhead } from '../mutations';
import { bodyOf, INTRO, TITLE, titleOf } from '../words';
import { useBirthForm } from './BirthFields';
import { LifeView, Why63 } from './LifeView';

/**
 * /rhythm/ahead: a life as boxes, if a person lived sixty-three years. Asked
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
      <SettingsScreen backLabel="Rhythm" onBack={() => goBackOr('/rhythm')} title={TITLE} body={INTRO}>
        {form.fields}
        <Button variant="primary" size="lg" block onPress={form.show}>
          Show me
        </Button>
        <Button variant="quiet" size="lg" block onPress={() => goBackOr('/rhythm')}>
          Not now
        </Button>
        <Why63 />
      </SettingsScreen>
    );
  }
  const ahead = aheadOf(birth, today);
  return (
    <SettingsScreen backLabel="Rhythm" onBack={() => goBackOr('/rhythm')} title={titleOf(ahead)} body={bodyOf(ahead)}>
      <LifeView ahead={ahead} birth={birth} />
      <Button variant="primary" size="lg" block onPress={() => router.navigate('/today')}>
        Use today well
      </Button>
      <View style={styles.words}>
        <Text variant="title2">It’s never too late to turn back</Text>
        <Text color="inkMuted">Whatever is behind you, today is open.</Text>
      </View>
      <Quote of={UNTIL_THE_LAST} />
      <Button variant="quiet" block onPress={turnOff}>
        Hide this and remove my date of birth
      </Button>
    </SettingsScreen>
  );
}

const useStyles = makeStyles((t) => ({
  words: { gap: t.space[2] },
}));
