/**
 * Every write on the Worship tab, through the offline outbox (docs/ARCHITECTURE.md, "Saving").
 * Keys are persisted with queued writes: never rename one once shipped.
 */
import type { QueryKey } from '@tanstack/react-query';
import {
  charityKeys,
  customizationPath,
  dhikrKeys,
  fastingKeys,
  listKeys,
  prayerKeys,
  quranKeys,
  readList,
  summaryKey,
  worshipApi,
  type CharityLog,
  type DailyPrayerLog,
  type DhikrLog,
  type FastingLog,
  type ListItem,
  type ListName,
  type OtherPrayerLog,
  type Paginated,
  type PrayerName,
  type QuranLog,
  type ReferenceRow,
} from '@/api/worship';
import { defineOfflineMutation, type OptimisticUpdate } from '@/sync';
import { monthOf, monthRange, today, type Day } from './dates';
import { hijriMonthSoFar } from './hijri';

// ── Cache helpers (pure and idempotent: replace by id, never append twice) ──

type Row = { id: string; date: string };

function upsert<T extends { id: string }>(list: T[], row: T, position: 'start' | 'end' = 'start'): T[] {
  const i = list.findIndex((r) => r.id === row.id);
  if (i >= 0) return list.map((r, j) => (j === i ? row : r));
  return position === 'start' ? [row, ...list] : [...list, row];
}

function remove<T extends { id: string }>(list: T[], id: string): T[] {
  return list.some((r) => r.id === id) ? list.filter((r) => r.id !== id) : list;
}

/** Applies a change to a cached array, leaving a query that hasn't loaded alone. */
function onArray<T>(old: unknown, change: (list: T[]) => T[]): unknown {
  return Array.isArray(old) ? change(old as T[]) : old;
}

/** Applies a change to the items of a cached page ({ items, total … }). */
function onPage<T>(old: unknown, change: (items: T[]) => T[]): unknown {
  const page = old as Paginated<T> | undefined;
  if (!page || !Array.isArray(page.items)) return old;
  const items = change(page.items);
  return items === page.items ? page : { ...page, items, total: page.total + (items.length - page.items.length) };
}

/**
 * Keeps a row in every cached date range it now belongs to and out of the ones
 * it left: the month the log is on, the month it was on before an edit, and the
 * Hijri month so far (the Quran stats).
 */
function rangeUpdates<V extends { date: Day; prevDate?: Day }, T extends Row>(
  keyFor: (startDate: Day, endDate: Day) => QueryKey,
  rowFor: (v: V, id: string) => T | null,
  idOf: (v: V, clientId: string) => string,
  withHijri = false
): OptimisticUpdate<V>[] {
  const ranges: ((v: V) => { startDate: Day; endDate: Day })[] = [
    (v) => monthRange(monthOf(v.date)),
    (v) => monthRange(monthOf(v.prevDate ?? v.date)),
  ];
  if (withHijri) ranges.push(() => hijriMonthSoFar(today()));
  return ranges.map((range) => ({
    queryKey: (v: V) => {
      const r = range(v);
      return keyFor(r.startDate, r.endDate);
    },
    update: (old: unknown, v: V, ctx: { clientId: string }) =>
      onArray<T>(old, (list) => {
        const r = range(v);
        const id = idOf(v, ctx.clientId);
        const row = rowFor(v, id);
        const inside = row && v.date >= r.startDate && v.date <= r.endDate;
        return inside ? upsert(list, row) : remove(list, id);
      }),
  }));
}

/** Updates for one cached day (the dhikr list, the same-day fast check). */
function dayUpdates<V extends { date: Day; prevDate?: Day }, T extends Row>(
  keyFor: (date: Day) => QueryKey,
  rowFor: (v: V, id: string) => T | null,
  idOf: (v: V, clientId: string) => string
): OptimisticUpdate<V>[] {
  return [
    (v: V) => v.date,
    (v: V) => v.prevDate ?? v.date,
  ].map((dayOfKey) => ({
    queryKey: (v: V) => keyFor(dayOfKey(v)),
    update: (old: unknown, v: V, ctx: { clientId: string }) =>
      onArray<T>(old, (list) => {
        const id = idOf(v, ctx.clientId);
        const row = rowFor(v, id);
        return row && dayOfKey(v) === v.date ? upsert(list, row) : remove(list, id);
      }),
  }));
}

