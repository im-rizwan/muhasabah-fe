import { View } from 'react-native';
import { ListGroup } from '@/components/ui/ListGroup';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { TimeField } from '@/features/onboarding/TimeField';
import { PRAYER_LABEL, SLOTS, type Slot } from '@/features/today/prayers';
import { makeStyles } from '@/theme';
import type { ReminderSettings } from '../settings';
import { AGAIN_OPTIONS, IN_DAY_OPTIONS } from './options';
import { SwitchRow } from './SwitchRow';

const NONE: Record<Slot, boolean> = { FAJR: false, ZUHR: false, ASR: false, MAGHRIB: false, ISHA: false };

/** Every kind of reminder by itself, for someone whose number isn't one of the five. */
export function KindSwitches({ settings, change }: { settings: ReminderSettings; change: (next: Partial<ReminderSettings>) => void }) {
  const styles = useStyles();
  const asked = Object.values(settings.prayers).some(Boolean);
  return (
    <>
      <ListGroup title="When a prayer begins" footer="Quiet hours hold back the others, and never Fajr’s.">
        {SLOTS.map(({ slot }) => (
          <SwitchRow
            key={slot}
            label={`${PRAYER_LABEL[slot]} begins`}
            description={slot === 'FAJR' ? 'Comes at the start of its time, even in quiet hours' : undefined}
            checked={settings.calls[slot]}
            onChange={(on) => change({ calls: { ...settings.calls, [slot]: on } })}
          />
        ))}
        <SwitchRow label="Ten minutes before" description="Time for wudu" checked={settings.before} onChange={(before) => change({ before })} />
      </ListGroup>

      <ListGroup title="After each prayer" footer="Asks whether you’ve prayed. Fajr is asked about after sunrise, so the question never wakes you.">
        {SLOTS.map(({ slot }) => (
          <SwitchRow key={slot} label={PRAYER_LABEL[slot]} checked={settings.prayers[slot]} onChange={(on) => change({ prayers: { ...settings.prayers, [slot]: on }, ...(on && { whole: false }) })} />
        ))}
        <SwitchRow
          label="One question for all five"
          description="In the evening, in place of one after each"
          checked={settings.whole}
          onChange={(whole) => change(whole ? { whole, prayers: NONE, evening: { ...settings.evening, on: true } } : { whole })}
        />
        <SwitchRow label="Before its time ends" description="If it isn’t logged and there’s still time to pray" checked={settings.ending} onChange={(ending) => change({ ending })} />
      </ListGroup>

      {asked ? (
        <View style={styles.section}>
          <SectionTitle>If you don’t answer</SectionTitle>
          <RadioGroup label="If you don’t answer" value={settings.again} onChange={(again) => change({ again })} options={AGAIN_OPTIONS} />
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionTitle>Your routine</SectionTitle>
        <RadioGroup label="Your routine" value={settings.inDay} onChange={(inDay) => change({ inDay })} options={IN_DAY_OPTIONS} />
      </View>

      <View style={styles.section}>
        <ListGroup title="Through the day">
          <SwitchRow label="Good morning" description="What the day has room for" checked={settings.greeting} onChange={(greeting) => change({ greeting })} />
          <SwitchRow label="Your evening" description="What’s left of your routine, or a kind word" checked={settings.evening.on} onChange={(on) => change({ evening: { ...settings.evening, on }, ...(!on && { whole: false }) })} />
          <SwitchRow label="Good night" description="With a button for fewer tomorrow" checked={settings.night} onChange={(night) => change({ night })} />
          <SwitchRow label="What’s next" description="After you answer, what could come next" checked={settings.talks} onChange={(talks) => change({ talks })} />
        </ListGroup>
        {settings.evening.on ? <TimeField label="Evening time" value={settings.evening.at} onChange={(at) => change({ evening: { on: true, at } })} /> : null}
      </View>
    </>
  );
}

const useStyles = makeStyles((t) => ({ section: { gap: t.space[3] } }));
