/**
 * Every write on the Worship tab, through the offline outbox (docs/ARCHITECTURE.md, "Saving").
 * Keys are persisted with queued writes: never rename one once shipped.
 */
import type { QueryKey } from '@tanstack/react-query';
import {
  charityKeys,
  dhikrKeys,
  fastingKeys,
  listKeys,
  prayerKeys,
  quranKeys,
  readList,
  summaryKey,
  type CharityLog,
  type DhikrLog,
  type FastingLog,
  type ListItem,
  type ListName,
  type OtherPrayerLog,
  type QuranKept,
  type QuranLog,
  type ReferenceRow,
} from '@/api/worship';
import { write } from '@/api/endpoint';
import { defineOfflineMutation, type OptimisticUpdate } from '@/sync';
import { refText, type VerseRef } from '@/quran/places';
import { hijriMonthSoFar, monthOf, monthRange, today, type Day } from '@/features/shared/dates';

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

// ── The person's lists: "Add a type" ─────────────────────────────────────────

export interface AddListItemVars {
  list: ListName;
  name: string;
  /** Other prayer types only. */
  requiresRakahCount?: boolean;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function addListItemRequest(v: AddListItemVars) {
  const body = { name: v.name };
  switch (v.list) {
    case 'other-prayer-types':
      return write('POST /customization/other-prayer-types', { body: { ...body, requiresRakahCount: !!v.requiresRakahCount } });
    case 'dhikr-types':
      return write('POST /customization/dhikr-types', { body });
    case 'fasting-types':
      return write('POST /customization/fasting-types', { body });
    case 'charity-types':
      return write('POST /customization/charity-types', { body });
  }
}

function unarchiveRequest(list: ListName, id: string) {
  switch (list) {
    case 'other-prayer-types':
      return write('POST /customization/other-prayer-types/{id}/unarchive', { path: { id } });
    case 'dhikr-types':
      return write('POST /customization/dhikr-types/{id}/unarchive', { path: { id } });
    case 'fasting-types':
      return write('POST /customization/fasting-types/{id}/unarchive', { path: { id } });
    case 'charity-types':
      return write('POST /customization/charity-types/{id}/unarchive', { path: { id } });
  }
}

export const addListItem = defineOfflineMutation<AddListItemVars, ListItem>({
  key: 'worship.list.add',
  request: (v, ctx) => ({ ...addListItemRequest(v), clientId: ctx.clientId }),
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
  // if it's already in the list (added on another device), use that one. Gone again
  // since the 409 (deleted on another device): send the create once more (a second
  // refusal drops it), so the logs queued with this item's local id aren't dropped
  // with it. A failed lookup throws, and the outbox keeps the write.
  onConflict: async (error, { vars, request }) => {
    if (error.status !== 409) return null;
    const found = (await readList(vars.list, true)).find((t) => sameName(t.name, vars.name));
    if (!found) return { method: 'POST', path: request.path, body: request.body };
    if (found.archivedAt) return unarchiveRequest(vars.list, found.id);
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
    ...write('POST /tracking/prayers/other', {
      body: { otherPrayerTypeId: v.otherPrayerTypeId, date: v.date, rakahs: v.rakahs ?? undefined, notes: note(v.notes) },
    }),
    clientId: ctx.clientId,
  }),
  optimistic: [
    { queryKey: (v) => prayerKeys.other(v.date), update: (old, v, ctx) => onArray<OtherPrayerLog>(old, (l) => upsert(l, otherPrayerRow(v, ctx.clientId))) },
  ],
  invalidate: (v) => [prayerKeys.other(v.date), summaryKey(v.date)],
});

export const updateOtherPrayer = defineOfflineMutation<OtherPrayerVars & { id: string }, OtherPrayerLog>({
  key: 'worship.otherPrayer.update',
  request: (v) =>
    write('PUT /tracking/prayers/other/{id}', {
      path: { id: v.id },
      body: { otherPrayerTypeId: v.otherPrayerTypeId, rakahs: v.rakahs, notes: note(v.notes) ?? null },
    }),
  optimistic: [{ queryKey: (v) => prayerKeys.other(v.date), update: (old, v) => onArray<OtherPrayerLog>(old, (l) => upsert(l, otherPrayerRow(v, v.id))) }],
  invalidate: (v) => [prayerKeys.other(v.date), summaryKey(v.date)],
});

