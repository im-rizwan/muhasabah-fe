import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListGroup } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { shiftDay, today } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { shortcut, type ShortcutStatus } from '../../../../modules/pause/iphone';
import { usePauseSettings } from '../settings';
import { turnedBack } from '../usage';
import { APP_NAME } from '../words';
import { AGAINS, WAITS } from './choices';
import { Choice, OFFERS, Offers, Prayers, SeasonOver, SwitchRow, TurnedBack, When } from './parts';

const SHORTCUTS = 'shortcuts://';
/** The question what it's opened for comes with a word later on, which only Android can say. */
const HERE = OFFERS.filter((o) => o.value !== 'ask');

/** Apple's own words for its buttons, as of iOS 26. */
const STEPS = [
  'In Shortcuts, open Automation, press + and choose “App”.',
  'Choose Instagram, for example, and “Is Opened”. Then “Run Immediately”, and leave “Notify When Run” off.',
  `Press Next, then “Create New Shortcut”. Search for ${APP_NAME} and add “Pause before an app”.`,
  'In that action, press “App” and choose the same app again. Then you’re done.',
];

function useStatus(): { status: ShortcutStatus | null; refresh: () => void } {
  const [status, setStatus] = useState<ShortcutStatus | null>(null);
  const refresh = useCallback(() => void shortcut?.shortcutStatus().then(setStatus, () => undefined), []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  return { status, refresh };
}

/** The pause's page on an iPhone, through Shortcuts (docs/PAUSE.md, "The iPhone"). */
export function ShortcutBody() {
  const styles = useStyles();
  const { status, refresh } = useStatus();
  const { settings, change } = usePauseSettings();
  const [noShortcuts, setNoShortcuts] = useState(false);
  const [switchedOff, setSwitchedOff] = useState(false);
  if (!status) return null;
  const day = today();
  const open = () => void Linking.openURL(SHORTCUTS).catch(() => setNoShortcuts(true));
  const missing = 'Shortcuts isn’t on this iPhone. You can get it from the App Store: it’s Apple’s own app, and free.';

  return (
    <>
      <ListGroup footer="Nothing happens until you also set it up in Apple’s Shortcuts app, below.">
        <SwitchRow label="Pause before apps" checked={settings.on} onChange={(on) => (setSwitchedOff(!on), change({ on }))} />
      </ListGroup>

      {!settings.on ? (
        // Only they can delete it, and until then iOS starts us each time that app opens (api/quiet.ts)
        switchedOff || status.ran ? (
          <Notice title="Remove the automation in Shortcuts too" actionLabel="Open Shortcuts" onAction={open}>
            {noShortcuts ? missing : `If you made one, open Automation there and delete it. Until then your iPhone starts ${APP_NAME} for a moment each time that app opens. No pause comes.`}
          </Notice>
        ) : null
      ) : (
        <>
          <SeasonOver settings={settings} day={day} onKeep={() => change({ season: null })} />

          {status.restUntil > Date.now() ? (
            <Notice icon="moon" title="Resting until tomorrow" actionLabel="Bring the pause back" onAction={() => void shortcut?.rest(0).then(refresh)}>
              No pauses for the rest of today.
            </Notice>
          ) : null}

          <View style={styles.section}>
            <SectionTitle note={status.ran ? 'It works' : undefined}>{status.ran ? 'For another app' : 'Set it up, once for each app'}</SectionTitle>
            <Card>
              {STEPS.map((step, i) => (
                <View key={step} style={styles.step} accessible>
                  <Text color="inkMuted" tabular>{`${i + 1}.`}</Text>
                  <Text style={styles.words}>{step}</Text>
                </View>
              ))}
              <Button block onPress={open}>
                Open Shortcuts
              </Button>
              <Text variant="caption" color="inkMuted">
                {noShortcuts ? missing : 'Buttons can have other names on newer versions of iOS. To stop it for an app, delete its automation there.'}
              </Text>
            </Card>
          </View>

          <View style={styles.section}>
            <SectionTitle>What it can’t do here</SectionTitle>
            <Text color="inkMuted" style={styles.note}>
              The app shows for a moment before the pause comes. An iPhone doesn’t tell {APP_NAME} how long you use an app, so there are no daily limits. And iOS runs the automation, so now and then a pause may not come.
            </Text>
          </View>

          <TurnedBack times={turnedBack(status.turnedBack, shiftDay(day, -6))} />
          <Offers settings={settings} change={change} options={HERE}>
            <Button block variant="secondary" onPress={() => void shortcut?.preview('instagram')}>
              See how it looks
            </Button>
          </Offers>
          <Prayers settings={settings} change={change} />
          <When settings={settings} change={change} ask={change} day={day} limited={false} />
          <Choice title="A moment before you can open it" value={settings.wait} options={WAITS} onChange={(wait) => change({ wait })} />
          <Choice title="Opened again within this time, no pause" value={settings.again} options={AGAINS} onChange={(again) => change({ again })} />
        </>
      )}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  step: { flexDirection: 'row', gap: t.space[2] },
  words: { flex: 1 },
  note: { paddingHorizontal: t.space[1] },
}));
