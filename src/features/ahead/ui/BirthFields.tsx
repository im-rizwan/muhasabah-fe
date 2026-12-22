import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { makeStyles } from '@/theme';
import { ageOn, birthOf, MIN_AGE, type BirthForm } from '../logic';

/** The date of birth in three boxes, and what checking it says. Kept only by `show`, once it's a real date. */
export function useBirthForm(today: string, onAnswer: (birth: string) => void) {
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
    // Muhasabah's own youngest age: nothing is kept
    if (ageOn(answer.birth, today) < MIN_AGE) return setError(`Muhasabah is for ${MIN_AGE} and over. Your date wasn’t saved.`);
    onAnswer(answer.birth);
  };
  const fields = (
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
        {error ?? 'Asked only to count your days. It’s kept with your account, only you see it, and you can remove it at any time.'}
      </Text>
    </View>
  );
  return { fields, show };
}

const useStyles = makeStyles((t) => ({
  ask: { gap: t.space[3] },
  fields: { flexDirection: 'row', gap: t.space[3] },
  short: { flex: 1, minWidth: 0 },
  long: { flex: 1.6, minWidth: 0 },
}));
