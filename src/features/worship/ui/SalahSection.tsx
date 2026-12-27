import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { DayStrip } from '@/components/ui/DayStrip';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import type { OtherPrayerLog } from '@/api/worship';
import { SalahDay } from '@/features/today/SalahDay';
import { QiblaButton } from '@/features/qibla/ui/QiblaButton';
import { useFirstLogDay } from '@/features/rhythm/queries';
import { useDailyPrayers } from '@/features/today/queries';
import { useOfflineMutation } from '@/sync';
import { shiftDay, stripDays, type Day } from '@/features/shared/dates';
import { clearOtherPrayer, logOtherPrayer, updateOtherPrayer, type OtherPrayerVars } from '../mutations';
import { useOtherPrayers, useOtherPrayerTypes } from '../queries';
import { inLoggedOrder, otherPrayerIcon, otherPrayersFooter, otherPrayerToast, pickerTypes, rakahsText } from '../salah';
import { AddTypeSheet } from './AddTypeSheet';
import { LoadError } from '@/features/shared/LoadError';
import { chooseType, EMPTY_OTHER_PRAYER, OtherPrayerSheet, RAKAHS_DEFAULT, type OtherPrayerDraft } from './OtherPrayerSheet';
import { retryLoad, useSectionLoad } from '@/features/shared/sectionLoad';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { useDelayed } from '@/features/shared/useDelayed';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { makeStyles } from '@/theme';
import { rangeWords } from '@/features/rhythm/dates';
import { RangeNav } from '@/features/rhythm/ui/parts';
import { useToday } from './useToday';

/**
 * Worship › Salah (TD-Worship-day, OP-*): today and yesterday, large, with the
 * days before them one quiet press away; Today's SalahDay for the chosen day (the same logging, sheets and cache as Today: flows/04
 * "Editing a past day works exactly like today"), and the other prayers
 * prayed that day, which are Worship's own.
 *
 * Offline or when a load fails, a Notice says so and everything still logs:
 * SalahDay's taps are blind until the day's logs are known, and "Log another
 * prayer" works with whatever types are on the device (or one added there).
 */
export function SalahSection({ startLogging, onStarted }: { /** Open "Log another prayer" straight away (Today's More sheet). */ startLogging?: boolean; onStarted?: () => void }) {
  // While a sheet is open the day it opened on stays: past midnight, Done still logs to that day,
  // never to the one the strip moved to (review-m3b note 1). The strip moves once the sheet has gone
  const [sheetOpen, setSheetOpen] = useState({ day: false, others: false });
  const onDaySheet = useCallback((open: boolean) => setSheetOpen((s) => (s.day === open ? s : { ...s, day: open })), []);
  const onOthersSheet = useCallback((open: boolean) => setSheetOpen((s) => (s.others === open ? s : { ...s, others: open })), []);
  const t = useHeldWhile(useToday(), sheetOpen.day || sheetOpen.others);
  const first = useFirstLogDay();
  // Yesterday only if it's day one or later; today is always there
  const near = useMemo(() => stripDays(t, 2, t).filter((d) => d.today || d.value >= first), [t, first]);
  const [earlier, setEarlier] = useState(false);
  // null follows today, past midnight too
  const [chosen, setChosen] = useState<Day | null>(null);
  // Asked for from Today, the form is about today, whatever day was left chosen
  useEffect(() => {
    if (startLogging) setChosen(null);
  }, [startLogging]);
  // A day that isn't on the page any more (put away, or past midnight) gives way to today
  const oldest = earlier ? first : near[0].value;
  const day = chosen && chosen < t && chosen >= oldest ? chosen : t;
  const choose = (v: Day) => setChosen(v === t ? null : v);

  const daily = useDailyPrayers(day);
  const others = useOtherPrayers(day);
  const types = useOtherPrayerTypes();
  const loads = [daily, others, types];
  const { error: loadError } = useSectionLoad(loads);
  const othersPending = others.data === undefined && others.isPending && others.fetchStatus === 'fetching';
  const showSkeleton = useDelayed(othersPending && !loadError);
  const styles = useStyles();

  return (
    <>
      {loadError ? <LoadError what="your prayers" error={loadError} onRetry={() => retryLoad(loads)} /> : null}
      <View style={styles.days}>
        <DayStrip label="Day" days={near} value={day} onChange={(v) => choose(String(v))} />
        {first < near[0].value ? (
          <>
            {earlier ? <EarlierDays today={t} last={shiftDay(near[0].value, -1)} first={first} value={day} onChange={choose} /> : null}
            <Button
              variant="quiet"
              size="sm"
              icon={earlier ? undefined : 'chevron-down'}
              onPress={() => setEarlier((on) => !on)}
              accessibilityState={{ expanded: earlier }}
              style={styles.more}
            >
              {earlier ? 'Hide earlier days' : 'Earlier days'}
            </Button>
          </>
        ) : null}
      </View>
      <SalahDay day={day} onSheetOpenChange={onDaySheet} action={<QiblaButton />} />
      {othersPending && !loadError ? (
        showSkeleton ? <SectionSkeleton rows={1} /> : null
      ) : (
        <OtherPrayers day={day} logs={others.data} types={types.data} onSheetOpenChange={onOthersSheet} startLogging={startLogging && day === t} onStarted={onStarted} />
      )}
    </>
  );
}

