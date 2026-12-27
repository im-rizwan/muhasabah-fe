import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { shiftDay, today } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { apple, UsualDay, type AppleStatus } from '../../../../modules/pause/iphone';
import { CHOSEN, OPEN_FOR } from '../iphone';
import { LIMITS } from '../limits';
import { usePauseSettings } from '../settings';
import { minutesWords, turnedBack } from '../usage';
import { APP_NAME } from '../words';
import { Choice, OFFERS, Offers, Prayers, SeasonOver, SwitchRow, TurnedBack, When } from './parts';
import { useSlowly } from './useSlowly';

/** Apple's page has a menu of times under "Open" already, and room for no other question. */
const APPLE_OFFERS = OFFERS.filter((o) => o.value !== 'ask').map((o) => (o.value === 'breath' ? { ...o, label: 'A question' } : o));
const LIMIT_OPTIONS = [{ value: '0', label: 'No limit' }, ...LIMITS.map((n) => ({ value: String(n), label: `${minutesWords(n)} a day` }))];
const TWICE = [
  { value: '0', label: 'Once' },
  { value: '5', label: 'Twice' },
];
const OPENS = OPEN_FOR.map((n) => ({ value: String(n), label: `${n} min` }));
const REPORT_HEIGHT = 320;

const things = (n: number) => (n === 1 ? '1 chosen' : `${n} chosen`);

function useApple(): { status: AppleStatus | null; refresh: () => void } {
  const [status, setStatus] = useState<AppleStatus | null>(null);
  const refresh = useCallback(() => void apple?.status().then(setStatus, () => undefined), []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  return { status, refresh };
}

/** The pause's page on an iPhone (docs/PAUSE.md, "The iPhone"). */
export function IphoneBody() {
  const styles = useStyles();
  const { status, refresh } = useApple();
  const { settings, change } = usePauseSettings();
  const { ask, sheet } = useSlowly();
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => void apple?.ask().then((yes) => (console.log('APPLE SAID', yes), refresh())), 12000);
    return () => clearTimeout(t);
  }, [refresh]);
  if (!status) return null;

  if (!status.allowed) {
    return (
      <>
        <Card>
          <Text variant="title2" accessibilityRole="header">
            A pause before some apps
          </Text>
          <Text>You choose the apps in Apple’s own list. From then on a page with your words comes first, and then you choose.</Text>
          <View style={styles.points}>
            <Text color="inkMuted">Apple never tells {APP_NAME} which apps you chose, or how long you use them.</Text>
            <Text color="inkMuted">You can take it back in your iPhone’s Settings, under Screen Time.</Text>
          </View>
          <Button
            block
            onPress={() =>
              void apple?.ask().then((yes) => {
                setRefused(!yes);
                refresh();
              })
            }
          >
            Continue
          </Button>
          <Text variant="caption" color="inkMuted">
            Apple asks you next whether {APP_NAME} may use Screen Time.
          </Text>
        </Card>
        {refused ? (
          <Notice icon="lock" title="Screen Time isn’t on for this app">
            If you’d like it after all, press Continue again. On an iPhone that someone else manages, it may not be possible.
          </Notice>
        ) : null}
      </>
    );
  }

  const day = today();
  const limited = (settings.limits[CHOSEN] ?? 0) > 0;
  const choose = () =>
    void apple?.choose('Apps to pause before').then((n) => {
      if (n === null) return;
      change({ apps: n ? { [CHOSEN]: '' } : {}, ...(n ? null : { on: false }) });
      refresh();
    });

  return (
    <>
      {UsualDay ? (
        <View style={styles.section}>
          <SectionTitle>Your phone, on a usual day</SectionTitle>
          <Card>
            <UsualDay style={styles.report} />
            <Text variant="caption" color="inkMuted">
              Drawn by Apple from your iPhone’s own record. {APP_NAME} can’t read it.
            </Text>
          </Card>
        </View>
      ) : null}

      <ListGroup title="Apps to pause before" footer="Apple keeps the list, and shows it only to you. Leave out what you need at once, like Phone and Messages.">
        <ListRow title={status.chosen ? 'Change apps' : 'Choose apps'} value={status.chosen ? things(status.chosen) : undefined} icon="plus" chevron onPress={() => (status.chosen ? ask({}, choose) : choose())} />
      </ListGroup>

      {!status.chosen ? null : (
        <>
          <ListGroup>
            <SwitchRow label={limited ? 'Pauses and limits' : 'Pause before these apps'} checked={settings.on} onChange={(on) => ask({ on, apps: { [CHOSEN]: '' } })} />
          </ListGroup>
          <SeasonOver settings={settings} day={day} onKeep={() => change({ season: null })} />
          <TurnedBack times={turnedBack(status.turnedBack, shiftDay(day, -6))} />
          <Offers settings={settings} change={change} options={APPLE_OFFERS} />
          <Prayers settings={settings} change={change} />
          <View style={styles.section}>
            <SectionTitle>Daily limit for each of them</SectionTitle>
            <RadioGroup label="Daily limit for each of them" value={String(settings.limits[CHOSEN] ?? 0)} options={LIMIT_OPTIONS} onChange={(n) => ask({ limits: { [CHOSEN]: Number(n) } })} />
            <Text variant="caption" color="inkMuted" style={styles.words}>
              Once an app reaches it, it stays closed until tomorrow. If you do need it, opening it takes a minute.
            </Text>
          </View>
          <When settings={settings} change={change} ask={ask} day={day} limited={limited} />
          <Choice title="An app you open stays open for" value={settings.openFor} options={OPENS} onChange={(openFor) => change({ openFor })} />
          <Choice title="How often you press Open" value={settings.wait ? 5 : 0} options={TWICE} onChange={(wait) => change({ wait })} />
        </>
      )}
      {sheet}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  points: { gap: t.space[2] },
  words: { paddingHorizontal: t.space[1] },
  report: { height: REPORT_HEIGHT },
}));
