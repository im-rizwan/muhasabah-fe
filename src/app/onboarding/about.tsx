import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { SexChoice } from '@/features/settings/SexChoice';
import { useAuthStore } from '@/store/auth';
import { useOnboardingStore } from '@/store/onboarding';
import { makeStyles } from '@/theme';
import { aboutSchema } from '@/utils/validators';

interface FormIn {
  displayName: string;
  age: string;
}
interface FormOut {
  displayName: string;
  age: number | undefined;
}

/** Screens 19–20: Profile 1 · About you. Saved together with Where you are (flows.md, Step 3). */
export default function About() {
  const user = useAuthStore((s) => s.user);
  const displayName = useOnboardingStore((s) => s.displayName);
  const age = useOnboardingStore((s) => s.age);

  const styles = useStyles();
  const [sex, setSex] = useState(() => useOnboardingStore.getState().sex);

  const { control, handleSubmit, reset } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(aboutSchema),
    defaultValues: { displayName, age },
    reValidateMode: 'onSubmit',
  });

  // Prefill from an account that already has a profile (e.g. sign-in before finishing)
  useEffect(() => {
    if (!user) return;
    useOnboardingStore.getState().fromUser(user);
    const s = useOnboardingStore.getState();
    reset({ displayName: s.displayName, age: s.age });
    setSex(s.sex);
  }, [user, reset]);

  const onContinue = handleSubmit((values) => {
    useOnboardingStore.getState().setAbout({ displayName: values.displayName, age: values.age === undefined ? '' : String(values.age), sex });
    router.push('/onboarding/where');
  });

  return (
    <AuthScreen
      navLabel="Your profile"
      onBack={() => router.replace('/onboarding/verified')}
      steps={{ count: 7, filled: 3, label: 'Step 3 of 7' }}
      overline="Step 3 of 7 · About you"
      title="A little about you"
      body="A few quick screens, then your day is ready."
      footer={
        <Button variant="primary" size="lg" block onPress={onContinue}>
          Continue
        </Button>
      }
    >
      <Controller
        control={control}
        name="displayName"
        render={({ field, fieldState }) => (
          <TextField
            ref={field.ref}
            label="What should we call you?"
            placeholder="Your name"
            autoComplete="given-name"
            textContentType="givenName"
            autoCapitalize="words"
            returnKeyType="next"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            helper="Shown only to you, in greetings like “Good evening, Āʼishah”. Any language or script is fine."
            error={fieldState.error?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="age"
        render={({ field, fieldState }) => (
          <TextField
            ref={field.ref}
            label="Your age (optional)"
            placeholder="Skip if you prefer"
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={3}
            returnKeyType="done"
            onSubmitEditing={onContinue}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            helper="Only you can see it."
            error={fieldState.error?.message}
          />
        )}
      />
      <View style={styles.choice}>
        <SexChoice value={sex} onChange={setSex} />
      </View>
    </AuthScreen>
  );
}

const useStyles = makeStyles((t) => ({
  choice: { gap: t.space[2] },
}));
