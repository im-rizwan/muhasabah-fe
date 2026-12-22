import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { goBackOr } from '@/features/navigation';
import { useRhythmToday } from '@/features/rhythm/queries';
import { formatCount } from '@/features/rhythm/reports';
import { AGE_63_REFERENCE, TWO_BLESSINGS } from '@/features/welcome/sacred';
import { Quote } from '@/features/welcome/ui/Quote';
import { makeStyles } from '@/theme';
import { AGE, ageOn, aheadOf, birthOf, LIFE_MONTHS, MIN_AGE, type BirthForm } from '../logic';
import { useTimeAhead } from '../mutations';
import { LifeGrid } from './LifeGrid';

const ABOUT = `The Prophet ﷺ died at ${AGE} (${AGE_63_REFERENCE}). This lays the same length of life over yours, to see how much a day weighs. It isn’t a prediction. Only Allah knows how long anyone has.`;

/**
 * /rhythm/ahead: the days left if a person is given sixty-three years. Asked
 * for, never shown unasked; one press hides it again and removes the date.
 * It always ends on today, with a way to use it.
 */
export function AheadScreen() {
  const today = useRhythmToday();
  const { birth, turnOn, turnOff } = useTimeAhead();
  const ahead = birth ? aheadOf(birth, today) : null;
  return (
    <SettingsScreen backLabel="Rhythm" onBack={() => goBackOr('/rhythm')} title="The time ahead" body={ahead ? undefined : ABOUT}>
      {!ahead || ahead.kind === 'young' ? (
        <AskBirth today={today} onAnswer={turnOn} />
      ) : (
        <>
          {ahead.kind === 'ahead' ? <Life left={ahead.left} lived={ahead.lived} /> : <JustToday />}
          <Quote of={TWO_BLESSINGS} />
          <View style={{ alignSelf: 'stretch' }}>
            <Button variant="primary" size="lg" block onPress={() => router.navigate('/today')}>
              Use today well
            </Button>
          </View>
          {ahead.kind === 'ahead' ? (
            <Text variant="caption" color="inkMuted">
              {`${ABOUT} The ${AGE} years are lunar, as the Islamic calendar counts them: about 61 by the solar calendar.`}
            </Text>
          ) : null}
          <Button variant="quiet" block onPress={turnOff}>
            Hide this and remove my date of birth
          </Button>
        </>
      )}
    </SettingsScreen>
  );
}

function Life({ left, lived }: { left: number; lived: number }) {
  const styles = useStyles();
  return (
    <Card style={styles.card}>
      <View>
        <Text variant="display" tabular>
          {formatCount(left)}
        </Text>
        <Text color="inkMuted">{`days, if you’re given ${AGE} years. Today is one of them.`}</Text>
      </View>
      <LifeGrid lived={lived} label={`${formatCount(lived)} of ${LIFE_MONTHS} months gone by`} />
      <Text variant="caption" color="inkMuted">
        Each box is a month, and each row three years. This month is marked.
      </Text>
    </Card>
  );
}

/** Near sixty-three, or past it: nothing is counted down. */
function JustToday() {
  const styles = useStyles();
  return (
    <Card style={styles.card}>
      <Text variant="title1">You have today</Text>
      <Text color="inkMuted">{`You’re near the age the Prophet ﷺ reached (${AGE_63_REFERENCE}), or past it. There’s no count here, only this day and what you put into it.`}</Text>
    </Card>
  );
}

function AskBirth({ today, onAnswer }: { today: string; onAnswer: (birth: string) => void }) {
  const styles = useStyles();
  const [form, setForm] = useState<BirthForm>({ day: '', month: '', year: '' });
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof BirthForm) => (value: string) => {
    setForm({ ...form, [key]: value.replace(/\D/g, '') });
    setError(null);
  };
  const show = () => {
    const answer = birthOf(form, today);
    if ('error' in answer) return setError(answer.error);
    // Nothing is kept for someone under 18
    if (ageOn(answer.birth, today) < MIN_AGE) return setError(`This page is for ${MIN_AGE} and over. Your date wasn’t saved.`);
    onAnswer(answer.birth);
  };
  return (
    <>
      <View style={styles.ask}>
        <Text variant="headline">When were you born?</Text>
        <View style={styles.fields}>
          <View style={styles.short}>
            <TextField label="Day" inputMode="numeric" maxLength={2} value={form.day} onChangeText={set('day')} />
          </View>
          <View style={styles.short}>
            <TextField label="Month" inputMode="numeric" maxLength={2} value={form.month} onChangeText={set('month')} />
          </View>
          <View style={styles.long}>
            <TextField label="Year" inputMode="numeric" maxLength={4} value={form.year} onChangeText={set('year')} onSubmitEditing={show} />
          </View>
        </View>
        <Text variant="caption" color={error ? 'danger' : 'inkMuted'} accessibilityLiveRegion="polite">
          {error ?? 'Kept with your account for this page only. You can remove it at any time.'}
        </Text>
      </View>
      <Button variant="primary" size="lg" block onPress={show}>
        Show me
      </Button>
      <Button variant="quiet" size="lg" block onPress={() => goBackOr('/rhythm')}>
        Not now
      </Button>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  card: { padding: t.space[5], gap: t.space[4] },
  ask: { gap: t.space[3] },
  fields: { flexDirection: 'row', gap: t.space[3] },
  short: { flex: 1, minWidth: 0 },
  long: { flex: 1.6, minWidth: 0 },
}));
