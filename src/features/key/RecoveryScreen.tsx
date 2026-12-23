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
import { CodeCard } from './CodeCard';
import { CodeField } from './CodeField';
import { UNLOCK_HREF } from './home';
import { useConfirmed } from './useConfirmed';
import { dayOf, WHY } from './words';

type Shown = { what: 'device'; code: string; until: number } | { what: 'recovery'; code: string } | null;

/**
 * Settings › Recovery code: whether they still have it, a code for another
 * device, and what to do when it is lost or someone saw it.
 */
export function RecoveryScreen() {
  const { codeKept, hasKey, changingKey, leaving, wantsPassword, broken, gaps, waiting, failed, apart } = keep.state();
  // A browser makes the new vault from its own copy, so that has to be whole
  const incomplete = !hasKey && (gaps || broken > 0 || (failed && waiting > 0));
  const [shown, setShown] = useState<Shown>(null);
  const [checking, setChecking] = useState(false);
  const [seen, setSeen] = useState(false);
  const confirmed = useConfirmed();

  const addDevice = () =>
    confirmed.run(async () => {
      const { code, expiresAt } = await keep.leaveKey();
      setShown({ what: 'device', code, until: Date.parse(expiresAt) });
    });
  const lost = () =>
    confirmed.run(async () => {
      await keep.newCode();
      setShown({ what: 'recovery', code: keep.recoveryCode()! });
    });
  const newKey = async () => {
    setSeen(false);
    await confirmed.run(async () => {
      await keep.newKey();
      setShown({ what: 'recovery', code: keep.recoveryCode()! });
    });
  };

  if (shown?.what === 'recovery') return <NewCode code={shown.code} typedBack={!hasKey} onDone={() => setShown(null)} />;
  if (shown?.what === 'device') return <DeviceCode code={shown.code} until={shown.until} onDone={() => setShown(null)} />;
  if (apart) {
    return (
      <SettingsScreen backLabel="Settings" onBack={() => goBackOr(SETTINGS_HREF)} title="Recovery code" body="You started again on this device. What you log stays here for now.">
        <Notice icon="clock" title={apart.due ? `Your earlier entries are erased on ${dayOf(apart.due)}` : 'Your earlier entries are still there'} actionLabel="I found my code" onAction={() => router.push(UNLOCK_HREF)}>
          Until then your code still opens them, and nothing you logged since is lost.
        </Notice>
      </SettingsScreen>
    );
  }
  return (
    <>
      <SettingsScreen
        backLabel="Settings"
        onBack={() => goBackOr(SETTINGS_HREF)}
        title="Recovery code"
        body="It opens your entries on a new device when you don’t have this one. We don’t have it, and neither does this device."
      >
        {changingKey ? (
          <Notice icon="lock" title="Locking everything with your new key" {...(leaving || wantsPassword ? { actionLabel: leaving ? 'Finish anyway' : 'Finish', onAction: () => void confirmed.run(() => keep.finishKey()) } : null)}>
            {leaving
              ? `${leaving === 1 ? 'One of your records is' : `${leaving} of your records are`} damaged and can’t be opened on any device. Finishing removes ${leaving === 1 ? 'it' : 'them'} for good.`
              : wantsPassword
                ? 'Everything is locked again. Finish it with your password, so your old key opens nothing any more.'
                : 'It goes on by itself while the app is open.'}
          </Notice>
        ) : null}
        {confirmed.failed ? <Notice {...fallbackNotice(confirmed.failed)} /> : null}
        {incomplete ? (
          <Notice icon="clock" title="This browser doesn’t have everything yet">
            You can get a new code here once all your entries have arrived.
          </Notice>
        ) : null}

        <ListGroup>
          <ListRow icon="check" title={codeKept ? 'Check your code again' : 'Check that you still have it'} subtitle={codeKept ? 'You have typed it before' : 'Type it once, so you know that it works'} chevron onPress={() => setChecking(true)} />
        </ListGroup>
        {hasKey ? (
          <ListGroup footer="Shows a code that works once, for ten minutes. Type it on your other phone or in the browser.">
            <ListRow icon="phone" title="Add a device" chevron onPress={() => void addDevice()} />
          </ListGroup>
        ) : null}
        <ListGroup footer={hasKey ? undefined : 'Makes a new code from this browser. Your other devices will ask for it once.'}>
          <ListRow title="I lost my code" subtitle="Get a new one" chevron onPress={incomplete ? undefined : () => void lost()} />
          {hasKey ? <ListRow title="Someone may have seen it" subtitle="Lock everything with a new key" chevron onPress={() => setSeen(true)} /> : null}
        </ListGroup>
      </SettingsScreen>

      <CheckSheet visible={checking} onClose={() => setChecking(false)} />
      <Sheet
        visible={seen}
        title="Lock everything with a new key"
        onClose={() => setSeen(false)}
        actions={
          <Button variant="primary" size="lg" block onPress={() => void newKey()}>
            Continue
          </Button>
        }
      >
        <Text color="inkMuted">Your old code stops working, and your other devices ask for the new one once.</Text>
        <Text color="inkMuted">
          If a phone was lost or stolen, remove it from your Apple or Google account first, and sign it out under Account, Signed-in devices. What it already holds can’t be taken back.
        </Text>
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

function NewCode({ code, typedBack, onDone }: { code: string; typedBack: boolean; onDone: () => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | undefined>();
  const confirmed = useConfirmed();
  // Without a phone the new code is only used once they've shown that they have it
  const finish = () =>
    confirmed.run(async () => {
      const tried = await (typedBack ? keep.replace(typed) : keep.codeKept(typed));
      if (!tried.ok) return setError(WHY[tried.why]);
      toast.show({ message: 'Your new code works', icon: 'check' });
      onDone();
    });
  return (
    <>
      <SettingsScreen
        backLabel="Recovery code"
        onBack={onDone}
        title="Your new recovery code"
        body={typedBack ? 'Keep it, then type it below. Until you do, your old code still counts.' : 'Your old code no longer works. Keep this one, then type it below to be sure.'}
        footer={
          <Button variant="primary" size="lg" block loading={confirmed.busy} onPress={() => void finish()}>
            {confirmed.busy ? 'Checking' : 'Done'}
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
