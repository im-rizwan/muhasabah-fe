import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { isApiError } from '@/api/errors';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { CodeField } from '@/features/key/CodeField';
import { homeHref, RECOVERY_HREF, WITH_PHONE_HREF } from '@/features/key/home';
import { SignOutSheet } from '@/features/key/SignOutSheet';
import { changes, dayOf, ERASED_AFTER_MS, WHERE, WHY } from '@/features/key/words';
import { takeReturnTo } from '@/features/web/return-to';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';

const web = Platform.OS === 'web';

/** Signed in, and their entries aren't open on this device yet: finding out, a code, fetching them, or erased elsewhere. */
export default function Unlock() {
  const status = useAuthStore((s) => s.status);
  const { standing, failed, apart } = keep.state();
  // Someone who started again opens this page to type an earlier code. Whoever comes in with a code only passes through
  const [passing, setPassing] = useState(() => standing !== 'open');
  if (status === 'booting') return <Redirect href="/" />;
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  if (standing === 'erased') return <Erased />;
  // Someone who started again may still find their code (Settings)
  if (standing === 'locked' || (standing === 'open' && apart && !passing)) return <Locked back={standing === 'open'} onOpened={() => setPassing(true)} />;
  if (standing === 'open' || standing === 'closed') return <Onward />;
  return <Waiting failed={failed} fetching={standing === 'arriving'} />;
}

function Onward() {
  // Once the navigator is there: this page can be the first one that a browser opens
  useFocusEffect(useCallback(() => router.replace(homeHref(takeReturnTo())), []));
  return null;
}

/** Straight away when nothing would be lost by it. After asking when something wasn't sent, or this device has the key already. */
function useSignOut() {
  const [asking, setAsking] = useState(false);
  const signOut = () => {
    const { waiting, standing } = keep.state.getState();
    if (waiting || standing === 'arriving') return setAsking(true);
    void useAuthStore
      .getState()
      .signOut()
      // Refused by the phone: the sheet asks once more, and says why it doesn't work
      .then(() => router.replace('/sign-in'), () => setAsking(true));
  };
  return { signOut, sheet: <SignOutSheet visible={asking} onClose={() => setAsking(false)} /> };
}

function Waiting({ failed, fetching }: { failed: boolean; fetching: boolean }) {
  const styles = useStyles();
  const { signOut, sheet } = useSignOut();
  const again = () => void (fetching ? keep.send() : keep.come());
  // While it can't be reached, quietly again
  useEffect(() => {
    if (!failed || fetching) return undefined;
    const timer = setTimeout(() => void keep.come(), 5_000);
    return () => clearTimeout(timer);
  }, [failed, fetching]);
  return (
    <AuthScreen
      title={fetching ? 'Bringing your entries here' : 'One moment'}
      body={fetching ? 'This happens once on each device.' : 'Checking whether you have entries on another device.'}
      footer={
        <Button variant="quiet" size="lg" block onPress={signOut}>
          Sign out
        </Button>
      }
    >
      {failed && isApiError(keep.trouble) && keep.trouble.code === 'SERVER_FULL' ? (
        <Notice {...fallbackNotice(keep.trouble)} />
      ) : failed ? (
        <Notice icon="globe" title="Muhasabah can’t be reached right now" actionLabel="Try again" onAction={again}>
          It goes on by itself once there’s a connection.
        </Notice>
      ) : (
        <View style={styles.center}>
          <Loader size={28} />
        </View>
      )}
      {sheet}
    </AuthScreen>
  );
}

