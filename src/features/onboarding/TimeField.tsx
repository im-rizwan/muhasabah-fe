import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform } from 'react-native';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { TimeInput } from '@/components/web/TimeInput';
import { displayTime } from '@/features/prayer-times/time';
import { useTheme } from '@/theme';
import { hhmmToDate, toHHMM } from './prayer-methods';

interface TimeFieldProps {
  label: string;
  /** "HH:MM" */
  value: string;
  onChange: (hhmm: string) => void;
}

const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/**
 * Screen 25's time fields: a SelectField with a clock that opens the
 * platform's own time picker. Android uses its dialog; iOS a wheel in a
 * sheet; the web preview a typed HH:MM.
 */
export function TimeField({ label, value, onChange }: TimeFieldProps) {
  const { isDark } = useTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  const openPicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: hhmmToDate(value),
        mode: 'time',
        is24Hour: false,
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(toHHMM(date));
        },
      });
      return;
    }
    setDraft(value);
    setOpen(true);
  };

  const done = () => {
    const m = HHMM.exec(draft.trim());
    if (m) onChange(`${m[1]!.padStart(2, '0')}:${m[2]}`);
    setOpen(false);
  };

  return (
    <>
      <SelectField label={label} icon="clock" value={displayTime(value)} onPress={openPicker} />
      {Platform.OS === 'android' ? null : (
        <Sheet
          visible={open}
          title={label}
          onClose={() => setOpen(false)}
          actions={
            <Button variant="primary" size="lg" block onPress={done}>
              Done
            </Button>
          }
        >
          {Platform.OS === 'ios' ? (
            <DateTimePicker
              value={hhmmToDate(draft)}
              mode="time"
              display="spinner"
              themeVariant={isDark ? 'dark' : 'light'}
              locale="en_US"
              onChange={(_e, date) => date && setDraft(toHHMM(date))}
            />
          ) : (
            <TimeInput label={label} value={draft} onChange={setDraft} autoFocus />
          )}
        </Sheet>
      )}
    </>
  );
}
