import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import { LinkButton } from '@/components/ui/TextLink';
import { PAUSE_QUESTION_HREF, PAUSE_STEPS_HREF } from '@/features/navigation';
import { makeStyles } from '@/theme';
import { shortcut, type ShortcutStatus } from '../../../../modules/pause/iphone';
import { usePauseSettings } from '../settings';
import { APP_NAME } from '../words';
import { SwitchRow } from './parts';
import { preview } from './QuestionScreen';

const SHORTCUTS = 'shortcuts://';

/** Apple's Shortcuts app, and a word where it isn't on the iPhone. */
export function useShortcuts() {
  const [missing, setMissing] = useState(false);
  return {
    open: () => void Linking.openURL(SHORTCUTS).catch(() => setMissing(true)),
    missing: missing ? (
      <Notice icon="phone" title="Shortcuts isn’t on this iPhone">
        You can get it from the App Store: it’s Apple’s own app, and free.
      </Notice>
    ) : null,
  };
}

function useStatus(): ShortcutStatus | null {
  const [status, setStatus] = useState<ShortcutStatus | null>(null);
  const refresh = useCallback(() => void shortcut?.shortcutStatus().then(setStatus, () => undefined), []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  return status;
}

/** Screen time on an iPhone, through Shortcuts (docs/PAUSE.md, "The iPhone"). */
export function ShortcutBody() {
  const styles = useStyles();
  const status = useStatus();
  const { settings, change } = usePauseSettings();
  const shortcuts = useShortcuts();
  const [help, setHelp] = useState(false);
  const [turnedOff, setTurnedOff] = useState(false);
  if (!status) return null;

  return (
    <>
      {!settings.on ? (
        // Only they can delete it, and until then iOS starts us each time that app opens (api/quiet.ts)
        turnedOff || status.ran ? (
          <Notice icon="check" title="It’s off" actionLabel="Open Shortcuts" onAction={shortcuts.open}>
            {`Nothing asks you any more. To tidy up, open Shortcuts, tap Automation, and delete each one that says ${APP_NAME}. Only you can delete them.`}
          </Notice>
        ) : null
      ) : status.ran ? (
        <Notice tone="success" title="It works">
          {`${APP_NAME} asks you before the apps you set up. Now and then iOS may let one open without a question.`}
        </Notice>
      ) : (
        <Notice icon="clock" title="Now try it" actionLabel="It didn’t come?" onAction={() => setHelp(!help)}>
          Go to your home screen and open the app you chose. The question should come.
          {help ? `\n\nIn Shortcuts, tap Automation and then the one you made. Check that “Is Opened” is ticked and “Run Immediately” is chosen, and that it says ${APP_NAME} underneath.` : ''}
        </Notice>
      )}
      {shortcuts.missing}

      <View style={styles.buttons}>
        <Button block size="lg" variant={settings.on ? 'secondary' : 'primary'} onPress={() => router.push(PAUSE_STEPS_HREF)}>
          {settings.on ? 'Set up another app' : 'Set up an app'}
        </Button>
        {settings.on ? null : (
          <Button block size="lg" onPress={() => preview(undefined)}>
            See an example
          </Button>
        )}
      </View>

      <ListGroup>
        <ListRow title="The question page" subtitle="What you see when an app asks you first" chevron onPress={() => router.push(PAUSE_QUESTION_HREF)} />
        <SwitchRow label="Show it on Today" checked={settings.line} onChange={(line) => change({ line })} />
      </ListGroup>

      {settings.on ? (
        <Button
          block
          onPress={() => {
            change({ on: false });
            setTurnedOff(true);
          }}
        >
          Turn it off
        </Button>
      ) : null}
      {!settings.on && (turnedOff || status.ran) ? (
        <View style={styles.words}>
          <LinkButton onPress={() => change({ on: true })}>Turn it on again</LinkButton>
        </View>
      ) : null}

      <Text variant="caption" color="inkMuted" style={styles.words}>
        How long you use your iPhone is in Apple’s own Settings, under Screen Time. Apple doesn’t let us show it here.
      </Text>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  buttons: { gap: t.space[3] },
  words: { paddingHorizontal: t.space[1] },
}));
