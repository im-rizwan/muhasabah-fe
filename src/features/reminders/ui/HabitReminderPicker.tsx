import { useState } from 'react';
import { View } from 'react-native';
import { GlideRow } from '@/components/glide/GlideRow';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import { TimeRow } from '@/features/own/ui/TimeRow';
import { displayTime, fromMinutes } from '@/features/prayer-times/time';
import { amountWords } from '@/features/routine/logic';
import { CountRow } from '@/features/shared/FormParts';
import { PRAYER_LABEL, SLOTS } from '@/features/today/prayers';
import { makeStyles } from '@/theme';
import { firstTimes, isToAvoid, MOST_SPREAD, MOST_TIMES, startOf, timesADay, usualSpread, waysFor, windowOf, type Habit, type HabitReminder, type Way } from '../fit';
import { canRemind } from '../phone';
import { useReminderSettings, type ReminderSettings } from '../settings';
import { listed } from '../words';
import { useTurnOn } from './useTurnOn';

const LABEL: Record<Exclude<Way, null>, string> = { SPREAD: 'Through the day', TIMES: 'At set times', PRAYER: 'After a prayer', EVE: 'The evening before', OFF: 'No reminder' };
/** Without a way of its own it is asked about with the others: in the evening, unless they want the routine asked about by day. */
const together = (habit: Habit, settings: ReminderSettings) => settings.inDay === 'off' || isToAvoid(habit) || habit.kind === 'FASTING' || habit.kind === 'SLEEP' ? 'In the evening' : 'With the others';

/** "Through the day, 4 times", "8:00 AM and 8:00 PM", "After Fajr": a habit's line in Settings. */
export function reminderWords(reminder: HabitReminder | null, habit: Habit, settings: ReminderSettings): string {
  if (!reminder) return together(habit, settings);
  switch (reminder.way) {
    case 'SPREAD':
      return `Through the day, ${times(timesADay(reminder, habit.target, settings))}`;
    case 'TIMES':
      return listed([...reminder.at].sort().map((at) => displayTime(at)));
    case 'PRAYER':
      return `After ${listed(reminder.after.map((slot) => PRAYER_LABEL[slot]))}`;
    default:
      return LABEL[reminder.way];
  }
}
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

export interface HabitReminderPickerProps {
  habit: Habit;
  value: HabitReminder | null;
  onChange: (next: HabitReminder | null) => void;
}

