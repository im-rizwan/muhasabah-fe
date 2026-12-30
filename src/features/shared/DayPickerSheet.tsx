import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { addDays, endOfMonth, format, getISODay, parseISO } from 'date-fns';
import { Button } from '@/components/ui/Button';
import { GlideRow } from '@/components/glide/GlideRow';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { longDay, monthOf, newestLogDay, oldestLogDay, shiftDay, shiftMonth, today, toDay, type Day, type Month } from './dates';
import { hijriSpan } from './dates';
import { firstLogDay } from './dayOne';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export interface DayPickerSheetProps {
  visible: boolean;
  /** The day the form has now. */
  value: Day;
  onChoose: (day: Day) => void;
  onClose: () => void;
  onClosed?: () => void;
  /** The sheet's title. Default "Which day". */
  title?: string;
  /** The first and last day that can be chosen. Default: day one to today, a year back at most (a log's days). */
  min?: Day;
  max?: Day;
  /** The chips above the grid. Default Today and Yesterday. */
  shortcuts?: { label: string; day: Day }[];
  /** The line under the grid. Default: a log's rule. */
  note?: string;
}

/**
 * XX-Day-picker: which day a log is for. Today and Yesterday as chips, then a
 * month grid. Any day since day one can be chosen (a year back at most: the
 * API refuses older ones); days ahead stay shut until they come. A task's picker (page 11)
 * passes its own range, chips and note.
 */
export function DayPickerSheet({ visible, value, onChoose, onClose, onClosed, title = 'Which day', min, max, shortcuts, note }: DayPickerSheetProps) {
  const styles = useStyles();
  const now = today();
  const yesterday = shiftDay(now, -1);
  const first_ = min ?? firstLogDay();
  const last_ = max ?? newestLogDay();
  const chips = (
    shortcuts ?? [
      { label: 'Today', day: now },
      { label: 'Yesterday', day: yesterday },
    ]
  ).filter((c) => c.day >= first_ && c.day <= last_);
  const [day, setDay] = useState<Day>(value);
  const [month, setMonth] = useState<Month>(monthOf(value));

  // Start from the form's day each time the sheet opens
  useEffect(() => {
    if (visible) {
      setDay(value);
      setMonth(monthOf(value));
    }
  }, [visible, value]);

  const first = parseISO(`${month}-01`);
  const last = endOfMonth(first);
  const cells = useMemo(() => {
    const out: Day[] = [];
    for (let d = first; d <= last; d = addDays(d, 1)) out.push(toDay(d));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const canPrev = prev >= monthOf(first_);
  const canNext = next <= monthOf(last_);
  const monthLabel = format(first, 'MMMM yyyy');

  function pick(d: Day) {
    setDay(d);
    setMonth(monthOf(d));
  }

  return (
    <Sheet
      visible={visible}
      title={title}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Button variant="primary" size="lg" block onPress={() => onChoose(day)}>
          {`Choose ${longDay(day)}`}
        </Button>
      }
    >
      {chips.length ? (
        <GlideRow style={styles.chips}>
          {chips.map((c) => (
            <Chip key={c.label} selected={day === c.day} onChange={() => pick(c.day)}>
              {c.label}
            </Chip>
          ))}
        </GlideRow>
      ) : null}
      <View style={styles.calendar}>
        <View style={styles.monthRow}>
          <IconButton
            icon="chevron-left"
            label={canPrev ? format(parseISO(`${prev}-01`), 'MMMM') : `${format(parseISO(`${prev}-01`), 'MMMM')}, not available`}
            disabled={!canPrev}
            onPress={() => setMonth(prev)}
          />
          <View style={styles.monthTitle}>
            <Text variant="headline" accessibilityRole="header">
              {monthLabel}
            </Text>
            <Text variant="caption" color="inkMuted">
              {hijriSpan(first, last)}
            </Text>
          </View>
          <IconButton
            icon="chevron-right"
            label={canNext ? format(parseISO(`${next}-01`), 'MMMM') : `${format(parseISO(`${next}-01`), 'MMMM')}, not available yet`}
            disabled={!canNext}
            onPress={() => setMonth(next)}
          />
        </View>
        <View style={styles.grid} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden>
          {WEEKDAYS.map((w, i) => (
            <View key={i} style={styles.cell}>
              <Text variant="caption" color="inkMuted" align="center">
                {w}
              </Text>
            </View>
          ))}
        </View>
        <View style={styles.grid} role="group" aria-label={monthLabel}>
          {Array.from({ length: getISODay(first) - 1 }, (_, i) => (
            <View key={`pad${i}`} style={styles.cell} />
          ))}
          {cells.map((d) => (
            <DayCell key={d} day={d} selected={d === day} isToday={d === now} enabled={d >= first_ && d <= last_} onPress={() => pick(d)} />
          ))}
        </View>
      </View>
      <Text variant="caption" color="inkMuted">
        {note ?? `Any day ${first_ > oldestLogDay() ? 'since you began' : 'in the past year'} can be logged. Days ahead open when they come.`}
      </Text>
    </Sheet>
  );
}

function DayCell({ day, selected, isToday, enabled, onPress }: { day: Day; selected: boolean; isToday: boolean; enabled: boolean; onPress: () => void }) {
  const styles = useStyles();
  const date = parseISO(day);
  return (
    <View style={styles.cell}>
      <Pressable
        onPress={onPress}
        disabled={!enabled}
        accessibilityRole="button"
        accessibilityLabel={`${format(date, 'd MMMM')}${isToday ? ', today' : ''}`}
        accessibilityState={{ selected, disabled: !enabled }}
        style={[styles.day, selected && styles.daySelected, !enabled && styles.dayDisabled]}
      >
        <Text variant="label" color={selected ? 'onAccent' : enabled ? 'ink' : 'inkMuted'} tabular>
          {format(date, 'd')}
        </Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  calendar: { gap: t.space[3] },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { alignItems: 'center', flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[1] },
  cell: { width: `${100 / 7}%`, alignItems: 'center' },
  day: {
    minHeight: t.size.controlMd,
    minWidth: t.size.controlMd,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySelected: { backgroundColor: t.colors.accent },
  dayDisabled: { opacity: 0.4 },
}));
