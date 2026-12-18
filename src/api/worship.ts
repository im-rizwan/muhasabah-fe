/**
 * Worship tab: other prayers, Quran, dhikr, fasts and giving. The five daily
 * prayers are Today's (`tracking-prayers.ts`): Worship › Salah shows its SalahDay.
 *
 * Shapes are taken from the backend source (track-your-life/src/modules), since
 * the generated schema has no response models for these lists. Log dates come
 * back as date-times at midnight UTC ("2026-12-14T00:00:00.000Z"); the day is
 * the first 10 characters (see `dayOf`).
 */
import { api } from './client';

/** Every /tracking list: `{ items, total, page, totalPages, limit }`, newest first, 100 a page at most. */
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
  limit: number;
}

export interface ListParams {
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

/** A fixed reference row: Quran activity types. */
export interface ReferenceRow {
  id: string;
  /** API value, e.g. PRAYED_ON_TIME, RECITATION. */
  name: string;
  label: string;
  sortOrder: number;
}

/** A row of one of the person's lists (built-ins and their own). */
export interface ListItem {
  id: string;
  name: string;
  isDefault: boolean;
  userId?: string | null;
  isActive?: boolean;
  /** Set when archived: hidden from pickers, kept on old logs. */
  archivedAt?: string | null;
  usageCount?: number;
}

export interface OtherPrayerType extends ListItem {
  requiresRakahCount: boolean;
}

export interface DhikrType extends ListItem {
  /** Arabic shown on the counter, from the API; null for items people add. */
  arabicText?: string | null;
}

export type FastingType = ListItem;
export type CharityType = ListItem;

export interface OtherPrayerLog {
  id: string;
  otherPrayerTypeId: string;
  otherPrayerType?: OtherPrayerType;
  rakahs: number | null;
  date: string;
  notes?: string | null;
}

export interface QuranLog {
  id: string;
  surahNumber: number;
  /** Filled by the server from surahNumber. */
  surahName: string;
  quranActivityTypeId: string;
  quranActivityType?: ReferenceRow;
  versesCount: number;
  juzzNumber: number | null;
  date: string;
  notes?: string | null;
}

export interface DhikrLog {
  id: string;
  dhikrTypeId: string;
  dhikrType?: DhikrType;
  count: number;
  date: string;
  notes?: string | null;
}

export interface FastingLog {
  id: string;
  fastingTypeId: string;
  fastingType?: FastingType;
  date: string;
  notes?: string | null;
}

export interface CharityLog {
  id: string;
  charityTypeId: string;
  charityType?: CharityType;
  date: string;
  notes?: string | null;
}

export interface Surah {
  number: number;
  name: string;
  arabicName: string;
  meaning: string;
  verseCount: number;
  juzStart: number;
  juzEnd: number;
}

/** The day a log belongs to (YYYY-MM-DD). */
export function dayOf(date: string): string {
  return date.slice(0, 10);
}

/** Lists of the person's items, each with its path. */
export type ListName = 'other-prayer-types' | 'dhikr-types' | 'fasting-types' | 'charity-types';

const listPath = {
  'other-prayer-types': '/customization/other-prayer-types',
  'dhikr-types': '/customization/dhikr-types',
  'fasting-types': '/customization/fasting-types',
  'charity-types': '/customization/charity-types',
} as const;

export function customizationPath(list: ListName, id?: string): string {
  return id ? `${listPath[list]}/${id}` : listPath[list];
}

/** Reads a whole date range, a page of 100 at a time (the API's largest). */
export async function readAll<T>(read: (p: ListParams) => Promise<Paginated<T>>, range: { startDate: string; endDate: string }): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page += 1) {
    const res = await read({ ...range, page, limit: 100 });
    items.push(...res.items);
    if (page >= res.totalPages || res.items.length === 0) return items;
  }
}

