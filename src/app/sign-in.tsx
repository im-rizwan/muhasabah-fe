import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Platform, View } from 'react-native';
import { authApi } from '@/api/auth';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PasswordField } from '@/components/ui/PasswordField';
import { Text } from '@/components/ui/Text';
import { InlineLink, LinkButton } from '@/components/ui/TextLink';
import { TextField } from '@/components/ui/TextField';
import { codeSent } from '@/features/auth/begun';
import { carriedEmail, carryEmail } from '@/features/auth/carried-email';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { SignInNotice, signInOutcome, type SignInOutcome } from '@/features/auth/sign-in-outcome';
import { goBackOr } from '@/features/navigation';
import { homeHref, WITH_PHONE_HREF } from '@/features/key/home';
import { OpenNow } from '@/features/quick/OpenNow';
import { takeReturnTo } from '@/features/web/return-to';
import { useWaitUntil } from '@/hooks/useCodeTimer';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';
import { signInSchema } from '@/utils/validators';

interface Form {
  email: string;
  password: string;
}

const web = Platform.OS === 'web';

// Screen 26: "Forgot password?" is a 32pt-tall link, right-aligned under the field.
const FORGOT_LINK_HEIGHT = 32;
/** PASSWORD_RESET_REQUIRED holds for this long. */
const LIMITED_FOR_MS = 15 * 60 * 1000;

