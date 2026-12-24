import { router } from 'expo-router';
import { useState } from 'react';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { goBackOr, SETTINGS_HREF } from '@/features/navigation';
import { useWaitUntil } from '@/hooks/useCodeTimer';
import { keep } from '@/ledger/here';
import { Lacking } from '@/ledger/keep';
import { Unused } from '@/vault/door';
import { CodeCard } from './CodeCard';
import { CodeField } from './CodeField';
import { UNLOCK_HREF } from './home';
import { KeyNeedNotice } from './KeyNeed';
import { useConfirmed } from './useConfirmed';
import { dayOf, records, WHY } from './words';

type Shown = { what: 'device'; code: string; until: number } | { what: 'recovery'; code: string; key: boolean } | null;
/** What they're about to do, explained first. */
type Asking = 'code' | 'key';

/**
 * Settings › Recovery code: whether they still have it, a code for another
 * device, and what to do when it is lost or someone saw it.
 */
export function RecoveryScreen() {
  const { codeKept, hasKey, changingKey, apart } = keep.state();
  const [shown, setShown] = useState<Shown>(null);
  const [checking, setChecking] = useState(false);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [lacking, setLacking] = useState<{ what: 'code' | 'key'; count: number } | null>(null);
  const confirmed = useConfirmed();

  const addDevice = () =>
    confirmed.run(async () => {
      const { code, expiresAt } = await keep.leaveKey();
      setShown({ what: 'device', code, until: Date.parse(expiresAt) });
    });
  const another = (what: 'code' | 'key', without = 0) =>
    confirmed.run(async () => {
      try {
        const code = await keep.another(what, { signOutOthers: what === 'key', without });
        setShown({ what: 'recovery', code, key: what === 'key' || !hasKey });
      } catch (e) {
        if (!(e instanceof Lacking)) throw e;
        setLacking({ what, count: e.count });
      }
    });

  if (shown?.what === 'recovery') return <NewCode code={shown.code} newKey={shown.key} onDone={() => setShown(null)} />;
  if (shown?.what === 'device') return <DeviceCode code={shown.code} until={shown.until} onDone={() => setShown(null)} />;
  if (apart) {
    return (
      <SettingsScreen backLabel="Settings" onBack={() => goBackOr(SETTINGS_HREF)} title="Recovery code" body="You started again on this device. What you log stays here for now.">
        <Notice icon="clock" title={apart.due ? `Your earlier entries are erased on ${dayOf(apart.due)}` : 'Your earlier entries are still there'} actionLabel="I found my code" onAction={() => router.push(UNLOCK_HREF)}>
          Until then your code still opens them. If you also asked to delete your account, everything you logged since goes with it that day.
        </Notice>
      </SettingsScreen>
    );
  }
  const begin = () => {
    const what = asking!;
    setAsking(null);
    void another(what);
  };
  return (
    <>
      <SettingsScreen
        backLabel="Settings"
        onBack={() => goBackOr(SETTINGS_HREF)}
        title="Recovery code"
        body="It opens your entries on a new device when you don’t have this one. We don’t have it, and neither does this device."
      >
        <KeyNeedNotice at="recovery" onNewKey={changingKey ? undefined : () => setAsking('key')} />
        {confirmed.failed ? <Notice {...fallbackNotice(confirmed.failed)} /> : null}

        <ListGroup>
          <ListRow icon="check" title={codeKept ? 'Check your code again' : 'Check that you still have it'} subtitle={codeKept ? 'You have typed it before' : 'Type it once, so you know that it works'} chevron onPress={() => setChecking(true)} />
        </ListGroup>
        {hasKey ? (
          <ListGroup footer="Shows a code that works once, for ten minutes. Type it on your other phone or in the browser.">
            <ListRow icon="phone" title="Add a device" chevron onPress={() => void addDevice()} />
          </ListGroup>
        ) : null}
        <ListGroup footer={changingKey ? 'A new code is getting ready. You can ask for another one once that’s done.' : undefined}>
          <ListRow title="I lost my code" subtitle="Get a new one" chevron onPress={changingKey ? undefined : () => (hasKey ? void another('code') : setAsking('code'))} />
          <ListRow title="Someone may have seen it" subtitle="Or a phone was lost: lock everything with a new key" chevron onPress={changingKey ? undefined : () => setAsking('key')} />
        </ListGroup>
      </SettingsScreen>

      <CheckSheet visible={checking} onClose={() => setChecking(false)} />
      <Sheet
        visible={asking !== null}
        title={asking === 'code' ? 'Get a new code here' : 'Lock everything with a new key'}
        onClose={() => setAsking(null)}
        actions={
          <Button variant="primary" size="lg" block onPress={begin}>
            Continue
          </Button>
        }
      >
        {asking === 'code' ? (
          <Text color="inkMuted">A browser makes the new code together with a new key. Your other devices ask for the new code once.</Text>
        ) : (
          <>
            <Text color="inkMuted">Your old code stops working. Your other devices are signed out, and ask for the new code once.</Text>
            <Text color="inkMuted">
              If a phone was lost or stolen, remove it from your Apple or Google account too. What it already holds can’t be taken back.
            </Text>
          </>
        )}
      </Sheet>
      <Sheet
        visible={lacking !== null}
        title={lacking ? `${records(lacking.count)} can’t come along` : ''}
        onClose={() => setLacking(null)}
        actions={
          <>
            <Button variant="primary" size="lg" block onPress={() => setLacking(null)}>
              Not now
            </Button>
            <Button
              variant="secondary"
              size="lg"
              block
              onPress={() => {
                const { what, count } = lacking!;
                setLacking(null);
                void another(what, count);
              }}
            >
              Go on without {lacking?.count === 1 ? 'it' : 'them'}
            </Button>
          </>
        }
      >
        <Text color="inkMuted">
          This device can’t open everything that your account holds. Another device of yours may have it: open Muhasabah there while it’s connected, then try again.
        </Text>
        <Text color="inkMuted">Going on without {lacking?.count === 1 ? 'it' : 'them'} is for good.</Text>
      </Sheet>
      {confirmed.sheet}
    </>
  );
}

function CheckSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [trouble, setTrouble] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    setTrouble(null);
    try {
      const tried = await keep.codeKept(typed);
      if (!tried.ok) return setError(WHY[tried.why]);
      setTyped('');
      onClose();
      toast.show({ message: 'That’s the right code', icon: 'check' });
    } catch (e) {
      setTrouble(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      title="Type your recovery code"
      onClose={onClose}
      actions={
        <Button variant="primary" size="lg" block loading={busy} onPress={() => void check()}>
          {busy ? 'Checking' : 'Check'}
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
    </Sheet>
  );
}

function DeviceCode({ code, until, onDone }: { code: string; until: number; onDone: () => void }) {
  const wait = useWaitUntil(until);
  return (
    <SettingsScreen
      backLabel="Recovery code"
      onBack={onDone}
      title="Type this on your other device"
      body="Sign in there with your email and password. It then asks for a code."
      footer={
        <Button variant="primary" size="lg" block onPress={onDone}>
          Done
        </Button>
      }
    >
      {wait.over ? (
        <Notice icon="clock" title="This code has run out">
          Go back and make another one.
        </Notice>
      ) : (
        <CodeCard code={code} name="Code for another device" save={false} />
      )}
      {wait.over ? null : <Text color="inkMuted">It works once, for ten minutes. Don’t send it to anyone: whoever has it and your password can read what you log.</Text>}
    </SettingsScreen>
  );
}

/** A code that counts for nothing until it has been typed back. Leaving before that changes nothing. */
function NewCode({ code, newKey, onDone }: { code: string; newKey: boolean; onDone: () => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | undefined>();
  const confirmed = useConfirmed();
  const back = () => {
    void keep.stay().catch(() => undefined);
    onDone();
  };
  const finish = () =>
    confirmed.run(async () => {
      try {
        const tried = await keep.agree(typed);
        if (!tried.ok) return setError(WHY[tried.why]);
      } catch (e) {
        // Said where they come back to: this code is of no use any more
        if (e instanceof Unused) return onDone();
        throw e;
      }
      if (!keep.state.getState().changingKey) toast.show({ message: 'Your new code works', icon: 'check' });
      onDone();
    });
  return (
    <>
      <SettingsScreen
        backLabel="Recovery code"
        onBack={back}
        title="Your new recovery code"
        body={`Keep it, then type it below. Until ${newKey ? 'everything is locked with the new key' : 'you do'}, your old code still counts.`}
        footer={
          <Button variant="primary" size="lg" block loading={confirmed.busy} onPress={() => void finish()}>
            {confirmed.busy ? (newKey ? 'Locking everything' : 'Checking') : 'Done'}
          </Button>
        }
      >
        <CodeCard code={code} name="Muhasabah recovery code" />
        <CodeField
          label="Type it here"
          value={typed}
          onChangeText={(v) => {
            setTyped(v);
            setError(undefined);
          }}
          error={error}
          readOnly={confirmed.busy}
          onSubmitEditing={() => void finish()}
        />
        {confirmed.failed ? <Notice {...fallbackNotice(confirmed.failed)} /> : null}
      </SettingsScreen>
      {confirmed.sheet}
    </>
  );
}
