import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Keyboard, Platform } from 'react-native';
import { authApi } from '@/api/auth';
import { hasCode, isApiError } from '@/api/errors';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PasswordField } from '@/components/ui/PasswordField';
import { Strong, Text } from '@/components/ui/Text';
import { InlineLink } from '@/components/ui/TextLink';
import { TextField } from '@/components/ui/TextField';
import { AgeQuestion, saidUnder, TooYoung } from '@/features/auth/AgeQuestion';
import { AgreeBox } from '@/features/auth/AgreeBox';
import { agreement } from '@/features/auth/agreement';
import { codeSent } from '@/features/auth/begun';
import { carriedEmail, carryEmail } from '@/features/auth/carried-email';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { StartOnPhone } from '@/features/auth/StartOnPhone';
import { goBackOr } from '@/features/navigation';
import { passwordRequirements } from '@/utils/password-rules';
import { messages, normaliseEmail, registerSchema } from '@/utils/validators';

interface Form {
  email: string;
  password: string;
}

type Failure = { error: unknown } | null;

/** The website makes no accounts: people begin in the phone app. */
export default Platform.OS === 'web' ? StartOnPhone : SignUp;

/** The age first. Only an adult is asked for an email address and a password. */
function SignUp() {
  const [who, setWho] = useState<'adult' | 'under' | null>(saidUnder() ? 'under' : null);
  if (who === 'under') return <TooYoung />;
  return who === 'adult' ? <Register /> : <AgeQuestion onAdult={() => setWho('adult')} onUnder={() => setWho('under')} />;
}

/** Screens 07–10: Create account (POST /auth/register). */
function Register() {
  // The address that the server says has an account. Another one typed over it goes on as usual
  const [taken, setTaken] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure>(null);
  const terms = agreement();
  const [agreed, setAgreed] = useState(false);
  const [missed, setMissed] = useState(false);
  const { control, handleSubmit, watch, setError, formState } = useForm<Form>({
    resolver: zodResolver(registerSchema) as never,
    defaultValues: { email: carriedEmail(), password: '' },
    reValidateMode: 'onSubmit',
  });
  const password = watch('password');
  const email = watch('email');
  const isTaken = taken !== null && normaliseEmail(email) === taken;

  const send = handleSubmit(async (values) => {
    setFailure(null);
    if (terms && !agreed) return;
    try {
      await authApi.register(values.email, values.password, terms?.version);
      codeSent(values.email);
      router.push('/verify');
    } catch (error) {
      if (hasCode(error, 'EMAIL_TAKEN')) {
        setTaken(values.email);
        // It would lie over what this says
        Keyboard.dismiss();
        return;
      }
      if (isApiError(error) && error.isUnprocessable) {
        // Server-side validation: same placement as the client's (flows.md, Step 1)
        if (/email/i.test(error.message)) setError('email', { message: messages.emailIncomplete });
        if (/password/i.test(error.message)) setError('password', { message: messages.passwordRules });
        return;
      }
      setFailure({ error });
    }
  });

  const onSubmit = () => {
    const without = !!terms && !agreed;
    setMissed(without);
    // The keyboard may lie over what it says under the box
    if (without) Keyboard.dismiss();
    return send();
  };

  const toSignIn = () => {
    carryEmail(email);
    router.replace('/sign-in');
  };

  // Over this page, so that Back leads to what they typed
  const over = (to: '/sign-in' | '/forgot') => {
    carryEmail(normaliseEmail(email));
    router.push(to);
  };

  return (
    <AuthScreen
      navLabel="Create account"
      onBack={() => goBackOr('/welcome')}
      steps={{ count: 7, filled: 1, label: 'Step 1 of 7' }}
      overline="Step 1 of 7 · Your account"
      title="Create your account"
      body="Only you can read what you log. We’ll send a 6-digit code to confirm your email."
      footer={
        isTaken ? null : (
          <Text color="inkMuted" align="center">
            Already have an account?{' '}
            <InlineLink strong onPress={toSignIn}>
              Sign in
            </InlineLink>
          </Text>
        )
      }
    >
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
            autoComplete="email"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            readOnly={formState.isSubmitting}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <PasswordField
            ref={field.ref}
            label="Password"
            autoComplete="new-password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            requirements={passwordRequirements(password)}
            error={fieldState.error?.message}
            readOnly={formState.isSubmitting}
            returnKeyType="go"
            onSubmitEditing={onSubmit}
          />
        )}
      />
      {terms ? (
        <AgreeBox
          agreement={terms}
          checked={agreed}
          onChange={(on) => {
            setAgreed(on);
            setMissed(false);
          }}
          missed={missed}
          disabled={formState.isSubmitting}
        />
      ) : null}
      {failure ? <Notice {...fallbackNotice(failure.error)} /> : null}
      {isTaken ? (
        <>
          <Notice icon="mail" title="You already have an account">
            It’s with <Strong>{taken}</Strong>. Sign in, or correct the email above if that’s a typing mistake.
          </Notice>
          <Button variant="primary" size="lg" block onPress={() => over('/sign-in')}>
            Sign in
          </Button>
          <Button variant="quiet" size="lg" block onPress={() => over('/forgot')}>
            Forgot password?
          </Button>
        </>
      ) : (
        <Button variant="primary" size="lg" block loading={formState.isSubmitting} onPress={onSubmit}>
          {formState.isSubmitting ? 'Creating your account' : 'Create account'}
        </Button>
      )}
    </AuthScreen>
  );
}
