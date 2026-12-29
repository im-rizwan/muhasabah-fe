import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform } from 'react-native';
import { authApi } from '@/api/auth';
import { hasCode, isApiError } from '@/api/errors';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OTPInput, type OTPInputHandle } from '@/components/ui/OTPInput';
import { Strong, Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { carriedEmail } from '@/features/auth/carried-email';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { ResendRow } from '@/features/auth/ResendRow';
import { SignInNotice } from '@/features/auth/sign-in-outcome';
import { goBackOr } from '@/features/navigation';
import { useCodeTimer } from '@/hooks/useCodeTimer';
import { useResetStore } from '@/store/reset';
import { messages } from '@/utils/validators';

type Banner = 'sent' | 'resent' | 'deactivated' | { error: unknown } | null;

/**
 * Screens 35–37: Enter your reset code (POST /auth/verify-reset-otp).
 * Also reached from Sign in after too many wrong passwords (31).
 */
export default function ResetCode() {
  const [email] = useState(carriedEmail);
  const otp = useRef<OTPInputHandle>(null);
  const timer = useCodeTimer();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState<Banner>('sent');

  const check = async (value: string) => {
    if (checking) return;
    if (!/^\d{6}$/.test(value)) {
      setError(messages.codeIncomplete);
      return;
    }
    setError(undefined);
    setChecking(true);
    try {
      const { resetToken } = await authApi.verifyResetOtp(email, value);
      useResetStore.getState().confirm(email, resetToken);
      router.replace('/reset-password');
    } catch (e) {
      setBanner(null);
      if (isApiError(e) && e.isUnprocessable) setError(messages.codeWrong);
      else if (hasCode(e, 'ACCOUNT_DEACTIVATED')) setBanner('deactivated');
      else setBanner({ error: e });
    } finally {
      setChecking(false);
    }
  };

  const resend = async () => {
    setSending(true);
    try {
      await authApi.resendResetOtp(email);
      timer.markSent();
      setCode('');
      setError(undefined);
      setBanner('resent');
      otp.current?.focus();
    } catch (e) {
      setBanner({ error: e });
    } finally {
      setSending(false);
    }
  };

  // Reloaded: the address isn't known any more
  if (!email) return <Redirect href="/forgot" />;

  return (
    <AuthScreen
      navLabel="Reset password"
      onBack={() => goBackOr('/forgot')}
      overline="Reset password · 1 of 2"
      title="Enter your code"
      body={
        <>
          If <Strong>{email}</Strong> has an account, we’ve sent it a 6‑digit code.
        </>
      }
      footer={
        <Text variant="caption" color="inkMuted" align="center">
          Can’t find it? Check spam or promotions. The email comes from Muhasabah. Nothing after a few minutes? Then there may be no account with this address. Look at it for a typing mistake
          {Platform.OS === 'web' ? (
            '.'
          ) : (
            <>
              , or <InlineLink onPress={() => router.push('/register')}>create your account</InlineLink>.
            </>
          )}
        </Text>
      }
    >
      {banner === 'sent' ? (
        <Notice tone="success" icon="check" title="Check your email">
          The newest code works for 10 minutes.
        </Notice>
      ) : banner === 'resent' ? (
        <Notice tone="success" icon="check" title="New code sent">
          Use the newest code. Earlier ones won’t work.
        </Notice>
      ) : null}
      <OTPInput
        ref={otp}
        value={code}
        onChange={(v) => {
          setCode(v);
          if (error) setError(undefined);
        }}
        onComplete={check}
        error={error}
        disabled={checking}
        autoFocus
        label="Code from your email"
      />
      {banner === 'deactivated' ? (
        <SignInNotice outcome={{ kind: 'deactivated' }} email={email} onResetPassword={() => undefined} />
      ) : banner && typeof banner === 'object' ? (
        <Notice {...fallbackNotice(banner.error)} />
      ) : null}
      <Button variant="primary" size="lg" block loading={checking} onPress={() => check(code)}>
        {checking ? 'Checking code' : 'Continue'}
      </Button>
      <ResendRow resendIn={timer.resendIn} sending={sending} onResend={resend} hidden={checking} />
    </AuthScreen>
  );
}
