import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';
import { authApi } from '@/api/auth';
import { hasCode, isApiError } from '@/api/errors';
import { queryClient } from '@/api/query-client';
import { queryKeys } from '@/api/users';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PasswordField } from '@/components/ui/PasswordField';
import { toast } from '@/components/ui/Toast';
import { carryEmail } from '@/features/auth/carried-email';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { goBackOr } from '@/features/navigation';
import { minutesPhrase, useWaitUntil } from '@/hooks/useCodeTimer';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';
import { passwordRequirements } from '@/utils/password-rules';
import { changePasswordSchema, messages } from '@/utils/validators';

interface Form {
  currentPassword: string;
  newPassword: string;
}

/** Screens 44–48: Change password (PUT /auth/password). This device stays signed in; the others are signed out. */
export default function ChangePassword() {
  const styles = useStyles();
  const email = useAuthStore((s) => s.user?.email ?? '');
  const [limitedUntil, setLimitedUntil] = useState<number | null>(null);
  const limit = useWaitUntil(limitedUntil);
  const limited = limitedUntil !== null && !limit.over;
  const [error, setError] = useState<unknown>(null);
  const { control, handleSubmit, watch, setError: setFieldError, formState } = useForm<Form>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
    reValidateMode: 'onSubmit',
  });
  const newPassword = watch('newPassword');

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const res = await authApi.changePassword(values.currentPassword, values.newPassword);
      await useAuthStore.getState().startSession(res);
      void queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
      toast.show({ message: 'Password changed. You’ve been signed out on your other devices.' });
      goBackOr('/account');
    } catch (e) {
      if (hasCode(e, 'INVALID_PASSWORD')) setFieldError('currentPassword', { message: messages.passwordWrongCurrent }, { shouldFocus: true });
      else if (isApiError(e) && e.isRateLimited) setLimitedUntil(Date.now() + (e.retryAfterSeconds ?? 15 * 60) * 1000);
      else if (isApiError(e) && e.isUnprocessable && /different|same/i.test(e.message)) setFieldError('newPassword', { message: messages.passwordSame });
      else setError(e);
    }
  });

  const toForgot = () => {
    carryEmail(email);
    router.push('/forgot');
  };

  const busy = formState.isSubmitting;

  return (
    <SettingsScreen
      backLabel="Account"
      onBack={() => goBackOr('/account')}
      title="Change password"
      body={`You’ll stay signed in on this ${thisDeviceName()}. Your other devices will be signed out.`}
      form
    >
      <Controller
        control={control}
        name="currentPassword"
        render={({ field, fieldState }) => (
          <PasswordField
            ref={field.ref}
            label="Current password"
            autoComplete="current-password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            readOnly={busy}
            disabled={limited}
            returnKeyType="next"
          />
        )}
      />
      <Controller
        control={control}
        name="newPassword"
        render={({ field, fieldState }) => (
          <PasswordField
            ref={field.ref}
            label="New password"
            autoComplete="new-password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            requirements={passwordRequirements(newPassword)}
            error={fieldState.error?.message}
            readOnly={busy}
            disabled={limited}
            returnKeyType="go"
            onSubmitEditing={onSubmit}
          />
        )}
      />
      {limited ? (
        <Notice tone="danger" icon="clock" title="Too many attempts">
          For your security, you can try again in {minutesPhrase(limit.minutes)}. If you’ve forgotten your current password, you can reset it by email.
        </Notice>
      ) : error ? (
        <Notice {...fallbackNotice(error)} />
      ) : null}
      <Button variant="primary" size="lg" block loading={busy} disabled={limited} onPress={onSubmit}>
        {limited ? `Try again in ${minutesPhrase(limit.minutes)}` : busy ? 'Saving' : 'Save new password'}
      </Button>
      <View style={styles.center}>
        <Button variant="quiet" onPress={toForgot}>
          Forgot your current password?
        </Button>
      </View>
    </SettingsScreen>
  );
}

const useStyles = makeStyles(() => ({
  center: { alignItems: 'center' },
}));
