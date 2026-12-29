import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { isHovered } from '@/components/web/hover';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { LinkButton } from '@/components/ui/TextLink';
import { goBackOr, PAUSE_APPS_HREF, PAUSE_QUESTION_HREF, SETTINGS_HREF } from '@/features/navigation';
import { parseDay } from '@/features/today/date';
import { makeStyles } from '@/theme';
import { native, type UseDay } from '../../../../modules/pause';
import { shortcut, UsualDay } from '../../../../modules/pause/iphone';
import { canPause, useIcons, usePhone, type PhoneKnows } from '../phone';
import { troubleOf, type Trouble } from '../health';
import { longTime, ruleOf, type Rule } from '../rules';
import { usePauseSettings } from '../settings';
import { minutesWords, totalOf, usageOn, usualDay } from '../usage';
import { APP_NAME, FEATURE } from '../words';
import { useAppSheet } from './AppSheet';
import { IphoneBody } from './IphoneBody';
import { AppRow, NotHere, SwitchRow } from './parts';
import { ShortcutBody } from './ShortcutBody';
import { WorkingSheet } from './WorkingSheet';

/** The rest are on the page of all apps. */
const SHOWN = 5;

/** Screen time: how long the phone was used, and what happens when an app is opened. */
export function PauseScreen() {
  const { knows } = usePhone();
  const first = !!native && !!knows && !knows.status.use;
  return (
    <SettingsScreen
      backLabel="Back"
      onBack={() => goBackOr(SETTINGS_HREF)}
      title={FEATURE}
      body={
        first ? 'See how much time you spend on your phone, and get help with the apps that take too much of it.' : shortcut ? `Do you open some apps without thinking? ${APP_NAME} can ask you first, each time you open one.` : undefined
      }
    >
      {canPause ? <PauseBody /> : <NotHere />}
    </SettingsScreen>
  );
}

/** Everything of it but the page around it. `alone`: in an app that has no Today beside it. */
export function PauseBody({ alone = false }: { alone?: boolean }) {
  const { knows, refresh } = usePhone();
  if (UsualDay) return <IphoneBody />;
  if (shortcut) return <ShortcutBody />;
  if (!knows) return null;
  return knows.status.use ? <Ready alone={alone} knows={knows} refresh={refresh} /> : <AskForUse />;
}

/** What it is for, said before Android's own page is opened. */
function AskForUse() {
  const [tried, setTried] = useState(false);
  return (
    <>
      <Card title="Your phone asks for your OK first">
        <Text>{`Your phone already counts how long each app is open. On the next page, switch on ${APP_NAME}, and we show it to you here. Android calls that page “Usage access”.`}</Text>
        <Text color="inkMuted">{`${APP_NAME} then sees which apps were open and for how long, never what’s in them. It stays on this phone.`}</Text>
        <Button
          block
          variant="primary"
          size="lg"
          onPress={() => {
            setTried(true);
            void native?.openUseSettings();
          }}
        >
          Go on
        </Button>
      </Card>
      {tried ? (
        <Notice icon="lock" title="Your phone doesn’t let you switch it on?" actionLabel="Open that page" onAction={() => void native?.openAppPage()}>
          {`That’s normal for an app that isn’t from a store. On ${APP_NAME}’s page in your phone’s settings, tap the three dots at the top right and choose “Allow restricted settings”. Then try again.`}
        </Notice>
      ) : null}
    </>
  );
}

interface Said {
  title: string;
  words?: string;
}

