import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { isHovered, usePressFade } from '@/components/web/hover';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { PAUSE_QUESTION_HREF } from '@/features/navigation';
import { makeStyles, size as sizes } from '@/theme';
import { apple, ChosenLabel, PhoneUseReport, type AppleStatus, type Asked, type Chosen } from '../../../../modules/pause/iphone';
import { OPEN_MINUTES, withChosen } from '../iphone';
import { longTime, ruleOf, ruleWords, withRule, type Rule } from '../rules';
import { usePauseSettings } from '../settings';
import { goesOn } from '../shortcut';
import { APP_NAME } from '../words';
import { RuleSheet } from './AppSheet';
import { OlderNote } from './Older';
import { SwitchRow } from './parts';

const REPORT_HEIGHT = 320;
const LABEL_HEIGHT = 32;
/** The most that Apple takes at once (PauseShields.most). */
const MOST = 50;

/** Until the iPhone answers: nothing is allowed or chosen that we know of. Asking Apple again then shows no second question. */
const UNKNOWN: AppleStatus = { allowed: false, chosen: [], turnedBack: '{}', prayed: [] };
const orUnknown = (status: AppleStatus | null) => status ?? UNKNOWN;
/** A little more than the phone's own part waits for Apple (Allowance in PauseModule.swift). */
const STATUS_PATIENCE_MS = 4000;
/** Apple's question takes the app to the background, so only an app that is still active has waited in vain. */
const ASK_PATIENCE_MS = 20000;

function useApple(): { status: AppleStatus | null; refresh: () => void } {
  const [status, setStatus] = useState<AppleStatus | null>(null);
  const refresh = useCallback(() => void apple?.status().then(setStatus, () => setStatus(orUnknown)), []);
  useFocusEffect(refresh);
  // The page never stays empty, whatever the iPhone does
  useEffect(() => {
    const late = setTimeout(() => setStatus(orUnknown), STATUS_PATIENCE_MS);
    return () => clearTimeout(late);
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  return { status, refresh };
}

/** Screen time on an iPhone, with Apple's (docs/PAUSE.md, "The iPhone"): one yes, then the apps, then what happens with each. */
export function IphoneBody() {
  const { status, refresh } = useApple();
  if (!status) return null;
  return status.allowed ? <Ready status={status} refresh={refresh} /> : <AskApple refresh={refresh} />;
}

const REFUSED: Record<Exclude<Asked, 'yes'>, { title: string; words: string }> = {
  no: { title: 'It isn’t allowed yet', words: 'If you’d like it after all, press Go on again. In Apple’s question, tap Continue.' },
  passcode: { title: 'Your iPhone needs a passcode first', words: 'Apple asks for it to make sure that it’s you. In your iPhone’s Settings, open Face ID & Passcode and set one. Then come back here.' },
  network: { title: 'Your iPhone couldn’t reach Apple', words: 'Check your connection, then press Go on again.' },
  managed: { title: 'This iPhone doesn’t allow it', words: 'That happens when a parent, a school or a company looks after it, or when another app already does this for you.' },
  failed: { title: 'That didn’t work', words: 'Press Go on again. If it stays like this, restart your iPhone and try once more.' },
};

/** What it is for and what Apple will say, before Apple asks. */
function AskApple({ refresh }: { refresh: () => void }) {
  const [came, setCame] = useState<Asked>('yes');
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    // While Apple asks, the app isn't active. Still active after this long: no question came
    const late = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      setAsking(false);
      setCame('failed');
    }, ASK_PATIENCE_MS);
    return () => clearInterval(late);
  }, [asking]);

  async function ask() {
    setAsking(true);
    const answer = (await apple?.ask().catch(() => null)) ?? 'failed';
    setAsking(false);
    setCame(answer);
    refresh();
  }

  const older = usePauseSettings((s) => goesOn(s.settings));
  return (
    <>
      {older ? <OlderNote moved={false} /> : null}
      <Card title="Your iPhone asks for your OK first">
        <Text>Apple asks if we may use Screen Time. We need it to show you how long you use your iPhone, to ask you before an app opens, and to close it when your time is over.</Text>
        <Text>Tap “Continue” there, then use Face ID or your passcode.</Text>
        <Text color="inkMuted">{`Apple’s question says we may see your activity. For ${APP_NAME} that isn’t so: Apple shows it to you here, and doesn’t tell us how long you use an app, or which ones you choose.`}</Text>
        <Button block variant="primary" size="lg" loading={asking} onPress={() => void ask()}>
          Go on
        </Button>
      </Card>
      {came !== 'yes' ? (
        <Notice icon="lock" title={REFUSED[came].title}>
          {REFUSED[came].words}
        </Notice>
      ) : null}
    </>
  );
}

