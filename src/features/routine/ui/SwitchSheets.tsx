import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Sheet } from '@/components/ui/Sheet';
import { SelectField } from '@/components/ui/SelectField';
import { differenceInCalendarDays } from 'date-fns';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { ChipGroup, SheetCaption } from '@/features/shared/FormParts';
import { dayWithToday, fromDay, shiftDay, today as todayOf, type Day } from '@/features/shared/dates';
import type { RoutineCalendar, RoutineSwitch, VersionKind } from '@/api/routine';
import { ramadan, versionOn, without } from '../versions';
import { shortDay } from '../words';

/** Its days, first and last. */
export interface Dates {
  startDate: Day;
  endDate: Day;
}

const LENGTHS = [
  { days: 3, label: '3 days' },
  { days: 7, label: 'A week' },
  { days: 14, label: '2 weeks' },
  { days: 30, label: '30 days' },
];
const LONGEST = 366;
const daysBetween = (a: Day, b: Day) => differenceInCalendarDays(fromDay(b), fromDay(a));

/** What a version starts with when it's turned on: Ramadan's own days, else a week from today. */
export function firstDates(kind: VersionKind, today: Day): Dates {
  if (kind === 'RAMADAN') {
    const month = ramadan(today);
    return { startDate: month.startDate > today ? month.startDate : today, endDate: month.endDate };
  }
  return { startDate: today, endDate: shiftDay(today, 6) };
}

export type DateSheet = 'dates' | 'first' | 'last';

export interface SwitchSheetsProps {
  /** The sheets it is part of (useSheetFlow). */
  flow: { is: (sheet: DateSheet) => boolean; swap: (sheet: DateSheet) => void; close: () => void; onClosed: () => void; swapping: boolean };
  name: string;
  kind: VersionKind;
  /** The days it is suggested for, when it isn't Ramadan's or a week from today. */
  suggested?: Dates;
  /** The days it has already; null: it's being turned on. */
  row: RoutineSwitch | null;
  calendar: RoutineCalendar | undefined;
  onSave: (dates: Dates) => void;
}

/** From when to when a version is on. It always has a last day, so the usual routine comes back by itself. */
export function SwitchSheets({ flow, name, kind, row, calendar, suggested, onSave }: SwitchSheetsProps) {
  const today = todayOf();
  const [dates, setDates] = useState<Dates>(() => row ?? suggested ?? firstDates(kind, today));
  // Afresh each time it's opened, not on the way back from choosing a day
  const using = flow.is('dates') || flow.is('first') || flow.is('last') || flow.swapping;
  useEffect(() => {
    if (using) setDates(row ? { startDate: row.startDate, endDate: row.endDate } : (suggested ?? firstDates(kind, today)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [using]);

  const month = kind === 'RAMADAN' ? ramadan(today) : null;
  const begun = !!row && row.startDate <= today;
  const length = daysBetween(dates.startDate, dates.endDate) + 1;
  const start = (startDate: Day) => {
    const inMonth = month && startDate >= month.startDate && startDate <= month.endDate;
    setDates({ startDate, endDate: inMonth ? month.endDate : shiftDay(startDate, length - 1) });
  };
  // Another version may be on by then, under this one
  const then = (row ? without(calendar, row, shiftDay(dates.endDate, 1)) : versionOn(calendar, shiftDay(dates.endDate, 1))?.version.name) ?? 'your everyday routine';
  const bySuggestion = !!suggested && dates.startDate === suggested.startDate && dates.endDate === suggested.endDate;
  const byRamadan = !!month && dates.startDate <= month.endDate && dates.endDate >= month.startDate;

  return (
    <>
      <Sheet
        visible={flow.is('dates')}
        title={row ? `When ${name} is on` : `When is ${name}?`}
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
        <SelectField label="Last day" icon="clock" value={dayWithToday(dates.endDate)} onPress={() => flow.swap('last')} />
        {byRamadan || bySuggestion ? null : (
          <ChipGroup heading="Or for">
            {LENGTHS.map((l) => (
              <Chip key={l.days} selected={length === l.days} disabled={shiftDay(dates.startDate, l.days - 1) < today} onChange={() => setDates({ ...dates, endDate: shiftDay(dates.startDate, l.days - 1) })}>
                {l.label}
              </Chip>
            ))}
          </ChipGroup>
        )}
        <SheetCaption>
          {byRamadan
            ? 'These are Ramadan’s days in a calculated calendar. Where you live it may begin or end a day apart, so change them when you know.'
            : bySuggestion
              ? 'These are from a calculated calendar. Where you live they may be a day apart, so change them when you know.'
              : `The day after, ${then} is back. You can end it sooner.`}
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
        value={dates.endDate}
        min={dates.startDate > today ? dates.startDate : today}
        max={shiftDay(dates.startDate, LONGEST - 1)}
        shortcuts={month && month.endDate >= dates.startDate && month.endDate >= today ? [{ label: 'Ramadan’s last', day: month.endDate }] : []}
        note={`The day after, ${then} is back.`}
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
