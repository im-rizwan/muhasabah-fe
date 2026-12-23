import type { QueryKey } from '@tanstack/react-query';
import {
  trackingPrayerKeys,
  trackingPrayersApi,
  type DailyPrayerBody,
  type DailyPrayerLog,
  type DailyPrayerName,
  type Paginated,
  type PrayerLocation,
  type PrayerStatusName,
} from '@/api/tracking-prayers';
import type { Body } from '@/api/contract';
import { write } from '@/api/endpoint';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import { toast } from '@/components/ui/Toast';
import { defineOfflineMutation, outbox, type OptimisticUpdate } from '@/sync';
import { dayOf } from './date';
import { PRAYER_LABEL, slotOf } from './prayers';

/**
 * Daily prayer writes (flows/04). Every write updates both places a day's
 * logs are cached: Today's day summary and the day's list (Worship › Salah),
 * whichever is loaded; neither is created by an optimistic update.
 */

type Rows = (rows: DailyPrayerLog[]) => DailyPrayerLog[];

function inSummary(old: unknown, rows: Rows): unknown {
  const day = old as DaySummary | undefined;
  return day ? { ...day, dailyPrayers: rows(day.dailyPrayers ?? []) } : old;
}

function inPage(old: unknown, rows: Rows): unknown {
  const page = old as Paginated<DailyPrayerLog> | undefined;
  return page ? { ...page, items: rows(page.items ?? []) } : old;
}

/**
 * `answer`: how the server's answer shows where the day has no data yet
 * (OptimisticUpdate.settled), or null to show `change` under the server's id.
 */
function onBothCaches<V extends { date: string }>(
  change: (vars: V, clientId: string) => Rows,
  answer?: (data: DailyPrayerLog, vars: V, ctx: { existing: boolean }) => Rows | null
): OptimisticUpdate<V>[] {
  const caches: [(v: V) => QueryKey, typeof inPage][] = [
    [(v) => trackingSummaryKeys.day(v.date), inSummary],
    [(v) => trackingPrayerKeys.daily(v.date), inPage],
  ];
  return caches.map(([queryKey, at]) => ({
    queryKey,
    update: (old: unknown, v: V, ctx: { clientId: string }) => at(old, change(v, ctx.clientId)),
    settled: answer
      ? (old: unknown, data: unknown, v: V, ctx: { clientId: string; existing: boolean }) =>
          at(old, answer(data as DailyPrayerLog, v, ctx) ?? change(v, ctx.clientId))
      : undefined,
  }));
}

/** Puts the server's log in its slot, in place of whatever fills it. */
const putLog =
  (log: DailyPrayerLog): Rows =>
  (rows) => [...rows.filter((r) => r.id !== log.id && slotOf(r.prayerName) !== slotOf(log.prayerName)), log];

/**
 * A place as an optimistic row carries it. `isDefault` marks the built-in Masjid,
 * which Rhythm's day sheet counts as "at the masjid" before the log is sent.
 */
export type LogPlace = Pick<PrayerLocation, 'id' | 'name' | 'isDefault'>;

const refresh = (v: { date: string }): QueryKey[] => [trackingSummaryKeys.all, trackingPrayerKeys.daily(v.date)];

export interface LogPrayerVars {
  date: string;
  prayerName: DailyPrayerName;
  prayerStatusId: string;
  /** For the optimistic row only (not sent). */
  statusName: PrayerStatusName;
  prayerLocationId?: string;
  /** For the optimistic row only. */
  location?: LogPlace;
  khushuRating?: number;
  notes?: string;
  /**
   * Tapped while the day's logs weren't known (offline on a cold start, a day
   * summary that failed, a new day past midnight offline), so the prayer may
   * already be logged, here earlier or on another device. Not sent. On a 409
   * the log already there is kept as it is, never overwritten: an Undo leaves
   * it alone, and so do changes of the tap made before it was sent.
   */
  blind?: boolean;
}

function logBody(v: LogPrayerVars): Body<'POST /tracking/prayers/daily'> {
  const body: Body<'POST /tracking/prayers/daily'> = { prayerName: v.prayerName, prayerStatusId: v.prayerStatusId, date: v.date };
  if (v.prayerLocationId) body.prayerLocationId = v.prayerLocationId;
  if (v.khushuRating) body.khushuRating = v.khushuRating;
  if (v.notes) body.notes = v.notes;
  return body;
}

