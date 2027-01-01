import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { ListGroup } from '@/components/ui/ListGroup';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TextField } from '@/components/ui/TextField';
import { LinkButton } from '@/components/ui/TextLink';
import { goBackOr, PAUSE_HREF } from '@/features/navigation';
import { makeStyles } from '@/theme';
import { native } from '../../../../modules/pause';
import { apple, shortcut } from '../../../../modules/pause/iphone';
import { useCanPause } from '../phone';
import { DHIKRS } from '../plan';
import { usePauseSettings, type Offer } from '../settings';
import { FEATURE } from '../words';
import { ApplePage } from './ApplePage';
import { NotHere, SwitchRow } from './parts';

const WORDS_MAX = 160;
const TIMES = [1, 3, 5, 10].map((n) => ({ value: String(n), label: n === 1 ? 'Once' : `${n} times` }));
const OFFERS: { value: Offer; label: string; description: string }[] = [
  { value: 'breath', label: 'Take a breath', description: 'A circle to breathe with for a moment' },
  { value: 'dhikr', label: 'A dhikr', description: 'A short one to say, if you like' },
  { value: 'verse', label: 'A verse', description: 'One short verse from the Quran, in English' },
  { value: 'words', label: 'Your own words', description: 'A reminder to yourself' },
];

/** Apple's page can't move, so there it is only the question. */
const APPLE_OFFERS = OFFERS.map((o) => (o.value === 'breath' ? { ...o, label: 'Only the question', description: 'Nothing else on the page' } : o));

/** Shows the page as it will look, before an app they chose or, where Shortcuts asks, before Instagram. */
export function preview(app: string | undefined, atPrayer = false): void {
  void (native ? native.preview(app ?? '', atPrayer) : shortcut?.preview('instagram', atPrayer));
}

/** Screen time › The question page: what stands on it. Kept as soon as it's pressed. */
export function QuestionScreen() {
  const styles = useStyles();
  const { settings, change } = usePauseSettings();
  const canPause = useCanPause();
  const example = (atPrayer: boolean) => preview(Object.keys(settings.apps)[0], atPrayer);
  return (
    <SettingsScreen
      backLabel={FEATURE}
      onBack={() => goBackOr(PAUSE_HREF)}
      title="The question page"
      body={canPause ? 'This page comes first when you open an app that asks you. Choose what’s on it. Your choice is kept as soon as you tap it.' : undefined}
    >
      {!canPause ? (
        <NotHere />
      ) : (
        <>
          <View style={styles.section}>
            <RadioGroup label="What you see" value={settings.offer} onChange={(offer) => change({ offer })} options={apple ? APPLE_OFFERS : OFFERS} />
            {settings.offer === 'words' ? (
              <TextField
                label="Your own words"
                value={settings.words}
                onChangeText={(words) => change({ words })}
                maxLength={WORDS_MAX}
                multiline
                placeholder="I wanted to call my mother this evening"
                helper={settings.words.trim() ? undefined : apple ? 'As long as this is empty, you see only the question.' : 'As long as this is empty, you see the breathing circle.'}
              />
            ) : settings.offer === 'dhikr' ? (
              <>
                <SectionTitle>Which dhikr</SectionTitle>
                <RadioGroup label="Which dhikr" value={settings.dhikr.name} onChange={(name) => change({ dhikr: { ...settings.dhikr, name } })} options={DHIKRS.map((d) => ({ value: d.name, label: d.name }))} />
                <SectionTitle>How many times</SectionTitle>
                <SegmentedControl block label="How many times" value={String(settings.dhikr.times)} onChange={(n) => change({ dhikr: { ...settings.dhikr, times: Number(n) } })} options={TIMES} />
              </>
            ) : null}
            {apple ? (
              <ApplePage settings={settings} />
            ) : (
              <Button block onPress={() => example(false)}>
                See an example
              </Button>
            )}
          </View>
          <View>
            <ListGroup title="Prayer times">
              <SwitchRow label="Tell me when it’s time to pray" description="If you haven’t logged that prayer yet, the question page says so." checked={settings.prayers} onChange={(prayers) => change({ prayers })} />
            </ListGroup>
            {settings.prayers && !apple ? (
              <View style={styles.link}>
                <LinkButton onPress={() => example(true)}>See the page at prayer time</LinkButton>
              </View>
            ) : null}
          </View>
        </>
      )}
    </SettingsScreen>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  link: { paddingHorizontal: t.space[1] },
}));
