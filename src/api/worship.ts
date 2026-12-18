/**
 * Worship tab: other prayers, Quran, dhikr, fasts and giving. The five daily
 * prayers are Today's (`tracking-prayers.ts`): Worship › Salah shows its SalahDay.
 *
 * The answers' shapes are the response contract's (`schemas.ts`), checked
 * against the real backend. Log dates come back as date-times at midnight UTC
 * ("2026-12-14T00:00:00.000Z"); the day is the first 10 characters (see `dayOf`).
 */
import { request } from './client';
import type { Query } from './contract';
import type { ListItem, Paginated } from './schemas';

export type {
  CharityLog,
  DhikrLog,
  DhikrType,
  FastingLog,
  ListItem,
  OtherPrayerLog,
  OtherPrayerType,
  Paginated,
  QuranLog,
  ReferenceRow,
  Surah,
} from './schemas';
export type FastingType = ListItem;
export type CharityType = ListItem;

/** A tracking list's query: a date range and a page (the spec's, the same for every list). */
export type ListParams = NonNullable<Query<'GET /tracking/quran'>>;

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

const archived = (includeArchived: boolean) => (includeArchived ? { includeArchived: 'true' as const } : {});

export const worshipApi = {
  // Other prayers
  otherPrayers: (p: ListParams) => request('GET /tracking/prayers/other', { query: p }),

  // Quran
  quranLogs: (p: ListParams) => request('GET /tracking/quran', { query: p }),
  surahs: () => request('GET /reference/surahs'),
  quranActivityTypes: () => request('GET /reference/quran-activity-types'),

  // Dhikr
  dhikrLogs: (p: ListParams) => request('GET /tracking/dhikr', { query: p }),

  // Fasts and giving
  fastingLogs: (p: ListParams) => request('GET /tracking/fasting', { query: p }),
  charityLogs: (p: ListParams) => request('GET /tracking/charity', { query: p }),

  // The person's lists; archived items are left out unless asked for
  otherPrayerTypes: (includeArchived = false) => request('GET /customization/other-prayer-types', { query: archived(includeArchived) }),
  dhikrTypes: (includeArchived = false) => request('GET /customization/dhikr-types', { query: archived(includeArchived) }),
  fastingTypes: (includeArchived = false) => request('GET /customization/fasting-types', { query: archived(includeArchived) }),
  charityTypes: (includeArchived = false) => request('GET /customization/charity-types', { query: archived(includeArchived) }),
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
