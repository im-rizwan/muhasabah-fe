import { type ReactNode } from 'react';
import { View } from 'react-native';
import { ListGroup } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { shortDay } from '@/features/routine/words';
import type { Day } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { DHIKRS } from '../plan';
import { isOver, SEASON_NAME, seasonOf } from '../season';
import type { Offer, PauseSettings, Season } from '../settings';
import { APP_NAME } from '../words';

/** The parts of the pause's page that an Android phone and an iPhone share. */

const WORDS_MAX = 160;

export const OFFERS: { value: Offer; label: string; description: string; meta?: string }[] = [
  { value: 'breath', label: 'A breath and a question', description: '“Is this what you want right now?”', meta: 'Suggested' },
  { value: 'ask', label: 'What you’re opening it for', description: 'And a word after 5 or 15 minutes, if you like' },
  { value: 'words', label: 'Your own words', description: 'What you’d like to tell yourself then' },
  { value: 'dhikr', label: 'A dhikr', description: 'There to say if you’d like to' },
  { value: 'verse', label: 'A verse', description: 'One short verse to read, in English' },
];
const TIMES = [1, 3, 5, 10].map((n) => ({ value: String(n), label: n === 1 ? 'Once' : `${n} times` }));
const HOURS = [
  { value: 'day', label: 'All day' },
  { value: 'night', label: 'At night' },
];
const SEASONS = [
  { value: 'ALWAYS', label: 'All year' },
  { value: 'RAMADAN', label: 'Ramadan' },
  { value: 'LAST_TEN', label: 'Last ten nights' },
];
const sentence = (s: string) => s[0]!.toUpperCase() + s.slice(1);

interface Part {
  settings: PauseSettings;
  change: (next: Partial<PauseSettings>) => void;
}

export function SeasonOver({ settings, day, onKeep }: { settings: PauseSettings; day: Day; onKeep: () => void }) {
  const { season } = settings;
  if (!settings.on || !season || !isOver(settings, day)) return null;
  return (
    <Notice icon="moon" title={`${sentence(SEASON_NAME[season.kind])} ${season.kind === 'RAMADAN' ? 'is' : 'are'} over`} actionLabel="Go on all year" onAction={onKeep}>
      The pause has ended with {season.kind === 'RAMADAN' ? 'it' : 'them'}. You can keep it, or leave it as it is.
    </Notice>
  );
}

export function TurnedBack({ times }: { times: number }) {
  const styles = useStyles();
  if (!times) return null;
  return (
    <Text color="inkMuted" style={styles.words}>
      {times === 1 ? 'You turned back once in the last seven days.' : `You turned back ${times} times in the last seven days.`}
    </Text>
  );
}

export function Offers({ settings, change, options, children }: Part & { options: typeof OFFERS; children?: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <SectionTitle>What the pause offers</SectionTitle>
      <RadioGroup label="What the pause offers" value={settings.offer} onChange={(offer) => change({ offer })} options={options} />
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
      {children}
    </View>
  );
}

export function Prayers({ settings, change }: Part) {
  return (
    <ListGroup title="Prayer times" footer="“Pray first” becomes the large button, until you’ve logged it or say you’ve prayed. You can still open the app.">
      <SwitchRow label="Say when a prayer is in" checked={settings.prayers} onChange={(prayers) => change({ prayers })} />
    </ListGroup>
  );
}

/** All day or at night, all year or for a season. */
export function When({ settings, change, ask, day, limited }: Part & { ask: Part['change']; day: Day; limited: boolean }) {
  const styles = useStyles();
  const { season } = settings;
  const over = isOver(settings, day);
  return (
    <>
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
    </>
  );
}

export function Choice({ title, value, options, onChange }: { title: string; value: number; options: { value: string; label: string }[]; onChange: (value: number) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      <SegmentedControl block label={title} value={String(value)} onChange={(next) => onChange(Number(next))} options={options} />
    </View>
  );
}

export function SwitchRow({ divider: _divider, ...props }: { divider?: boolean; label: string; checked: boolean; onChange: (on: boolean) => void }): ReactNode {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Switch {...props} style={styles.switch} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  words: { paddingHorizontal: t.space[1] },
  row: { paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  switch: { maxWidth: '100%' },
}));
