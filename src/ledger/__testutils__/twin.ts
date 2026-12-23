import fs from 'fs';
import type { Goal } from '@/api/routine';
import type { RangeInsights } from '@/api/rhythm';
import type { GoalPlan } from '../goals';
import type { Book } from '../insights';
import type { DayRecord, HabitPlan, HoldPlan, Named, SkillPlan } from '../record';

/** A made-up person, and what the server of 22 December 2026 (d94ec5c) answered about them. */
export interface Twin {
  seed: number;
  today: string;
  /** The last day the server counted a goal to. */
  latest: string;
  book: { days: Record<string, DayRecord>; names: Named[]; habits: HabitPlan[]; skills: SkillPlan[]; holds: HoldPlan[]; goals: GoalPlan[] };
  answers: { start: string; end: string; today: string | null; insights: RangeInsights }[];
  goals: Goal[];
}

export const readTwins = (dir: string): Twin[] =>
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')) as Twin);

/** The person's own records as a book to count from. */
export function bookOf({ book }: Pick<Twin, 'book'>): Book {
  const names = new Map(book.names.map((n) => [n.id, n]));
  const days = Object.keys(book.days).sort();
  return {
    day: (d) => book.days[d],
    named: (id) => names.get(id),
    surahName: (n) => `Surah ${n}`,
    habits: book.habits,
    skills: book.skills,
    holds: book.holds,
    progressBefore: (skill, day) => {
      const entries = days.filter((d) => d < day).flatMap((d) => (book.days[d]!.skills ?? []).filter((s) => s.skill === skill).sort((a, b) => a.at - b.at));
      return entries[entries.length - 1]?.progress ?? null;
    },
  };
}
