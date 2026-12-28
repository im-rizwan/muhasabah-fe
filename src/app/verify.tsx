import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { authApi } from '@/api/auth';
import { isApiError, type ApiError } from '@/api/errors';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OTPInput, type OTPInputHandle } from '@/components/ui/OTPInput';
import { Strong, Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { carriedEmail } from '@/features/auth/carried-email';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { ResendRow } from '@/features/auth/ResendRow';
import { goBackOr } from '@/features/navigation';
import { minutesPhrase, useCodeTimer, useWaitUntil } from '@/hooks/useCodeTimer';
import { useAuthStore } from '@/store/auth';
import { messages } from '@/utils/validators';

type Banner =
  | { kind: 'resent' }
  | { kind: 'tooManyCodes'; until: number }
  | { kind: 'other'; error: unknown }
  | null;

const minutesFrom = (error: ApiError, fallbackMinutes: number) =>
  Date.now() + (error.retryAfterSeconds ?? fallbackMinutes * 60) * 1000;

/**
 * Screens 11–17: Verify email (POST /auth/verify-email, /resend-verification).
 * The code was sent just before arriving here (register, or "Send me a code" on Sign in).
 */
export default Platform.OS === 'web' ? OnThePhone : Verify;

/** A sign-up is finished where it began, and the website begins none. */
function OnThePhone() {
  return <Redirect href="/register" />;
}

function Verify() {
  const [email] = useState(carriedEmail);
  const otp = useRef<OTPInputHandle>(null);
  const timer = useCodeTimer();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [verifying, setVerifying] = useState(false);
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState<Banner>(null);
  // 10 wrong codes in 15 minutes: entering is paused (screen 16)
  const [pausedUntil, setPausedUntil] = useState<number | null>(null);
  const paused = useWaitUntil(pausedUntil);
  const tooManyCodes = useWaitUntil(banner?.kind === 'tooManyCodes' ? banner.until : null);
  const isPaused = pausedUntil !== null && !paused.over;

  // The pause is over: back to entering, with a new code
  useEffect(() => {
    if (pausedUntil !== null && paused.over) {
      setPausedUntil(null);
      setCode('');
      setError(undefined);
    }
  }, [pausedUntil, paused.over]);

  const verify = async (value: string) => {
    if (verifying) return;
    if (!/^\d{6}$/.test(value)) {
      setError(messages.codeIncomplete);
      return;
    }
    setError(undefined);
    setVerifying(true);
    try {
      const res = await authApi.verifyEmail(email, value);
      await useAuthStore.getState().startSession(res);
      router.replace('/onboarding/verified');
    } catch (e) {
      if (isApiError(e) && e.isUnprocessable) {
        // The page was loaded again meanwhile: the way back is their password (api/auth.ts)
        if (!authApi.signingUp(email)) router.replace('/sign-in');
        else setError(messages.codeWrong);
      }
      else if (isApiError(e) && e.isRateLimited) setPausedUntil(minutesFrom(e, 15));
      else setBanner({ kind: 'other', error: e });
    } finally {
      setVerifying(false);
    }
  };

  const resend = async () => {
    setSending(true);
    try {
      await authApi.resendVerification(email);
      timer.markSent();
      setCode('');
      setError(undefined);
      setBanner({ kind: 'resent' });
      otp.current?.focus();
    } catch (e) {
      if (isApiError(e) && e.isRateLimited) setBanner({ kind: 'tooManyCodes', until: minutesFrom(e, 15) });
      else setBanner({ kind: 'other', error: e });
    } finally {
      setSending(false);
    }
  };

  // Reloaded: the address isn't known any more, and signing in leads back here
  if (!email) return <Redirect href="/sign-in" />;

  const body = (
    <>
      We’ve written to <Strong>{email}</Strong>. The email has a 6‑digit code.{' '}
      <InlineLink onPress={() => goBackOr('/register')}>Change email</InlineLink>
    </>
  );

  const footer = (
    <Text variant="caption" color="inkMuted" align="center">
      Can’t find it? Check spam or promotions. The email comes from Muhasabah. Nothing after a few minutes? Send a new code. If you already have an account, it tells you how to get back in.
    </Text>
  );

  const screen = (children: ReactNode) => (
    <AuthScreen
      navLabel="Confirm your email"
      onBack={() => goBackOr('/register')}
      steps={{ count: 7, filled: 2, label: 'Step 2 of 7' }}
      overline="Step 2 of 7 · Confirm your email"
      title="Check your email"
      body={body}
      footer={footer}
    >
      {children}
    </AuthScreen>
  );

  // Screen 16: too many wrong codes
  if (isPaused) {
    return screen(
      <>
        <OTPInput value={code} onChange={() => undefined} disabled label="Code from your email" />
        <Notice tone="danger" icon="clock" title="Too many tries for now">
          For your security, entering codes is paused. You can try again in {minutesPhrase(paused.minutes)} with a new code.
        </Notice>
        <Button variant="primary" size="lg" block disabled>
          Try again in {minutesPhrase(paused.minutes)}
        </Button>
      </>
    );
  }

  // Screen 13: the code's 10 minutes are up
  if (timer.expired && banner?.kind !== 'tooManyCodes') {
    return screen(
      <>
        <Notice icon="clock" title="This code has expired">
          Codes last 10 minutes. Send a new one and enter the newest code you receive.
        </Notice>
        <OTPInput value="" onChange={() => undefined} disabled label="Code from your email" />
        <Button variant="primary" size="lg" block loading={sending} onPress={resend}>
          {sending ? 'Sending code' : 'Send a new code'}
        </Button>
        {banner?.kind === 'other' ? <Notice {...fallbackNotice(banner.error)} /> : null}
      </>
    );
  }

  // Screens 11, 12, 14, 15, 17
  return screen(
    <>
      {banner?.kind === 'resent' ? (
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
        onComplete={verify}
        error={error}
        disabled={verifying}
        autoFocus
        label="Code from your email"
      />
      <Button variant="primary" size="lg" block loading={verifying} onPress={() => verify(code)}>
        {verifying ? 'Confirming' : 'Confirm email'}
      </Button>
      {banner?.kind === 'tooManyCodes' && !tooManyCodes.over ? (
        <Notice icon="clock" title="That’s a few codes in a row">
          To keep your account safe, you can ask for another in {minutesPhrase(tooManyCodes.minutes)}. The last code we sent still works for a little
          while, so check your inbox first.
        </Notice>
      ) : (
        <ResendRow resendIn={timer.resendIn} sending={sending} onResend={resend} hidden={verifying} />
      )}
      {banner?.kind === 'other' ? <Notice {...fallbackNotice(banner.error)} /> : null}
    </>
  );
}
