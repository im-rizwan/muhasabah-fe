import { useState } from 'react';
import { differenceInCalendarDays } from 'date-fns';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import type { ExcusedDays } from '@/api/routine';
import { goBackOr, SETTINGS_HREF } from '@/features/navigation';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { firstLogDay } from '@/features/shared/dayOne';
import { fromDay, longDay, shiftDay, today as todayOf, type Day } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { useOfflineMutation } from '@/sync';
import { changeExcused, startExcused } from '../mutations';
import { useCalendar } from '../queries';
import { ROUTINE_HREF } from '../routes';
import { excusedOn } from '../versions';
import { shortDay } from '../words';

/** How many of the earlier ones are listed, newest first. */
const SHOWN = 6;

const daysOf = (row: ExcusedDays, until: Day) => differenceInCalendarDays(fromDay(row.endDate ?? until), fromDay(row.startDate)) + 1;
const counted = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/**
 * /plan/excused: days nothing is asked on. A switch and its days, and that's
 * all: it never asks why, says who it is for, or states a ruling.
 */
export function ExcusedScreen({ from }: { from?: 'settings' } = {}) {
  const back = () => goBackOr(from ? SETTINGS_HREF : ROUTINE_HREF);
  const today = todayOf();
  const yesterday = shiftDay(today, -1);
  const resolve = useServerIds();
  const calendar = useCalendar();
  const { pending, error } = sectionLoad([calendar]);
  const showSkeleton = useDelayed(pending);
  const startM = useOfflineMutation(startExcused);
  const changeM = useOfflineMutation(changeExcused);
  const flow = useSheetFlow<'start' | 'end' | 'earlier'>();
  /** The stretch a sheet is about; the one that is on when null. */
  const [chosen, setChosen] = useState<ExcusedDays | null>(null);

  const on = excusedOn(calendar.data, today);
  const about = chosen ?? on;
  const earlier = (calendar.data?.excused ?? [])
    .filter((e) => e !== on && e.endDate !== null)
    .sort((a, b) => (a.startDate < b.startDate ? 1 : -1))
    .slice(0, SHOWN);

  const start = (startDate: Day) => startM.mutate({ startDate }, { toast: { message: 'Excused days are on', offline: 'Excused days are on' } });

  function end(row: ExcusedDays, endDate: Day) {
    const was = row.endDate;
    const message = row !== on ? 'Their days are changed' : endDate < today ? 'Your routine is back' : endDate === today ? 'Your routine is back tomorrow' : `Your routine is back after ${shortDay(endDate, today)}`;
    changeM.mutate({ id: resolve(row.id), endDate }, { toast: { message, offline: message, keepUndo: true, action: 'Undo', onAction: () => changeM.mutate({ id: resolve(row.id), endDate: was }, { toast: null }) } });
  }

  function takeOff(row: ExcusedDays) {
    const message = 'Those days are as any other';
    const undo = () => changeM.mutate({ id: resolve(row.id), endDate: row.endDate, back: row }, { toast: null });
    changeM.mutate({ id: resolve(row.id), endDate: shiftDay(row.startDate, -1) }, { toast: { message, offline: message, keepUndo: true, action: 'Undo', onAction: undo } });
  }

  const choose = (row: ExcusedDays | null, sheet: 'end' | 'earlier') => {
    setChosen(row);
    flow.show(sheet);
  };

  return (
    <>
      <SettingsScreen
        backLabel={from ? 'Settings' : 'Plan'}
        onBack={back}
        title="Excused days"
        body="Days your routine isn’t asked of you. Nothing counts as missed, and anything you do still counts. You’re never asked why."
      >
        {error ? (
          <LoadError what="your excused days" error={error} onRetry={() => retryLoad([calendar])} />
        ) : pending ? (
          showSkeleton ? <SectionSkeleton rows={3} /> : null
        ) : on ? (
          <ListGroup title="On now" footer="Your routine comes back by itself after their last day.">
            <ListRow icon="sleep" title={`Since ${longDay(on.startDate)}`} subtitle={on.endDate ? `Their last day is ${longDay(on.endDate)}` : `${counted(daysOf(on, today))} so far`} />
            {on.endDate === today ? null : <ListRow title="Today is the last day" subtitle="Your routine is back tomorrow" onPress={() => end(on, today)} />}
            {on.startDate < today ? <ListRow title="Yesterday was the last day" subtitle="Your routine is back today" onPress={() => end(on, yesterday)} /> : null}
            <ListRow title="Choose their last day" chevron onPress={() => choose(on, 'end')} />
            <ListRow title="Remove these days" subtitle="If they were turned on by mistake" onPress={() => takeOff(on)} />
          </ListGroup>
        ) : (
          <>
            <Button variant="primary" size="lg" block onPress={() => start(today)}>
              Start today
            </Button>
            <ListGroup>
              <ListRow icon="clock" title="They began earlier" subtitle="Yesterday, or another day" chevron onPress={() => flow.show('start')} />
            </ListGroup>
          </>
        )}
        <Text variant="caption" color="inkMuted">
          The five prayers stay on Today, and you can log them as always. For what applies to you, ask someone of knowledge you trust.
        </Text>
        {earlier.length ? (
          <ListGroup title="Before">
            {earlier.map((e) => (
              <ListRow key={e.id} title={`${shortDay(e.startDate, today)} to ${shortDay(e.endDate!, today)}`} value={counted(daysOf(e, today))} chevron onPress={() => choose(e, 'earlier')} />
            ))}
          </ListGroup>
        ) : null}
      </SettingsScreen>

      <DayPickerSheet
        visible={flow.is('start')}
        title="Their first day"
        value={yesterday >= firstLogDay() ? yesterday : today}
        note="The days since then won’t count as missed."
        onChoose={(day) => {
          flow.close();
          start(day);
        }}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('end')}
        title="Their last day"
        value={about?.endDate ?? today}
        min={about?.startDate ?? today}
        max={about === on ? shiftDay(today, 60) : yesterday}
        shortcuts={about === on ? undefined : []}
        note="Your routine is asked again the day after."
        onChoose={(day) => {
          flow.close();
          if (about) end(about, day);
        }}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <Sheet visible={flow.is('earlier')} title="These excused days" onClose={flow.close} onClosed={flow.onClosed}>
        <ListGroup>
          <ListRow title="Change their last day" chevron onPress={() => flow.swap('end')} />
          <ListRow
            title="Remove these days"
            subtitle="They count as any other days again"
            onPress={() => {
              flow.close();
              if (chosen) takeOff(chosen);
            }}
          />
        </ListGroup>
      </Sheet>
    </>
  );
}
