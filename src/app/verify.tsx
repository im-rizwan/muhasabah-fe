import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { authApi } from '@/api/auth';
import { hasCode, isApiError, type ApiError } from '@/api/errors';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OTPInput, type OTPInputHandle } from '@/components/ui/OTPInput';
import { Strong, Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { codeSent, forgetBegun, lastCodeAt } from '@/features/auth/begun';
import { carriedEmail, carryEmail } from '@/features/auth/carried-email';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { ResendRow } from '@/features/auth/ResendRow';
import { goBackOr } from '@/features/navigation';
import { minutesPhrase, useCodeTimer, useWaitUntil } from '@/hooks/useCodeTimer';
import { useAuthStore } from '@/store/auth';
import { messages } from '@/utils/validators';

type Banner =
  | { kind: 'resent' }
  | { kind: 'tooManyCodes'; until: number }
  | { kind: 'maybeDone' }
  | { kind: 'runOut' }
  | { kind: 'other'; error: unknown }
  | null;

const minutesFrom = (error: ApiError, fallbackMinutes: number) =>
  Date.now() + (error.retryAfterSeconds ?? fallbackMinutes * 60) * 1000;

/**
 * Screens 11–17: Verify email (POST /auth/verify-email, /resend-verification).
 * The code was sent just before arriving here (register, or "Send me a code" on Sign in),
 * or before the app was closed (features/auth/begun.ts).
 */
export default Platform.OS === 'web' ? OnThePhone : Verify;

/** A sign-up is finished where it began, and the website begins none. */
function OnThePhone() {
  return <Redirect href="/register" />;
}

function Verify() {
  const [email] = useState(carriedEmail);
  const otp = useRef<OTPInputHandle>(null);
  const timer = useCodeTimer(lastCodeAt());
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [verifying, setVerifying] = useState(false);
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState<Banner>(null);
  // A try that got no answer may have confirmed the address all the same
  const unanswered = useRef(false);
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

  const toSignIn = (note?: 'verified' | 'taken' | 'again') => {
    carryEmail(email);
    if (note) router.replace(`/sign-in?note=${note}`);
    else router.push('/sign-in');
  };
  /** The address has an account: `verified` when a code was typed, by the try whose answer was lost or on another phone. */
  const hasAccount = (note: 'verified' | 'taken') => {
    forgetBegun();
    toSignIn(note);
  };
  const toForgot = () => {
    carryEmail(email);
    router.push('/forgot');
  };
  const startAgain = () => {
    forgetBegun();
    carryEmail(email);
    router.dismissTo('/register');
  };
  const goBack = () => {
    forgetBegun();
    carryEmail(email);
    goBackOr('/register');
  };

  const verify = async (value: string) => {
    if (verifying) return;
    if (!/^\d{6}$/.test(value)) {
      setError(messages.codeIncomplete);
      return;
    }
    setError(undefined);
    setBanner((b) => (b?.kind === 'tooManyCodes' ? b : null));
    setVerifying(true);
    try {
      const res = await authApi.verifyEmail(email, value);
      await useAuthStore.getState().startSession(res);
      router.replace('/onboarding/verified');
    } catch (e) {
      if (hasCode(e, 'EMAIL_TAKEN')) hasAccount('verified');
      else if (isApiError(e) && e.isUnprocessable) {
        // Without the number of the sign-up no code is right: their password brings a new one (api/auth.ts)
        if (!authApi.signUpOf(email)) toSignIn('again');
        else {
          setError(messages.codeWrong);
          if (unanswered.current) setBanner({ kind: 'maybeDone' });
        }
      } else if (isApiError(e) && e.isRateLimited) setPausedUntil(minutesFrom(e, 15));
      else {
        unanswered.current = true;
        setBanner({ kind: 'other', error: e });
      }
    } finally {
      setVerifying(false);
    }
  };

  const resend = async () => {
    setSending(true);
    try {
      await authApi.resendVerification(email);
      codeSent(email);
      timer.markSent();
      unanswered.current = false;
      setCode('');
      setError(undefined);
      setBanner({ kind: 'resent' });
      otp.current?.focus();
    } catch (e) {
      if (hasCode(e, 'EMAIL_TAKEN')) hasAccount('taken');
      else if (hasCode(e, 'SIGN_UP_NOT_FOUND')) setBanner({ kind: 'runOut' });
      else if (isApiError(e) && e.isRateLimited) setBanner({ kind: 'tooManyCodes', until: minutesFrom(e, 15) });
      else setBanner({ kind: 'other', error: e });
    } finally {
      setSending(false);
    }
  };

  // Reloaded: the address isn't known any more, and signing in leads back here
  if (!email) return <Redirect href="/sign-in" />;

  const body = (
    <>
      We’ve written to <Strong>{email}</Strong>. If you’re new here, the email has a 6‑digit code.{' '}
      <InlineLink onPress={goBack}>Change email</InlineLink>
    </>
  );

  const footer = (
    <Text variant="caption" color="inkMuted" align="center">
      Can’t find it? Check the address above, then spam or promotions. The email comes from Muhasabah. Nothing after a few minutes? Send a new code.
    </Text>
  );

  const screen = (children: ReactNode) => (
    <AuthScreen
      navLabel="Confirm your email"
      onBack={goBack}
      steps={{ count: 7, filled: 2, label: 'Step 2 of 7' }}
      overline="Step 2 of 7 · Confirm your email"
      title="Check your email"
      body={body}
      footer={footer}
    >
      {children}
      {/* The server doesn't always say it before this page (api/auth.ts register) */}
      <Notice icon="mail" title="No code in the email?" actionLabel="Sign in" onAction={() => toSignIn()} secondaryLabel="Forgot password?" onSecondary={toForgot}>
        Then you already have an account with this address, and the email says so.
      </Notice>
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

  // The server knows nothing of this sign-up any more, so no code can come
  if (banner?.kind === 'runOut') {
    return screen(
      <>
        <Notice icon="clock" title="This sign-up has run out">
          It waited too long for its code. Nothing is lost: create your account once more, and a new code comes.
        </Notice>
        <Button variant="primary" size="lg" block onPress={startAgain}>
          Create your account again
        </Button>
      </>
    );
  }

  const waiting = banner?.kind === 'tooManyCodes' && !tooManyCodes.over;

  // Screen 13: the code's 10 minutes are up
  if (timer.expired) {
    return screen(
      <>
        <Notice icon="clock" title="This code has expired">
          {waiting
            ? `Codes last 10 minutes. You asked for a few in a row, so to keep your account safe the next one can be sent in ${minutesPhrase(tooManyCodes.minutes)}.`
            : 'Codes last 10 minutes. Send a new one and enter the newest code you receive.'}
        </Notice>
        <OTPInput value="" onChange={() => undefined} disabled label="Code from your email" />
        <Button variant="primary" size="lg" block loading={sending} disabled={waiting} onPress={resend}>
          {waiting ? `Try again in ${minutesPhrase(tooManyCodes.minutes)}` : sending ? 'Sending code' : 'Send a new code'}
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
      {banner?.kind === 'maybeDone' ? (
        <Notice icon="check" title="Your email may be confirmed already">
          We got no answer to an earlier try, and it may have worked. Sign in with your password to find out.
        </Notice>
      ) : null}
      {waiting ? (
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
