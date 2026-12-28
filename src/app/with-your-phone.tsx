import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { AuthScreen } from '@/components/layout/AuthScreen';
import { Button } from '@/components/ui/Button';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { QrCode } from '@/components/ui/QrCode';
import { Switch } from '@/components/ui/Switch';
import { Strong, Text } from '@/components/ui/Text';
import { useArrival, type ArrivalView } from '@/features/arrive/useArrival';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { gateOf, homeHref, UNLOCK_HREF } from '@/features/key/home';
import { goBackOr } from '@/features/navigation';
import { takeReturnTo } from '@/features/web/return-to';
import { keep } from '@/ledger/here';
import { thisDeviceName } from '@/services/user-agent';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';

const web = Platform.OS === 'web';
/** Big enough for a phone held at arm's length from a computer, and it still fits a small phone. */
const QR = 248;

/**
 * A new device shows a QR code, and a phone that is signed in scans it
 * (qr-sign-in/DESIGN.md). Reached from Sign in, and from the page that asks
 * for a code. Nothing about it is in the address.
 */
export default function WithYourPhone() {
  const status = useAuthStore((s) => s.status);
  const failed = useAuthStore((s) => s.bootError);
  const [first] = useState(status);
  // The first page that this browser opened: Sign in doesn't look whether somebody is signed in, so nobody has yet
  useEffect(() => {
    if (first === 'booting') void useAuthStore.getState().boot();
  }, [first]);
  if (status === 'booting') return failed ? <Redirect href="/" /> : <Looking />;
  if (first === 'booting' && status === 'signedIn') return <Redirect href="/today" />;
  return <Known />;
}

function Known() {
  // As it was when this page opened: signing in happens on it
  const [start] = useState(() => ({ status: useAuthStore.getState().status, gate: gateOf(keep.state.getState()), apart: !!keep.state.getState().apart }));
  // After starting again here, a phone that has the earlier entries can still bring them back
  if (start.status === 'signedIn' && !start.gate && !start.apart) return <Redirect href="/today" />;
  return <Showing signedIn={start.status === 'signedIn'} />;
}

function Looking() {
  const styles = useStyles();
  return (
    <View style={[styles.center, styles.looking]}>
      <Loader size={28} />
    </View>
  );
}

function Showing({ signedIn }: { signedIn: boolean }) {
  const styles = useStyles();
  const onIn = useCallback(() => router.replace(homeHref(takeReturnTo())), []);
  const { view, again, yes, no } = useArrival(onIn);
  const back = () => goBackOr(signedIn ? UNLOCK_HREF : '/sign-in');
  if (view.is === 'asking' || view.is === 'coming') return <IsItYou email={view.left.email} busy={view.is === 'coming'} onYes={yes} onNo={no} />;

  const other = (
    <Button variant="quiet" size="lg" block onPress={back}>
      {signedIn ? 'Type a code instead' : 'Use email and password'}
    </Button>
  );
  const more = (
    <Button variant="primary" size="lg" block onPress={again}>
      Show a new code
    </Button>
  );
  const waits = view.is === 'making' || view.is === 'showing' || view.is === 'scanned';
  return (
    <AuthScreen
      navLabel="Sign in with your phone"
      onBack={back}
      title={web ? 'Sign in with your phone' : 'Sign in with your other phone'}
      body={view.is === 'scanned' ? 'Your phone has read the code.' : 'Nothing to type here. Your phone scans this code and says yes.'}
      footer={
        <>
          {waits || view.is === 'unknown' ? null : more}
          {other}
        </>
      }
    >
      {waits ? (
        <>
          <View style={styles.center}>
            {view.is === 'showing' ? (
              <QrCode text={view.text} size={QR} label="A QR code for your phone to scan" />
            ) : (
              <View style={styles.room}>
                <Loader size={28} />
              </View>
            )}
          </View>
          {view.is === 'scanned' ? <Text align="center">Now say yes on your phone.</Text> : <Steps />}
        </>
      ) : (
        <Stopped view={view} />
      )}
    </AuthScreen>
  );
}

function Steps() {
  const styles = useStyles();
  return (
    <View style={styles.steps}>
      <Text>1. Open Muhasabah on the phone you already use.</Text>
      <Text>
        2. Go to <Strong>Settings</Strong>, then <Strong>Add a device</Strong>.
      </Text>
      <Text>3. Point it at this code.</Text>
      <Text variant="caption" color="inkMuted">
        No “Add a device” there? Update Muhasabah on that phone, or sign in with your email and password.
      </Text>
    </View>
  );
}

function Stopped({ view }: { view: ArrivalView }) {
  if (view.is === 'failed') return <Notice {...fallbackNotice(view.error)} />;
  if (view.is === 'unknown') {
    return (
      <Notice icon="clock" title="This isn’t ready yet">
        Please sign in with your email and password for now.
      </Notice>
    );
  }
  if (view.is === 'resting') {
    return (
      <Notice icon="clock" title="Still there?">
        The code is hidden, because nobody scanned it for a while.
      </Notice>
    );
  }
  if (view.is !== 'stopped') return null;
  switch (view.why) {
    case 'said-no':
      return (
        <Notice icon="lock" title="Nothing was opened">
          Another phone had answered your code. Nothing of yours was sent to it. Show a new one, and scan it with your own.
        </Notice>
      );
    case 'other-account':
      return (
        <Notice icon="lock" title="That phone can’t open these entries">
          It’s signed in to another account, or your key was changed a moment ago. Try once more, or type a code.
        </Notice>
      );
    case 'run-out':
      return (
        <Notice icon="clock" title="That took a little long">
          Or your phone pressed Stop, or was signed out. Show a new code and scan it again.
        </Notice>
      );
    case 'broken':
      return (
        <Notice tone="danger" icon="alert" title="The answer didn’t fit this code">
          Nothing was opened. Show a new code and try once more.
        </Notice>
      );
  }
}

/**
 * The one question here. Somebody who took a picture of the code could have
 * answered it with their own account, and what is logged from then on would be
 * theirs to read.
 */
function IsItYou({ email, busy, onYes, onNo }: { email: string; busy: boolean; onYes: (forNow: boolean) => Promise<void>; onNo: () => void }) {
  const styles = useStyles();
  const [forNow, setForNow] = useState(false);
  const [trouble, setTrouble] = useState<unknown>(null);
  const open = () => {
    setTrouble(null);
    onYes(forNow).catch(setTrouble);
  };
  return (
    <AuthScreen
      title="Is this you?"
      body={`A phone said yes. This ${web ? 'browser' : thisDeviceName()} will open the entries of:`}
      footer={
        <>
          <Button variant="primary" size="lg" block loading={busy} onPress={open}>
            {busy ? 'Opening' : 'Yes, open them'}
          </Button>
          <Button variant="quiet" size="lg" block disabled={busy} onPress={onNo}>
            No, that isn’t me
          </Button>
        </>
      }
    >
      <View style={styles.who}>
        <Text weight={600} selectable>
          {email}
        </Text>
      </View>
      {web ? <Switch label="Only until I close this tab" description="For a computer that others use too." checked={forNow} onChange={setForNow} /> : null}
      {trouble ? <Notice {...fallbackNotice(trouble)} /> : null}
    </AuthScreen>
  );
}

const useStyles = makeStyles((t) => ({
  center: { alignItems: 'center' },
  looking: { flex: 1, justifyContent: 'center', backgroundColor: t.colors.canvas },
  room: { width: QR, height: QR, alignItems: 'center', justifyContent: 'center' },
  steps: { gap: t.space[2] },
  who: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, padding: t.space[4] },
}));