export const clearOtherPrayer = defineOfflineMutation<{ id: string; date: Day }>({
  key: 'worship.otherPrayer.clear',
  request: (v) => write('DELETE /tracking/prayers/other/{id}', { path: { id: v.id } }),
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
  /** The first and last verse, when they are known: `versesCount` is how many that is. */
  fromVerse?: number | null;
  toVerse?: number | null;
  juzzNumber: number | null;
  notes?: string | null;
}

const versesOf = (v: QuranVars) => (v.fromVerse && v.toVerse ? { fromVerse: v.fromVerse, toVerse: v.toVerse } : {});

function quranRow(v: QuranVars, id: string): QuranLog {
  return {
    id,
    surahNumber: v.surahNumber,
    surahName: v.surahName,
    quranActivityTypeId: v.quranActivityTypeId,
    quranActivityType: v.activity,
    versesCount: v.versesCount,
    ...versesOf(v),
    juzzNumber: v.juzzNumber,
    date: v.date,
    notes: v.notes ?? null,
  };
}

/**
 * An edit's `date`, only when it moved the log. The API refuses a date more
 * than a year back on PUT too, so an edit of an older log that keeps its day
 * must not send it (review-m3b note 2). Without `prevDate` the day is always sent.
 */
function movedDate(v: { date: Day; prevDate?: Day }): { date?: Day } {
  return v.prevDate !== undefined && v.prevDate === v.date ? {} : { date: v.date };
}

const quranInvalidate = (v: { date: Day; prevDate?: Day }) => [quranKeys.all, ...summaries(v)];

export const logQuran = defineOfflineMutation<QuranVars, QuranLog>({
  key: 'worship.quran.log',
  request: (v, ctx) => ({
    ...write('POST /tracking/quran', {
      body: {
        surahNumber: v.surahNumber,
        quranActivityTypeId: v.quranActivityTypeId,
        versesCount: v.versesCount,
        ...versesOf(v),
        juzzNumber: v.juzzNumber ?? undefined,
        date: v.date,
        notes: note(v.notes),
      },
    }),
    clientId: ctx.clientId,
  }),
  optimistic: rangeUpdates<QuranVars, QuranLog>(quranKeys.range, quranRow, (_v, clientId) => clientId, true),
  invalidate: quranInvalidate,
});

export const updateQuran = defineOfflineMutation<QuranVars & { id: string }, QuranLog>({
  key: 'worship.quran.update',
  request: (v) =>
    write('PUT /tracking/quran/{id}', {
      path: { id: v.id },
      body: {
        surahNumber: v.surahNumber,
        quranActivityTypeId: v.quranActivityTypeId,
        versesCount: v.versesCount,
        ...versesOf(v),
        juzzNumber: v.juzzNumber,
        ...movedDate(v),
      },
    }),
  optimistic: rangeUpdates<QuranVars & { id: string }, QuranLog>(quranKeys.range, quranRow, (v) => v.id, true),
  invalidate: quranInvalidate,
});

export const clearQuran = defineOfflineMutation<{ id: string; date: Day }>({
  key: 'worship.quran.clear',
  request: (v) => write('DELETE /tracking/quran/{id}', { path: { id: v.id } }),
  optimistic: rangeUpdates<{ id: string; date: Day }, QuranLog>(quranKeys.range, () => null, (v) => v.id, true),
  invalidate: quranInvalidate,
});

const keptIn = (change: (kept: QuranKept) => QuranKept) => (old: unknown) => (old ? change(old as QuranKept) : old);
const isAt = (v: VerseRef) => (m: VerseRef) => m.surah === v.surah && m.verse === v.verse;

/** A bookmark on a verse, or none. */
export const markVerse = defineOfflineMutation<VerseRef & { on: boolean; date: Day }>({
  key: 'worship.quran.mark',
  request: (v) => write('PUT /quran/marks/{verse}', { path: { verse: refText(v) }, body: { on: v.on, date: v.date } }),
  optimistic: [
    {
      queryKey: () => quranKeys.kept,
      update: (old, v) =>
        keptIn((k) => {
          const others = k.marks.filter((m) => !isAt(v)(m));
          return { ...k, marks: v.on ? (k.marks.some(isAt(v)) ? k.marks : [{ surah: v.surah, verse: v.verse, date: v.date, at: Date.now() }, ...others]) : others };
        })(old),
    },
  ],
  invalidate: () => [quranKeys.kept],
});

/** What someone writes about a verse. Nothing written takes the note away. */
export const noteVerse = defineOfflineMutation<VerseRef & { text: string; date: Day }>({
  key: 'worship.quran.note',
  request: (v) => write('PUT /quran/notes/{verse}', { path: { verse: refText(v) }, body: { text: v.text, date: v.date } }),
  optimistic: [
    {
      queryKey: () => quranKeys.kept,
      update: (old, v) =>
        keptIn((k) => {
          const was = k.notes.find(isAt(v));
          if (!v.text) return { ...k, notes: k.notes.filter((n) => n !== was) };
          return { ...k, notes: was ? k.notes.map((n) => (n === was ? { ...n, text: v.text } : n)) : [{ surah: v.surah, verse: v.verse, date: v.date, at: Date.now(), text: v.text }, ...k.notes] };
        })(old),
    },
  ],
  invalidate: () => [quranKeys.kept],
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
  request: (v, ctx) => ({ ...write('POST /tracking/dhikr', { body: { dhikrTypeId: v.dhikrTypeId, count: v.count, date: v.date } }), clientId: ctx.clientId }),
  optimistic: dayUpdates<DhikrVars, DhikrLog>(dhikrKeys.day, dhikrRow, (_v, clientId) => clientId),
  invalidate: dhikrInvalidate,
});

export const updateDhikr = defineOfflineMutation<DhikrVars & { id: string }, DhikrLog>({
  key: 'worship.dhikr.update',
  request: (v) => write('PUT /tracking/dhikr/{id}', { path: { id: v.id }, body: { dhikrTypeId: v.dhikrTypeId, count: v.count, ...movedDate(v) } }),
  optimistic: dayUpdates<DhikrVars & { id: string }, DhikrLog>(dhikrKeys.day, dhikrRow, (v) => v.id),
  invalidate: dhikrInvalidate,
});

export const clearDhikr = defineOfflineMutation<{ id: string; date: Day }>({
  key: 'worship.dhikr.clear',
  request: (v) => write('DELETE /tracking/dhikr/{id}', { path: { id: v.id } }),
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

const actField = { fasting: 'fastingTypeId', charity: 'charityTypeId' } as const;

/** Each kind's writes, typed by the spec. */
const actWrites = {
  fasting: {
    create: (v: ActVars) => write('POST /tracking/fasting', { body: { fastingTypeId: v.typeId, date: v.date, notes: note(v.notes) } }),
    update: (v: ActVars & { id: string }) =>
      write('PUT /tracking/fasting/{id}', { path: { id: v.id }, body: { fastingTypeId: v.typeId, ...movedDate(v), notes: note(v.notes) ?? null } }),
    clear: (id: string) => write('DELETE /tracking/fasting/{id}', { path: { id } }),
  },
  charity: {
    create: (v: ActVars) => write('POST /tracking/charity', { body: { charityTypeId: v.typeId, date: v.date, notes: note(v.notes) } }),
    update: (v: ActVars & { id: string }) =>
      write('PUT /tracking/charity/{id}', { path: { id: v.id }, body: { charityTypeId: v.typeId, ...movedDate(v), notes: note(v.notes) ?? null } }),
    clear: (id: string) => write('DELETE /tracking/charity/{id}', { path: { id } }),
  },
} as const;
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
    request: (v, ctx) => ({ ...actWrites[kind].create(v), clientId: ctx.clientId }),
    optimistic: actOptimistic<ActVars>(kind, (v, id) => actRow(kind, v, id), (_v, clientId) => clientId),
    invalidate,
  });
  const update = defineOfflineMutation<ActVars & { id: string }, ActRow>({
    key: `worship.${kind}.update`,
    request: (v) => actWrites[kind].update(v),
    optimistic: actOptimistic<ActVars & { id: string }>(kind, (v, id) => actRow(kind, v, id), (v) => v.id),
    invalidate,
  });
  const clear = defineOfflineMutation<{ id: string; date: Day }>({
    key: `worship.${kind}.clear`,
    request: (v) => actWrites[kind].clear(v.id),
    optimistic: actOptimistic<{ id: string; date: Day }>(kind, () => null, (v) => v.id),
    invalidate,
  });
  return { create, update, clear };
}

export const fastingMutations = actMutations('fasting');
export const charityMutations = actMutations('charity');