function summaries(v: { date: Day; prevDate?: Day }): QueryKey[] {
  return v.prevDate && v.prevDate !== v.date ? [summaryKey(v.date), summaryKey(v.prevDate)] : [summaryKey(v.date)];
}

/** Optional text: sent only when there is some. */
function note(text: string | null | undefined): string | undefined {
  const t = text?.trim();
  return t ? t : undefined;
}

// ── Daily prayers (the Salah day; same data as Today) ────────────────────────

/** Zuhr and Jumu'ah count as one prayer on a Friday. */
function samePrayer(a: PrayerName, b: PrayerName): boolean {
  const noon = (n: PrayerName) => (n === 'JUMMAH' ? 'ZUHR' : n);
  return noon(a) === noon(b);
}

export interface LogPrayerVars {
  date: Day;
  prayerName: PrayerName;
  prayerStatusId: string;
}

export const logDailyPrayer = defineOfflineMutation<LogPrayerVars, DailyPrayerLog>({
  key: 'worship.dailyPrayer.log',
  request: (v, ctx) => ({
    method: 'POST',
    path: '/tracking/prayers/daily',
    body: { prayerName: v.prayerName, prayerStatusId: v.prayerStatusId, date: v.date },
    clientId: ctx.clientId,
  }),
  optimistic: [
    {
      queryKey: (v) => prayerKeys.daily(v.date),
      update: (old, v, ctx) =>
        onPage<DailyPrayerLog>(old, (items) => [
          { id: ctx.clientId, prayerName: v.prayerName, prayerStatusId: v.prayerStatusId, date: v.date },
          ...items.filter((l) => l.id !== ctx.clientId && !samePrayer(l.prayerName, v.prayerName)),
        ]),
    },
  ],
  invalidate: (v) => [prayerKeys.daily(v.date), summaryKey(v.date)],
  // One log per prayer per day: update the one already there instead.
  onConflict: async (error, { vars }) => {
    if (error.code !== 'PRAYER_ALREADY_LOGGED') return null;
    const existing = (await worshipApi.dailyPrayers(vars.date)).items.find((l) => samePrayer(l.prayerName, vars.prayerName));
    return existing
      ? { method: 'PUT', path: `/tracking/prayers/daily/${existing.id}`, body: { prayerStatusId: vars.prayerStatusId } }
      : null;
  },
});

export interface SetPrayerStatusVars {
  id: string;
  date: Day;
  prayerStatusId: string;
}

export const setDailyPrayerStatus = defineOfflineMutation<SetPrayerStatusVars, DailyPrayerLog>({
  key: 'worship.dailyPrayer.status',
  request: (v) => ({ method: 'PUT', path: `/tracking/prayers/daily/${v.id}`, body: { prayerStatusId: v.prayerStatusId } }),
  optimistic: [
    {
      queryKey: (v) => prayerKeys.daily(v.date),
      update: (old, v) =>
        onPage<DailyPrayerLog>(old, (items) =>
          items.map((l) => (l.id === v.id ? { ...l, prayerStatusId: v.prayerStatusId, prayerStatus: undefined } : l))
        ),
    },
  ],
  invalidate: (v) => [prayerKeys.daily(v.date), summaryKey(v.date)],
});

export const clearDailyPrayer = defineOfflineMutation<{ id: string; date: Day }>({
  key: 'worship.dailyPrayer.clear',
  request: (v) => ({ method: 'DELETE', path: `/tracking/prayers/daily/${v.id}` }),
  optimistic: [{ queryKey: (v) => prayerKeys.daily(v.date), update: (old, v) => onPage<DailyPrayerLog>(old, (items) => remove(items, v.id)) }],
  invalidate: (v) => [prayerKeys.daily(v.date), summaryKey(v.date)],
});

// ── The person's lists: "Add a type" ─────────────────────────────────────────