/**
 * Local ids of blind taps changed on this device (status or details) while
 * they were still unsent. If the prayer turns out to be logged already, those
 * changes are dropped with the tap (`dropEdits`), and the person is told.
 * In memory only: after a restart the tap's own details still tell.
 */
const changedWhileUnsent = new Set<string>();

/** Call before changing a log by its id: notes the change if the log is a create still waiting to be sent. */
export function noteChangeOf(id: string): void {
  if (outbox.entries.some((e) => e.creates && e.clientId === id)) changedWhileUnsent.add(id);
}

/** PROPOSED (no drawn state): a blind tap kept the log already there, and what was entered here went with it. */
export function keptMessage(prayerName: DailyPrayerName): string {
  return `${PRAYER_LABEL[prayerName]} was already logged, so that log was kept.`;
}

/** One tap on a circle (or Done in the details sheet for a prayer not yet logged): POST. */
export const logDailyPrayer = defineOfflineMutation<LogPrayerVars, DailyPrayerLog>({
  key: 'today.prayers.log',
  request: (v, ctx) => ({ ...write('POST /tracking/prayers/daily', { body: logBody(v) }), clientId: ctx.clientId }),
  // One log per prayer per day: replace the slot's row, never append a second. Sent while the
  // day can't load, a blind tap that kept the log already there shows that log (as onSuccess does)
  optimistic: onBothCaches<LogPrayerVars>(
    (v, clientId) => (rows) => [
      ...rows.filter((r) => r.id !== clientId && slotOf(r.prayerName) !== slotOf(v.prayerName)),
      {
        id: clientId,
        prayerName: v.prayerName,
        prayerStatusId: v.prayerStatusId,
        prayerStatus: { id: v.prayerStatusId, name: v.statusName },
        prayerLocationId: v.prayerLocationId ?? null,
        prayerLocation: v.location ?? null,
        khushuRating: v.khushuRating ?? null,
        notes: v.notes ?? null,
        date: `${v.date}T00:00:00.000Z`,
      },
    ],
    (data, _v, { existing }) => (existing && data?.id ? putLog(data) : null)
  ),
  invalidate: refresh,
  // 409 PRAYER_ALREADY_LOGGED (logged on another device, or a create whose answer was
  // lost): update that log instead, with this prayer's name, so Jumu'ah logged here
  // over Zuhr logged elsewhere reads Jumu'ah. If that log is gone again (deleted on
  // another device since the 409), send the log once more; a second refusal drops it
  // (ARCHITECTURE.md). A failed lookup throws, and the outbox keeps the write.
  // A blind tap (made without seeing the day) never overwrites: the log already there is
  // kept, the cache shows it, and the tap's Undo leaves it alone (an `existing` resolution);
  // so do changes of the tap made before it was sent, and their Undos (`dropEdits`).
  onConflict: async (error, { vars }) => {
    if (error.code !== 'PRAYER_ALREADY_LOGGED') return null;
    const { items } = await trackingPrayersApi.daily(vars.date);
    const inSlot = items.filter((l) => dayOf(l.date) === vars.date && slotOf(l.prayerName) === slotOf(vars.prayerName));
    // A Friday saved before the slot check can hold both a Zuhr and a Jumu'ah: take the same prayer's
    const existing = inSlot.find((l) => l.prayerName === vars.prayerName) ?? inSlot[0];
    if (!existing) return write('POST /tracking/prayers/daily', { body: logBody(vars) });
    // Changes of the tap made before it was sent go nowhere either: they were made over the tap, not that log
    if (vars.blind) return { resolved: true, data: existing, existing: true, dropEdits: true };
    const { date: _date, prayerName, ...rest } = logBody(vars);
    // Only a rename goes through the server's slot and Friday checks
    const body = prayerName === existing.prayerName ? rest : { prayerName, ...rest };
    return write('PUT /tracking/prayers/daily/{id}', { path: { id: existing.id }, body });
  },
  // The log already there, kept by a blind tap: show it as the server has it. If that drops
  // something the person entered here (another status, details typed with the tap or onto it
  // before it was sent), say so once, calmly (rereview3-m12 note 3), never silently
  onSuccess: (data, vars, { existing, queryClient, clientId }) => {
    const changed = changedWhileUnsent.delete(clientId);
    if (!existing || !data?.id) return;
    queryClient.setQueryData(trackingSummaryKeys.day(vars.date), (old: unknown) => inSummary(old, putLog(data)));
    queryClient.setQueryData(trackingPrayerKeys.daily(vars.date), (old: unknown) => inPage(old, putLog(data)));
    const details = !!(vars.notes || vars.prayerLocationId || vars.khushuRating);
    if (changed || details || data.prayerStatusId !== vars.prayerStatusId) {
      toast.show({ message: keptMessage(data.prayerName ?? vars.prayerName) });
    }
  },
});

