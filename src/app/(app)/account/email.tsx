import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { hasCode, isApiError } from '@/api/errors';
import { usersApi } from '@/api/users';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PasswordField } from '@/components/ui/PasswordField';
import { Strong } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { useEmailChangeStore } from '@/features/account/email-change';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { goBackOr } from '@/features/navigation';
import { minutesPhrase, useWaitUntil } from '@/hooks/useCodeTimer';
import { useAuthStore } from '@/store/auth';
import { changeEmailSchema, messages, normaliseEmail } from '@/utils/validators';

interface Form {
  newEmail: string;
  password: string;
}

/**
 * Screens 65–68: Change email (POST /users/email/request).
 * New email and current password (issue 38); a wrong password shows screen
 * 58's message. The body is Auth-Email's rest-state copy in every state: the
 * sending, in-use and limited pictures still carry the older, shorter body
 * drawn before the password field was added.
 */
export default function ChangeEmail() {
  const current = useAuthStore((s) => s.user?.email ?? '');
  const [limitedUntil, setLimitedUntil] = useState<number | null>(null);
  const limit = useWaitUntil(limitedUntil);
  const limited = limitedUntil !== null && !limit.over;
  const [error, setError] = useState<unknown>(null);
  const draft = useEmailChangeStore.getState();
  const { control, handleSubmit, setError: setFieldError, formState } = useForm<Form>({
    resolver: zodResolver(changeEmailSchema),
    defaultValues: { newEmail: draft.newEmail, password: '' },
    reValidateMode: 'onSubmit',
  });

  const onSubmit = handleSubmit(async ({ newEmail, password }) => {
    setError(null);
    if (normaliseEmail(newEmail) === normaliseEmail(current)) {
      setFieldError('newEmail', { message: messages.emailSame }, { shouldFocus: true });
      return;
    }
    try {
      await usersApi.requestEmailChange(newEmail, password);
      useEmailChangeStore.getState().set({ newEmail, password });
      router.push('/account/email-code');
    } catch (e) {
      if (hasCode(e, 'EMAIL_TAKEN')) setFieldError('newEmail', { message: messages.emailTaken }, { shouldFocus: true });
      else if (isApiError(e) && e.isConflict) setFieldError('newEmail', { message: messages.emailUnusable }, { shouldFocus: true });
      else if (hasCode(e, 'INVALID_PASSWORD')) setFieldError('password', { message: messages.passwordWrongDelete }, { shouldFocus: true });
      else if (isApiError(e) && e.isRateLimited) setLimitedUntil(Date.now() + (e.retryAfterSeconds ?? 15 * 60) * 1000);
      else setError(e);
    }
  });

  const busy = formState.isSubmitting;

  return (
    <SettingsScreen
      backLabel="Account"
      onBack={() => {
        useEmailChangeStore.getState().clear();
        goBackOr('/account');
      }}
      title="Change email"
      body={
        <>
          You sign in with <Strong>{current}</Strong>. Enter your password, and we’ll send a code to your new address to check it’s yours; until then, nothing changes. Your old address gets a note once it’s done.
        </>
      }
      form
    >
      <Controller
        control={control}
        name="newEmail"
        render={({ field, fieldState }) => (
          <TextField
            ref={field.ref}
            label="New email"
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
            readOnly={busy}
            disabled={limited}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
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
            returnKeyType="send"
            onSubmitEditing={onSubmit}
          />
        )}
      />
      {limited ? (
        <Notice icon="clock" title="That’s a few codes in a row">
          To keep your account safe, you can ask for another code in {minutesPhrase(limit.minutes)}.
        </Notice>
      ) : error ? (
        <Notice {...fallbackNotice(error)} />
      ) : null}
      <Button variant="primary" size="lg" block loading={busy} disabled={limited} onPress={onSubmit}>
        {limited ? `Try again in ${minutesPhrase(limit.minutes)}` : busy ? 'Sending code' : 'Send code'}
      </Button>
    </SettingsScreen>
  );
}