interface Said {
  title: string;
  words?: string;
  tone?: 'success' | 'neutral';
}

const NOUN = { app: 'app', group: 'group of apps', site: 'website' } as const;
const things = (n: number) => (n === 1 ? 'It now asks' : `These ${n} now ask`);

function Ready({ status, refresh }: { status: AppleStatus; refresh: () => void }) {
  const styles = useStyles();
  const { settings, change } = usePauseSettings();
  const [opened, setOpened] = useState<Chosen | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const { chosen } = status;

  // "Change or turn off this limit", on the page that closed the app
  useEffect(() => {
    void apple?.wanted().then(
      (id) => {
        const one = id ? chosen.find((c) => c.id === id) : undefined;
        if (one) setOpened(one);
      },
      () => undefined
    );
  }, [chosen]);

  async function choose() {
    const picked = await apple?.choose('Choose apps').catch(() => null);
    if (!picked) return;
    if (picked.tooMany) return setSaid({ title: `That’s more than ${MOST}`, words: `Apple takes up to ${MOST} apps, groups and websites. Your choice from before stays. For many apps at once, choose a whole group, like Social.` });
    const next = withChosen(settings, chosen, picked.chosen);
    refresh();
    if (!next) return;
    change(next);
    const added = picked.chosen.filter((c) => !chosen.some((had) => had.id === c.id)).length;
    setSaid(added ? { tone: 'success', title: `${things(added)} you first`, words: 'Try it: go to your home screen and open one. To set a time limit instead, tap it below.' } : null);
  }

  function save(one: Chosen, rule: Rule | null) {
    change(withRule(settings, one.id, '', rule));
    setOpened(null);
    setSaid({ tone: 'success', title: rule === null ? `That ${NOUN[one.kind]} opens as usual` : rule === 'ask' ? `That ${NOUN[one.kind]} now asks you first` : `That ${NOUN[one.kind]} now closes after ${longTime(rule)} a day` });
  }

  const chosenBefore = Object.keys(settings.apps).length > 0;
  return (
    <>
      <OlderNote moved={!goesOn(settings)} />
      {said ? (
        <Notice tone={said.tone ?? 'neutral'} title={said.title}>
          {said.words}
        </Notice>
      ) : null}
      {chosenBefore && !settings.on ? (
        <Notice tone="success" title="All off" actionLabel="Turn on again" onAction={() => change({ on: true })}>
          Every app opens as usual. We remember what you chose.
        </Notice>
      ) : null}

      {/* The first time, what there is to do comes first */}
      {chosen.length ? <PhoneUse /> : null}

      <View style={styles.section}>
        <View>
          <SectionTitle>Your apps</SectionTitle>
          <Text variant="caption" color="inkMuted" style={styles.words}>
            {chosen.length ? 'Tap one to choose what happens when you open it.' : 'Choose the apps that take too much of your time. Then they ask you first, or close after a time you set.'}
          </Text>
        </View>
        {chosen.length ? (
          <ListGroup footer="Apple keeps this list and shows it only to you.">
            {[...chosen.map((one) => <ChosenRow key={one.id} chosen={one} rule={ruleOf(settings, one.id)} onPress={() => setOpened(one)} />), <ListRow key="choose" icon="plus" title="Add or remove apps" chevron onPress={() => void choose()} />]}
          </ListGroup>
        ) : (
          <Button block variant="primary" size="lg" onPress={() => void choose()}>
            Choose apps
          </Button>
        )}
      </View>
      {chosen.length ? null : <PhoneUse />}

      <ListGroup>
        <ListRow title="The question page" subtitle="What you see when an app asks you first" chevron onPress={() => router.push(PAUSE_QUESTION_HREF)} />
        <SwitchRow label="Show it on Today" checked={settings.line} onChange={(line) => change({ line })} />
      </ListGroup>

      {settings.on && chosenBefore ? (
        <Button
          block
          onPress={() => {
            setSaid(null);
            change({ on: false });
          }}
        >
          Turn all off
        </Button>
      ) : null}

      {opened ? (
        <RuleSheet
          key={opened.id}
          title={`When I open this ${NOUN[opened.kind]}`}
          rule={ruleOf(settings, opened.id)}
          onSave={(rule) => save(opened, rule)}
          onClose={() => setOpened(null)}
          top={ChosenLabel ? <ChosenLabel chosen={opened} style={styles.label} /> : null}
          asking={<Text color="inkMuted">{hasMenu ? 'When you say yes, you choose for how many minutes it opens. After that it asks again.' : `When you say yes, it opens for ${OPEN_MINUTES} minutes. After that it asks again.`}</Text>}
          limited={(minutes) => `After ${longTime(minutes)}, it closes until tomorrow. If notifications are on for ${APP_NAME}, we tell you 5 minutes before.`}
        />
      ) : null}
    </>
  );
}

