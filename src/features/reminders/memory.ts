import type { RoutineCalendar, RoutineEntry } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import type { Day } from '@/features/shared/dates';
import type { KeyValueStorage } from '@/services/kv-storage';
import { personalStorage } from '@/services/personal';
import type { PlanInput } from './plan';

/**
 * What the reminders need while the app's screens aren't running: the last
 * thing each plan was made from, habits left for today, and what each answer
 * became (for its Undo). By account, on this phone only.
 */
let storage: KeyValueStorage | null = null;
const store = () => (storage ??= personalStorage('reminders'));

function read<T>(key: string): T | null {
  try {
    const raw = store().getString(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
const write = (key: string, value: unknown) => store().set(key, JSON.stringify(value));

/** What the plan is made from, but for the clock and the settings. `today` is the day it names, which may be over by now. */
export type Basis = Pick<PlanInput, 'place' | 'config' | 'times' | 'routine' | 'today' | 'own' | 'places'> & { done: string[]; excusedDays?: RoutineCalendar['excused'] };

/** What an answer was saved as. */
export type SavedAnswer =
  | { tap: string; kind: 'prayer'; date: Day; clientId: string }
  | { tap: string; kind: 'prayers'; date: Day; clientIds: string[] }
  /** Nothing to take back by itself: only known by its tap. */
  | { tap: string; kind: 'place' | 'level'; date: Day }
  | { tap: string; kind: 'habits'; date: Day; items: { id: string; amount: number; steps: string[] }[] }
  /** So much was added to what the day had. */
  | { tap: string; kind: 'part'; date: Day; id: string; n: number }
  | { tap: string; kind: 'own'; date: Day; items: { id: string; clientId: string }[] };
const ANSWERS_KEPT = 30;

export const memory = {
  basis: (userId: string) => read<Basis>(`basis.${userId}`),
  setBasis: (userId: string, basis: Basis) => write(`basis.${userId}`, basis),
  /** An answer settles these, or its Undo opens them again. */
  settle: (userId: string, keys: readonly string[], done: boolean) => {
    const basis = memory.basis(userId);
    if (!basis) return;
    const rest = basis.done.filter((key) => !keys.includes(key));
    memory.setBasis(userId, { ...basis, done: done ? [...rest, ...keys] : rest });
  },
  /** What a day has of a habit after an answer. With the app closed nothing else knows it, and the next answer adds to it. */
  setEntry: (userId: string, entry: RoutineEntry) => {
    const basis = memory.basis(userId);
    if (!basis || (basis.today && basis.today.date > entry.date)) return;
    const today = basis.today?.date === entry.date ? basis.today : nothingOn(entry.date);
    memory.setBasis(userId, { ...basis, today: { ...today, routine: [...(today.routine ?? []).filter((e) => e.itemId !== entry.itemId), entry] } });
  },

  /** Of the last two days; older ones mean nothing any more. */
  skipped: (userId: string, since: Day) => (read<string[]>(`skipped.${userId}`) ?? []).filter((key) => key.slice(0, 10) >= since),
  skip: (userId: string, keys: readonly string[], since: Day) => write(`skipped.${userId}`, [...new Set([...memory.skipped(userId, since), ...keys])]),

  answers: (userId: string) => read<SavedAnswer[]>(`answers.${userId}`) ?? [],
  addAnswer: (userId: string, answer: SavedAnswer) => write(`answers.${userId}`, [...memory.answers(userId), answer].slice(-ANSWERS_KEPT)),
  dropAnswer: (userId: string, tap: string) => write(`answers.${userId}`, memory.answers(userId).filter((a) => a.tap !== tap)),
};

/** A day the app hasn't been opened on. */
const nothingOn = (date: Day): DaySummary => ({ date, dailyPrayers: [], otherPrayers: [], quran: [], dhikr: [], fasting: [], charity: [], islamicStudy: [], skills: [], fitness: [], nutrition: [], sleep: [], fitrahPractices: [], tasks: [], intentions: [], routine: [], own: [] });