/** How one habit is reminded of: the way that suits it is chosen already, and the others are a press away. */
export function HabitReminderPicker({ habit, value, onChange }: HabitReminderPickerProps) {
  const styles = useStyles();
  const settings = useReminderSettings((s) => s.settings);
  const { turnOn, asking } = useTurnOn();
  const { quiet } = settings;
  const way = value?.way ?? null;
  const each = habit.target > 1 && habit.unit !== 'STEPS' ? `Each one is for its share of the ${amountWords(habit, habit.target)}.` : null;

  return (
    <View style={styles.group}>
      <SectionTitle>Reminder</SectionTitle>
      <GlideRow label="Reminder" style={styles.chips}>
        {waysFor(habit, quiet).map((w) => (
          <Chip key={w ?? 'together'} selected={way === w} onChange={() => w !== way && onChange(startOf(w, habit, quiet))}>
            {w ? LABEL[w] : together(habit, settings)}
          </Chip>
        ))}
      </GlideRow>

      {value?.way === 'SPREAD' ? <Spread habit={habit} value={value} onChange={onChange} settings={settings} /> : null}

      {value?.way === 'TIMES' ? (
        <>
          {habit.kind === 'SLEEP' ? null : (
            <CountRow label="Times a day">
              <Stepper label="Times a day" value={value.at.length} min={1} max={MOST_TIMES} unit="time" onChange={(n) => onChange({ way: 'TIMES', at: n < value.at.length ? value.at.slice(0, n) : value.at.length === 1 && n > 1 ? firstTimes(n) : [...value.at, ...firstTimes(n).slice(value.at.length)] })} />
            </CountRow>
          )}
          {value.at.map((at, i) => (
            <TimeRow key={i} label={value.at.length > 1 ? `Time ${i + 1}` : 'At'} value={at} onChange={(next) => next && onChange({ way: 'TIMES', at: value.at.map((t, x) => (x === i ? next : t)) })} />
          ))}
          <Note>{[value.at.length > 1 ? each : null, 'A time you choose comes even in quiet hours.'].filter(Boolean).join(' ')}</Note>
        </>
      ) : null}

      {value?.way === 'PRAYER' ? (
        <>
          <View style={styles.chips} accessibilityRole="none" accessibilityLabel="After which prayers">
            {SLOTS.map(({ slot }) => {
              const on = value.after.includes(slot);
              return (
                <Chip
                  key={slot}
                  selected={on}
                  // One stays: none at all is "No reminder"
                  onChange={() => (on && value.after.length === 1 ? undefined : onChange({ way: 'PRAYER', after: SLOTS.map((s) => s.slot).filter((s) => (s === slot ? !on : value.after.includes(s))) }))}
                >
                  {PRAYER_LABEL[slot]}
                </Chip>
              );
            })}
          </View>
          <Note>{[value.after.length > 1 ? each : null, 'A little after the prayer’s own question, and never in quiet hours.'].filter(Boolean).join(' ')}</Note>
        </>
      ) : null}

      {value?.way === 'EVE' ? <Note>The evening before, so there’s time to plan suhoor.</Note> : null}
      {value === null ? <Note>{isToAvoid(habit) ? 'Asked once, when the day is nearly over: did you keep to it?' : 'Asked together with the rest of your routine, if it’s still open.'}</Note> : null}

      {!canRemind ? (
        <PhoneOnly>Reminders come from the phone app, and not from this website. What you choose here is on your phone too.</PhoneOnly>
      ) : settings.on || way === 'OFF' ? null : (
        <View style={styles.off}>
          <Note>Reminders are off on this phone.</Note>
          <Button size="sm" loading={asking} onPress={() => void turnOn()}>
            Turn them on
          </Button>
        </View>
      )}
    </View>
  );
}

function Spread({ habit, value, onChange, settings }: { habit: Habit; value: Extract<HabitReminder, { way: 'SPREAD' }>; onChange: (next: HabitReminder) => void; settings: ReminderSettings }) {
  const usual = Math.min(habit.target, usualSpread(settings));
  const n = timesADay(value, habit.target, settings);
  const window = windowOf(value, settings.quiet);
  const set = (next: Partial<typeof value>) => onChange({ ...value, ...next });
  return (
    <>
      <CountRow label="Times a day" caption={n === usual ? 'What suits how many reminders you chose' : undefined}>
        <Stepper
          label="Times a day"
          value={n}
          min={1}
          max={Math.min(MOST_SPREAD, habit.target)}
          unit="time"
          // Back at the usual number it follows the level again
          onChange={(next) => onChange(next === usual ? { way: 'SPREAD', ...(value.from ? { from: value.from } : null), ...(value.to ? { to: value.to } : null) } : { ...value, n: next })}
        />
      </CountRow>
      <TimeRow label="From" value={fromMinutes(window.from)} onChange={(from) => from && set({ from })} />
      <TimeRow label="Until" value={fromMinutes(window.to)} onChange={(to) => to && set({ to })} />
      <Note>{`You can add some of it from the reminder itself. None come while you’re ahead, or once you’ve reached ${amountWords(habit, habit.target)}.`}</Note>
    </>
  );
}

const Note = ({ children }: { children: string }) => (
  <Text variant="caption" color="inkMuted">
    {children}
  </Text>
);

/** The same for a habit that is in the routine already, from Settings. */
export function HabitReminderSheet({ habit, value, visible, onSave, onClose }: { habit: Habit | null; value: HabitReminder | null; visible: boolean; onSave: (next: HabitReminder | null) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<HabitReminder | null>(value);
  return (
    <Sheet
      visible={visible}
      size="large"
      title={habit?.name ?? ''}
      onClose={onClose}
      actions={
        <Button variant="primary" size="lg" block onPress={() => visible && onSave(draft)}>
          Save
        </Button>
      }
    >
      {habit ? <HabitReminderPicker habit={habit} value={draft} onChange={setDraft} /> : null}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[2], alignItems: 'stretch' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  off: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space[3] },
}));
