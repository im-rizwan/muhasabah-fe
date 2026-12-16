import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { authApi } from '@/api/auth';
import { Button } from '@/components/ui/Button';
import { PasswordField } from '@/components/ui/PasswordField';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';
import { messages } from '@/utils/validators';
import { SignInNotice, signInOutcome, type SignInOutcome } from './sign-in-outcome';

/**
 * Screen 55: signed out mid-use (another device, or a password change).
 * Shown over the current screen; signing in releases the waiting requests so
 * nothing typed is lost. It can't be swiped away: the only ways out are
 * signing in or "Forgot password?".
 */
export function SessionExpiredSheet() {
  const reauth = useAuthStore((s) => s.reauth);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [outcome, setOutcome] = useState<SignInOutcome | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (reauth) {
      setPassword('');
      setPasswordError(undefined);
      setOutcome(null);
    }
  }, [reauth]);

  const email = reauth?.email ?? '';

  const signIn = async () => {
    if (!password) {
      setPasswordError(messages.passwordEmpty);
      return;
    }
    setPasswordError(undefined);
    setOutcome(null);
    setBusy(true);
    try {
      const res = await authApi.login(email, password);
      await useAuthStore.getState().completeReauth(res);
    } catch (error) {
      setOutcome(signInOutcome(error));
    } finally {
      setBusy(false);
    }
  };

  const leaveTo = async (pathname: '/forgot' | '/reset-code') => {
    await useAuthStore.getState().abandonReauth();
    router.replace({ pathname, params: pathname === '/reset-code' ? { email, from: 'limited' } : { email } });
  };

  return (
    <Sheet
      visible={!!reauth}
      title="Please sign in again"
      actions={
        outcome?.kind === 'limited' ? (
          <Button variant="primary" size="lg" block onPress={() => leaveTo('/reset-code')}>
            Enter the code
          </Button>
        ) : (
          <>
            <Button variant="primary" size="lg" block loading={busy} onPress={signIn}>
              {busy ? 'Signing in' : 'Sign in'}
            </Button>
            <Button variant="quiet" size="lg" block onPress={() => leaveTo('/forgot')}>
              Forgot password?
            </Button>
          </>
        )
      }
    >
      <Text color="inkMuted">
        This {thisDeviceName()} was signed out, maybe from another device or after a password change. Sign in and you’ll come straight back here.
        Nothing has been lost.
      </Text>
      <TextField label="Email" value={email} readOnly autoComplete="username" textContentType="username" />
      {outcome?.kind === 'limited' ? null : (
        <PasswordField
          label="Password"
          autoComplete="current-password"
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            if (outcome) setOutcome(null);
          }}
          error={passwordError}
          readOnly={busy}
          returnKeyType="go"
          onSubmitEditing={signIn}
        />
      )}
      {outcome ? <SignInNotice outcome={outcome} email={email} onResetPassword={() => leaveTo('/forgot')} /> : null}
    </Sheet>
  );
}
