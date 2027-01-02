import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking } from 'react-native';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { PAUSE_QUESTION_HREF } from '@/features/navigation';
import { closeNote, useClosedNotes } from '@/features/shared/closed-notes';
import { shortcut } from '../../../../modules/pause/iphone';
import { usePauseSettings } from '../settings';
import { goesOn } from '../shortcut';
import { APP_NAME } from '../words';
import { SwitchRow } from './parts';

// For someone who set up the question in Apple's Shortcuts app with 1.2 to 1.4. We can't delete that automation
// for them, and until it's gone iOS starts us each time their app opens (api/quiet.ts).

const SHORTCUTS = 'shortcuts://';
const TIDIED = 'pause:automation';
const openShortcuts = () => void Linking.openURL(SHORTCUTS).catch(() => undefined);
const HOW = `Open Shortcuts, tap Automation, and delete each one that says ${APP_NAME}. Only you can do that.`;

/** Whether iOS has ever run an automation of theirs. */
function useRan(): boolean {
  const [ran, setRan] = useState(false);
  useFocusEffect(useCallback(() => void shortcut?.shortcutStatus().then((s) => setRan(s.ran), () => undefined), []));
  return ran;
}

/** Beside Apple's way: first to choose the apps there, then to tidy up. `moved`: they did the first. */
export function OlderNote({ moved }: { moved: boolean }) {
  const ran = useRan();
  const closed = TIDIED in useClosedNotes();
  if (!moved) {
    return (
      <Notice icon="phone" title="You don’t need Shortcuts any more">
        Choose your apps here once. Until then, what you set up in Shortcuts goes on asking you.
      </Notice>
    );
  }
  if (!ran || closed) return null;
  return (
    <Notice icon="check" title="You can delete the old automation" actionLabel="Open Shortcuts" onAction={openShortcuts} secondaryLabel="Done" onSecondary={() => closeNote(TIDIED, null)}>
      {`It asks nothing any more. ${HOW}`}
    </Notice>
  );
}

/** Where Apple's way isn't in the app yet: what they have goes on, and can be turned off. Nobody is led to set it up. */
export function OlderBody() {
  const { settings, change } = usePauseSettings();
  const [off, setOff] = useState(false);
  if (!goesOn(settings)) {
    return off ? (
      <Notice icon="check" title="It’s off" actionLabel="Open Shortcuts" onAction={openShortcuts}>
        {`Nothing asks you any more. To tidy up: ${HOW}`}
      </Notice>
    ) : null;
  }
  return (
    <>
      <Notice tone="success" title="It goes on asking you">
        {`${APP_NAME} asks before the apps you set up in Shortcuts. A simpler way without Shortcuts is on its way.`}
      </Notice>
      <ListGroup>
        <ListRow title="The question page" subtitle="What you see when an app asks you first" chevron onPress={() => router.push(PAUSE_QUESTION_HREF)} />
        <SwitchRow label="Show it on Today" checked={settings.line} onChange={(line) => change({ line })} />
      </ListGroup>
      <Button
        block
        onPress={() => {
          change({ on: false });
          setOff(true);
        }}
      >
        Turn it off
      </Button>
    </>
  );
}