/** Screens 26–32 and 54: Sign in (POST /auth/login). */
export default function SignIn() {
  const styles = useStyles();
  const params = useLocalSearchParams<{ note?: string }>();
  const lastEmail = useAuthStore((s) => s.lastEmail);
  const reason = useAuthStore((s) => s.signedOutReason);
  const [outcome, setOutcome] = useState<SignInOutcome | null>(null);
  const [limitedUntil, setLimitedUntil] = useState<number | null>(null);
  const limit = useWaitUntil(limitedUntil);
  const [sendingCode, setSendingCode] = useState(false);
  const [codeError, setCodeError] = useState<unknown>(null);

  const { control, handleSubmit, watch, setValue, formState } = useForm<Form>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: carriedEmail() || lastEmail || '', password: '' },
    reValidateMode: 'onSubmit',
  });
  const email = watch('email');

  // A changed email or password makes the last answer stale
  useEffect(() => {
    const sub = watch((_v, { name }) => {
      if (name) setOutcome((o) => (o?.kind === 'limited' ? o : null));
    });
    return () => sub.unsubscribe();
  }, [watch]);

  const onSubmit = handleSubmit(async (values) => {
    setOutcome(null);
    try {
      const res = await authApi.login(values.email, values.password);
      await useAuthStore.getState().startSession(res);
      // The page a web visitor opened before signing in (return-to.ts); empty on the phone
      router.replace(homeHref(takeReturnTo()));
    } catch (error) {
      const refused = signInOutcome(error);
      setOutcome(refused);
      if (refused.kind === 'limited') setLimitedUntil(Date.now() + LIMITED_FOR_MS);
    }
  });

  // The notice says "try your password again in 15 minutes": then the fields are back
  useEffect(() => {
    if (limitedUntil === null || !limit.over) return;
    setLimitedUntil(null);
    setOutcome((o) => (o?.kind === 'limited' ? null : o));
  }, [limitedUntil, limit.over]);

  const toForgot = () => {
    carryEmail(email.trim());
    router.push('/forgot');
  };

  // Screen 29: the main button sends a verification code instead
  const toRegister = () => {
    carryEmail(email);
    router.push('/register');
  };

  const sendCode = async () => {
    setSendingCode(true);
    setCodeError(null);
    try {
      await authApi.resendVerification(email.trim().toLowerCase());
      codeSent(email.trim().toLowerCase());
      router.push('/verify');
    } catch (error) {
      setCodeError(error);
    } finally {
      setSendingCode(false);
    }
  };

  // Screen 31: no code comes by itself, so that a stranger's guesses don't fill someone's mailbox
  const sendResetCode = async () => {
    setSendingCode(true);
    setCodeError(null);
    const to = email.trim().toLowerCase();
    try {
      await authApi.forgotPassword(to);
      carryEmail(to);
      router.push('/reset-code');
    } catch (error) {
      setCodeError(error);
    } finally {
      setSendingCode(false);
    }
  };

  const ended = reason === 'ended' || reason === 'everywhere';
  const limited = outcome?.kind === 'limited';

  const topNotice =
    reason === 'ended' ? (
      <Notice icon="lock" title="You’ve been signed out">
        It’s been more than 7 days since you last used Muhasabah, so we signed you out to keep your account safe. Nothing you logged has been lost.
      </Notice>
    ) : reason === 'everywhere' ? (
      <Notice tone="success" icon="lock" title="Signed out on all devices">
        Every device is now signed out. Sign in here to continue.
      </Notice>
    ) : params.note === 'verified' ? (
      // PROPOSED copy: arriving from Verify with an already-confirmed email (flows.md: "Sign in with a note")
      <Notice tone="success" icon="check" title="Your email is already confirmed">
        Sign in to continue.
      </Notice>
    ) : params.note === 'taken' ? (
      <Notice icon="mail" title="You already have an account">
        So no code is needed. Sign in, or choose a new password if you’ve forgotten it.
      </Notice>
    ) : params.note === 'again' ? (
      <Notice icon="lock" title="Sign in to go on">
        Type your password once more, and we’ll send you a new code.
      </Notice>
    ) : null;

  return (
    <AuthScreen
      navLabel="Sign in"
      onBack={() => {
        useAuthStore.getState().clearSignedOutReason();
        goBackOr('/welcome');
      }}
      title="Welcome back"
      body={ended ? 'Pick up where you left off.' : 'Sign in to return to your day.'}
      footer={
        <Text color="inkMuted" align="center">
          New to Muhasabah?{' '}
          <InlineLink strong onPress={toRegister}>
            {web ? 'Start on your phone' : 'Create an account'}
          </InlineLink>
        </Text>
      }
    >
      {limited ? null : topNotice}
      <OpenNow words="These open without signing in" />
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            ref={field.ref}
            label="Email"
            placeholder="you@example.com"
            keyboardType="email-address"
            inputMode="email"
            autoComplete="username"
            textContentType="username"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            readOnly={formState.isSubmitting || limited}
          />
        )}
      />

      {limited ? (
        // Screen 31: password sign-in is refused for 15 minutes, or until a code from the email is used
        <>
          <SignInNotice outcome={{ kind: 'limited' }} email={email} onResetPassword={toForgot} />
          <Button
            variant="primary"
            size="lg"
            block
            loading={sendingCode}
            onPress={sendResetCode}
          >
            {sendingCode ? 'Sending code' : 'Email me a code'}
          </Button>
          {codeError ? <Notice {...fallbackNotice(codeError)} /> : null}
          <View style={styles.center}>
            <Button
              variant="quiet"
              onPress={() => {
                setOutcome(null);
                setValue('email', '');
                setValue('password', '');
              }}
            >
              Use a different email
            </Button>
          </View>
        </>
      ) : (
        <>
          <View style={styles.passwordGroup}>
            <Controller
              control={control}
              name="password"
              render={({ field, fieldState }) => (
                <PasswordField
                  ref={field.ref}
                  label="Password"
                  autoComplete="current-password"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                  readOnly={formState.isSubmitting}
                  returnKeyType="go"
                  onSubmitEditing={onSubmit}
                />
              )}
            />
            <View style={styles.forgot}>
              <LinkButton underline minHeight={FORGOT_LINK_HEIGHT} onPress={toForgot}>
                Forgot password?
              </LinkButton>
            </View>
          </View>
          {outcome ? <SignInNotice outcome={outcome} email={email.trim().toLowerCase()} onResetPassword={toForgot} /> : null}
          {codeError ? <Notice {...fallbackNotice(codeError)} /> : null}
          {outcome?.kind === 'unverified' && !web ? (
            <Button variant="primary" size="lg" block loading={sendingCode} onPress={sendCode}>
              {sendingCode ? 'Sending code' : 'Send me a code'}
            </Button>
          ) : (
            <Button variant="primary" size="lg" block loading={formState.isSubmitting} onPress={onSubmit}>
              {formState.isSubmitting ? 'Signing in' : 'Sign in'}
            </Button>
          )}
          <Button variant="secondary" size="lg" block icon="phone" onPress={() => router.push(WITH_PHONE_HREF)}>
            {web ? 'Sign in with your phone' : 'Sign in with your other phone'}
          </Button>
        </>
      )}
    </AuthScreen>
  );
}

const useStyles = makeStyles((t) => ({
  passwordGroup: { gap: t.space[2] },
  forgot: { flexDirection: 'row', justifyContent: 'flex-end' },
  center: { alignItems: 'center' },
}));
