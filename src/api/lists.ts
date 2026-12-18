import { api } from './client';
import type { ApiPath } from './types';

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

/** An item of any of the lists. Other prayers also have requiresRakahCount; dhikr built-ins have arabicText. */
export interface CustomItem {
  id: string;
  name: string;
  isDefault?: boolean;
  userId?: string | null;
  archivedAt?: string | null;
  /** How many of the person's logs use it. */
  usageCount?: number;
  requiresRakahCount?: boolean;
}

export const itemPath = (list: ListName, id?: string) => (id ? `/customization/${list}/${id}` : `/customization/${list}`);

export const listsApi = {
  /** A whole list; archived items only when asked for. */
  read: (list: ListName, includeArchived = false) =>
    api.get<CustomItem[]>(itemPath(list) as ApiPath, includeArchived ? { params: { includeArchived: true } } : undefined),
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
