import { useRef, useState, type ReactNode } from 'react';
import { isApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PasswordField } from '@/components/ui/PasswordField';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { keep } from '@/ledger/here';
import { messages } from '@/utils/validators';

const isCode = (error: unknown, code: string) => (error as { code?: string } | null)?.code === code;

/**
 * Does something that could lock the person out. The server wants the
 * password for it, unless they gave it in the last minutes: then this asks,
 * and goes on by itself. `run` gives false when they thought better of it.
 */
export function useConfirmed(): { run: (work: () => Promise<void>) => Promise<boolean>; busy: boolean; failed: unknown; sheet: ReactNode } {
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [trouble, setTrouble] = useState<unknown>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  const answer = useRef<((given: boolean) => void) | null>(null);

  const run = async (work: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setFailed(null);
    try {
      try {
        await work();
      } catch (e) {
        if (!isCode(e, 'CONFIRM_PASSWORD')) throw e;
        setPassword('');
        setError(undefined);
        setTrouble(null);
        setAsking(true);
        const given = await new Promise<boolean>((resolve) => (answer.current = resolve));
        setAsking(false);
        if (!given) return false;
        await work();
      }
      return true;
    } catch (e) {
      setFailed(e);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const give = async () => {
    if (!password) return setError(messages.passwordEmpty);
    setChecking(true);
    setTrouble(null);
    try {
      await keep.confirm(password);
      answer.current?.(true);
    } catch (e) {
      if (isApiError(e) && e.code === 'INVALID_PASSWORD') setError(messages.passwordWrongCurrent);
      else setTrouble(e);
    } finally {
      setChecking(false);
    }
  };

  return {
    run,
    busy,
    failed,
    sheet: (
      <Sheet
        visible={asking}
        title="Your password first"
        onClose={() => answer.current?.(false)}
        actions={
          <Button variant="primary" size="lg" block loading={checking} onPress={() => void give()}>
            {checking ? 'Checking' : 'Continue'}
          </Button>
        }
      >
        <Text color="inkMuted">So that nobody who picks up your device can do this.</Text>
        <PasswordField
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            setError(undefined);
          }}
          error={error}
          readOnly={checking}
          returnKeyType="go"
          onSubmitEditing={() => void give()}
        />
        {trouble ? <Notice {...fallbackNotice(trouble)} /> : null}
      </Sheet>
    ),
  };
}
