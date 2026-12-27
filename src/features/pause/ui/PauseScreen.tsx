import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { BarList } from '@/components/ui/BarList';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { goBackOr, PAUSE_APPS_HREF, SETTINGS_HREF } from '@/features/navigation';
import { shortDay } from '@/features/routine/words';
import { shiftDay, today } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { native } from '../../../../modules/pause';
import { canPause, useIcons, usePhone, type PhoneKnows } from '../phone';
import { averageOfChosen, calm, calmWords } from '../evening';
import { limitsOf } from '../limits';
import { DHIKRS } from '../plan';
import { isOver, SEASON_NAME, seasonOf } from '../season';
import { usePauseSettings, type Offer, type PauseSettings, type Season } from '../settings';
import { averageOf, minutesWords, suggest, totalOf, turnedBack, usageOf } from '../usage';
import { AppSheet } from './AppSheet';
import { APP_NAME } from '../words';
import { useSlowly } from './useSlowly';

/** Bars for this many apps; the rest are on the page to choose from. */
const SHOWN = 5;
const WORDS_MAX = 160;

const OFFERS: { value: Offer; label: string; description: string; meta?: string }[] = [
  { value: 'breath', label: 'A breath and a question', description: '“Is this what you want right now?”', meta: 'Suggested' },
  { value: 'ask', label: 'What you’re opening it for', description: 'And a word after 5 or 15 minutes, if you like' },
  { value: 'words', label: 'Your own words', description: 'What you’d like to tell yourself then' },
  { value: 'dhikr', label: 'A dhikr', description: 'There to say if you’d like to' },
  { value: 'verse', label: 'A verse', description: 'One short verse to read, in English' },
];
const TIMES = [1, 3, 5, 10].map((n) => ({ value: String(n), label: n === 1 ? 'Once' : `${n} times` }));
const WAITS = [0, 5, 10].map((n) => ({ value: String(n), label: n ? `${n} seconds` : 'None' }));
const AFTERS = [0, 15, 30, 60].map((n) => ({ value: String(n), label: n === 0 ? 'Always' : n === 60 ? '1 h' : `${n} min` }));
const HOURS = [
  { value: 'day', label: 'All day' },
  { value: 'night', label: 'At night' },
];
const SEASONS = [
  { value: 'ALWAYS', label: 'All year' },
  { value: 'RAMADAN', label: 'Ramadan' },
  { value: 'LAST_TEN', label: 'Last ten nights' },
];
const AGAINS = [5, 10, 30].map((n) => ({ value: String(n), label: `${n} min` }));

const sentence = (s: string) => s[0]!.toUpperCase() + s.slice(1);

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
        <Notice icon="moon" title="Only on Android for now">
          Your phone or browser doesn’t let Muhasabah do this. On an Android phone it’s here, under Settings.
        </Notice>
      ) : (
        <PauseBody />
      )}
    </SettingsScreen>
  );
}

