import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import type { Asking } from '@/api/vault';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { useAdding } from '@/features/key/adding';
import { DeviceCode } from '@/features/key/DeviceCode';
import { NoCodeYet } from '@/features/key/KeyNeed';
import { useConfirmed } from '@/features/key/useConfirmed';
import { dayOf } from '@/features/key/words';
import { goBackOr } from '@/features/navigation';
import { keep } from '@/ledger/here';
import { makeStyles } from '@/theme';
import { readScan } from '@/vault/codes';
import { askForCamera } from './camera';
import { Scanner } from './Scanner';

type At =
  | { at: 'start' }
  | { at: 'camera' }
  | { at: 'looking' }
  /** Somebody asks to come in. */
  | { at: 'asking'; publicKey: Uint8Array; who: Asking }
  /** Its app is from before vaults could stand beside another: let in, it would find nothing that this phone's key opens. */
  | { at: 'older'; device: string }
  | { at: 'in'; device: string }
  | { at: 'code'; code: string; until: number };
type Hint = 'other' | 'newer' | 'run-out' | 'no-camera' | 'settings' | null;

const DEVICES_HREF = '/account/devices';
const runOut = (error: unknown) => (error as { code?: string } | null)?.code === 'ARRIVAL_NOT_FOUND';

/**
 * On the phone that has the key: scans the QR code of a new device, says who
 * is asking, and lets it in (qr-sign-in/DESIGN.md). What it guards against is
 * somebody who shows a code of their own: whoever is let in reads everything.
 */
