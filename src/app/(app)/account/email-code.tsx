import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { isApiError } from '@/api/errors';
import { usersApi } from '@/api/users';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OTPInput, type OTPInputHandle } from '@/components/ui/OTPInput';
import { Strong, Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { toast } from '@/components/ui/Toast';
import { useEmailChangeStore } from '@/features/account/email-change';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { formatSeconds, useCodeTimer } from '@/hooks/useCodeTimer';
import { useAuthStore } from '@/store/auth';
import { messages } from '@/utils/validators';

/** Screens 69–71: Check your new inbox (POST /users/email/confirm). */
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

  if (!newEmail) return <Redirect href="/account/email" />;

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
      await usersApi.confirmEmailChange(value);
      const user = await usersApi.profile().catch(() => null);
      const store = useAuthStore.getState();
      if (user) store.setUser(user);
      else if (store.user) store.setUser({ ...store.user, email: newEmail });
      useEmailChangeStore.getState().clear();
      toast.show({ message: `Your email is now ${newEmail}. Use it next time you sign in.` });
      if (router.canDismiss()) router.dismissTo('/account');
      else router.replace('/account');
    } catch (e) {
      setConfirming(false);
      if (isApiError(e) && e.isUnprocessable) setCodeError(messages.codeWrong);
      else if (isApiError(e) && e.isConflict) setError({ conflict: true });
      else setError(e);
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
          Codes last 10 minutes.{' '}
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