function Locked({ back, onOpened }: { back: boolean; onOpened: () => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [trouble, setTrouble] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [forNow, setForNow] = useState(false);
  const [without, setWithout] = useState(false);

  const open = async () => {
    setBusy(true);
    setTrouble(null);
    try {
      const tried = await keep.unlock(typed, { forNow });
      if (tried.ok) onOpened();
      else setError(WHY[tried.why]);
    } catch (e) {
      setTrouble(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <AuthScreen
        onBack={back ? () => router.back() : undefined}
        title={back ? 'Open your earlier entries' : 'Open your entries'}
        body={back ? 'What you’ve logged since joins them.' : 'They’re locked, and this device doesn’t have the key yet.'}
        footer={
          <>
            <Button variant="primary" size="lg" block loading={busy} onPress={() => void open()}>
              {busy ? 'Opening' : 'Open'}
            </Button>
            <Button variant="secondary" size="lg" block icon="phone" onPress={() => router.push(WITH_PHONE_HREF)}>
              {web ? 'Use my phone instead' : 'Use my other phone instead'}
            </Button>
            {back ? null : (
              <Button variant="quiet" size="lg" block onPress={() => setWithout(true)}>
                I don’t have a code
              </Button>
            )}
          </>
        }
      >
        <CodeField
          label="Code"
          helper="The recovery code you kept, or one from a device where you’re signed in."
          value={typed}
          onChangeText={(v) => {
            setTyped(v);
            setError(undefined);
          }}
          error={error}
          readOnly={busy}
          onSubmitEditing={() => void open()}
        />
        <Text color="inkMuted">{WHERE}</Text>
        {web ? (
          <Switch label="Only until I close this tab" description="For a computer that others use too." checked={forNow} onChange={setForNow} />
        ) : null}
        {trouble ? <Notice {...fallbackNotice(trouble)} /> : null}
      </AuthScreen>
      <WithoutCode visible={without} onClose={() => setWithout(false)} />
    </>
  );
}

/**
 * "I don't have a code" is true of most people whose entries are safe on their
 * other phone. So that phone comes first, and erasing is asked twice, by its
 * name and with the day.
 */
function WithoutCode({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  // The day that erasing would happen, once they've asked for it
  const [sure, setSure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<unknown>(null);
  const { signOut, sheet } = useSignOut();
  const close = () => {
    setTrouble(null);
    onClose();
  };
  const usePhone = () => {
    close();
    router.push(WITH_PHONE_HREF);
  };
  const erase = async () => {
    setBusy(true);
    setTrouble(null);
    try {
      await keep.startAgain();
      onClose();
      router.replace(homeHref());
      // Their new code is there already, and this is the moment to keep it
      if (keep.state.getState().code) router.push(RECOVERY_HREF);
    } catch (e) {
      setTrouble(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      title={sure ? 'Erase your earlier entries?' : 'Without a code'}
      onClose={busy ? undefined : close}
      onClosed={() => setSure(null)}
      actions={
        sure ? (
          <>
            <Button variant="primary" size="lg" block disabled={busy} onPress={close}>
              Keep my entries
            </Button>
            <Button variant="danger-quiet" size="lg" block loading={busy} onPress={() => void erase()}>
              {`Erase them on ${dayOf(sure)}`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="primary" size="lg" block icon="phone" onPress={usePhone}>
              {web ? 'Use my phone' : 'Use my other phone'}
            </Button>
            <Button variant="quiet" size="lg" block onPress={() => setSure(new Date(Date.now() + ERASED_AFTER_MS).toISOString())}>
              Erase my earlier entries
            </Button>
            <Button variant="quiet" size="lg" block onPress={signOut}>
              Sign out
            </Button>
          </>
        )
      }
    >
      {sure ? (
        <>
          <Text color="inkMuted">
            They’ll be erased on {dayOf(sure)}. Until then you can stop it on a phone or browser that has them.
          </Text>
          <Text color="inkMuted">After that day nobody can bring them back, and we can’t either.</Text>
          <Text color="inkMuted">You begin again right away, with nothing logged and a new recovery code.</Text>
        </>
      ) : (
        <>
          <Text color="inkMuted">
            {web ? 'You may not need one. The phone where you use Muhasabah can open your entries here with a scan.' : 'You may not need one. If your entries are on another phone, it can open them here with a scan.'}
          </Text>
          <Text color="inkMuted">Any phone or browser where you’re still signed in can also give you a code. {WHERE}</Text>
          <Text color="inkMuted">If your entries aren’t on any of them, nobody can open them, and we can’t either. Then you can erase them and begin again.</Text>
        </>
      )}
      {trouble ? <Notice {...fallbackNotice(trouble)} /> : null}
      {sheet}
    </Sheet>
  );
}

/**
 * The vault was erased, and not from here. What this device has is the
 * person's own, and may be the last copy: nothing of it goes unless they say so.
 */
function Erased() {
  const { waiting, apart } = keep.state();
  const [busy, setBusy] = useState<'keep' | 'clear' | null>(null);
  const [clearing, setClearing] = useState(false);
  const go = (what: 'keep' | 'clear') => async () => {
    setBusy(what);
    await (what === 'keep' ? keep.carryOn() : keep.over());
    setBusy(null);
  };
  return (
    <>
      <AuthScreen
        title={apart ? 'Your entries moved' : 'Your account was started again'}
        body={
          apart
            ? 'Another device of yours opened your earlier entries again, or began once more. This device still has its own copy of what you logged.'
            : 'That happened on another device, and the entries we kept for you were erased. This device still has its copy.'
        }
        footer={
          <>
            <Button variant="primary" size="lg" block loading={busy === 'keep'} onPress={() => void go('keep')()}>
              Keep these entries
            </Button>
            <Button variant="quiet" size="lg" block onPress={() => setClearing(true)}>
              Clear this device
            </Button>
          </>
        }
      >
        <Text color="inkMuted">{apart ? 'Keep them, and what this device hadn’t sent yet joins too. You’ll be asked for the code you have now.' : 'Keep them, and they join what you’ve logged since. If you made a new recovery code, you’ll be asked for it.'}</Text>
        {waiting ? (
          <Notice icon="clock" title={`${changes(waiting)} never left this device`}>
            Clearing it would lose them for good.
          </Notice>
        ) : null}
        <Notice icon="alert" title="Wasn’t that you?">
          Change your password first.
        </Notice>
      </AuthScreen>
      <Sheet
        visible={clearing}
        title="Clear this device?"
        onClose={busy ? undefined : () => setClearing(false)}
        actions={
          <>
            <Button variant="secondary" size="lg" block loading={busy === 'clear'} onPress={() => void go('clear')()}>
              Clear it
            </Button>
            <Button variant="primary" size="lg" block onPress={() => setClearing(false)}>
              Go back
            </Button>
          </>
        }
      >
        <Text color="inkMuted">This may be the last copy of your earlier entries. Nobody can bring them back afterwards, and we can’t either.</Text>
      </Sheet>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  center: { alignItems: 'center', paddingVertical: t.space[6] },
}));