export function AddDeviceScreen() {
  const styles = useStyles();
  const [now, setNow] = useState<At>({ at: 'start' });
  const [hint, setHint] = useState<Hint>(null);
  const [trouble, setTrouble] = useState<unknown>(null);
  const confirmed = useConfirmed();
  /** The camera reads the same code many times a second. */
  const reading = useRef(false);
  const add = useAdding();
  const apart = keep.state((s) => s.apart);

  const scan = async () => {
    setHint(null);
    setTrouble(null);
    const may = await askForCamera().catch(() => 'no' as const);
    reading.current = false;
    if (may === 'yes') setNow({ at: 'camera' });
    else setHint(may === 'settings' ? 'settings' : 'no-camera');
  };
  const read = async (text: string) => {
    if (reading.current) return;
    const found = readScan(text);
    // The camera goes on looking: the right code may be beside it
    if (!found.ok && found.why === 'other') return setHint('other');
    reading.current = true;
    setHint(null);
    if (!found.ok) {
      setNow({ at: 'start' });
      return setHint('newer');
    }
    setNow({ at: 'looking' });
    try {
      const who = await keep.lookAt(found.publicKey);
      if (apart?.own && !who.beside) {
        void keep.turnAway(found.publicKey);
        return setNow({ at: 'older', device: who.device });
      }
      setNow({ at: 'asking', publicKey: found.publicKey, who });
    } catch (error) {
      setNow({ at: 'start' });
      if (runOut(error)) setHint('run-out');
      else setTrouble(error);
    }
  };
  const letIn = (publicKey: Uint8Array, device: string) =>
    confirmed.run(async () => {
      try {
        await keep.letIn(publicKey);
        setNow({ at: 'in', device });
      } catch (error) {
        if (!runOut(error)) throw error;
        setNow({ at: 'start' });
        setHint('run-out');
      }
    });
  const code = () =>
    confirmed.run(async () => {
      const { code: made, expiresAt } = await keep.leaveKey();
      setNow({ at: 'code', code: made, until: Date.parse(expiresAt) });
    });
  const back = () => goBackOr(DEVICES_HREF);
  const restart = () => {
    setHint(null);
    setNow({ at: 'start' });
  };

  if (add === 'later') {
    return (
      <SettingsScreen backLabel="Back" onBack={back} title="Add a device" body="You started again on this phone. It can let another device in as soon as it has your new code.">
        <NoCodeYet />
      </SettingsScreen>
    );
  }
  if (now.at === 'older') {
    return (
      <SettingsScreen
        backLabel="Back"
        onBack={restart}
        title="Update Muhasabah there first"
        body={`${now.device === 'Unknown device' ? 'That device' : now.device} has an earlier version of Muhasabah. It can’t open what you’ve logged since you started again.`}
        footer={
          <Button variant="primary" size="lg" block onPress={() => void scan()}>
            Scan again
          </Button>
        }
      >
        <Notice icon="download" title="Nothing was opened">
          Update the app on that device, or reload the page in its browser. Then scan the new code it shows.
        </Notice>
        {apart?.due ? <Text color="inkMuted">The earlier version can open it too once your earlier entries are erased, on {dayOf(apart.due)}.</Text> : null}
      </SettingsScreen>
    );
  }
  if (now.at === 'code') return <DeviceCode code={now.code} until={now.until} onDone={restart} />;
  if (now.at === 'in') {
    return (
      <SettingsScreen
        backLabel="Back"
        onBack={back}
        title={`${now.device} is coming in`}
        body="Look at the other screen now, and press “Yes, open them” there."
        footer={
          <Button variant="primary" size="lg" block onPress={back}>
            Done
          </Button>
        }
      >
        <ListGroup footer="You can sign it out there at any time.">
          <ListRow icon="phone" title="Signed-in devices" chevron onPress={() => router.push(DEVICES_HREF)} />
        </ListGroup>
      </SettingsScreen>
    );
  }
  if (now.at === 'asking') {
    const { publicKey, who } = now;
    const stop = () => {
      void keep.turnAway(publicKey);
      restart();
    };
    const yes = () => void letIn(publicKey, who.device);
    return (
      <>
        <SettingsScreen
          backLabel="Back"
          onBack={stop}
          title={`Let ${who.device === 'Unknown device' ? 'this device' : who.device} in?`}
          body="It will open everything you’ve logged, and stay signed in until you sign it out."
          footer={
            who.near ? (
              <>
                <Button variant="primary" size="lg" block loading={confirmed.busy} onPress={yes}>
                  Let it in
                </Button>
                <Button variant="quiet" size="lg" block onPress={stop}>
                  Stop
                </Button>
              </>
            ) : (
              <>
                <Button variant="primary" size="lg" block onPress={stop}>
                  Stop
                </Button>
                <Button variant="secondary" size="lg" block loading={confirmed.busy} onPress={yes}>
                  It’s mine, let it in
                </Button>
              </>
            )
          }
        >
          {who.near ? (
            <Notice icon="lock" title="Is it your own screen, in front of you?">
              If someone sent you the code, or asked you to scan it, press Stop. They could read everything you log.
            </Notice>
          ) : (
            <Notice tone="danger" icon="alert" title="This screen may not be near you">
              It’s on another network than this phone. That’s normal if one of them uses mobile data. But if someone sent you the code, or is telling you what to press, stop: they could read everything you log.
            </Notice>
          )}
          {confirmed.failed ? <Notice {...fallbackNotice(confirmed.failed)} /> : null}
        </SettingsScreen>
        {confirmed.sheet}
      </>
    );
  }
  return (
    <>
      <SettingsScreen
        backLabel="Back"
        onBack={now.at === 'start' ? back : restart}
        title="Add a device"
        body="Open Muhasabah in the browser or on your other phone, and press “Sign in with your phone” there. Then scan the code it shows."
        footer={
          now.at === 'start' ? (
            <Button variant="primary" size="lg" block onPress={() => void scan()}>
              Scan the code
            </Button>
          ) : null
        }
      >
        {now.at === 'camera' ? <Scanner onRead={(text) => void read(text)} /> : null}
        {now.at === 'looking' ? (
          <View style={styles.center}>
            <Loader size={28} />
          </View>
        ) : null}
        <Hinted hint={hint} />
        {trouble ? <Notice {...fallbackNotice(trouble)} /> : null}
        {now.at === 'looking' ? null : <Text color="inkMuted">Only scan a screen of your own that’s in front of you. Never a code that someone sent you, or that a website asks you to scan.</Text>}
        {now.at === 'start' ? (
          <Text variant="caption" color="inkMuted">
            Your phone may ask about pictures and video. Muhasabah only reads the code, and keeps no picture.
          </Text>
        ) : null}
        {now.at === 'start' ? (
          <ListGroup footer="Works once, for ten minutes. You type it on the other device after signing in there.">
            <ListRow icon="lock" title="Get a code to type instead" chevron onPress={() => void code()} />
          </ListGroup>
        ) : null}
        {confirmed.failed ? <Notice {...fallbackNotice(confirmed.failed)} /> : null}
      </SettingsScreen>
      {confirmed.sheet}
    </>
  );
}

function Hinted({ hint }: { hint: Hint }) {
  switch (hint) {
    case 'other':
      return <Notice icon="search">That isn’t a code from Muhasabah. On the other device, open Muhasabah and press “Sign in with your phone”.</Notice>;
    case 'newer':
      return (
        <Notice icon="download" title="Update Muhasabah on this phone first">
          The other device has a newer version, with a code that this one doesn’t know.
        </Notice>
      );
    case 'run-out':
      return (
        <Notice icon="clock" title="That code has run out">
          Or it was used already. The other screen shows a new one: scan that.
        </Notice>
      );
    case 'no-camera':
      return <Notice icon="eye-off">Without the camera this phone can’t scan. You can get a code to type instead.</Notice>;
    case 'settings':
      return (
        <Notice icon="eye-off" title="The camera is switched off for Muhasabah" actionLabel="Open settings" onAction={() => void Linking.openSettings()}>
          Allow it there, or get a code to type instead.
        </Notice>
      );
    case null:
      return null;
  }
}

const useStyles = makeStyles((t) => ({
  center: { alignItems: 'center', paddingVertical: t.space[6] },
}));
