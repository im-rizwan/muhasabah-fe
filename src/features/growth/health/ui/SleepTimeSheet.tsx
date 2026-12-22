import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { TimeInput } from '@/components/web/TimeInput';
import { Text } from '@/components/ui/Text';
import { longDay, type Day } from '@/features/shared/dates';
import { ChipGroup } from '@/features/shared/FormParts';
import { useTheme } from '@/theme';
import { clock, type LocalTime } from '../logic';

const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** "7:5" or "07:05" typed → "07:05"; null when it isn't a time. */
export function parseTime(text: string): string | null {
  const m = HHMM.exec(text.trim());
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null;
}

function asDate(time: string): Date {
  const [h, m] = time.split(':').map(Number);
  const d = new Date();
  d.setHours(h ?? 0, m ?? 0, 0, 0);
  return d;
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export interface SleepTimeSheetProps {
  visible: boolean;
  /** "Went to bed" or "Woke up". */
  title: string;
  value: LocalTime;
  /** The days it can be on, oldest first. */
  days: Day[];
  /** Woke up only: choose any other day in the past year. */
  onOtherDay?: () => void;
  onChoose: (value: LocalTime) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/**
 * What the Went to bed and Woke up fields open. PROPOSED: HL-Log-sleep draws
 * the fields only. The day as chips, then the time: 24 hour, in the platform's
 * own picker (Android's dialog, iOS's wheel, typed on the web), as the prayer
 * time fields do.
 */
export function SleepTimeSheet({ visible, title, value, days, onOtherDay, onChoose, onClose, onClosed }: SleepTimeSheetProps) {
  const { isDark } = useTheme();
  const [day, setDay] = useState(value.day);
  const [time, setTime] = useState(value.time);
  const [typed, setTyped] = useState(value.time);
  useEffect(() => {
    if (visible) {
      setDay(value.day);
      setTime(value.time);
      setTyped(value.time);
    }
  }, [visible, value]);

  const shownDays = days.includes(day) ? days : [...days, day].sort();
  const web = Platform.OS !== 'ios' && Platform.OS !== 'android';

  function choose() {
    const t = web ? parseTime(typed) : time;
    if (!t) return;
    onChoose({ day, time: t });
  }

  return (
    <Sheet
      visible={visible}
      title={title}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Button variant="primary" size="lg" block disabled={web && !parseTime(typed)} onPress={choose}>
          Choose
        </Button>
      }
    >
      <ChipGroup heading="Day">
        {shownDays.map((d) => (
          <Chip key={d} selected={d === day} onChange={() => setDay(d)}>
            {longDay(d)}
          </Chip>
        ))}
        {onOtherDay ? (
          <Chip icon="today" selected={false} onChange={onOtherDay}>
            Another day
          </Chip>
        ) : null}
      </ChipGroup>
      {Platform.OS === 'ios' ? (
        <DateTimePicker value={asDate(time)} mode="time" display="spinner" is24Hour locale="en_GB" onChange={(_e, d) => d && setTime(hhmm(d))} />
      ) : Platform.OS === 'android' ? (
        <SelectField
          label="Time"
          icon="clock"
          value={clock(time)}
          onPress={() =>
            DateTimePickerAndroid.open({
              value: asDate(time),
              mode: 'time',
              is24Hour: true,
              onChange: (event, d) => {
                if (event.type === 'set' && d) setTime(hhmm(d));
              },
            })
          }
        />
      ) : (
        <TimeInput label="Time" value={typed} onChange={setTyped} />
      )}
      <Text variant="caption" color="inkMuted">
        24-hour time
      </Text>
    </Sheet>
  );
}
