import { request } from './client';
import { write, type WriteRequest } from './endpoint';
import type { PrayerLocation } from './schemas';

/**
 * Settings › Your lists (page 12): the ten `/customization/*` lists that logs
 * choose from. Each has built-in items (isDefault, never renamed or removed:
 * 403) and the person's own. The person's own can be renamed, removed when no
 * log uses them, and archived when one does (hidden from pickers, kept on the
 * logs), then brought back from here.
 *
 * Skills and intentions are lists too, with no built-ins: they're managed
 * under Growth.
 */
export const LIST_NAMES = [
  'prayer-locations',
  'other-prayer-types',
  'dhikr-types',
  'fasting-types',
  'charity-types',
  'islamic-study-subjects',
  'study-modes',
  'fitness-activities',
  'nutrition-foods',
  'fitrah-practices',
] as const;

export type ListName = (typeof LIST_NAMES)[number];

export const isListName = (v: unknown): v is ListName => typeof v === 'string' && (LIST_NAMES as readonly string[]).includes(v);

/**
 * An item of any of the lists, as the response contract has it (`schemas.ts`):
 * other prayers also have requiresRakahCount, dhikr types arabicText.
 */
export type CustomItem = PrayerLocation & { isDefault?: boolean; requiresRakahCount?: boolean; arabicText?: string | null };

/** A list's routes. Every list has the same ones, so each call is typed by all ten at once. */
const base = <L extends ListName>(list: L) => `/customization/${list}` as const;

const archived = (includeArchived: boolean) => (includeArchived ? { includeArchived: 'true' as const } : {});

export const listsApi = {
  /** A whole list; archived items only when asked for. */
  read: (list: ListName, includeArchived = false): Promise<CustomItem[]> => request(`GET ${base(list)}`, { query: archived(includeArchived) }),
};

/** The writes of Your lists, typed by the spec: add, rename, remove, archive and bring back. */
export const listWrites = {
  /** `requiresRakahCount`: other prayers only (whether logging one asks how many rakahs). */
  add: (list: ListName, body: { name: string; requiresRakahCount?: boolean }): WriteRequest => write(`POST ${base(list)}`, { body }),
  rename: (list: ListName, id: string, body: { name: string; requiresRakahCount?: boolean }): WriteRequest =>
    write(`PUT ${base(list)}/{id}`, { path: { id }, body }),
  remove: (list: ListName, id: string): WriteRequest => write(`DELETE ${base(list)}/{id}`, { path: { id } }),
  archive: (list: ListName, id: string): WriteRequest => write(`POST ${base(list)}/{id}/archive`, { path: { id } }),
  unarchive: (list: ListName, id: string): WriteRequest => write(`POST ${base(list)}/{id}/unarchive`, { path: { id } }),
};

/**
 * Query keys. `picker` is the key every log screen reads its choices under
 * (archived left out); `all` is this page's own copy with archived items, kept
 * under the same prefix so invalidating one list invalidates both.
 */
export const listKeys = {
  picker: (list: ListName) => ['customization', list] as const,
  all: (list: ListName) => ['customization', list, 'all'] as const,
};