/** "26.4" and later: Apple's page can offer a choice under its second button (PausePageCan in PauseRules.swift). */
const [major = 0, minor = 0] = String(Platform.Version).split('.').map(Number);
const hasMenu = major > 26 || (major === 26 && minor >= 4);

const DAYS = [0, 1, -1] as const;
const DAY_NAME = { 0: 'Today', 1: 'Yesterday', [-1]: 'Usual day' } as const;

/** How long the iPhone was used. Apple draws it; we only say for which day. */
function PhoneUse() {
  const styles = useStyles();
  const [day, setDay] = useState<(typeof DAYS)[number]>(0);
  if (!PhoneUseReport) return null;
  return (
    <Card>
      <View style={styles.days}>
        {DAYS.map((d) => (
          <Chip key={d} selected={d === day} onChange={() => setDay(d)}>
            {DAY_NAME[d]}
          </Chip>
        ))}
      </View>
      <PhoneUseReport day={day} style={styles.report} />
      <Text variant="caption" color="inkMuted">
        {`Apple draws this from your iPhone’s own record. ${APP_NAME} can’t read it.`}
      </Text>
    </Card>
  );
}

/** Apple draws the name, so a screen reader reads it from there; the button beside it says what happens. */
function ChosenRow({ chosen, rule, onPress, divider }: { chosen: Chosen; rule: Rule | null; onPress: () => void; divider?: boolean }) {
  const styles = useStyles();
  const fade = usePressFade();
  const words = rule === null ? 'Opens as usual' : ruleWords(rule);
  return (
    <Pressable accessible={false} onPress={onPress} style={(state) => [styles.row, fade, divider && styles.divider, (state.pressed || isHovered(state)) && styles.pressed]}>
      <View style={styles.middle}>
        {ChosenLabel ? <ChosenLabel chosen={chosen} style={styles.label} pointerEvents="none" /> : null}
        <View accessible accessibilityRole="button" accessibilityLabel={words} accessibilityHint={`Choose what happens when you open this ${NOUN[chosen.kind]}`} onAccessibilityTap={onPress} style={styles.rule}>
          {rule === null ? null : <Icon name={rule === 'ask' ? 'check' : 'clock'} size={RULE_ICON} color="accentInk" />}
          <Text variant="caption" color={rule === null ? 'inkMuted' : 'accentInk'}>
            {words}
          </Text>
        </View>
      </View>
      <Icon name="chevron-right" size={sizes.iconSm} color="inkMuted" />
    </Pressable>
  );
}
const RULE_ICON = 16;

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  words: { paddingHorizontal: t.space[1] },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  report: { height: REPORT_HEIGHT },
  label: { height: LABEL_HEIGHT },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: 64, paddingVertical: t.space[3], paddingHorizontal: t.space[4] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  middle: { flex: 1, minWidth: 0, gap: t.space[1] },
  rule: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
}));
