import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { native, type PauseStatus } from '../../../../modules/pause';
import { makerSteps } from '../health';
import { APP_NAME } from '../words';
import { Steps } from './parts';

/** What the phone has to allow: our page in front of an app; that we aren't put to sleep; and what its maker adds to that. */
export type Ask = { kind: 'over'; name: string } | { kind: 'background' } | { kind: 'maker' };

interface AllowSheetProps {
  ask: Ask | null;
  status: PauseStatus;
  refresh: () => void;
  onAsk: (next: Ask) => void;
  /** All that is needed is allowed. */
  onDone: () => void;
  onClose: () => void;
}

/** Said before each page of the phone's own is opened, and what to do there. Back from it, the next one follows. */
export function AllowSheet({ ask, status, refresh, onAsk, onDone, onClose }: AllowSheetProps) {
  /** They were on the phone's page for this one. */
  const [went, setWent] = useState<Ask['kind'] | null>(null);
  const kind = ask?.kind ?? null;
  const awake = status.background && !status.restricted;
  const maker = makerSteps(status.maker);

  // What was asked for is allowed by now
  useEffect(() => {
    if (kind === 'over' && status.over) return awake ? onDone() : onAsk({ kind: 'background' });
    // The maker's own switches can't be read, so they are asked for once, after Android's
    if (kind === 'background' && awake) return maker ? onAsk({ kind: 'maker' }) : onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the answer changes
  }, [kind, status.over, awake]);
  useEffect(() => {
    if (went !== 'maker' || kind !== 'maker') return;
    const sub = AppState.addEventListener('change', (state) => state === 'active' && onDone());
    return () => sub.remove();
  }, [went, kind, onDone]);

  // The closing sheet keeps its words
  const last = useRef<Ask | null>(null);
  if (ask) last.current = ask;
  const shown = ask ?? last.current;
  if (!shown) return null;

  const go = (open: (() => Promise<void>) | undefined) => {
    setWent(shown.kind);
    void open?.().then(refresh, () => undefined);
  };
  const actions = (open: (() => Promise<void>) | undefined, not = 'Not now') => (
    <>
      <Button variant="primary" size="lg" block onPress={() => go(open)}>
        Go on
      </Button>
      <Button variant="quiet" block onPress={onClose}>
        {not}
      </Button>
    </>
  );

  if (shown.kind === 'over') {
    const missed = went === 'over' && !status.over;
    return (
      <Sheet visible={!!ask} title={missed ? 'The switch is still off' : 'One more OK from your phone'} onClose={onClose} actions={actions(missed ? native?.openAppPage : native?.openOverSettings)}>
        {missed ? (
          <>
            <Text>If your phone doesn’t let you press it: that’s normal for an app that isn’t from a store.</Text>
            <Steps steps={['Tap “Go on”.', 'Tap the three dots at the top right and choose “Allow restricted settings”.', `Come back here, and switch on “Display over other apps” for ${APP_NAME}.`]} />
            <Button block onPress={() => go(native?.openOverSettings)}>
              Open the switch again
            </Button>
          </>
        ) : (
          <>
            <Text>{`${APP_NAME} needs it to show you a page when you open ${shown.name}. You do this once, for all your apps.`}</Text>
            <Text color="inkMuted">{`Switch on ${APP_NAME} on the next page. Android calls it “Display over other apps”. We still can’t see what’s in your apps.`}</Text>
          </>
        )}
      </Sheet>
    );
  }
  if (shown.kind === 'background') {
    return (
      <Sheet visible={!!ask} title="So that your phone doesn’t stop it" onClose={onClose} actions={actions(status.restricted ? native?.openAppPage : native?.openBackgroundSettings)}>
        <Text>{`To save battery, your phone puts apps to sleep. ${APP_NAME} would then not notice that you open an app, and nobody would ask you.`}</Text>
        <Text color="inkMuted">{status.restricted ? 'On the next page, tap “Battery” and allow it to run in the background.' : 'Your phone asks next if it may always run in the background. Tap “Allow”.'}</Text>
      </Sheet>
    );
  }
  return (
    <Sheet visible={!!ask} title="Your phone has a switch of its own" onClose={onClose} actions={actions(native?.openAppPage, 'I’ve done this')}>
      <Text>{`Phones like yours stop apps in the background unless you say otherwise. Tap “Go on” to open ${APP_NAME}’s page in your phone’s settings. Then:`}</Text>
      <Steps steps={maker ?? []} />
      <Text variant="caption" color="inkMuted">
        The names can differ a little on your phone.
      </Text>
    </Sheet>
  );
}
