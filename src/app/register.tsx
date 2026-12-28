import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Platform } from 'react-native';
import { authApi } from '@/api/auth';
import { isApiError } from '@/api/errors';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PasswordField } from '@/components/ui/PasswordField';
import { Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { TextField } from '@/components/ui/TextField';
import { carriedEmail, carryEmail } from '@/features/auth/carried-email';
import { Config } from '@/constants/config';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { StartOnPhone } from '@/features/auth/StartOnPhone';
import { goBackOr } from '@/features/navigation';
import { passwordRequirements } from '@/utils/password-rules';
import { messages, registerSchema } from '@/utils/validators';

interface Form {
  email: string;
  password: string;
}

type Failure = { error: unknown } | null;

/** The website makes no accounts: people begin in the phone app. */
export default Platform.OS === 'web' ? StartOnPhone : Register;

/** Screens 07–10: Create account (POST /auth/register). */
function Register() {
  const [failure, setFailure] = useState<Failure>(null);
  const { control, handleSubmit, watch, setError, formState } = useForm<Form>({
    resolver: zodResolver(registerSchema) as never,
    defaultValues: { email: carriedEmail(), password: '' },
    reValidateMode: 'onSubmit',
  });
  const password = watch('password');
  const email = watch('email');

  const onSubmit = handleSubmit(async (values) => {
    setFailure(null);
    try {
      await authApi.register(values.email, values.password);
      carryEmail(values.email);
      router.push('/verify');
    } catch (error) {
      if (isApiError(error) && error.isUnprocessable) {
        // Server-side validation: same placement as the client's (flows.md, Step 1)
        if (/email/i.test(error.message)) setError('email', { message: messages.emailIncomplete });
        if (/password/i.test(error.message)) setError('password', { message: messages.passwordRules });
        return;
      }
      setFailure({ error });
    }
  });

  const toSignIn = () => {
    carryEmail(email);
    router.replace('/sign-in');
  };

  const link = (label: string, url: string) => <InlineLink onPress={() => Linking.openURL(url).catch(() => undefined)}>{label}</InlineLink>;

  return (
    <AuthScreen
      navLabel="Create account"
      onBack={() => goBackOr('/welcome')}
      steps={{ count: 7, filled: 1, label: 'Step 1 of 7' }}
      overline="Step 1 of 7 · Your account"
      title="Create your account"
      body="Only you can read what you log. We’ll send a 6-digit code to confirm your email."
      footer={
        <Text color="inkMuted" align="center">
          Already have an account?{' '}
          <InlineLink strong onPress={toSignIn}>
            Sign in
          </InlineLink>
        </Text>
      }
    >
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            ref={field.ref}
            label="Email"
            placeholder="you@example.com"
            keyboardType="email-address"
            inputMode="email"
            autoComplete="email"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            readOnly={formState.isSubmitting}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <PasswordField
            ref={field.ref}
            label="Password"
            autoComplete="new-password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            requirements={passwordRequirements(password)}
            error={fieldState.error?.message}
            readOnly={formState.isSubmitting}
            returnKeyType="go"
            onSubmitEditing={onSubmit}
          />
        )}
      />
      {failure ? <Notice {...fallbackNotice(failure.error)} /> : null}
      <Button variant="primary" size="lg" block loading={formState.isSubmitting} onPress={onSubmit}>
        {formState.isSubmitting ? 'Creating your account' : 'Create account'}
      </Button>
      {/* Nobody can agree to a page that isn't there: the line comes with both pages (backend-plan/BEFORE-LAUNCH.md) */}
      {Config.termsUrl && Config.privacyUrl ? (
        <Text variant="caption" color="inkMuted" align="center">
          By continuing, you agree to the {link('Terms', Config.termsUrl)} and {link('Privacy Policy', Config.privacyUrl)}.
        </Text>
      ) : null}
    </AuthScreen>
  );
}
