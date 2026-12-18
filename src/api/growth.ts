/**
 * Growth tab: Study and skills (page 09) and Health (page 10).
 *
 * The answers' shapes are the response contract's (`schemas.ts`), checked
 * against the real backend. Log dates come back as date-times at midnight UTC
 * ("2026-12-14T00:00:00.000Z"); the day is the first 10 characters (`dayOf`).
 */
import { request } from './client';
import type { Query } from './contract';
import type { ListItem, Paginated } from './schemas';

export type {
  FitnessLog,
  FitnessUnit,
  FitrahLog,
  ListItem,
  NutritionLog,
  Paginated,
  ReferenceRow,
  Skill,
  SkillProgressLog,
  SkillTopic,
  SleepLog,
  StudyLog,
} from './schemas';
export { FITNESS_UNITS } from './schemas';

/** A tracking list's query: a date range and a page (the spec's, the same for every list). */
export type ListParams = NonNullable<Query<'GET /tracking/islamic-study'>>;

/** The day a log belongs to (YYYY-MM-DD). */
export function dayOf(date: string): string {
  return date.slice(0, 10);
}

/** The person's lists that Growth logs from, each with its path. */
export type GrowthListName = 'islamic-study-subjects' | 'study-modes' | 'fitness-activities' | 'nutrition-foods' | 'fitrah-practices';

export function listPath(list: GrowthListName, id?: string): string {
  return id ? `/customization/${list}/${id}` : `/customization/${list}`;
}

export const skillPath = (id?: string) => (id ? `/customization/skills/${id}` : '/customization/skills');
export const topicPath = (skillId: string, topicId?: string) =>
  topicId ? `/customization/skills/${skillId}/topics/${topicId}` : `/customization/skills/${skillId}/topics`;

/** Reads a whole date range (or everything, with no range), a page of 100 at a time (the API's largest). */
export async function readAll<T>(read: (p: ListParams) => Promise<Paginated<T>>, range: { startDate?: string; endDate?: string } = {}): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page += 1) {
    const res = await read({ ...range, page, limit: 100 });
    items.push(...res.items);
    if (page >= res.totalPages || res.items.length === 0) return items;
  }
}

const archived = (includeArchived: boolean) => (includeArchived ? { includeArchived: 'true' as const } : {});

export const growthApi = {
  // Study
  studyLogs: (p: ListParams) => request('GET /tracking/islamic-study', { query: p }),
  studySubjects: (includeArchived = false) => request('GET /customization/islamic-study-subjects', { query: archived(includeArchived) }),
  studyModes: (includeArchived = false) => request('GET /customization/study-modes', { query: archived(includeArchived) }),

  // Skills
  skills: (includeArchived = false) => request('GET /customization/skills', { query: archived(includeArchived) }),
  topics: (skillId: string, includeArchived = false) =>
    request('GET /customization/skills/{skillId}/topics', { path: { skillId }, query: archived(includeArchived) }),
  skillLogs: (p: ListParams) => request('GET /tracking/skills', { query: p }),

  // Health
  sleepLogs: (p: ListParams) => request('GET /tracking/sleep', { query: p }),
  fitnessLogs: (p: ListParams) => request('GET /tracking/fitness', { query: p }),
  nutritionLogs: (p: ListParams) => request('GET /tracking/nutrition', { query: p }),
  fitrahLogs: (p: ListParams) => request('GET /tracking/fitrah-practices', { query: p }),
  fitnessActivities: (includeArchived = false) => request('GET /customization/fitness-activities', { query: archived(includeArchived) }),
  nutritionFoods: (includeArchived = false) => request('GET /customization/nutrition-foods', { query: archived(includeArchived) }),
  fitrahPractices: (includeArchived = false) => request('GET /customization/fitrah-practices', { query: archived(includeArchived) }),
  fitnessIntensities: () => request('GET /reference/fitness-intensities'),
};

/** Reads one of the lists by name (the add sheet's conflict handler). */
export function readGrowthList(list: GrowthListName, includeArchived = false): Promise<ListItem[]> {
  switch (list) {
    case 'islamic-study-subjects':
      return growthApi.studySubjects(includeArchived);
    case 'study-modes':
      return growthApi.studyModes(includeArchived);
    case 'fitness-activities':
      return growthApi.fitnessActivities(includeArchived);
    case 'nutrition-foods':
      return growthApi.nutritionFoods(includeArchived);
    case 'fitrah-practices':
      return growthApi.fitrahPractices(includeArchived);
  }
}

/**
 * Query keys. The "recent" lists hold the past year of logs (the oldest day a
 * log can have), worked out when they are read, so their keys stay the same
 * from day to day and a write can update them without knowing the range.
 */
export const studyKeys = {
  all: ['study'] as const,
  recent: ['study', 'recent'] as const,
};

export const skillKeys = {
  all: ['skills'] as const,
  /** Every progress entry (a self check now and then, so a short list). */
  progress: ['skills', 'progress'] as const,
  /** The skills, archived ones included (so an archived name can be brought back). */
  list: ['customization', 'skills'] as const,
  topics: (skillId: string) => ['customization', 'skills', skillId, 'topics'] as const,
};

export const healthKeys = {
  all: ['health'] as const,
  sleep: ['health', 'sleep', 'recent'] as const,
  fitness: ['health', 'fitness', 'recent'] as const,
  nutrition: ['health', 'nutrition', 'recent'] as const,
  fitrah: ['health', 'fitrah', 'recent'] as const,
  /** Every night ever logged (the list's total). */
  nights: ['health', 'sleep', 'total'] as const,
  intensities: ['reference', 'fitness-intensities'] as const,
};

export const growthListKeys = {
  /** One of the person's lists, as the pickers show it (archived left out). Same key as Worship's lists. */
  list: (list: GrowthListName) => ['customization', list] as const,
};

/** Today's day summary (GET /tracking/summary?date=), refreshed by every write here. */
export const summaryKey = (date: string) => ['tracking', 'summary', date] as const;
