import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { CodeField } from '@/features/key/CodeField';
import { homeHref } from '@/features/key/home';
import { WHY } from '@/features/key/words';
import { takeReturnTo } from '@/features/web/return-to';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';

const web = Platform.OS === 'web';

/** Signed in, and their entries aren't open on this device yet: finding out, a code, fetching them, or erased elsewhere. */
export default function Unlock() {
  const status = useAuthStore((s) => s.status);
  const { standing, failed, apart } = keep.state();
  if (status === 'booting') return <Redirect href="/" />;
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  if (standing === 'erased') return <Erased />;
  // Someone who started again may still find their code (Settings)
  if (standing === 'locked' || apart) return <Locked back={!!apart} />;
  if (standing === 'open' || standing === 'closed' || standing === 'code') return <Onward />;
  return <Waiting failed={failed} fetching={standing === 'arriving'} />;
}

function Onward() {
  useEffect(() => router.replace(homeHref(takeReturnTo())), []);
  return null;
}

const signOut = () => {
  void useAuthStore
    .getState()
    .signOut()
    .then(() => router.replace('/sign-in'));
};

function Waiting({ failed, fetching }: { failed: boolean; fetching: boolean }) {
  const styles = useStyles();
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
      {failed ? (
        <Notice icon="globe" title="Muhasabah can’t be reached right now" actionLabel="Try again" onAction={again}>
          It goes on by itself once there’s a connection.
        </Notice>
      ) : (
        <View style={styles.center}>
          <Loader size={28} />
        </View>
      )}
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
          helper="On your other phone: Settings, Recovery code, Add a device. Or type the recovery code you kept."
          value={typed}
          onChangeText={(v) => {
            setTyped(v);
            setError(undefined);
          }}
          error={error}
          readOnly={busy}
          onSubmitEditing={() => void open()}
        />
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
      <Text color="inkMuted">Look first on every device where you use Muhasabah: any phone that’s still signed in can show a code.</Text>
      <Text color="inkMuted">
        If there’s none, nobody can open your earlier entries, and we can’t either. You can start again from today. For your safety the earlier ones
        are erased only after 14 days. If you find your code before then, you get everything back.
      </Text>
      {trouble ? <Notice {...fallbackNotice(trouble)} /> : null}
    </Sheet>
  );
}

function Erased() {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    await keep.over();
    setBusy(false);
  };
  return (
    <AuthScreen
      title="Your entries were erased"
      body="Someone started again on another of your devices. What this device still holds belongs to the time before."
      footer={
        <Button variant="primary" size="lg" block loading={busy} onPress={() => void go()}>
          Clear this device and go on
        </Button>
      }
    >
      <Notice icon="alert" title="Wasn’t that you?">
        Change your password before you go on. Until you clear this device, its copy stays here.
      </Notice>
    </AuthScreen>
  );
}

const useStyles = makeStyles((t) => ({
  center: { alignItems: 'center', paddingVertical: t.space[6] },
}));
