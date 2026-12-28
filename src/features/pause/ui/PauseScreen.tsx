import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { BarList } from '@/components/ui/BarList';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { goBackOr, PAUSE_APPS_HREF, SETTINGS_HREF } from '@/features/navigation';
import { shiftDay, today } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { native } from '../../../../modules/pause';
import { shortcut, UsualDay } from '../../../../modules/pause/iphone';
import { canPause, useIcons, usePhone, type PhoneKnows } from '../phone';
import { averageOfChosen, calm, calmWords } from '../evening';
import { limitsOf, limitToTry } from '../limits';
import { isOver } from '../season';
import { usePauseSettings, type PauseSettings } from '../settings';
import { averageOf, minutesWords, suggest, totalOf, turnedBack, usageOf } from '../usage';
import { AppSheet } from './AppSheet';
import { AGAINS, WAITS } from './choices';
import { IphoneBody } from './IphoneBody';
import { ShortcutBody } from './ShortcutBody';
import { Choice, OFFERS, Offers, Prayers, SeasonOver, SwitchRow, TurnedBack, When } from './parts';
import { APP_NAME } from '../words';
import { useSlowly } from './useSlowly';

/** Bars for this many apps; the rest are on the page to choose from. */
const SHOWN = 5;
const AFTERS = [0, 15, 30, 60].map((n) => ({ value: String(n), label: n === 0 ? 'Always' : n === 60 ? '1 h' : `${n} min` }));

/** Settings › Pause before apps: how long the phone was used, before which apps a pause comes, and what it offers. */
export function PauseScreen() {
  return (
    <SettingsScreen
      backLabel="Settings"
      onBack={() => goBackOr(SETTINGS_HREF)}
      title="Pause before apps"
      body={canPause ? 'For apps that take more of your day than you’d like. A short pause comes first, and then you choose.' : undefined}
    >
      {!canPause ? (
        <NotHere />
      ) : (
        <PauseBody />
      )}
    </SettingsScreen>
  );
}

/** A website can't come before another app. It promises Android only, until the iPhone's way was tried on a real one (docs/PAUSE.md). */
export function NotHere() {
  if (Platform.OS !== 'web') {
    return (
      <Notice icon="moon" title="Not on this phone">
        On an iPhone it needs iOS 26 or later.
      </Notice>
    );
  }
  return (
    <PhoneOnly icon="moon" title="The pause comes with the phone app">
      A website can’t open before another app. On an Android phone, turn it on in Muhasabah, under Settings. It also shows you there how long you use your phone.
    </PhoneOnly>
  );
}

/** Everything of it but the page around it. `alone`: in an app that has no Today and no routine beside it. */
export function PauseBody({ alone = false }: { alone?: boolean }) {
  const { knows, refresh } = usePhone();
  const { settings, change } = usePauseSettings();
  if (UsualDay) return <IphoneBody />;
  if (shortcut) return <ShortcutBody />;
  if (!knows) return null;
  return knows.status.use ? <Ready alone={alone} knows={knows} settings={settings} change={change} refresh={refresh} /> : <AskForUse />;
}

/** What it is for and what it can't do, said before Android's own page is opened. */
function AskForUse() {
  const styles = useStyles();
  const [tried, setTried] = useState(false);
  return (
    <>
      <Card>
        <Text variant="title2" accessibilityRole="header">
          See where your time goes
        </Text>
        <Text>Your phone already notes which apps you open and for how long. If you allow it, {APP_NAME} shows it to you here.</Text>
        <View style={styles.points}>
          <Text color="inkMuted">It can’t see what’s in your apps: no messages, pictures or searches.</Text>
          <Text color="inkMuted">It stays on this phone. We never receive it.</Text>
          <Text color="inkMuted">You can take it back in your phone’s settings at any time.</Text>
        </View>
        <Button
          block
          onPress={() => {
            setTried(true);
            void native?.openUseSettings();
          }}
        >
          Open phone settings
        </Button>
        <Text variant="caption" color="inkMuted">
          Android calls it “Usage access”. Find {APP_NAME} there and switch it on.
        </Text>
      </Card>
      {tried ? <GreySwitch /> : null}
    </>
  );
}

/** Android holds both switches back in an app that didn't come from a store. */
function GreySwitch() {
  return (
    <Notice icon="lock" title="Can’t switch it on?" actionLabel="Open app info" onAction={() => void native?.openAppPage()}>
      Android holds this back for apps that didn’t come from a store. In the app info, open the menu at the top right, press “Allow restricted settings”, and try again.
    </Notice>
  );
}

interface ReadyProps {
  alone: boolean;
  knows: PhoneKnows;
  settings: PauseSettings;
  change: (next: Partial<PauseSettings>) => void;
  refresh: () => void;
}

