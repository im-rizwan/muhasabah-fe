/**
 * Growth tab: Study and skills (page 09) and Health (page 10).
 *
 * Shapes are taken from the backend source (track-your-life/src/modules),
 * since the generated schema has no response models for these lists. Log
 * dates come back as date-times at midnight UTC ("2026-12-14T00:00:00.000Z");
 * the day is the first 10 characters (`dayOf`).
 */
import { api } from './client';
import type { Paginated } from './types';

export type { Paginated };

export interface ListParams {
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

/** A row of one of the person's lists (built-ins and their own). */
export interface ListItem {
  id: string;
  name: string;
  isDefault: boolean;
  userId?: string | null;
  /** Set when archived: hidden from pickers, kept on old logs. */
  archivedAt?: string | null;
  /** How many of the person's logs use it. */
  usageCount?: number;
}

/** A fixed reference row (fitness intensities: LOW, MEDIUM, HIGH). */
export interface ReferenceRow {
  id: string;
  name: string;
  label: string;
  sortOrder: number;
}

export interface StudyLog {
  id: string;
  subjectId: string;
  subject?: ListItem;
  studyModeId: string;
  studyMode?: ListItem;
  durationMins: number;
  date: string;
  notes?: string | null;
}

/** A skill: no built-ins, only what the person adds. */
export interface Skill {
  id: string;
  name: string;
  archivedAt?: string | null;
  usageCount?: number;
}

export interface SkillTopic {
  id: string;
  skillId: string;
  name: string;
  /** true: To learn; false: Covered. */
  isPending: boolean;
  archivedAt?: string | null;
  usageCount?: number;
}

export interface SkillProgressLog {
  id: string;
  skillId: string;
  skill?: Skill;
  skillTopicId: string | null;
  skillTopic?: SkillTopic | null;
  /** 0, 25, 50, 75 or 100 from the app; any 0 to 100 from the API. */
  progress: number;
  date: string;
  notes?: string | null;
}

export interface SleepLog {
  id: string;
  /** UTC date-times ending in Z. */
  bedtime: string;
  wakeupTime: string;
  sleepQuality: number | null;
  /** The day they woke up. */
  date: string;
  notes?: string | null;
}

/** Units the API accepts for an amount of movement. */
export const FITNESS_UNITS = ['minutes', 'km', 'laps', 'steps', 'reps'] as const;
export type FitnessUnit = (typeof FITNESS_UNITS)[number];

export interface FitnessLog {
  id: string;
  fitnessActivityId: string;
  fitnessActivity?: ListItem;
  fitnessIntensityId: string | null;
  fitnessIntensity?: ReferenceRow | null;
  quantity: number;
  quantityUnit: FitnessUnit | null;
  date: string;
  notes?: string | null;
}

export interface NutritionLog {
  id: string;
  nutritionFoodId: string;
  nutritionFood?: ListItem;
  /** Free text, up to 50 characters. */
  quantity: string | null;
  date: string;
  notes?: string | null;
}

export interface FitrahLog {
  id: string;
  practices: { practiceId?: string; practice: ListItem }[];
  date: string;
  notes?: string | null;
}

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

const archived = (includeArchived: boolean) => (includeArchived ? { params: { includeArchived: true } } : undefined);

export const growthApi = {
  // Study
  studyLogs: (p: ListParams) => api.get<Paginated<StudyLog>>('/tracking/islamic-study', { params: p }),
  studySubjects: (includeArchived = false) => api.get<ListItem[]>('/customization/islamic-study-subjects', archived(includeArchived)),
  studyModes: (includeArchived = false) => api.get<ListItem[]>('/customization/study-modes', archived(includeArchived)),

  // Skills
  skills: (includeArchived = false) => api.get<Skill[]>('/customization/skills', archived(includeArchived)),
  // The contract's path has {skillId} in the middle, which the path check can't fill
  topics: (skillId: string, includeArchived = false) => api.get<SkillTopic[]>(topicPath(skillId) as never, archived(includeArchived)),
  skillLogs: (p: ListParams) => api.get<Paginated<SkillProgressLog>>('/tracking/skills', { params: p }),

  // Health
  sleepLogs: (p: ListParams) => api.get<Paginated<SleepLog>>('/tracking/sleep', { params: p }),
  fitnessLogs: (p: ListParams) => api.get<Paginated<FitnessLog>>('/tracking/fitness', { params: p }),
  nutritionLogs: (p: ListParams) => api.get<Paginated<NutritionLog>>('/tracking/nutrition', { params: p }),
  fitrahLogs: (p: ListParams) => api.get<Paginated<FitrahLog>>('/tracking/fitrah-practices', { params: p }),
  fitnessActivities: (includeArchived = false) => api.get<ListItem[]>('/customization/fitness-activities', archived(includeArchived)),
  nutritionFoods: (includeArchived = false) => api.get<ListItem[]>('/customization/nutrition-foods', archived(includeArchived)),
  fitrahPractices: (includeArchived = false) => api.get<ListItem[]>('/customization/fitrah-practices', archived(includeArchived)),
  fitnessIntensities: () => api.get<ReferenceRow[]>('/reference/fitness-intensities'),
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
