import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';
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
import { CodeCard, handOver } from './CodeCard';
import { CodeField } from './CodeField';
import { UNLOCK_HREF } from './home';
import { KeyNeedNotice, useAskUnseen } from './KeyNeed';
import { useConfirmed } from './useConfirmed';
import { dayOf, records, WHY } from './words';

type Shown = { what: 'device'; code: string; until: number } | { what: 'recovery'; code: string; key: boolean } | null;
/** What they're about to do, explained first. */
type Asking = 'code' | 'key';
const CODE_NAME = 'Muhasabah recovery code';

/**
 * Settings › Recovery code: whether they still have it, a code for another
 * device, and what to do when it is lost or someone saw it.
 */
export function RecoveryScreen() {
  const { code: first, codeKept, codeMark, joined, hasKey, changingKey, apart } = keep.state();
  useAskUnseen(codeMark === 'unseen');
  const [shown, setShown] = useState<Shown>(null);
  const [checking, setChecking] = useState(false);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [lacking, setLacking] = useState<{ what: 'code' | 'key' | 'first'; count: number } | null>(null);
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
  const saveFirst = (without = 0) =>
    confirmed.run(async () => {
      try {
        if (!(await keep.firstCode(without))) toast.show({ message: 'You have a code already, from another device', icon: 'check' });
      } catch (e) {
        if (!(e instanceof Lacking)) throw e;
        setLacking({ what: 'first', count: e.count });
      }
    });

  if (first) return <FirstCode code={first} />;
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
  const unseen = codeMark === 'unseen';
  // A browser that a phone let in: the phone can make the code without a new key
  const onPhone = unseen && joined && !hasKey;
  const lost = () => (hasKey ? void another('code') : setAsking('code'));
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
        body={
          onPhone
            ? 'You don’t have one yet, and without it nobody can open your entries if you lose your phone. Make it there: Settings, Recovery code, Show my code.'
            : unseen
            ? `It opens your entries on a new device if this ${hasKey ? 'phone is lost or broken' : 'browser forgets them'}. You don’t have one yet, and nobody else can open them for you.`
            : 'It opens your entries on a new device when you don’t have this one. We don’t have it, and neither does this device.'
        }
      >
        <KeyNeedNotice at="recovery" onNewKey={changingKey ? undefined : () => setAsking('key')} />
        {confirmed.failed ? <Notice {...fallbackNotice(confirmed.failed)} /> : null}

        {codeMark === 'shown' ? (
          <Notice icon="lock" title="Did you save your code?" actionLabel="Yes, check it" onAction={() => setChecking(true)} {...(changingKey ? null : { secondaryLabel: 'No, get a new one', onSecondary: lost })}>
            We showed it here, and hid it again after ten minutes. If you saved it, it works.
          </Notice>
        ) : null}
        {onPhone ? <Text color="inkMuted">If your phone is gone, make it here. A browser makes it together with a new key, so any other device asks for it once.</Text> : null}
        {unseen ? (
          <Button variant={onPhone ? 'secondary' : 'primary'} size="lg" block loading={confirmed.busy} onPress={() => void saveFirst()}>
            {confirmed.busy ? 'Making your code' : onPhone ? 'Make it here' : 'Show my code'}
          </Button>
        ) : (
        <ListGroup>
          <ListRow icon="check" title={codeKept ? 'Check your code again' : 'Check that you still have it'} subtitle={codeKept ? 'You have typed it before' : 'Type it once, so you know that it works'} chevron onPress={() => setChecking(true)} />
        </ListGroup>
        )}
        {hasKey ? (
          <ListGroup footer="Shows a code that works once, for ten minutes. Type it on your other phone or in the browser.">
            <ListRow icon="phone" title="Add a device" chevron onPress={() => void addDevice()} />
          </ListGroup>
        ) : null}
        <ListGroup footer={changingKey ? 'A new code is getting ready. You can ask for another one once that’s done.' : undefined}>
          {unseen ? null : <ListRow title="I lost my code" subtitle="Get a new one" chevron onPress={changingKey ? undefined : lost} />}
          {/* The server's email about a new code sends people to this row by its name, whatever this device knows */}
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
            <Text color="inkMuted">{unseen ? 'You get a code to keep.' : 'Your old code stops working.'} Your other devices are signed out, and ask for the new code once.</Text>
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
                void (what === 'first' ? saveFirst(count) : another(what, count));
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
      body="Update Muhasabah there first: an older version doesn’t know this code. Then sign in with your email and password, and it asks for the code."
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

/**
 * The first code that anyone sees. It counts already, so there is nothing to
 * type back, and leaving this page loses nothing: Today offers the same code
 * again for ten minutes. Then it is hidden, and the page before asks whether
 * they have it.
 */
function FirstCode({ code }: { code: string }) {
  const web = Platform.OS === 'web';
  const [handed, setHanded] = useState(false);
  const save = async () => {
    if (await handOver(code, CODE_NAME)) setHanded(true);
  };
  const done = async () => {
    await keep.codeSaved();
    toast.show({ message: 'Your code is ready for a new device', icon: 'check' });
    goBackOr(SETTINGS_HREF);
  };
  return (
    <SettingsScreen
      backLabel="Back"
      onBack={() => goBackOr(SETTINGS_HREF)}
      title="Your way back in"
      body={web ? 'If this browser forgets your entries, this code opens them again, here or on a phone.' : 'If this phone is lost or broken, this code opens your entries on the next one.'}
      footer={
        <>
          <Button variant="primary" size="lg" block onPress={() => void (handed ? done() : save())}>
            {handed ? 'I’ve saved it' : web ? 'Copy it' : 'Save it'}
          </Button>
          <Button variant="quiet" size="lg" block onPress={() => void (handed ? save() : done())}>
            {handed ? (web ? 'Copy it again' : 'Save it again') : 'I’ve written it down'}
          </Button>
        </>
      }
    >
      <CodeCard code={code} name={CODE_NAME} save={false} />
      <Notice icon="lock">Keep it in your notes, your password manager or on paper. We don’t have it, so we can’t send it to you later.</Notice>
      {/* True of every server: one emails about new keys only, which is what a browser makes, and the next about every new code */}
      <Text color="inkMuted">If you get an email about a new recovery code or a new key, this is the one it means.</Text>
    </SettingsScreen>
  );
}

/** A code that counts for nothing until it has been typed back. Leaving before that changes nothing. */
function NewCode({ code, newKey, onDone }: { code: string; newKey: boolean; onDone: () => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | undefined>();
  const unseen = keep.state().codeMark === 'unseen';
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
        body={unseen ? 'Keep it, then type it below. It counts once everything is locked with the new key.' : `Keep it, then type it below. Until ${newKey ? 'everything is locked with the new key' : 'you do'}, your old code still counts.`}
        footer={
          <Button variant="primary" size="lg" block loading={confirmed.busy} onPress={() => void finish()}>
            {confirmed.busy ? (newKey ? 'Locking everything' : 'Checking') : 'Done'}
          </Button>
        }
      >
        <CodeCard code={code} name={CODE_NAME} />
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
