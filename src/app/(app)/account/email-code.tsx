import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { authApi } from '@/api/auth';
import { isApiError } from '@/api/errors';
import { usersApi } from '@/api/users';
import { DoneScreen } from '@/components/layout/DoneScreen';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OTPInput, type OTPInputHandle } from '@/components/ui/OTPInput';
import { Strong, Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { toast } from '@/components/ui/Toast';
import { useEmailChangeStore } from '@/features/account/email-change';
import { fallbackNotice, keyReplaced } from '@/features/auth/fallback-errors';
import { dayOf } from '@/features/key/words';
import { formatSeconds, useCodeTimer } from '@/hooks/useCodeTimer';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { messages } from '@/utils/validators';

/** Screens 69–71: Check your new inbox (POST /users/email/confirm). On a device without the key the change waits 14 days. */
export default function EmailCode() {
  const { newEmail, password, sentAt } = useEmailChangeStore();
  const otp = useRef<OTPInputHandle>(null);
  const timer = useCodeTimer(sentAt ?? undefined);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const [error, setError] = useState<unknown>(null);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [resent, setResent] = useState(false);
  const [due, setDue] = useState<string | null>(null);
  const current = useAuthStore((s) => s.user?.email ?? '');

  if (!newEmail) return <Redirect href="/account/email" />;

  const leave = () => {
    useEmailChangeStore.getState().clear();
    if (router.canDismiss()) router.dismissTo('/account');
    else router.replace('/account');
  };

  const confirm = async (value: string) => {
    if (confirming) return;
    if (!/^\d{6}$/.test(value)) {
      setCodeError(messages.codeIncomplete);
      return;
    }
    setCodeError(undefined);
    setError(null);
    setConfirming(true);
    try {
      const later = await usersApi.confirmEmailChange(value, await keep.proof());
      if (later) {
        setDue(later);
        return;
      }
      // The account is the server's to tell; what the person said about themselves is on this device
      const account = await authApi.session().catch(() => null);
      const store = useAuthStore.getState();
      if (store.user) store.setUser({ ...store.user, ...account, email: newEmail });
      toast.show({ message: `Your email is now ${newEmail}. Use it next time you sign in.` });
      leave();
    } catch (e) {
      setConfirming(false);
      if (isApiError(e) && e.isUnprocessable) setCodeError(messages.codeWrong);
      else if (isApiError(e) && e.isConflict) setError({ conflict: true });
      else setError(e);
      // Finding that out leads to where the newest code goes
      if (keyReplaced(e)) void keep.send();
    }
  };

  const resend = async () => {
    setSending(true);
    setError(null);
    try {
      await usersApi.requestEmailChange(newEmail, password);
      timer.markSent();
      setCode('');
      setCodeError(undefined);
      setResent(true);
      otp.current?.focus();
    } catch (e) {
      setError(e);
    } finally {
      setSending(false);
    }
  };

  const change = () => router.back();
  const conflict = typeof error === 'object' && error !== null && 'conflict' in error;

  if (due) {
    return (
      <DoneScreen
        icon="clock"
        title={`Your email changes on ${dayOf(due)}`}
        body={
          <>
            This device can’t open your earlier entries, so we wait 14 days and write to <Strong>{current}</Strong> first. Until then, that’s still the email you sign in with. A device that can open them can stop the change.
          </>
        }
        footer={
          <Button variant="primary" size="lg" block onPress={leave}>
            Done
          </Button>
        }
      />
    );
  }

  return (
    <SettingsScreen
      backLabel="Back"
      onBack={change}
      title="Check your new inbox"
      body={
        <>
          We sent a 6‑digit code to <Strong>{newEmail}</Strong>. <InlineLink onPress={change}>Change</InlineLink>
        </>
      }
      form
    >
      {resent ? (
        <Notice tone="success" icon="check" title="New code sent">
          Use the newest code. Earlier ones won’t work.
        </Notice>
      ) : null}
      <OTPInput
        ref={otp}
        value={code}
        onChange={(v) => {
          setCode(v);
          if (codeError) setCodeError(undefined);
        }}
        onComplete={confirm}
        error={codeError}
        disabled={confirming}
        autoFocus
        label="Code from your new email"
      />
      {conflict ? (
        <Notice tone="danger" title={messages.emailUnusable} actionLabel="Change" onAction={change} />
      ) : error ? (
        <Notice {...fallbackNotice(error)} />
      ) : null}
      <Button variant="primary" size="lg" block loading={confirming} onPress={() => confirm(code)}>
        {confirming ? 'Confirming' : 'Confirm new email'}
      </Button>
      {confirming ? null : (
        <Text variant="caption" color="inkMuted" align="center">
          If that address already has an account, the email says so and has no code. Codes last 10 minutes. Nothing after a few minutes? Send a new one.{' '}
          {sending ? (
            'Sending code'
          ) : timer.resendIn > 0 ? (
            // TODO(api-issue-42): no server cooldown yet; the client waits a minute between codes
            <>
              You can send a new code in <Text variant="caption" color="inkMuted" tabular>{formatSeconds(timer.resendIn)}</Text>
            </>
          ) : (
            <InlineLink strong onPress={resend}>
              Send a new code
            </InlineLink>
          )}
        </Text>
      )}
    </SettingsScreen>
  );
}
