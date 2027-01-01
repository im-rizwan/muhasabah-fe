import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Sheet } from '@/components/ui/Sheet';
import { SelectField } from '@/components/ui/SelectField';
import { differenceInCalendarDays } from 'date-fns';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { ChipGroup, SheetCaption } from '@/features/shared/FormParts';
import { dayWithToday, fromDay, shiftDay, today as todayOf, type Day } from '@/features/shared/dates';
import type { RoutineSwitch, VersionKind } from '@/api/routine';
import { ramadan } from '../versions';

/** Its days, first and last; no last one: until it's turned off. */
export interface Dates {
  startDate: Day;
  endDate: Day | null;
}

const LENGTHS = [
  { days: 7, label: 'A week' },
  { days: 14, label: '2 weeks' },
  { days: 30, label: '30 days' },
  { days: 40, label: '40 days' },
];
const LONGEST = 366;
const daysBetween = (a: Day, b: Day) => differenceInCalendarDays(fromDay(b), fromDay(a));

/** What one starts with when it's turned on: Ramadan's own days, else from today and until it's turned off. */
export function firstDates(kind: VersionKind, today: Day): Dates {
  if (kind !== 'RAMADAN') return { startDate: today, endDate: null };
  const month = ramadan(today);
  return { startDate: month.startDate > today ? month.startDate : today, endDate: month.endDate };
}

export type DateSheet = 'dates' | 'first' | 'last';

export interface SwitchSheetsProps {
  /** The sheets it is part of (useSheetFlow). */
  flow: { is: (sheet: DateSheet) => boolean; swap: (sheet: DateSheet) => void; close: () => void; onClosed: () => void; swapping: boolean };
  name: string;
  kind: VersionKind;
  /** The days it has already; null: it's being turned on. */
  row: RoutineSwitch | null;
  onSave: (dates: Dates) => void;
}

/** From when to when a routine is on beside the main one. */
export function SwitchSheets({ flow, name, kind, row, onSave }: SwitchSheetsProps) {
  const today = todayOf();
  const had = (): Dates => (row ? { startDate: row.startDate, endDate: row.endDate } : firstDates(kind, today));
  const [dates, setDates] = useState<Dates>(had);
  // Afresh each time it's opened, not on the way back from choosing a day
  const using = flow.is('dates') || flow.is('first') || flow.is('last') || flow.swapping;
  useEffect(() => {
    if (using) setDates(had());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [using]);

  const month = kind === 'RAMADAN' ? ramadan(today) : null;
  const begun = !!row && row.startDate <= today;
  const length = dates.endDate === null ? null : daysBetween(dates.startDate, dates.endDate) + 1;
  const start = (startDate: Day) => {
    const inMonth = month && startDate >= month.startDate && startDate <= month.endDate;
    setDates({ startDate, endDate: length === null ? null : inMonth ? month.endDate : shiftDay(startDate, length - 1) });
  };
  const byRamadan = !!month && dates.endDate !== null && dates.startDate <= month.endDate && dates.endDate >= month.startDate;
  const soonest = dates.startDate > today ? dates.startDate : today;
  // One with no end may have been on for more than a year: its last day is always ahead
  const latest = shiftDay(soonest, LONGEST - 1);

  return (
    <>
      <Sheet
        visible={flow.is('dates')}
        title={`When ${name} is on`}
        size="large"
        onClose={flow.close}
        onClosed={flow.onClosed}
        actions={
          <Button
            variant="primary"
            size="lg"
            block
            onPress={() => {
              if (!flow.is('dates')) return;
              flow.close();
              onSave(dates);
            }}
          >
            {row || dates.startDate !== today ? 'Save its days' : 'Start it today'}
          </Button>
        }
      >
        <SelectField label="First day" icon="clock" value={dayWithToday(dates.startDate)} disabled={begun} helper={begun ? 'It has begun, so its first day stays.' : undefined} onPress={() => flow.swap('first')} />
        <SelectField label="Last day" icon="clock" value={dates.endDate === null ? 'None, until I turn it off' : dayWithToday(dates.endDate)} onPress={() => flow.swap('last')} />
        <ChipGroup heading="How long">
          <Chip selected={dates.endDate === null} onChange={() => setDates({ ...dates, endDate: null })}>
            Until I turn it off
          </Chip>
          {byRamadan
            ? null
            : LENGTHS.map((l) => (
                <Chip key={l.days} selected={length === l.days} disabled={shiftDay(dates.startDate, l.days - 1) < today} onChange={() => setDates({ ...dates, endDate: shiftDay(dates.startDate, l.days - 1) })}>
                  {l.label}
                </Chip>
              ))}
        </ChipGroup>
        <SheetCaption>
          {byRamadan
            ? 'These are Ramadan’s days in a calculated calendar. Where you live it may begin or end a day apart, so change them when you know.'
            : dates.endDate === null
              ? 'Your main routine and your other routines stay as they are.'
              : 'It turns off by itself after its last day. You can end it sooner.'}
        </SheetCaption>
      </Sheet>
      <DayPickerSheet
        visible={flow.is('first')}
        title="Its first day"
        value={dates.startDate}
        min={today}
        max={shiftDay(today, LONGEST)}
        shortcuts={[
          { label: 'Today', day: today },
          { label: 'Tomorrow', day: shiftDay(today, 1) },
          ...(month && month.startDate > shiftDay(today, 1) ? [{ label: 'Ramadan', day: month.startDate }] : []),
        ]}
        note="Days already past stay as they were."
        onChoose={(day) => {
          start(day);
          flow.swap('dates');
        }}
        onClose={() => flow.swap('dates')}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('last')}
        title="Its last day"
        value={dates.endDate ?? shiftDay(soonest, 6)}
        min={soonest}
        max={latest}
        shortcuts={month && month.endDate >= soonest ? [{ label: 'Ramadan’s last', day: month.endDate }] : []}
        note="It turns off by itself after this day."
        onChoose={(day) => {
          setDates({ ...dates, endDate: day });
          flow.swap('dates');
        }}
        onClose={() => flow.swap('dates')}
        onClosed={flow.onClosed}
      />
    </>
  );
}
