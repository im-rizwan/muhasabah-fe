import { router } from 'expo-router';
import { useState } from 'react';
import { authApi } from '@/api/auth';
import { isApiError } from '@/api/errors';
import { queryClient } from '@/api/query-client';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OTPInput } from '@/components/ui/OTPInput';
import { Strong, Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { goBackOr, keepAccount } from '@/features/navigation';
import { useAuthStore } from '@/store/auth';
import { messages } from '@/utils/validators';

/**
 * Screens 61–63: Delete account · Last check (POST /auth/delete-account/confirm).
 * The only place the danger button appears. Entering the 6th digit doesn't
 * delete: the button must be pressed. There's no resend here: "Enter your
 * password again" goes back to step 2, which sends a new code.
 */
export default function DeleteCode() {
  const email = useAuthStore((s) => s.user?.email ?? '');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const [error, setError] = useState<unknown>(null);
  const [deleting, setDeleting] = useState(false);

  const confirm = async () => {
    if (!/^\d{6}$/.test(code)) {
      setCodeError(messages.codeIncomplete);
      return;
    }
    setCodeError(undefined);
    setError(null);
    setDeleting(true);
    try {
      await authApi.confirmDeletion(code);
      // Nothing more may be asked of the server for this account
      await queryClient.cancelQueries();
      router.replace('/goodbye');
    } catch (e) {
      setDeleting(false);
      if (isApiError(e) && e.isUnprocessable) setCodeError(messages.codeWrong);
      else setError(e);
    }
  };

  const backToPassword = () => goBackOr('/account/delete/confirm');

  return (
    <AuthScreen
      navLabel="Delete account"
      onBack={backToPassword}
      flow
      overline="Delete account · 3 of 3"
      title="Last check"
      body={
        <>
          Enter the code we sent to <Strong>{email}</Strong>.
        </>
      }
      footer={
        <>
          <Button variant="danger" size="lg" block loading={deleting} onPress={confirm}>
            {deleting ? 'Deleting your account' : 'Delete my account permanently'}
          </Button>
          {deleting ? null : (
            <Button variant="quiet" size="lg" block onPress={keepAccount}>
              Keep my account
            </Button>
          )}
        </>
      }
    >
      <OTPInput
        value={code}
        onChange={(v) => {
          setCode(v);
          if (codeError) setCodeError(undefined);
        }}
        error={codeError}
        disabled={deleting}
        autoFocus
        label="Code from your email"
      />
      {deleting ? null : (
        <Text variant="caption" color="inkMuted" align="center">
          Need a new code?{' '}
          <InlineLink strong onPress={backToPassword}>
            Enter your password again
          </InlineLink>
        </Text>
      )}
      <Notice tone="danger" title="This can’t be undone">
        Your account and everything in it is deleted the moment you confirm. There’s no grace period.
      </Notice>
      {error ? <Notice {...fallbackNotice(error)} /> : null}
    </AuthScreen>
  );
}
