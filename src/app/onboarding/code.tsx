import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { CodeCard } from '@/features/key/CodeCard';
import { CodeField } from '@/features/key/CodeField';
import { homeHref } from '@/features/key/home';
import { WHY } from '@/features/key/words';
import { keep } from '@/ledger/here';

/**
 * The recovery code, right after it was made. A phone goes on once they've
 * kept it. A browser can lose its storage any day, so there it is typed back
 * before anything is saved.
 */
export default function RecoveryCode() {
  const mustType = keep.state((s) => s.standing === 'code');
  const [code] = useState(() => keep.state.getState().code ?? keep.recoveryCode());
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [trouble, setTrouble] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  if (!code) return <Redirect href={homeHref()} />;

  const onward = () => {
    const next = homeHref();
    router.replace(next === '/onboarding/code' ? '/onboarding/about' : next);
  };
  const check = async () => {
    setBusy(true);
    setTrouble(null);
    try {
      const tried = await keep.begin(typed);
      if (tried.ok) onward();
      else setError(WHY[tried.why]);
    } catch (e) {
      setTrouble(e);
    } finally {
      setBusy(false);
    }
  };

  if (typing) {
    return (
      <AuthScreen
        navLabel="Your recovery code"
        onBack={() => setTyping(false)}
        title="Now type it here"
        body="To be sure that the code you kept is the right one."
        footer={
          <Button variant="primary" size="lg" block loading={busy} onPress={() => void check()}>
            {busy ? 'Checking' : 'Continue'}
          </Button>
        }
      >
        <CodeField
          label="Recovery code"
          value={typed}
          onChangeText={(v) => {
            setTyped(v);
            setError(undefined);
          }}
          error={error}
          readOnly={busy}
          onSubmitEditing={() => void check()}
        />
        {trouble ? <Notice {...fallbackNotice(trouble)} /> : null}
      </AuthScreen>
    );
  }
  return (
    <AuthScreen
      navLabel="Your recovery code"
      title="Keep this code safe"
      body="What you log is locked with a key that only you have. If you lose this device, this code opens it again on another one."
      footer={
        <Button variant="primary" size="lg" block onPress={() => (mustType ? setTyping(true) : onward())}>
          I’ve kept it
        </Button>
      }
    >
      <CodeCard code={code} name="Muhasabah recovery code" />
      <Notice icon="lock">Write it down, or put it in your password manager. We don’t have it, so we can’t send it to you later.</Notice>
    </AuthScreen>
  );
}
