import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { makeStyles } from '@/theme';
import { dateOf, minDay, monthName, yearOf, type Day } from '../dates';
import { customRangeError, earliestPickable, presetOptions, presetRange, type CustomRange, type Preset } from '../ranges';

/** "1 September 2026", as RH-Custom's fields show a day. */
export function fieldDay(day: Day): string {
  return `${dateOf(day)} ${monthName(day)} ${yearOf(day)}`;
}

export interface CustomRangeSheetProps {
  visible: boolean;
  /** What the sheet opens on: the range on screen, or the last 3 months. */
  initial: CustomRange;
  today: Day;
  /** The first day there is to look back on. */
  firstDay?: Day | null;
  onApply: (range: CustomRange) => void;
  onClose: () => void;
}

type Step = 'range' | 'from' | 'to';

/**
 * RH-Custom: presets, or From and To, from the first day there is to today, a
 * year at a time (the API reads 366 days). An end before the start, or too
 * long a range, says so under To.
 */
export function CustomRangeSheet({ visible, initial, today, firstDay, onApply, onClose }: CustomRangeSheetProps) {
  const styles = useStyles();
  const flow = useSheetFlow<Step>();
  const [draft, setDraft] = useState<CustomRange>(initial);
  // Which field the day picker is for; kept while it slides away
  const [picker, setPicker] = useState<'from' | 'to'>('from');

  useEffect(() => {
    if (visible) {
      setDraft(initial);
      flow.show('range');
    } else flow.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opens on each show, from what is on screen then
  }, [visible]);

  const error = customRangeError(draft.start, draft.end);

  function choosePreset(preset: Preset) {
    setDraft(preset === 'pick' ? { ...draft, preset } : presetRange(preset, today, firstDay));
  }

  function pick(which: 'from' | 'to') {
    setPicker(which);
    flow.swap(which);
  }

  function apply() {
    if (error) {
      AccessibilityInfo.announceForAccessibility(error);
      return;
    }
    flow.close();
    onApply(draft);
  }

  function cancel() {
    flow.close();
    onClose();
  }

  const min = firstDay ? minDay(firstDay, today) : earliestPickable(today);
  return (
    <>
      <Sheet
        visible={flow.is('range')}
        title="Choose the dates"
        onClose={cancel}
        onClosed={flow.onClosed}
        actions={
          <Button variant="primary" size="lg" block onPress={apply}>
            Show these dates
          </Button>
        }
      >
        <RadioGroup label="Show" options={presetOptions(today, firstDay)} value={draft.preset} onChange={choosePreset} />
        <View style={styles.fields}>
          <SelectField label="From" icon="today" value={fieldDay(draft.start)} onPress={() => pick('from')} />
          <SelectField label="To" icon="today" value={fieldDay(draft.end)} error={error ?? undefined} onPress={() => pick('to')} />
        </View>
        <Text variant="caption" color="inkMuted">
          {firstDay && firstDay > earliestPickable(today) ? 'Any dates since you began.' : 'Any dates up to today, a year or less at a time.'}
        </Text>
      </Sheet>
      <DayPickerSheet
        visible={flow.is('from') || flow.is('to')}
        title={picker === 'to' ? 'To' : 'From'}
        value={picker === 'to' ? draft.end : draft.start}
        min={min}
        max={today}
        shortcuts={[]}
        note="Days ahead of today can’t be chosen."
        onChoose={(day) => {
          setDraft((d) => (picker === 'to' ? { ...d, preset: 'pick', end: day } : { ...d, preset: 'pick', start: day }));
          flow.swap('range');
        }}
        onClose={() => flow.swap('range')}
        onClosed={flow.onClosed}
      />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  fields: { gap: t.space[3] },
}));