/**
 * The days before yesterday, a week at a time and back to `first`. One press
 * per day, and the week stays where it is, so several days missed in a row are
 * filled in one after the other.
 */
function EarlierDays({ today, last, first, value, onChange }: { today: Day; last: Day; first: Day; value: Day; onChange: (day: Day) => void }) {
  const [weeksBack, setWeeksBack] = useState(0);
  const end = shiftDay(last, -7 * weeksBack);
  const days = useMemo(() => stripDays(end, 7).filter((d) => d.value >= first), [end, first]);
  const from = days[0]?.value ?? end;
  return (
    <>
      <RangeNav
        heading={rangeWords(from, end, today)}
        canEarlier={from > first}
        canLater={weeksBack > 0}
        onEarlier={() => setWeeksBack((n) => n + 1)}
        onLater={() => setWeeksBack((n) => Math.max(0, n - 1))}
      />
      <DayStrip label="Earlier days" days={days} places={7} value={value} onChange={(v) => onChange(String(v))} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  days: { gap: t.space[2] },
  more: { alignSelf: 'center' },
}));

/** `value`, except that while `hold` is true it stays what it was when `hold` became true. */
function useHeldWhile<T>(value: T, hold: boolean): T {
  const [held, setHeld] = useState(value);
  // Follows `value` while not holding (a state update during render, for this component only)
  if (!hold && held !== value) setHeld(value);
  return hold ? held : value;
}

type Sheets = 'log' | 'add';

interface OtherPrayersProps {
  day: Day;
  logs: OtherPrayerLog[] | undefined;
  types: ReturnType<typeof useOtherPrayerTypes>['data'];
  onSheetOpenChange: (open: boolean) => void;
  startLogging?: boolean;
  onStarted?: () => void;
}

