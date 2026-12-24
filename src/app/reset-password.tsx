import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { authApi } from '@/api/auth';
import { hasCode } from '@/api/errors';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PasswordField } from '@/components/ui/PasswordField';
import { carryEmail } from '@/features/auth/carried-email';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { useWaitUntil } from '@/hooks/useCodeTimer';
import { useAuthStore } from '@/store/auth';
import { RESET_TOKEN_LIFETIME_MS, useResetStore } from '@/store/reset';
import { passwordRequirements } from '@/utils/password-rules';
import { newPasswordSchema } from '@/utils/validators';

/** Screens 38–40: Choose a new password (POST /auth/reset-password). Signs in here, out everywhere else. */
export default function ResetPassword() {
  const { email, resetToken, confirmedAt } = useResetStore();
  const deadline = useWaitUntil(confirmedAt ? confirmedAt + RESET_TOKEN_LIFETIME_MS : null);
  const [serverExpired, setServerExpired] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { control, handleSubmit, watch, formState } = useForm<{ password: string }>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '' },
    reValidateMode: 'onSubmit',
  });
  const password = watch('password');

  if (!resetToken) return <Redirect href="/forgot" />;

  const startAgain = () => {
    useResetStore.getState().clear();
    carryEmail(email);
    router.replace('/forgot');
  };

  const onSubmit = handleSubmit(async ({ password: newPassword }) => {
    setError(null);
    try {
      const res = await authApi.resetPassword(resetToken, newPassword);
      await useAuthStore.getState().startSession(res);
      useResetStore.getState().clear();
      router.replace('/reset-done');
    } catch (e) {
      if (hasCode(e, 'INVALID_RESET_TOKEN')) setServerExpired(true);
      else setError(e);
    }
  });

  // Screen 40: the confirmed code's 10 minutes are up
  if ((deadline.over && !formState.isSubmitting) || serverExpired) {
    return (
      <AuthScreen
        navLabel="Reset password"
        onBack={startAgain}
        overline="Reset password · 2 of 2"
        title="Choose a new password"
        body="You’ll use it to sign in on all your devices."
      >
        <Notice icon="clock" title="That took a little too long">
          For your security, a confirmed code works for 10 minutes. Start again and we’ll send you a new one. Your password hasn’t changed.
        </Notice>
        <Button variant="primary" size="lg" block onPress={startAgain}>
          Send a new code
        </Button>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      navLabel="Reset password"
      onBack={() => {
        carryEmail(email);
        router.replace('/reset-code');
      }}
      overline="Reset password · 2 of 2"
      title="Choose a new password"
      body="You’ll use it to sign in on all your devices. Saving it signs you in here and signs you out everywhere else."
    >
      <Notice tone="success" icon="check" title="Code confirmed">
        You have 10 minutes to choose your new password.
      </Notice>
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <PasswordField
            ref={field.ref}
            label="New password"
            autoComplete="new-password"
            autoFocus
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
      {error ? <Notice {...fallbackNotice(error)} /> : null}
      <Button variant="primary" size="lg" block loading={formState.isSubmitting} onPress={onSubmit}>
        {formState.isSubmitting ? 'Saving new password' : 'Save new password'}
      </Button>
    </AuthScreen>
  );
}
