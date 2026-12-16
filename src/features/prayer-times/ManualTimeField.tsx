import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform } from 'react-native';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { hhmmToDate, toHHMM } from '@/features/onboarding/prayer-methods';

interface ManualTimeFieldProps {
  /** "Isha" */
  label: string;
  /** "HH:MM", or null while it's still missing. */
  value: string | null;
  onChange: (hhmm: string) => void;
  error?: string;
}

const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** "7:5" or "07:05" typed on the web → "07:05"; null when it isn't a time. */
export function parseTyped(text: string): string | null {
  const m = HHMM.exec(text.trim());
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null;
}

/**
 * PT-Manual and PT-Manual-time: a SelectField with a clock that opens a time
 * picker in a sheet ("Isha time", 24-hour, "Save Isha time" / "Cancel").
 * Android opens its own 24-hour dialog instead, as onboarding's TimeField
 * does; the web preview types HH:MM. An empty field reads "Add a time".
 */
export function ManualTimeField({ label, value, onChange, error }: ManualTimeFieldProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  const fallback = value ?? '12:00';

  const openPicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: hhmmToDate(fallback),
        mode: 'time',
        is24Hour: true,
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(toHHMM(date));
        },
      });
      return;
    }
    setDraft(fallback);
    setOpen(true);
  };

  const typed = parseTyped(draft);
  const save = () => {
    if (!typed) return;
    onChange(typed);
    setOpen(false);
  };

  return (
    <>
      <SelectField label={label} icon="clock" value={value ?? undefined} placeholder="Add a time" error={error} onPress={openPicker} />
      {Platform.OS === 'android' ? null : (
        <Sheet
          visible={open}
          title={`${label} time`}
          onClose={() => setOpen(false)}
          actions={
            <>
              <Button variant="primary" size="lg" block onPress={save} disabled={!typed}>
                {`Save ${label} time`}
              </Button>
              <Button variant="quiet" size="lg" block onPress={() => setOpen(false)}>
                Cancel
              </Button>
            </>
          }
        >
          {Platform.OS === 'ios' ? (
            <DateTimePicker
              value={hhmmToDate(typed ?? fallback)}
              mode="time"
              display="spinner"
              is24Hour
              locale="en_GB"
              accessibilityLabel={`${label} time`}
              onChange={(_e, date) => date && setDraft(toHHMM(date))}
            />
          ) : (
            <TextField label={`${label} time`} value={draft} onChangeText={setDraft} placeholder="HH:MM" inputMode="numeric" maxLength={5} />
          )}
          <Text variant="caption" color="inkMuted" align="center">
            24-hour time, as your masjid lists it
          </Text>
        </Sheet>
      )}
    </>
  );
}
