import { router } from 'expo-router';
import { useState } from 'react';
import { authApi } from '@/api/auth';
import { isApiError } from '@/api/errors';
import { queryClient } from '@/api/query-client';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OTPInput } from '@/components/ui/OTPInput';
import { Strong, Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { fallbackNotice, keyReplaced } from '@/features/auth/fallback-errors';
import { dayOf } from '@/features/key/words';
import { goBackOr, keepAccount } from '@/features/navigation';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { messages } from '@/utils/validators';

/**
 * Screens 61–63: Delete account · Last check (POST /auth/delete-account/confirm).
 * The only place the danger button appears. Entering the 6th digit doesn't
 * delete: the button must be pressed. There's no resend here: "Enter your
 * password again" goes back to step 2, which sends a new code. On a device
 * without the key it waits 14 days instead, and the account stays until then.
 */
export default function DeleteCode() {
  const email = useAuthStore((s) => s.user?.email ?? '');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const [error, setError] = useState<unknown>(null);
  const [deleting, setDeleting] = useState(false);
  const [due, setDue] = useState<string | null>(null);
  const waits = keep.state((k) => !!k.apart);

  const confirm = async () => {
    if (!/^\d{6}$/.test(code)) {
      setCodeError(messages.codeIncomplete);
      return;
    }
    setCodeError(undefined);
    setError(null);
    setDeleting(true);
    try {
      const later = await authApi.confirmDeletion(code, await keep.proof());
      if (later) {
        setDue(later);
        return;
      }
      // Nothing more may be asked of the server for this account
      await queryClient.cancelQueries();
      router.replace('/goodbye');
    } catch (e) {
      setDeleting(false);
      if (isApiError(e) && e.isUnprocessable) setCodeError(messages.codeWrong);
      else setError(e);
      // Finding that out leads to where the newest code goes
      if (keyReplaced(e)) void keep.send();
    }
  };

  const backToPassword = () => goBackOr('/account/delete/confirm');

  if (due) {
    return (
      <DoneScreen
        icon="clock"
        title={`Your account will be deleted on ${dayOf(due)}`}
        body={
          <>
            This device can’t open your earlier entries, so we wait 14 days and write to <Strong>{email}</Strong> first. A device that can open them can stop it until then. You can go on using Muhasabah here.
          </>
        }
        footer={
          <Button variant="primary" size="lg" block onPress={keepAccount}>
            Done
          </Button>
        }
      />
    );
  }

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
      {waits ? (
        <Notice icon="clock" title="It will wait 14 days">
          This device can’t open your earlier entries. So we email you first, and a device that can open them can stop it until then. After that, it can’t be undone.
        </Notice>
      ) : (
        <Notice tone="danger" title="This can’t be undone">
          Your account and everything in it is deleted the moment you confirm. There’s no grace period.
        </Notice>
      )}
      {error ? <Notice {...fallbackNotice(error)} /> : null}
    </AuthScreen>
  );
}
