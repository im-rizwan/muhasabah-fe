import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { authApi } from '@/api/auth';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { TextField } from '@/components/ui/TextField';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { goBackOr } from '@/features/navigation';
import { emailOnlySchema } from '@/utils/validators';

/** Screens 33–34: Forgot password (POST /auth/forgot-password). Always answers the same way, account or not. */
export default function Forgot() {
  const params = useLocalSearchParams<{ email?: string }>();
  const prefilled = !!params.email;
  const [error, setError] = useState<unknown>(null);
  const { control, handleSubmit, formState } = useForm<{ email: string }>({
    resolver: zodResolver(emailOnlySchema),
    defaultValues: { email: params.email ?? '' },
    reValidateMode: 'onSubmit',
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    try {
      await authApi.forgotPassword(email);
      router.push({ pathname: '/reset-code', params: { email } });
    } catch (e) {
      setError(e);
    }
  });

  return (
    <AuthScreen
      navLabel="Reset password"
      onBack={() => goBackOr('/sign-in')}
      overline="Reset password · 1 of 2"
      title="Reset your password"
      body="Enter the email you use for Muhasabah. If there’s an account, we’ll send a 6‑digit code."
      footer={
        <Text color="inkMuted" align="center">
          Remembered it?{' '}
          <InlineLink strong onPress={() => goBackOr('/sign-in')}>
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
            autoComplete="username"
            textContentType="username"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="send"
            onSubmitEditing={onSubmit}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            helper={prefilled ? 'We’ve filled in the email from the sign-in screen.' : undefined}
            error={fieldState.error?.message}
            readOnly={formState.isSubmitting}
          />
        )}
      />
      {error ? <Notice {...fallbackNotice(error)} /> : null}
      <Button variant="primary" size="lg" block loading={formState.isSubmitting} onPress={onSubmit}>
        {formState.isSubmitting ? 'Sending code' : 'Send reset code'}
      </Button>
    </AuthScreen>
  );
}
