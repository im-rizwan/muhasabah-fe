import { z } from 'zod';
import { routineUnit } from '@/api/schemas';
import type { PlanSize, RoutineKind } from '../record';
import { MOST_BETWEEN } from '../falls';
import { wrong } from './answers';
import * as is from './checks';

/** What can be asked of a habit: how much, on which days or how many times a week. */

const FIVE = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const;
export const MAX_TARGET = 100_000;

export const localId = z.string().trim().min(1).max(64);
export const uniqueIds = (rows: { id: string }[]) => new Set(rows.map((r) => r.id)).size === rows.length;
export const habitName = is.text(1, 80);
export const planFields = {
  unit: routineUnit,
  target: z.number().int().min(1).max(MAX_TARGET),
  days: z
    .array(z.number().int().min(0).max(6))
    .min(1, 'Choose at least one day')
    .max(7)
    .default([0, 1, 2, 3, 4, 5, 6])
    .transform((d) => [...new Set(d)].sort((a, b) => a - b)),
  prayers: z
    .array(z.enum(FIVE))
    .max(5)
    .default([])
    .transform((p) => FIVE.filter((x) => p.includes(x))),
  steps: z
    .array(z.object({ id: localId, name: habitName, count: z.number().int().min(1).max(MAX_TARGET), refId: is.id.nullable().default(null) }))
    .max(20)
    .refine(uniqueIds, 'Each step needs its own id')
    .default([]),
  perWeek: z.number().int().min(1).max(6).optional(),
  word: is.text(1, 24).optional(),
  every: z.object({ days: z.number().int().min(2).max(MOST_BETWEEN), from: is.day('from') }).optional(),
  month: z
    .object({
      of: z.enum(['ISLAMIC', 'CALENDAR']),
      on: z
        .array(z.number().int().min(1).max(31))
        .min(1, 'Choose at least one date')
        .transform((d) => [...new Set(d)].sort((a, b) => a - b)),
<<<<<<< HEAD
      not: z.array(z.string().regex(/^\d{1,2}\/\d{1,2}$/)).max(20).optional(),
=======
>>>>>>> feat/own-lists
    })
    .refine((m) => m.of === 'CALENDAR' || m.on.every((d) => d <= 30), 'An Islamic month has at most 30 days')
    .optional(),
};

export type Plan = PlanSize;
export const planOf = ({ unit, target, days, prayers, steps, perWeek, word, every, month }: Plan): Plan => ({ unit, target, days, prayers, steps, ...(perWeek ? { perWeek } : null), ...(word ? { word } : null), ...(every ? { every } : null), ...(month ? { month } : null) });
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

/** Makes a plan agree with itself: the prayers count by how many were chosen, a list by its steps. */
export function settled(kind: RoutineKind, asked: Plan): Plan {
  // So many times a week is on whichever days; and only a count is called by a word of its own
  const { word, every, month, ...rest } = planOf(asked);
  // Only one of these says when. An app that knows none of the last two goes by the days, and asks every day
  const when = rest.perWeek ? null : every ? { every } : month ? { month } : null;
  const plan: Plan = { ...rest, ...(rest.perWeek || when ? { days: EVERY_DAY } : null), ...when, ...(word && rest.unit === 'COUNT' ? { word } : null) };
  if (kind === 'PRAYERS') {
    if (!plan.prayers.length) throw wrong('Choose at least one prayer', 'ROUTINE_PRAYERS_REQUIRED');
    const { perWeek: _never, every: _nor, month: _this, ...daily } = plan;
    return { ...daily, days: plan.days, unit: 'PRAYERS', target: plan.prayers.length, steps: [] };
  }
  if (plan.unit === 'STEPS') {
    if (!plan.steps.length) throw wrong('Add at least one step', 'ROUTINE_STEPS_REQUIRED');
    return { ...plan, target: plan.steps.length, prayers: [] };
  }
  return { ...plan, prayers: [], steps: [] };
}

