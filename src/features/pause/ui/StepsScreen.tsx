import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { goBackOr, PAUSE_HREF } from '@/features/navigation';
import { makeStyles, size as sizes } from '@/theme';
import { shortcut } from '../../../../modules/pause/iphone';
import { usePauseSettings } from '../settings';
import { APP_NAME, FEATURE } from '../words';
import { NotHere } from './parts';
import { useShortcuts } from './ShortcutBody';

/** Apple's own words for its buttons, as of iOS 26. */
const STEPS = [
  'Open Shortcuts. At the bottom, tap “Automation”.',
  'Tap + and choose “App”. Then choose the app that should ask you, for example Instagram.',
  'Tick “Is Opened” and choose “Run Immediately”. Tap “Next”.',
  `Tap “Create New Shortcut”. Search for ${APP_NAME} and tap “Ask before an app”.`,
  'It now says “Ask before App”. Tap the blue “App”, choose Instagram again, and tap the tick at the top.',
];

/** Screen time › Set up an app, on an iPhone: five steps in Apple's own app, to tick off on the way. */
export function StepsScreen() {
  const styles = useStyles();
  const change = usePauseSettings((s) => s.change);
  const shortcuts = useShortcuts();
  const [done, setDone] = useState<readonly number[]>([]);
  const tick = (i: number) => setDone(done.includes(i) ? done.filter((n) => n !== i) : [...done, i]);
  return (
    <SettingsScreen
      backLabel={FEATURE}
      onBack={() => goBackOr(PAUSE_HREF)}
      title="Set up an app"
      body={shortcut ? 'On an iPhone you do this in Shortcuts, an app from Apple that’s already on your phone. There are 5 steps, once for each app.' : undefined}
    >
      {!shortcut ? (
        <NotHere />
      ) : (
        <>
          <Card>
            {STEPS.map((step, i) => {
              const on = done.includes(i);
              return (
                <View key={step} style={styles.step}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Step ${i + 1} done`} hitSlop={SLOP} onPress={() => tick(i)} style={[styles.number, on && styles.numberOn]}>
                    {on ? (
                      <Icon name="check" size={sizes.iconSm} color="onAccent" />
                    ) : (
                      <Text variant="label" color="accentInk" maxFontSizeMultiplier={1.2}>
                        {i + 1}
                      </Text>
                    )}
                  </Pressable>
                  <Text style={styles.words}>{step}</Text>
                </View>
              );
            })}
          </Card>
          <Button
            block
            size="lg"
            variant="primary"
            onPress={() => {
              // From here on our action may ask; without an automation nothing does
              change({ on: true });
              shortcuts.open();
            }}
          >
            Open Shortcuts
          </Button>
          {shortcuts.missing}
          <Text variant="caption" color="inkMuted">
            You can come back here after each step. Tap a number to tick it off, so you know where you are.
          </Text>
        </>
      )}
    </SettingsScreen>
  );
}

const NUMBER = 32;
const SLOP = (sizes.targetMin - NUMBER) / 2;

const useStyles = makeStyles((t) => ({
  step: { flexDirection: 'row', gap: t.space[3] },
  number: { width: NUMBER, height: NUMBER, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.accentSoft },
  numberOn: { backgroundColor: t.colors.accent },
  words: { flex: 1, paddingTop: t.space[1] },
}));
