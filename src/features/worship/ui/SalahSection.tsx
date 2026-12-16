import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { DayStrip } from '@/components/ui/DayStrip';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { PrayerLog, PRAYER_STATUS_TEXT, nextPrayerStatus, type PrayerStatus } from '@/components/ui/PrayerLog';
import { Text } from '@/components/ui/Text';
import type { OtherPrayerLog } from '@/api/worship';
import { isReachable, useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import { haptics } from '@/utils/haptics';
import { lastSevenDays, longDay, today, type Day } from '../dates';
import { clearDailyPrayer, clearOtherPrayer, logDailyPrayer, logOtherPrayer, setDailyPrayerStatus, updateOtherPrayer, type OtherPrayerVars } from '../mutations';
import { useDailyPrayers, useOtherPrayers, useOtherPrayerTypes, usePrayerStatuses, usePrayerTimesToday } from '../queries';
import {
  inLoggedOrder,
  otherPrayerIcon,
  otherPrayersFooter,
  otherPrayerToast,
  pickerTypes,
  PRAYER_LABEL,
  rakahsText,
  salahRows,
  statusIdFor,
} from '../salah';
import { AddTypeSheet } from './AddTypeSheet';
import { LoadError } from './LoadError';
import { chooseType, EMPTY_OTHER_PRAYER, OtherPrayerSheet, type OtherPrayerDraft } from './OtherPrayerSheet';
import { SectionSkeleton } from './SectionSkeleton';
import { useDelayed } from './useDelayed';
import { useSheetFlow } from './useSheetFlow';

/** "Dhuhr logged as prayed" (TD-Logged); the toast says what the circle now means. */
export function dailyPrayerToast(label: string, status: PrayerStatus): string {
  const words = status === 'missed' ? 'not prayed' : PRAYER_STATUS_TEXT[status].toLowerCase();
  return `${label} logged as ${words}`;
}

/**
 * Worship › Salah (TD-Worship-day, OP-*): the five prayers of a chosen day,
 * with the same data as Today, and the other prayers prayed that day.
 */
export function SalahSection() {
  const styles = useStyles();
  const days = useMemo(() => lastSevenDays(), []);
  const [day, setDay] = useState<Day>(today());

  const prayers = useDailyPrayers(day);
  const statuses = usePrayerStatuses();
  const times = usePrayerTimesToday();
  const others = useOtherPrayers(day);
  const types = useOtherPrayerTypes();

  const log = useOfflineMutation(logDailyPrayer);
  const setStatus = useOfflineMutation(setDailyPrayerStatus);
  const clear = useOfflineMutation(clearDailyPrayer);

  const pending = (prayers.isPending && !prayers.data) || (statuses.isPending && !statuses.data);
  const showSkeleton = useDelayed(pending);
  const loadError = (prayers.isError && !prayers.data && prayers.error) || (statuses.isError && !statuses.data && statuses.error);

  const rows = useMemo(
    () => salahRows(day, prayers.data?.items ?? [], statuses.data, times.data),
    [day, prayers.data, statuses.data, times.data]
  );

  function onCircle(index: number) {
    const row = rows[index];
    const next = nextPrayerStatus(row.status);
    const statusId = statusIdFor(next, statuses.data);
    if (!statusId || next === row.status) return;
    haptics.light();
    const label = PRAYER_LABEL[row.prayerName];
    if (row.log) {
      const before = row.log.prayerStatusId;
      const id = row.log.id;
      setStatus.mutate(
        { id, date: day, prayerStatusId: statusId },
        { toast: { message: dailyPrayerToast(label, next), action: 'Undo', onAction: () => setStatus.mutate({ id, date: day, prayerStatusId: before }, { toast: null }) } }
      );
    } else {
      const { clientId } = log.mutate(
        { date: day, prayerName: row.prayerName, prayerStatusId: statusId },
        { toast: { message: dailyPrayerToast(label, next), action: 'Undo', onAction: () => clear.mutate({ id: clientId, date: day }, { toast: null }) } }
      );
    }
  }

  return (
    <>
      {loadError ? (
        <LoadError
          error={loadError}
          onRetry={() => {
            void prayers.refetch();
            void statuses.refetch();
          }}
        />
      ) : pending ? (
        showSkeleton ? <SectionSkeleton rows={5} /> : null
      ) : (
        <>
          <DayStrip label="Day" days={days} value={day} onChange={(v) => setDay(String(v))} />
          <View style={styles.daySection}>
            <View style={styles.dayHeader}>
              <Text variant="overline" color="inkMuted" accessibilityRole="header" style={styles.dayTitle}>
                {longDay(day)}
              </Text>
              <Text variant="caption" color="inkMuted">
                Tap a circle to change
              </Text>
            </View>
            <PrayerLog label={`Salah on ${longDay(day)}`} prayers={rows} onChange={onCircle} />
          </View>
          <OtherPrayers day={day} logs={others.data} types={types.data} />
        </>
      )}
    </>
  );
}

type Sheets = 'log' | 'add';

/** "Other prayers that day" and the sheets that log and edit them (05-other-prayers). */
function OtherPrayers({ day, logs, types }: { day: Day; logs: OtherPrayerLog[] | undefined; types: ReturnType<typeof useOtherPrayerTypes>['data'] }) {
  const flow = useSheetFlow<Sheets>();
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

  function openEdit(l: OtherPrayerLog) {
    const type = l.otherPrayerType ?? types?.find((t) => t.id === l.otherPrayerTypeId);
    setEditing(l);
    setDraft({
      typeId: l.otherPrayerTypeId,
      typeName: type?.name ?? '',
      requiresRakahCount: type?.requiresRakahCount !== false,
      rakahs: l.rakahs,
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
    haptics.light();
    const vars = varsOf(draft);
    if (editing) {
      update.mutate({ ...vars, id: editing.id }, { toast: null });
      return;
    }
    const { clientId } = create.mutate(vars, {
      toast: {
        // Offline the toast names the prayer alone (OP-Offline)
        message: isReachable() ? otherPrayerToast(draft.typeName, draft.rakahs) : `${draft.typeName} logged`,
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
      <ListGroup title="Other prayers that day" footer={ordered.length === 0 ? otherPrayersFooter(types) : undefined}>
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

const useStyles = makeStyles((t) => ({
  daySection: { gap: t.space[3] },
  dayHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space[3] },
  dayTitle: { flexShrink: 1 },
}));