export interface UpdatePrayerVars {
  date: string;
  id: string;
  body: Omit<DailyPrayerBody, 'date'>;
  /** For the optimistic row only. */
  statusName?: PrayerStatusName;
  location?: LogPlace | null;
}

/** A tap on a logged prayer's circle, or Done in the details sheet: PUT. */
export const updateDailyPrayer = defineOfflineMutation<UpdatePrayerVars, DailyPrayerLog>({
  key: 'today.prayers.update',
  request: (v) => write('PUT /tracking/prayers/daily/{id}', { path: { id: v.id }, body: v.body }),
  optimistic: onBothCaches<UpdatePrayerVars>((v) => (rows) =>
    rows.map((r) => {
      if (r.id !== v.id) return r;
      const next: DailyPrayerLog = { ...r };
      if (v.body.prayerStatusId) {
        next.prayerStatusId = v.body.prayerStatusId;
        next.prayerStatus = v.statusName ? { id: v.body.prayerStatusId, name: v.statusName } : null;
      }
      if (v.body.prayerName) next.prayerName = v.body.prayerName;
      if ('prayerLocationId' in v.body) {
        next.prayerLocationId = v.body.prayerLocationId ?? null;
        next.prayerLocation = v.location ?? null;
      }
      if ('khushuRating' in v.body) next.khushuRating = v.body.khushuRating ?? null;
      if ('notes' in v.body) next.notes = v.body.notes ?? null;
      return next;
    })
  ),
  invalidate: refresh,
});

/** Undo of a first log, or "Clear this log": DELETE, back to Log when ready. */
export const clearDailyPrayer = defineOfflineMutation<{ date: string; id: string }>({
  key: 'today.prayers.clear',
  request: (v) => write('DELETE /tracking/prayers/daily/{id}', { path: { id: v.id } }),
  optimistic: onBothCaches<{ date: string; id: string }>((v) => (rows) => rows.filter((r) => r.id !== v.id)),
  invalidate: refresh,
});

/**
 * A place name as the backend compares it: trimmed, runs of spaces collapsed,
 * and lower-cased without the device's locale (on a Turkish device
 * toLocaleLowerCase turns "I" into "ı", while the server treats "Iqra" and
 * "iqra" as the same name).
 */
export const placeNameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
export const sameName = (a: string, b: string) => placeNameKey(a) === placeNameKey(b);

/** TD-Add-place: POST /customization/prayer-locations. The new place is chosen straight away. */
export const addPrayerLocation = defineOfflineMutation<{ name: string }, PrayerLocation>({
  key: 'today.prayerLocations.add',
  request: (v, ctx) => ({ ...write('POST /customization/prayer-locations', { body: { name: v.name } }), clientId: ctx.clientId }),
  optimistic: [
    {
      queryKey: () => trackingPrayerKeys.locations,
      update: (old, v, ctx) => {
        const list = old as PrayerLocation[] | undefined;
        if (!list) return old;
        // A refetch may already hold the server's copy (an answer that was lost)
        return [...list.filter((l) => l.id !== ctx.clientId && !sameName(l.name, v.name)), { id: ctx.clientId, name: v.name, isDefault: false }];
      },
    },
  ],
  invalidate: () => [trackingPrayerKeys.locations],
  // 409: the name is already used, ignoring case, by a built-in place or one of
  // theirs, archived ones included (the sheet only checks the list it loaded).
  // Never drop it: a log queued with this place's local id would be dropped too.
  // - one of theirs they archived: unarchive it (archived, never deleted, once in
  //   use); its answer is that place, whose id then replaces the local one
  // - a built-in place, or one added on another device: use that place
  // - gone again since the 409: send the create once more (a second refusal drops it)
  // A failed lookup throws, and the outbox keeps the place and the logs that use it.
  onConflict: async (error, { vars }) => {
    if (error.status !== 409) return null;
    const found = (await trackingPrayersApi.locations(true)).find((l) => sameName(l.name, vars.name));
    if (!found) return write('POST /customization/prayer-locations', { body: { name: vars.name } });
    if (found.archivedAt) return write('POST /customization/prayer-locations/{id}/unarchive', { path: { id: found.id } });
    return { resolved: true, data: found };
  },
});