/** "Other prayers that day" and the sheets that log and edit them (05-other-prayers). */
function OtherPrayers({ day, logs, types, onSheetOpenChange, startLogging, onStarted }: OtherPrayersProps) {
  const flow = useSheetFlow<Sheets>();
  // Open from show() until the last sheet of a swap has gone (between the two, `next` holds it)
  const sheetOpen = flow.open !== null || flow.swapping;
  useEffect(() => onSheetOpenChange(sheetOpen), [sheetOpen, onSheetOpenChange]);
  // Unmounted (the skeleton): nothing is open
  useEffect(() => () => onSheetOpenChange(false), [onSheetOpenChange]);
  const [draft, setDraft] = useState<OtherPrayerDraft>(EMPTY_OTHER_PRAYER);
  const [editing, setEditing] = useState<OtherPrayerLog | null>(null);
  const create = useOfflineMutation(logOtherPrayer);
  const update = useOfflineMutation(updateOtherPrayer);
  const clear = useOfflineMutation(clearOtherPrayer);

  const ordered = inLoggedOrder(logs ?? []);
  const shown = pickerTypes(types, editing?.otherPrayerType);

  function openNew() {
    setEditing(null);
    setDraft(EMPTY_OTHER_PRAYER);
    flow.show('log');
  }

  useEffect(() => {
    if (!startLogging) return;
    openNew();
    onStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging]);

  function openEdit(l: OtherPrayerLog) {
    const type = l.otherPrayerType ?? types?.find((t) => t.id === l.otherPrayerTypeId);
    setEditing(l);
    setDraft({
      typeId: l.otherPrayerTypeId,
      typeName: type?.name ?? '',
      requiresRakahCount: type?.requiresRakahCount !== false,
      // A log made before a count was required may have none: start the Stepper's own default,
      // so Save never sends null for a type that needs a count (the server refuses it)
      rakahs: l.rakahs ?? (type?.requiresRakahCount !== false ? RAKAHS_DEFAULT : null),
      notes: l.notes ?? '',
    });
    flow.show('log');
  }

  function varsOf(d: OtherPrayerDraft): OtherPrayerVars {
    return {
      date: day,
      otherPrayerTypeId: d.typeId!,
      rakahs: d.rakahs,
      notes: d.notes.trim() || null,
      typeName: d.typeName,
      requiresRakahCount: d.requiresRakahCount,
    };
  }

  function save() {
    if (!draft.typeId) return;
    flow.close();
    const vars = varsOf(draft);
    if (editing) {
      update.mutate({ ...vars, id: editing.id }, { toast: null });
      return;
    }
    const { clientId } = create.mutate(vars, {
      toast: {
        message: otherPrayerToast(draft.typeName, draft.rakahs),
        // Offline the toast names the prayer alone (OP-Offline)
        offline: `${draft.typeName} logged`,
        action: 'Undo',
        onAction: () => clear.mutate({ id: clientId, date: day }, { toast: null }),
      },
    });
  }

  function clearLog() {
    if (!editing) return;
    const before = editing;
    const name = draft.typeName;
    flow.close();
    clear.mutate(
      { id: before.id, date: day },
      {
        toast: {
          // PROPOSED: the design shows no toast for a cleared prayer; Undo is required for every deletion
          message: `${name} cleared`,
          action: 'Undo',
          onAction: () =>
            create.mutate(
              {
                date: day,
                otherPrayerTypeId: before.otherPrayerTypeId,
                rakahs: before.rakahs,
                notes: before.notes ?? null,
                typeName: name,
                requiresRakahCount: before.otherPrayerType?.requiresRakahCount !== false,
              },
              { toast: null }
            ),
        },
      }
    );
  }

  return (
    <>
      {/* The defaults footer reads as "nothing logged": only when the day's list is known */}
      <ListGroup title="Other prayers that day" footer={logs && ordered.length === 0 ? otherPrayersFooter(types) : undefined}>
        {[
          ...ordered.map((l) => {
            const name = l.otherPrayerType?.name ?? types?.find((t) => t.id === l.otherPrayerTypeId)?.name ?? 'Prayer';
            return <ListRow key={l.id} icon={otherPrayerIcon(name)} title={name} value={rakahsText(l.rakahs)} chevron onPress={() => openEdit(l)} />;
          }),
          <ListRow key="add" icon="plus" title="Log another prayer" chevron onPress={openNew} />,
        ]}
      </ListGroup>
      <OtherPrayerSheet
        visible={flow.is('log')}
        day={day}
        editing={!!editing}
        editingName={editing ? (editing.otherPrayerType?.name ?? draft.typeName) : undefined}
        types={shown}
        draft={draft}
        onDraft={setDraft}
        onAddType={() => flow.swap('add')}
        onSave={save}
        onClear={clearLog}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <AddTypeSheet
        visible={flow.is('add')}
        list="other-prayer-types"
        existing={types}
        onAdded={(t) => {
          setDraft((d) => chooseType(d, t));
          flow.swap('log');
        }}
        onClose={() => flow.swap('log')}
        onClosed={flow.onClosed}
      />
    </>
  );
}
