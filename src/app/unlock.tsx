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
import { homeHref, WITH_PHONE_HREF } from '@/features/key/home';
import { SignOutSheet } from '@/features/key/SignOutSheet';
import { changes, WHY } from '@/features/key/words';
import { takeReturnTo } from '@/features/web/return-to';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';

const web = Platform.OS === 'web';
/** Where a code comes from. For the first days nobody has a recovery code, and someone who signed up in a browser has no phone to ask. */
const WHERE = 'On a phone: Settings, Recovery code, Add a device. In the browser where you signed up: Settings, Recovery code, Show my code.';

/** Signed in, and their entries aren't open on this device yet: finding out, a code, fetching them, or erased elsewhere. */
export default function Unlock() {
  const status = useAuthStore((s) => s.status);
  const { standing, failed, apart } = keep.state();
  if (status === 'booting') return <Redirect href="/" />;
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  if (standing === 'erased') return <Erased />;
  // Someone who started again may still find their code (Settings)
  if (standing === 'locked' || apart) return <Locked back={!!apart} />;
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

function Locked({ back }: { back: boolean }) {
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
      if (!tried.ok) setError(WHY[tried.why]);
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
        title="Open your entries"
        body="They’re locked, and this device doesn’t have the key yet."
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
      <StartAgain visible={without} onClose={() => setWithout(false)} />
    </>
  );
}

/** Nobody can open the earlier entries without a code, so the way on is a new beginning. */
function StartAgain({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<unknown>(null);
  const { signOut, sheet } = useSignOut();
  const start = async () => {
    setBusy(true);
    setTrouble(null);
    try {
      await keep.startAgain();
      onClose();
      router.replace(homeHref());
    } catch (e) {
      setTrouble(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      title="Without a code"
      onClose={busy ? undefined : onClose}
      actions={
        <>
          <Button variant="secondary" size="lg" block loading={busy} onPress={() => void start()}>
            {busy ? 'Starting' : 'Start again from today'}
          </Button>
          <Button variant="quiet" size="lg" block onPress={signOut}>
            Sign out
          </Button>
        </>
      }
    >
      <Text color="inkMuted">Look first on every phone and browser where you’re still signed in to Muhasabah. Each can give you a code.</Text>
      <Text color="inkMuted">{WHERE}</Text>
      <Text color="inkMuted">
        If there’s none, nobody can open your earlier entries, and we can’t either. You can start again from today. For your safety the earlier ones
        are erased only after 14 days. If you find your code before then, you get everything back.
      </Text>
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
  const { waiting } = keep.state();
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
        title="Your account was started again"
        body="That happened on another device, and the entries we kept for you were erased. This device still has its copy."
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
        <Text color="inkMuted">Keep them, and they join what you’ve logged since. If you made a new recovery code, you’ll be asked for it.</Text>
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