export const worshipApi = {
  // Other prayers
  otherPrayers: (p: ListParams) => api.get<Paginated<OtherPrayerLog>>('/tracking/prayers/other', { params: p }),

  // Quran
  quranLogs: (p: ListParams) => api.get<Paginated<QuranLog>>('/tracking/quran', { params: p }),
  surahs: () => api.get<Surah[]>('/reference/surahs'),
  quranActivityTypes: () => api.get<ReferenceRow[]>('/reference/quran-activity-types'),

  // Dhikr
  dhikrLogs: (p: ListParams) => api.get<Paginated<DhikrLog>>('/tracking/dhikr', { params: p }),

  // Fasts and giving
  fastingLogs: (p: ListParams) => api.get<Paginated<FastingLog>>('/tracking/fasting', { params: p }),
  charityLogs: (p: ListParams) => api.get<Paginated<CharityLog>>('/tracking/charity', { params: p }),

  // The person's lists; archived items are left out unless asked for
  otherPrayerTypes: (includeArchived = false) =>
    api.get<OtherPrayerType[]>('/customization/other-prayer-types', { params: includeArchived ? { includeArchived: true } : undefined }),
  dhikrTypes: (includeArchived = false) =>
    api.get<DhikrType[]>('/customization/dhikr-types', { params: includeArchived ? { includeArchived: true } : undefined }),
  fastingTypes: (includeArchived = false) =>
    api.get<FastingType[]>('/customization/fasting-types', { params: includeArchived ? { includeArchived: true } : undefined }),
  charityTypes: (includeArchived = false) =>
    api.get<CharityType[]>('/customization/charity-types', { params: includeArchived ? { includeArchived: true } : undefined }),
};

/** Reads one of the lists by name (used by conflict handlers). */
export function readList(list: ListName, includeArchived = false): Promise<ListItem[]> {
  switch (list) {
    case 'other-prayer-types':
      return worshipApi.otherPrayerTypes(includeArchived);
    case 'dhikr-types':
      return worshipApi.dhikrTypes(includeArchived);
    case 'fasting-types':
      return worshipApi.fastingTypes(includeArchived);
    case 'charity-types':
      return worshipApi.charityTypes(includeArchived);
  }
}

/** Query keys. Invalidating a prefix refreshes everything under it. */
export const prayerKeys = {
  all: ['prayers'] as const,
  /** A day's other prayers. (Its five daily prayers: `trackingPrayerKeys.daily`, under the same prefix.) */
  other: (date: string) => ['prayers', 'other', date] as const,
};

export const quranKeys = {
  all: ['quran'] as const,
  /** Logs between two days (a month of history, or a Hijri month for the stats). */
  range: (startDate: string, endDate: string) => ['quran', 'range', startDate, endDate] as const,
  /** How many readings a range holds (the list's total). */
  count: (startDate: string, endDate: string) => ['quran', 'count', startDate, endDate] as const,
  surahs: ['reference', 'surahs'] as const,
  activityTypes: ['reference', 'quran-activity-types'] as const,
};

export const dhikrKeys = {
  all: ['dhikr'] as const,
  day: (date: string) => ['dhikr', 'day', date] as const,
};

export const fastingKeys = {
  all: ['fasting'] as const,
  range: (startDate: string, endDate: string) => ['fasting', 'range', startDate, endDate] as const,
  /** How many logs a range holds (the list's total). */
  count: (startDate: string, endDate: string) => ['fasting', 'count', startDate, endDate] as const,
  /** The logs on one day, for the "already a fast on this day" check. */
  day: (date: string) => ['fasting', 'day', date] as const,
};

export const charityKeys = {
  all: ['charity'] as const,
  range: (startDate: string, endDate: string) => ['charity', 'range', startDate, endDate] as const,
  count: (startDate: string, endDate: string) => ['charity', 'count', startDate, endDate] as const,
};

export const listKeys = {
  /** One of the person's lists, as the pickers show it (archived left out). */
  list: (list: ListName) => ['customization', list] as const,
};

/** Today's day summary (GET /tracking/summary?date=), refreshed by every write here. */
export const summaryKey = (date: string) => ['tracking', 'summary', date] as const;