function Ready({ alone, knows: { status, days, apps }, settings, change, refresh }: ReadyProps) {
  const styles = useStyles();
  const [triedOver, setTriedOver] = useState(false);
  const [openApp, setOpenApp] = useState<string | null>(null);
  const { ask, sheet } = useSlowly();
  const use = usageOf(days, apps);
  const top = use.filter((u) => u.average > 0).slice(0, SHOWN);
  const more = suggest(use, settings.apps);
  const tryLimit = more ? limitToTry(more.average) : null;
  const chosen = Object.keys(settings.apps);
  const icons = useIcons(chosen);
  const day = today();
  const back = turnedBack(status.turnedBack, shiftDay(day, -6));
  const resting = settings.on && status.restUntil > Date.now();
  const over = isOver(settings, day);
  const quiet = over ? null : calm(settings, averageOfChosen(days, apps, settings.apps), day);

  const openOver = () => {
    setTriedOver(true);
    void native?.openOverSettings();
  };
  const turn = (on: boolean) => {
    ask(on ? { on, began: { day, average: averageOfChosen(days, apps, settings.apps) }, kept: null, ...(isOver(settings, day) ? { season: null } : null) } : { on });
    if (on && !status.over) openOver();
  };

  const limited = Object.keys(limitsOf({ ...settings, on: true }, null)).length > 0;
  /** "Pause · 30 min a day" */
  const ruleOf = (id: string) => [settings.noPause.includes(id) ? null : 'Pause', settings.limits[id] ? `${minutesWords(settings.limits[id])} a day` : null].filter(Boolean).join(' · ') || 'Nothing yet';

  return (
    <>
      <View style={styles.section}>
        <SectionTitle note={`Today ${minutesWords(totalOf(days[days.length - 1]))}`}>Your phone, on a usual day</SectionTitle>
        <Card>
          <Text variant="figure">{minutesWords(averageOf(days))}</Text>
          {top.length ? <BarList label="Most used apps, on a usual day" items={top.map(({ app, average }) => ({ label: app.name, value: average, display: minutesWords(average) }))} /> : null}
          <Text variant="caption" color="inkMuted">
            From your phone’s own record of the last days. It isn’t kept in {APP_NAME}.
          </Text>
        </Card>
      </View>

      {more ? (
        <Notice
          icon="clock"
          title={`${more.app.name}, ${minutesWords(more.average)} a day`}
          actionLabel="Add a pause"
          onAction={() => change({ apps: { ...settings.apps, [more.app.id]: more.app.name } })}
          secondaryLabel={tryLimit ? `Try a ${minutesWords(tryLimit)} limit` : undefined}
          onSecondary={() => change({ apps: { ...settings.apps, [more.app.id]: more.app.name }, limits: { ...settings.limits, [more.app.id]: tryLimit! } })}
        >
          If that’s more than you’d like, a short pause before it can help{tryLimit ? ', or a daily limit with it' : ''}.
        </Notice>
      ) : null}

      <ListGroup title="Apps to pause before" footer={chosen.length ? 'Press an app to give it a daily limit.' : 'Calls, messages and your phone’s settings always open at once.'}>
        {[
          ...chosen.map((id) => <ListRow key={id} title={settings.apps[id]} value={ruleOf(id)} chevron onPress={() => setOpenApp(id)} accessibilityHint="Pause and daily limit" lead={icons[id] ? <Image source={{ uri: icons[id] }} style={styles.icon} /> : <View style={styles.icon} />} />),
          <ListRow key="choose" title={chosen.length ? 'Change apps' : 'Choose apps'} icon="plus" chevron onPress={() => router.push(PAUSE_APPS_HREF)} />,
        ]}
      </ListGroup>

      {!chosen.length ? null : (
        <>
          <ListGroup>
            <SwitchRow label={limited ? 'Pauses and limits' : 'Pause before these apps'} checked={settings.on} onChange={turn} />
          </ListGroup>

          {settings.on && !status.over ? (
            <>
              <Notice icon="phone" title="One more switch" actionLabel="Open phone settings" onAction={openOver}>
                For the pause to come first, let {APP_NAME} open in front of other apps. Android calls it “Display over other apps”. It doesn’t let us see them.
              </Notice>
              {triedOver ? <GreySwitch /> : null}
            </>
          ) : null}

          <SeasonOver settings={settings} day={day} onKeep={() => change({ season: null })} />

          {quiet ? (
            <Notice icon="check" title="Do you still need this?" actionLabel="Keep it" onAction={() => change({ kept: day })} secondaryLabel="Switch it off" onSecondary={() => turn(false)}>
              {calmWords(quiet)}
            </Notice>
          ) : null}

          {resting && !over ? (
            <Notice icon="moon" title="Resting until tomorrow" actionLabel="Bring the pause back" onAction={() => void native?.rest(0).then(refresh)}>
              No pauses for the rest of today.{limited ? ' Your limits still hold.' : ''}
            </Notice>
          ) : null}

          <TurnedBack times={back} />
          <Offers settings={settings} change={change} options={OFFERS}>
            <Button block variant="secondary" onPress={() => void native?.preview(chosen[0])}>
              See how it looks
            </Button>
          </Offers>
          <Prayers settings={settings} change={change} />

          {alone ? null : (
            <ListGroup title="Something else instead" footer="One thing from your routine that’s still open today, as a button on the pause. The screen shows its name.">
              <SwitchRow label="Offer something from my day" checked={settings.instead} onChange={(instead) => change({ instead })} />
            </ListGroup>
          )}

          <When settings={settings} change={change} ask={ask} day={day} limited={limited} />
          <Choice title="A moment before you can open it" value={settings.wait} options={WAITS} onChange={(wait) => change({ wait })} />
          <Choice title="Start after this much in a day" value={settings.after} options={AFTERS} onChange={(after) => change({ after })} />
          <Choice title="Back within this time, no pause" value={settings.again} options={AGAINS} onChange={(again) => change({ again })} />

          {alone ? null : (
            <ListGroup title="In the evening" footer="How long these apps were open, and how that compares with your usual day. Only on this phone.">
              <SwitchRow label="A line on Today" checked={settings.evening} onChange={(evening) => change({ evening })} />
            </ListGroup>
          )}
        </>
      )}
      <AppSheet id={openApp} settings={settings} onChange={ask} onClose={() => setOpenApp(null)} />
      {sheet}
    </>
  );
}

export const ICON = 32;

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  points: { gap: t.space[2] },
  words: { paddingHorizontal: t.space[1] },
  icon: { width: ICON, height: ICON },
}));
