import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuthStore } from '@/store/auth';
import { useOnboardingStore } from '@/store/onboarding';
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
  }, [user, reset]);

  const onContinue = handleSubmit((values) => {
    useOnboardingStore.getState().setAbout({ displayName: values.displayName, age: values.age === undefined ? '' : String(values.age) });
    router.push('/onboarding/where');
  });

  return (
    <AuthScreen
      navLabel="Your profile"
      onBack={() => router.replace('/onboarding/verified')}
      steps={{ count: 3, filled: 3, label: 'Step 3 of 3' }}
      overline="Step 3 of 3 · About you"
      title="A little about you"
      body="Three quick screens, then your day is ready."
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
            helper="Helps us suggest gentle defaults, like simpler wording for children. Never shared."
            error={fieldState.error?.message}
          />
        )}
      />
    </AuthScreen>
  );
}
