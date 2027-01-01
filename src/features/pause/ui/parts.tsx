import type { ReactNode } from 'react';
import { Image, Platform, Pressable, View } from 'react-native';
import { isHovered, usePressFade } from '@/components/web/hover';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { makeStyles, size as sizes } from '@/theme';
import { minutesWords, type AppUse } from '../usage';
import { ruleWords, type Rule } from '../rules';
import { APP_NAME, FEATURE, IPHONE_HAS_IT } from '../words';

const ICON = 36;

/** A website can't come before another app, so it says that this is in the phone app, and on which phones. */
export function NotHere() {
  if (Platform.OS !== 'web') {
    return (
      <Notice icon="phone" title="Not on the iPhone yet">
        Apple has to approve it first. It comes with an update, and there’s nothing you need to do.
      </Notice>
    );
  }
  return (
    <PhoneOnly icon="phone" title="This is in the phone app">
      {`${IPHONE_HAS_IT ? '' : 'On Android, '}${APP_NAME} shows how long you use your phone, can ask you before an app opens, and can close it after the time you choose. ${IPHONE_HAS_IT ? '' : 'It isn’t on the iPhone yet. '}In the app, tap Quick and choose ${FEATURE}.`}
    </PhoneOnly>
  );
}

export function AppIcon({ uri }: { uri?: string }) {
  const styles = useStyles();
  return uri ? <Image source={{ uri }} style={styles.icon} /> : <View style={styles.icon} />;
}

interface AppRowProps {
  use: AppUse;
  icon?: string;
  /** The longest time on the page, for the bar; without it there is none. */
  most?: number;
  rule: Rule | null;
  /** The phone doesn't let it work yet. */
  waits: boolean;
  onPress: () => void;
  /** Set by ListGroup. */
  divider?: boolean;
}

/** An app with its time, and what happens when it's opened. Android's own apps, like its settings, have no choice. */
export function AppRow({ use: { app, minutes }, icon, most, rule, waits, onPress, divider }: AppRowProps) {
  const styles = useStyles();
  const fade = usePressFade();
  const time = minutes ? minutesWords(minutes) : 'Not used';
  const words = rule === null ? null : waits ? 'Doesn’t work yet' : ruleWords(rule);
  const inside = (
    <>
      <AppIcon uri={icon} />
      <View style={styles.middle}>
        <View style={styles.line}>
          <Text style={styles.name}>{app.name}</Text>
          <Text color={minutes ? 'ink' : 'inkMuted'} tabular>
            {time}
          </Text>
        </View>
        {most ? (
          <View style={styles.bar}>
            <View style={[styles.fill, { width: `${Math.max(2, (minutes / most) * 100)}%` }]} />
          </View>
        ) : null}
        {words ? (
          <View style={styles.rule}>
            <Icon name={waits ? 'lock' : rule === 'ask' ? 'check' : 'clock'} size={RULE_ICON} color={waits ? 'dawn' : 'accentInk'} />
            <Text variant="caption" color={waits ? 'dawn' : 'accentInk'} style={styles.name}>
              {words}
            </Text>
          </View>
        ) : null}
      </View>
      {app.canPause ? <Icon name="chevron-right" size={sizes.iconSm} color="inkMuted" /> : null}
    </>
  );
  const label = [app.name, time, words].filter(Boolean).join(', ');
  if (!app.canPause) {
    return (
      <View accessible accessibilityLabel={label} style={[styles.row, divider && styles.divider]}>
        {inside}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Choose what happens when you open it" onPress={onPress} style={(state) => [styles.row, fade, divider && styles.divider, (state.pressed || isHovered(state)) && styles.pressed]}>
      {inside}
    </Pressable>
  );
}
const RULE_ICON = 16;

export function SwitchRow({ divider, ...props }: { divider?: boolean; label: string; description?: string; checked: boolean; onChange: (on: boolean) => void }): ReactNode {
  const styles = useStyles();
  return (
    <View style={[styles.switchRow, divider && styles.divider]}>
      <Switch {...props} style={styles.switch} />
    </View>
  );
}

/** Numbered lines, for something to do on a page of the phone's. */
export function Steps({ steps }: { steps: readonly string[] }) {
  const styles = useStyles();
  return (
    <View style={styles.steps}>
      {steps.map((step, i) => (
        <View key={step} style={styles.step} accessible>
          <Text color="inkMuted" tabular>{`${i + 1}.`}</Text>
          <Text style={styles.name}>{step}</Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  icon: { width: ICON, height: ICON },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: 64, paddingVertical: t.space[3], paddingHorizontal: t.space[4] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  middle: { flex: 1, minWidth: 0, gap: t.space[1] },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: t.space[3] },
  name: { flex: 1 },
  bar: { height: 6, borderRadius: t.radius.full, backgroundColor: t.colors.presence0, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full, backgroundColor: t.colors.presence3 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  switchRow: { paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  switch: { maxWidth: '100%' },
  steps: { gap: t.space[2] },
  step: { flexDirection: 'row', gap: t.space[2] },
}));
