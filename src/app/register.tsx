import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { authApi } from '@/api/auth';
import { isApiError } from '@/api/errors';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PasswordField } from '@/components/ui/PasswordField';
import { Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { TextField } from '@/components/ui/TextField';
import { Config } from '@/constants/config';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { goBackOr } from '@/features/navigation';
import { passwordRequirements } from '@/utils/password-rules';
import { messages, registerSchema } from '@/utils/validators';

interface Form {
  email: string;
  password: string;
}

type Failure = { kind: 'exists' } | { kind: 'other'; error: unknown } | null;

/** Screens 07–10: Create account (POST /auth/register). */
export default function Register() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [failure, setFailure] = useState<Failure>(null);
  const { control, handleSubmit, watch, setError, formState } = useForm<Form>({
    resolver: zodResolver(registerSchema) as never,
    defaultValues: { email: params.email ?? '', password: '' },
    reValidateMode: 'onSubmit',
  });
  const password = watch('password');
  const email = watch('email');

  const onSubmit = handleSubmit(async (values) => {
    setFailure(null);
    try {
      await authApi.register(values.email, values.password);
      router.push({ pathname: '/verify', params: { email: values.email } });
    } catch (error) {
      if (isApiError(error) && error.isConflict) return setFailure({ kind: 'exists' });
      if (isApiError(error) && error.isUnprocessable) {
        // Server-side validation: same placement as the client's (flows.md, Step 1)
        if (/email/i.test(error.message)) setError('email', { message: messages.emailIncomplete });
        if (/password/i.test(error.message)) setError('password', { message: messages.passwordRules });
        return;
      }
      setFailure({ kind: 'other', error });
    }
  });

  const link = (label: string, url: string) =>
    url ? (
      <InlineLink onPress={() => Linking.openURL(url).catch(() => undefined)}>{label}</InlineLink>
    ) : (
      label
    );

  return (
    <AuthScreen
      navLabel="Create account"
      onBack={() => goBackOr('/welcome')}
      steps={{ count: 7, filled: 1, label: 'Step 1 of 7' }}
      overline="Step 1 of 7 · Your account"
      title="Create your account"
      body="Your reflections stay private. We’ll send a 6-digit code to confirm your email."
      footer={
        <Text color="inkMuted" align="center">
          Already have an account?{' '}
          <InlineLink strong onPress={() => router.replace({ pathname: '/sign-in', params: { email } })}>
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
      {failure?.kind === 'exists' ? (
        <Notice
          tone="danger"
          title="There’s already an account with this email."
          actionLabel="Sign in instead"
          onAction={() => router.replace({ pathname: '/sign-in', params: { email } })}
          secondaryLabel="Reset password"
          onSecondary={() => router.push({ pathname: '/forgot', params: { email } })}
        />
      ) : failure?.kind === 'other' ? (
        <Notice {...fallbackNotice(failure.error)} />
      ) : null}
      <Button variant="primary" size="lg" block loading={formState.isSubmitting} onPress={onSubmit}>
        {formState.isSubmitting ? 'Creating your account' : 'Create account'}
      </Button>
      <Text variant="caption" color="inkMuted" align="center">
        By continuing, you agree to the {link('Terms', Config.termsUrl)} and {link('Privacy Policy', Config.privacyUrl)}.
      </Text>
    </AuthScreen>
  );
}
