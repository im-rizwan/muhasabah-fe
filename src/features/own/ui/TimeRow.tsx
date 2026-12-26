import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform } from 'react-native';
import { SelectField } from '@/components/ui/SelectField';
import { TimeInput } from '@/components/web/TimeInput';
import { displayTime } from '@/features/prayer-times/time';
import { CountRow } from '@/features/shared/FormParts';
import { useTheme } from '@/theme';

const asDate = (time: string): Date => {
  const [h, m] = time.split(':').map(Number);
  const d = new Date();
  d.setHours(h ?? 0, m ?? 0, 0, 0);
  return d;
};
export const hhmm = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** A time inside a sheet, in the platform's own picker, with no sheet of its own (one can't open over another). */
export function TimeRow({ label, value, onChange, caption, error }: { label: string; value: string; onChange: (time: string) => void; caption?: string; error?: string }) {
  const { isDark } = useTheme();
  if (Platform.OS === 'ios') {
    return (
      <CountRow label={label} caption={error ?? caption} captionTone={error ? 'danger' : 'muted'}>
        <DateTimePicker value={asDate(value || '12:00')} mode="time" display="compact" locale="en_US" themeVariant={isDark ? 'dark' : 'light'} accessibilityLabel={label} onChange={(_e, date) => date && onChange(hhmm(date))} />
      </CountRow>
    );
  }
  if (Platform.OS === 'android') {
    return (
      <SelectField
        label={label}
        icon="clock"
        value={value ? displayTime(value) : 'Choose a time'}
        helper={error ?? caption}
        onPress={() => DateTimePickerAndroid.open({ value: asDate(value || '12:00'), mode: 'time', is24Hour: false, onChange: (event, date) => event.type === 'set' && date && onChange(hhmm(date)) })}
      />
    );
  }
  return <TimeInput label={label} value={value} onChange={onChange} helper={caption} error={error} />;
}
