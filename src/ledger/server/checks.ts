import { z } from 'zod';

/** What a request may hold: the server's own checks (its dto files), so the app refuses what it refused. */

const DAY_MS = 86_400_000;
const dayAt = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** The same date some years away, in UTC as the server counts. */
const yearsFrom = (now: number, years: number) => {
  const date = new Date(now);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  return date.getTime();
};

export const isDay = (value: string): boolean => {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00.000Z`) : NaN;
  const year = Number(value.slice(0, 4));
  return !Number.isNaN(at) && dayAt(at) === value && year >= 1900 && year <= 2100;
};
export const day = (name = 'Date') =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { message: `${name} must be in YYYY-MM-DD format`, abort: true })
    .refine(isDay, `${name} is not a real calendar date`);
const dayWithin = (from: (now: number) => number, to: (now: number) => number, message: string) => day().refine((d) => d >= dayAt(from(Date.now())) && d <= dayAt(to(Date.now())), message);

/** A day something was done on: up to a year back. One day of room ahead, for time zones ahead of UTC. */
export const loggedDay = dayWithin((now) => yearsFrom(now, -1), (now) => now + DAY_MS, 'Date must be between 1 year ago and today');
/** The day a change to a routine starts on: also the day after. */
export const changeDay = dayWithin((now) => yearsFrom(now, -1), (now) => now + 2 * DAY_MS, 'Date must be between 1 year ago and tomorrow');
export const taskDay = dayWithin((now) => yearsFrom(now, -1), (now) => yearsFrom(now, 1) + DAY_MS, 'Date must be between 1 year ago and 1 year ahead');
export const pastDay = (name: string) => day(name).refine((d) => d >= '2000-01-01' && d <= dayAt(Date.now() + DAY_MS), `${name} cannot be in the future`);
export const birthDay = day('birthDate').refine((d) => d <= dayAt(yearsFrom(Date.now(), -13) + DAY_MS) && d > dayAt(yearsFrom(Date.now(), -121)), 'Age must be between 13 and 120');

/** An id: the server's own kind, or a built-in item's or a fixed choice's (catalogue.ts). */
export const id = z.string().regex(/^([cC][^\s-]{8,}|[a-z]+\.[a-z-]+|[A-Z_]+)$/, 'Invalid ID format');
export const text = (min = 1, max = 255) =>
  z
    .string()
    .trim()
    .min(min, `Must be at least ${min} character(s)`)
    .max(max, `Must be at most ${max} characters`)
    .transform((v) => v.replace(/\s+/g, ' '));

export const page = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  startDate: day('startDate').optional(),
  endDate: day('endDate').optional(),
});
export const withId = z.object({ id });
export const notes = z.string().max(500);

const MOST_DAYS = 366;
const daysApart = (q: { startDate: string; endDate: string }) => (Date.parse(q.endDate) - Date.parse(q.startDate)) / DAY_MS;
const rangeFields = { startDate: day('startDate'), endDate: day('endDate') };
const inOrder = { message: 'endDate must be on or after startDate', path: ['endDate'] };
const notTooLong = { message: `The range can be at most ${MOST_DAYS} days`, path: ['endDate'] };
export const range = z
  .object(rangeFields)
  .refine((q) => daysApart(q) >= 0, inOrder)
  .refine((q) => daysApart(q) < MOST_DAYS, notTooLong);
export const insightRange = z
  .object({ ...rangeFields, today: day('today').optional() })
  .refine((q) => daysApart(q) >= 0, inOrder)
  .refine((q) => daysApart(q) < MOST_DAYS, notTooLong);
