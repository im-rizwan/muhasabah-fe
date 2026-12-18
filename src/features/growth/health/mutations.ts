import { healthKeys, type FitnessLog, type FitnessUnit, type FitrahLog, type NutritionLog, type ReferenceRow, type SleepLog } from '@/api/growth';
import { defineLogMutations, listItemRef, type LogVarsBase } from '../shared/logMutations';

// The activity, food and practice ids are in each log's body, so the outbox keeps a
// log behind a held write to its item (an add made offline, an unarchive): ARCHITECTURE, Ordering.

// ── Sleep ──────────────────────────────────────────────────────────────────────

export interface SleepVars extends LogVarsBase {
  /** UTC date-times. */
  bedtime: string;
  wakeupTime: string;
  sleepQuality: number | null;
}

/**
 * HL-Log-sleep, HL-Sleep-edit. The night is filed under the day they woke up
 * (`date`). A night that overlaps another is refused (409 SLEEP_OVERLAP): the
 * sheet checks first, and a clash from another device is rolled back.
 */
export const sleepMutations = defineLogMutations<SleepVars, SleepLog, '/tracking/sleep'>({
  key: 'growth.sleep',
  path: '/tracking/sleep',
  listKey: healthKeys.sleep,
  createBody: (v) => ({ bedtime: v.bedtime, wakeupTime: v.wakeupTime, sleepQuality: v.sleepQuality ?? undefined }),
  updateBody: (v) => ({ bedtime: v.bedtime, wakeupTime: v.wakeupTime, sleepQuality: v.sleepQuality }),
  row: (v, id) => ({
    id,
    bedtime: v.bedtime,
    wakeupTime: v.wakeupTime,
    sleepQuality: v.sleepQuality,
    date: `${v.date}T00:00:00.000Z`,
    notes: v.notes,
  }),
  alsoInvalidate: [healthKeys.nights],
});

// ── Movement ───────────────────────────────────────────────────────────────────

export interface MoveVars extends LogVarsBase {
  fitnessActivityId: string;
  activityName: string;
  intensity: ReferenceRow | null;
  quantity: number;
  quantityUnit: FitnessUnit;
}

export const moveMutations = defineLogMutations<MoveVars, FitnessLog, '/tracking/fitness'>({
  key: 'growth.fitness',
  path: '/tracking/fitness',
  listKey: healthKeys.fitness,
  createBody: (v) => ({
    fitnessActivityId: v.fitnessActivityId,
    fitnessIntensityId: v.intensity?.id ?? undefined,
    quantity: v.quantity,
    quantityUnit: v.quantityUnit,
  }),
  updateBody: (v) => ({
    fitnessActivityId: v.fitnessActivityId,
    fitnessIntensityId: v.intensity?.id ?? null,
    quantity: v.quantity,
    quantityUnit: v.quantityUnit,
  }),
  row: (v, id) => ({
    id,
    fitnessActivityId: v.fitnessActivityId,
    fitnessActivity: { id: v.fitnessActivityId, name: v.activityName, isDefault: false },
    fitnessIntensityId: v.intensity?.id ?? null,
    fitnessIntensity: v.intensity,
    quantity: v.quantity,
    quantityUnit: v.quantityUnit,
    date: `${v.date}T00:00:00.000Z`,
    notes: v.notes,
  }),
  items: (v) => [listItemRef('fitness-activities', v.fitnessActivityId)],
});

// ── Food ───────────────────────────────────────────────────────────────────────

export interface FoodVars extends LogVarsBase {
  nutritionFoodId: string;
  foodName: string;
  /** Free text, up to 50 characters, or null. */
  quantity: string | null;
}

export const foodMutations = defineLogMutations<FoodVars, NutritionLog, '/tracking/nutrition'>({
  key: 'growth.nutrition',
  path: '/tracking/nutrition',
  listKey: healthKeys.nutrition,
  createBody: (v) => ({ nutritionFoodId: v.nutritionFoodId, quantity: v.quantity ?? undefined }),
  updateBody: (v) => ({ nutritionFoodId: v.nutritionFoodId, quantity: v.quantity }),
  row: (v, id) => ({
    id,
    nutritionFoodId: v.nutritionFoodId,
    nutritionFood: { id: v.nutritionFoodId, name: v.foodName, isDefault: false },
    quantity: v.quantity,
    date: `${v.date}T00:00:00.000Z`,
    notes: v.notes,
  }),
  items: (v) => [listItemRef('nutrition-foods', v.nutritionFoodId)],
});

// ── Fitrah ─────────────────────────────────────────────────────────────────────

export interface FitrahVars extends LogVarsBase {
  /** Several at once, by id (the API takes ids). */
  practices: { id: string; name: string }[];
}

export const fitrahMutations = defineLogMutations<FitrahVars, FitrahLog, '/tracking/fitrah-practices'>({
  key: 'growth.fitrah',
  path: '/tracking/fitrah-practices',
  listKey: healthKeys.fitrah,
  createBody: (v) => ({ practices: v.practices.map((p) => p.id) }),
  updateBody: (v) => ({ practices: v.practices.map((p) => p.id) }),
  row: (v, id) => ({
    id,
    practices: v.practices.map((p) => ({ practiceId: p.id, practice: { id: p.id, name: p.name, isDefault: false } })),
    date: `${v.date}T00:00:00.000Z`,
    notes: v.notes,
  }),
  // Several at once: every archived one comes back, so a second refusal can't drop the log
  items: (v) => v.practices.map((p) => listItemRef('fitrah-practices', p.id)),
});
