import { router } from 'expo-router';
import { useState } from 'react';
import { authApi } from '@/api/auth';
import { hasCode, isApiError } from '@/api/errors';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PasswordField } from '@/components/ui/PasswordField';
import { Strong } from '@/components/ui/Text';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { goBackOr, keepAccount } from '@/features/navigation';
import { minutesPhrase, useWaitUntil } from '@/hooks/useCodeTimer';
import { useAuthStore } from '@/store/auth';
import { messages } from '@/utils/validators';

/** Screens 57–60: Delete account · Confirm it's you (POST /auth/delete-account/initiate). */
export default function DeleteConfirm() {
  const email = useAuthStore((s) => s.user?.email ?? '');
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState<unknown>(null);
  const [sending, setSending] = useState(false);
  const [limitedUntil, setLimitedUntil] = useState<number | null>(null);
  const limit = useWaitUntil(limitedUntil);
  const limited = limitedUntil !== null && !limit.over;

  const send = async () => {
    if (!password) {
      setFieldError(messages.passwordEmpty);
      return;
    }
    setFieldError(undefined);
    setError(null);
    setSending(true);
    try {
      await authApi.initiateDeletion(password);
      setPassword('');
      router.push('/account/delete/code');
    } catch (e) {
      if (hasCode(e, 'INVALID_PASSWORD')) setFieldError(messages.passwordWrongDelete);
      else if (isApiError(e) && e.isRateLimited) setLimitedUntil(Date.now() + (e.retryAfterSeconds ?? 15 * 60) * 1000);
      else setError(e);
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthScreen
      navLabel="Delete account"
      onBack={() => goBackOr('/account/delete')}
      flow
      overline="Delete account · 2 of 3"
      title="Confirm it’s you"
      body={
        <>
          Enter your password. We’ll then email a 6‑digit code to <Strong>{email}</Strong> as a last check.
        </>
      }
      footer={
        <>
          <Button variant="secondary" size="lg" block loading={sending} disabled={limited} onPress={send}>
            {sending ? 'Sending code' : 'Send confirmation code'}
          </Button>
          {sending ? null : (
            <Button variant="quiet" size="lg" block onPress={keepAccount}>
              Keep my account
            </Button>
          )}
        </>
      }
    >
      <PasswordField
        label="Your password"
        autoComplete="current-password"
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          if (fieldError) setFieldError(undefined);
        }}
        error={fieldError}
        readOnly={sending}
        disabled={limited}
        returnKeyType="send"
        onSubmitEditing={send}
      />
      {limited ? (
        <Notice tone="danger" icon="clock" title="Too many attempts">
          For your security, you can try again in {minutesPhrase(limit.minutes)}. Your account hasn’t been changed.
        </Notice>
      ) : error ? (
        <Notice {...fallbackNotice(error)} />
      ) : null}
    </AuthScreen>
  );
}