/** Everything of it but the page around it. `alone`: in an app that has no Today and no routine beside it. */
export function PauseBody({ alone = false }: { alone?: boolean }) {
  const { knows, refresh } = usePhone();
  const { settings, change } = usePauseSettings();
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
  const chosen = Object.keys(settings.apps);
  const icons = useIcons(chosen);
  const day = today();
  const back = turnedBack(status.turnedBack, shiftDay(day, -6));
  const resting = settings.on && status.restUntil > Date.now();
  const { season } = settings;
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
        <Notice icon="clock" title={`${more.app.name}, ${minutesWords(more.average)} a day`} actionLabel="Add a pause" onAction={() => change({ apps: { ...settings.apps, [more.app.id]: more.app.name } })}>
          If that’s more than you’d like, a short pause before it can help.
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

          {settings.on && season && over ? (
            <Notice icon="moon" title={`${sentence(SEASON_NAME[season.kind])} ${season.kind === 'RAMADAN' ? 'is' : 'are'} over`} actionLabel="Go on all year" onAction={() => change({ season: null })}>
              The pause has ended with {season.kind === 'RAMADAN' ? 'it' : 'them'}. You can keep it, or leave it as it is.
            </Notice>
          ) : null}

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

          {back ? (
            <Text color="inkMuted" style={styles.words}>
              {back === 1 ? 'You turned back once in the last seven days.' : `You turned back ${back} times in the last seven days.`}
            </Text>
          ) : null}

          <View style={styles.section}>
            <SectionTitle>What the pause offers</SectionTitle>
            <RadioGroup label="What the pause offers" value={settings.offer} onChange={(offer) => change({ offer })} options={OFFERS} />
            {settings.offer === 'words' ? (
              <TextField label="Your words" value={settings.words} onChangeText={(words) => change({ words })} maxLength={WORDS_MAX} multiline placeholder="I wanted to call my mother this evening" helper="Only you see them, on this phone." />
            ) : settings.offer === 'dhikr' ? (
              <>
                <RadioGroup label="Which dhikr" value={settings.dhikr.name} onChange={(name) => change({ dhikr: { ...settings.dhikr, name } })} options={DHIKRS.map((d) => ({ value: d.name, label: d.name }))} />
                <SegmentedControl block label="How many times" value={String(settings.dhikr.times)} onChange={(n) => change({ dhikr: { ...settings.dhikr, times: Number(n) } })} options={TIMES} />
              </>
            ) : null}
            {settings.offer === 'dhikr' || settings.offer === 'verse' ? (
              <Text variant="caption" color="inkMuted" style={styles.words}>
                It’s never needed to open the app, and it isn’t added to your worship. Whatever you say or read is between you and Allah.
              </Text>
            ) : null}
            <Button block variant="secondary" onPress={() => void native?.preview(chosen[0])}>
              See how it looks
            </Button>
          </View>

          <ListGroup title="Prayer times" footer="“Pray first” becomes the large button, until you’ve logged it or say you’ve prayed. You can still open the app.">
            <SwitchRow label="Say when a prayer is in" checked={settings.prayers} onChange={(prayers) => change({ prayers })} />
          </ListGroup>

          {alone ? null : (
            <ListGroup title="Something else instead" footer="One thing from your routine that’s still open today, as a button on the pause. The screen shows its name.">
              <SwitchRow label="Offer something from my day" checked={settings.instead} onChange={(instead) => change({ instead })} />
            </ListGroup>
          )}

          <View style={styles.section}>
            <SectionTitle>When the pause comes</SectionTitle>
            <SegmentedControl block label="When the pause comes" value={settings.night ? 'night' : 'day'} onChange={(v) => change({ night: v === 'night' })} options={HOURS} />
            {settings.night ? (
              <Text variant="caption" color="inkMuted" style={styles.words}>
                From Isha to Fajr, by your prayer times.{limited ? ' Your limits hold all day.' : ''}
              </Text>
            ) : null}
          </View>

          <View style={styles.section}>
            <SectionTitle>For how long</SectionTitle>
            <SegmentedControl block label="For how long" value={season?.kind ?? 'ALWAYS'} onChange={(kind) => ask({ season: kind === 'ALWAYS' ? null : seasonOf(kind as Season['kind'], day) })} options={SEASONS} />
            {season && !over ? (
              <Text variant="caption" color="inkMuted" style={styles.words}>
                {`From ${shortDay(season.from, day)} to ${shortDay(season.until, day)}, by the calendar in ${APP_NAME}. It ends by itself.`}
              </Text>
            ) : null}
          </View>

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

function Choice({ title, value, options, onChange }: { title: string; value: number; options: { value: string; label: string }[]; onChange: (value: number) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      <SegmentedControl block label={title} value={String(value)} onChange={(next) => onChange(Number(next))} options={options} />
    </View>
  );
}

function SwitchRow({ divider: _divider, ...props }: { divider?: boolean; label: string; checked: boolean; onChange: (on: boolean) => void }): ReactNode {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Switch {...props} style={styles.switch} />
    </View>
  );
}

export const ICON = 32;

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  points: { gap: t.space[2] },
  words: { paddingHorizontal: t.space[1] },
  icon: { width: ICON, height: ICON },
  row: { paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  switch: { maxWidth: '100%' },
}));