function Ready({ alone, knows: { status, days, apps, settled }, refresh }: { alone: boolean; knows: PhoneKnows; refresh: () => void }) {
  const styles = useStyles();
  const { settings, change } = usePauseSettings();
  // Always opens on today
  const [at, setAt] = useState(days.length - 1);
  const [said, setSaid] = useState<Said | null>(null);
  const [off, setOff] = useState(false);
  const [checking, setChecking] = useState(false);
  const sheet = useAppSheet({
    status,
    refresh,
    onSaved: (name, rule) => {
      setOff(false);
      setSaid(savedWords(name, rule));
    },
  });
  // "Change or turn off this limit", on the page that closed the app
  const { app: asked } = useLocalSearchParams<{ app?: string }>();
  const wanted = apps.find((a) => a.id === asked && a.canPause);
  useEffect(() => {
    if (!wanted) return;
    sheet.open(wanted, null);
    router.setParams({ app: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each time it's asked for
  }, [wanted?.id]);

  const last = days.length - 1;
  const day = days[at] ?? days[last];
  const use = usageOn(day, days, apps);
  const rules = (id: string) => ruleOf(settings, id);
  const top = use.filter((u) => u.minutes > 0).slice(0, SHOWN);
  const shown = [...top, ...use.filter((u) => rules(u.app.id) !== null && !top.includes(u))];
  const icons = useIcons(shown.map((u) => u.app.id));
  const usual = usualDay(days);
  // Our part starts beside the app: until it had time to, nothing is said of it
  const found = troubleOf(status, settings, Date.now());
  const trouble = settled || found?.kind === 'over' ? found : null;
  const now = usageOn(days[last], days, apps);

  function allOff() {
    change({ on: false });
    setSaid(null);
    setOff(true);
  }

  return (
    <>
      {trouble ? (
        <Broken trouble={trouble} onFix={() => (trouble.kind === 'over' ? sheet.allow() : sheet.background())} />
      ) : said ? (
        <Notice tone="success" title={said.title}>
          {said.words}
        </Notice>
      ) : null}
      {off ? (
        <Notice
          tone="success"
          title="All off"
          actionLabel="Turn on again"
          onAction={() => {
            change({ on: true });
            setOff(false);
          }}
        >
          Every app opens as usual. We remember what you chose.
        </Notice>
      ) : null}

      <Card>
        <View>
          <Text color="inkMuted">{at === last ? 'Today so far' : dayName(day!.day, 'long')}</Text>
          <Text variant="figure">{minutesWords(totalOf(day))}</Text>
          {usual !== null ? <Text color="inkMuted">{`Your usual day: ${minutesWords(usual)}`}</Text> : null}
        </View>
        <Week days={days} at={at} onChoose={setAt} />
      </Card>

      <View style={styles.section}>
        <View>
          <SectionTitle>{at === last ? 'Your most used apps today' : `Your most used apps on ${dayName(day!.day, 'long')}`}</SectionTitle>
          <Text variant="caption" color="inkMuted" style={styles.words}>
            Tap an app to choose what happens when you open it.
          </Text>
        </View>
        <ListGroup>
          {[
            ...shown.map((u) => (
              <AppRow key={u.app.id} use={u} icon={icons[u.app.id]} most={top[0]?.minutes} rule={rules(u.app.id)} waits={!status.over} onPress={() => sheet.open(u.app, now.find((n) => n.app.id === u.app.id) ?? u)} />
            )),
            <ListRow key="all" title="See all apps" chevron onPress={() => router.push(PAUSE_APPS_HREF)} />,
          ]}
        </ListGroup>
      </View>

      <ListGroup>
        {[
          <ListRow key="question" title="The question page" subtitle="What you see when an app asks you first" chevron onPress={() => router.push(PAUSE_QUESTION_HREF)} />,
          alone ? null : <SwitchRow key="line" label="Show my phone time on Today" description="One line in the evening" checked={settings.line} onChange={(line) => change({ line })} />,
        ]}
      </ListGroup>

      {settings.on ? (
        <Button block onPress={allOff}>
          Turn all off
        </Button>
      ) : null}

      <View>
        <Text variant="caption" color="inkMuted" style={styles.words}>
          Your times stay on this phone.
        </Text>
        {settings.on ? (
          <View style={styles.words}>
            <LinkButton onPress={() => setChecking(true)}>Is it working?</LinkButton>
          </View>
        ) : null}
      </View>
      {sheet.sheets}
      <WorkingSheet visible={checking} status={status} chosen={settings.apps} apps={apps} onClose={() => setChecking(false)} />
    </>
  );
}

const savedWords = (name: string, rule: Rule | null): Said =>
  rule === null
    ? { title: `${name} opens as usual` }
    : rule === 'ask'
      ? { title: `${name} now asks you first`, words: `Try it: go to your home screen and open ${name}.` }
      : { title: `${name} now closes after ${longTime(rule)} a day` };

/** What keeps it from working, in the words of what they saw, and the way to what puts it right. */
function Broken({ trouble, onFix }: { trouble: Trouble; onFix: () => void }) {
  if (trouble.kind === 'over') {
    return (
      <Notice icon="lock" title="One thing is missing" actionLabel="Allow it" onAction={onFix}>
        Your phone hasn’t allowed it yet, so your apps still open as usual.
      </Notice>
    );
  }
  if (trouble.kind === 'missed') {
    const when = new Date(trouble.at);
    const time = when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return (
      <Notice icon="alert" title={`${trouble.app} opened without us`} actionLabel="Put it right" onAction={onFix}>
        {`${when.toDateString() === new Date().toDateString() ? `At ${time}` : `On ${when.toLocaleDateString([], { weekday: 'long' })} at ${time}`} your phone had stopped ${APP_NAME} in the background, so nobody asked you.`}
      </Notice>
    );
  }
  if (trouble.kind === 'stopped') {
    return (
      <Notice icon="alert" title="This isn’t working right now" actionLabel="Put it right" onAction={onFix}>
        {`Your phone has stopped ${APP_NAME} in the background, so your apps open as usual.`}
      </Notice>
    );
  }
  return (
    <Notice icon="phone" title="Your phone may stop this" actionLabel="Prevent it" onAction={onFix}>
      {`To save battery, it can put ${APP_NAME} to sleep. Then your apps open without a question.`}
    </Notice>
  );
}

const dayName = (day: string, weekday: 'short' | 'long') => parseDay(day).toLocaleDateString('en-US', { weekday });

/** Seven bars, each a day to look at. */
function Week({ days, at, onChoose }: { days: readonly UseDay[]; at: number; onChoose: (at: number) => void }) {
  const styles = useStyles();
  const most = Math.max(1, ...days.map(totalOf));
  return (
    <View style={styles.section}>
      <View style={styles.week} accessibilityLabel="The last seven days">
        {days.map((d, i) => {
          const on = i === at;
          const today = i === days.length - 1;
          return (
            <Pressable
              key={d.day}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${today ? 'Today' : dayName(d.day, 'long')}, ${minutesWords(totalOf(d))}`}
              onPress={() => onChoose(i)}
              style={(state) => [styles.day, (state.pressed || isHovered(state)) && styles.pressed]}
            >
              <View style={styles.column}>
                <View style={[styles.fill, on && styles.fillOn, { height: `${Math.max(totalOf(d) ? 4 : 0, (totalOf(d) / most) * 100)}%` }]} />
              </View>
              <Text variant="caption" color={on ? 'ink' : 'inkMuted'} weight={on ? 600 : undefined} numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.dayName}>
                {today ? 'Today' : dayName(d.day, 'short')}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" color="inkMuted">
        Tap a day to see it.
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  words: { paddingHorizontal: t.space[1] },
  week: { flexDirection: 'row', marginHorizontal: -t.space[2] },
  day: { flex: 1, alignItems: 'center', gap: t.space[2], paddingVertical: t.space[1], borderRadius: t.radius.sm },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  column: { height: 72, width: 20, justifyContent: 'flex-end' },
  fill: { width: '100%', borderRadius: t.radius.sm / 2, backgroundColor: t.colors.presence2 },
  fillOn: { backgroundColor: t.colors.presence4 },
  dayName: { fontSize: 12 },
}));