export interface AddListItemVars {
  list: ListName;
  name: string;
  /** Other prayer types only. */
  requiresRakahCount?: boolean;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const addListItem = defineOfflineMutation<AddListItemVars, ListItem>({
  key: 'worship.list.add',
  request: (v, ctx) => ({
    method: 'POST',
    path: customizationPath(v.list),
    body: v.list === 'other-prayer-types' ? { name: v.name, requiresRakahCount: !!v.requiresRakahCount } : { name: v.name },
    clientId: ctx.clientId,
  }),
  optimistic: [
    {
      queryKey: (v) => listKeys.list(v.list),
      update: (old, v, ctx) =>
        onArray<ListItem>(old, (list) => {
          // A refetch may already hold the server's copy (an answer that was lost)
          const others = list.filter((t) => t.id !== ctx.clientId && !sameName(t.name, v.name));
          const row: ListItem & { requiresRakahCount?: boolean; arabicText?: null } = {
            id: ctx.clientId,
            name: v.name,
            isDefault: false,
            archivedAt: null,
            ...(v.list === 'other-prayer-types' ? { requiresRakahCount: !!v.requiresRakahCount } : {}),
            ...(v.list === 'dhikr-types' ? { arabicText: null } : {}),
          };
          return [...others, row];
        }),
    },
  ],
  invalidate: (v) => [listKeys.list(v.list)],
  // 409: the name is taken. If it's one of theirs that they archived, bring it back;
  // if it's already in the list (added on another device), use that one.
  onConflict: async (error, { vars }) => {
    if (error.status !== 409) return null;
    const found = (await readList(vars.list, true)).find((t) => sameName(t.name, vars.name));
    if (!found) return null;
    if (found.archivedAt) return { method: 'POST', path: `${customizationPath(vars.list, found.id)}/unarchive` };
    return { resolved: true, data: found };
  },
});

// ── Other prayers ─────────────────────────────────────────────────────────────

export interface OtherPrayerVars {
  date: Day;
  otherPrayerTypeId: string;
  rakahs: number | null;
  notes: string | null;
  /** For the row shown before the server answers. */
  typeName: string;
  requiresRakahCount: boolean;
}

function otherPrayerRow(v: OtherPrayerVars, id: string): OtherPrayerLog {
  return {
    id,
    otherPrayerTypeId: v.otherPrayerTypeId,
    otherPrayerType: { id: v.otherPrayerTypeId, name: v.typeName, isDefault: false, requiresRakahCount: v.requiresRakahCount },
    rakahs: v.rakahs,
    date: v.date,
    notes: v.notes,
  };
}

export const logOtherPrayer = defineOfflineMutation<OtherPrayerVars, OtherPrayerLog>({
  key: 'worship.otherPrayer.log',
  request: (v, ctx) => ({
    method: 'POST',
    path: '/tracking/prayers/other',
    body: { otherPrayerTypeId: v.otherPrayerTypeId, date: v.date, rakahs: v.rakahs ?? undefined, notes: note(v.notes) },
    clientId: ctx.clientId,
  }),
  optimistic: [
    { queryKey: (v) => prayerKeys.other(v.date), update: (old, v, ctx) => onArray<OtherPrayerLog>(old, (l) => upsert(l, otherPrayerRow(v, ctx.clientId))) },
  ],
  invalidate: (v) => [prayerKeys.other(v.date), summaryKey(v.date)],
});

export const updateOtherPrayer = defineOfflineMutation<OtherPrayerVars & { id: string }, OtherPrayerLog>({
  key: 'worship.otherPrayer.update',
  request: (v) => ({
    method: 'PUT',
    path: `/tracking/prayers/other/${v.id}`,
    body: { otherPrayerTypeId: v.otherPrayerTypeId, rakahs: v.rakahs, notes: note(v.notes) ?? null },
  }),
  optimistic: [{ queryKey: (v) => prayerKeys.other(v.date), update: (old, v) => onArray<OtherPrayerLog>(old, (l) => upsert(l, otherPrayerRow(v, v.id))) }],
  invalidate: (v) => [prayerKeys.other(v.date), summaryKey(v.date)],
});

export const clearOtherPrayer = defineOfflineMutation<{ id: string; date: Day }>({
  key: 'worship.otherPrayer.clear',
  request: (v) => ({ method: 'DELETE', path: `/tracking/prayers/other/${v.id}` }),
  optimistic: [{ queryKey: (v) => prayerKeys.other(v.date), update: (old, v) => onArray<OtherPrayerLog>(old, (l) => remove(l, v.id)) }],
  invalidate: (v) => [prayerKeys.other(v.date), summaryKey(v.date)],
});

// ── Quran ─────────────────────────────────────────────────────────────────────

export interface QuranVars {
  date: Day;
  /** The day before an edit moved it. */
  prevDate?: Day;
  surahNumber: number;
  surahName: string;
  quranActivityTypeId: string;
  activity?: ReferenceRow;
  versesCount: number;
  juzzNumber: number | null;
  notes?: string | null;
}

function quranRow(v: QuranVars, id: string): QuranLog {
  return {
    id,
    surahNumber: v.surahNumber,
    surahName: v.surahName,
    quranActivityTypeId: v.quranActivityTypeId,
    quranActivityType: v.activity,
    versesCount: v.versesCount,
    juzzNumber: v.juzzNumber,
    date: v.date,
    notes: v.notes ?? null,
  };
}

const quranInvalidate = (v: { date: Day; prevDate?: Day }) => [quranKeys.all, ...summaries(v)];

export const logQuran = defineOfflineMutation<QuranVars, QuranLog>({
  key: 'worship.quran.log',
  request: (v, ctx) => ({
    method: 'POST',
    path: '/tracking/quran',
    body: {
      surahNumber: v.surahNumber,
      quranActivityTypeId: v.quranActivityTypeId,
      versesCount: v.versesCount,
      juzzNumber: v.juzzNumber ?? undefined,
      date: v.date,
      notes: note(v.notes),
    },
    clientId: ctx.clientId,
  }),
  optimistic: rangeUpdates<QuranVars, QuranLog>(quranKeys.range, quranRow, (_v, clientId) => clientId, true),
  invalidate: quranInvalidate,
});

export const updateQuran = defineOfflineMutation<QuranVars & { id: string }, QuranLog>({
  key: 'worship.quran.update',
  request: (v) => ({
    method: 'PUT',
    path: `/tracking/quran/${v.id}`,
    body: {
      surahNumber: v.surahNumber,
      quranActivityTypeId: v.quranActivityTypeId,
      versesCount: v.versesCount,
      juzzNumber: v.juzzNumber,
      date: v.date,
    },
  }),
  optimistic: rangeUpdates<QuranVars & { id: string }, QuranLog>(quranKeys.range, quranRow, (v) => v.id, true),
  invalidate: quranInvalidate,
});

export const clearQuran = defineOfflineMutation<{ id: string; date: Day }>({
  key: 'worship.quran.clear',
  request: (v) => ({ method: 'DELETE', path: `/tracking/quran/${v.id}` }),
  optimistic: rangeUpdates<{ id: string; date: Day }, QuranLog>(quranKeys.range, () => null, (v) => v.id, true),
  invalidate: quranInvalidate,
});

// ── Dhikr ─────────────────────────────────────────────────────────────────────

export interface DhikrVars {
  date: Day;
  prevDate?: Day;
  dhikrTypeId: string;
  typeName: string;
  count: number;
}

function dhikrRow(v: DhikrVars, id: string): DhikrLog {
  return { id, dhikrTypeId: v.dhikrTypeId, dhikrType: { id: v.dhikrTypeId, name: v.typeName, isDefault: false }, count: v.count, date: v.date };
}

const dhikrInvalidate = (v: { date: Day; prevDate?: Day }) => [
  dhikrKeys.day(v.date),
  ...(v.prevDate && v.prevDate !== v.date ? [dhikrKeys.day(v.prevDate)] : []),
  ...summaries(v),
];

export const logDhikr = defineOfflineMutation<DhikrVars, DhikrLog>({
  key: 'worship.dhikr.log',
  request: (v, ctx) => ({
    method: 'POST',
    path: '/tracking/dhikr',
    body: { dhikrTypeId: v.dhikrTypeId, count: v.count, date: v.date },
    clientId: ctx.clientId,
  }),
  optimistic: dayUpdates<DhikrVars, DhikrLog>(dhikrKeys.day, dhikrRow, (_v, clientId) => clientId),
  invalidate: dhikrInvalidate,
});

export const updateDhikr = defineOfflineMutation<DhikrVars & { id: string }, DhikrLog>({
  key: 'worship.dhikr.update',
  request: (v) => ({ method: 'PUT', path: `/tracking/dhikr/${v.id}`, body: { dhikrTypeId: v.dhikrTypeId, count: v.count, date: v.date } }),
  optimistic: dayUpdates<DhikrVars & { id: string }, DhikrLog>(dhikrKeys.day, dhikrRow, (v) => v.id),
  invalidate: dhikrInvalidate,
});

export const clearDhikr = defineOfflineMutation<{ id: string; date: Day }>({
  key: 'worship.dhikr.clear',
  request: (v) => ({ method: 'DELETE', path: `/tracking/dhikr/${v.id}` }),
  optimistic: dayUpdates<{ id: string; date: Day }, DhikrLog>(dhikrKeys.day, () => null, (v) => v.id),
  invalidate: dhikrInvalidate,
});

// ── Fasts and giving ─────────────────────────────────────────────────────────

export type ActKind = 'fasting' | 'charity';

export interface ActVars {
  date: Day;
  prevDate?: Day;
  typeId: string;
  typeName: string;
  notes: string | null;
}

const actPaths = { fasting: '/tracking/fasting', charity: '/tracking/charity' } as const;
const actField = { fasting: 'fastingTypeId', charity: 'charityTypeId' } as const;
const actTypeField = { fasting: 'fastingType', charity: 'charityType' } as const;
const actKeys = { fasting: fastingKeys, charity: charityKeys } as const;

type ActRow = FastingLog | CharityLog;

function actRow(kind: ActKind, v: ActVars, id: string): ActRow {
  return {
    id,
    [actField[kind]]: v.typeId,
    [actTypeField[kind]]: { id: v.typeId, name: v.typeName, isDefault: false },
    date: v.date,
    notes: v.notes,
  } as unknown as ActRow;
}

function actOptimistic<V extends ActVars | { id: string; date: Day; prevDate?: Day }>(
  kind: ActKind,
  rowFor: (v: V, id: string) => ActRow | null,
  idOf: (v: V, clientId: string) => string
): OptimisticUpdate<V>[] {
  const updates = rangeUpdates<V, ActRow>(actKeys[kind].range, rowFor, idOf);
  // The same-day check for fasts reads the day itself
  return kind === 'fasting' ? [...updates, ...dayUpdates<V, ActRow>(fastingKeys.day, rowFor, idOf)] : updates;
}

function actMutations(kind: ActKind) {
  const invalidate = (v: { date: Day; prevDate?: Day }) => [actKeys[kind].all, ...summaries(v)];
  const create = defineOfflineMutation<ActVars, ActRow>({
    key: `worship.${kind}.log`,
    request: (v, ctx) => ({
      method: 'POST',
      path: actPaths[kind],
      body: { [actField[kind]]: v.typeId, date: v.date, notes: note(v.notes) },
      clientId: ctx.clientId,
    }),
    optimistic: actOptimistic<ActVars>(kind, (v, id) => actRow(kind, v, id), (_v, clientId) => clientId),
    invalidate,
  });
  const update = defineOfflineMutation<ActVars & { id: string }, ActRow>({
    key: `worship.${kind}.update`,
    request: (v) => ({
      method: 'PUT',
      path: `${actPaths[kind]}/${v.id}`,
      body: { [actField[kind]]: v.typeId, date: v.date, notes: note(v.notes) ?? null },
    }),
    optimistic: actOptimistic<ActVars & { id: string }>(kind, (v, id) => actRow(kind, v, id), (v) => v.id),
    invalidate,
  });
  const clear = defineOfflineMutation<{ id: string; date: Day }>({
    key: `worship.${kind}.clear`,
    request: (v) => ({ method: 'DELETE', path: `${actPaths[kind]}/${v.id}` }),
    optimistic: actOptimistic<{ id: string; date: Day }>(kind, () => null, (v) => v.id),
    invalidate,
  });
  return { create, update, clear };
}

export const fastingMutations = actMutations('fasting');
export const charityMutations = actMutations('charity');
