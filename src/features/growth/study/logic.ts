import type { StudyLog } from '@/api/growth';
import { dayOf } from '@/api/growth';
import { monthOf, today } from '@/features/shared/dates';
import { formatDuration } from '../shared/format';

/** Duration steps on the log sheet (flows/09: a stepper in 15 minute steps). */
export const STUDY_STEP = 15;
/** The API caps a study log at a day (422 above it). */
export const STUDY_MAX_MINS = 1440;
/** A new log starts here until there's an earlier one to follow. */
export const STUDY_DEFAULT_MINS = 30;

/** GR-Study's two cards: time studied this month, and how many subjects this year. */
export function studyStats(logs: StudyLog[], now: Date = new Date()): { monthMins: number; subjectsThisYear: number } {
  const t = today(now);
  const month = monthOf(t);
  const yearStart = `${t.slice(0, 4)}-01-01`;
  let monthMins = 0;
  const subjects = new Set<string>();
  for (const l of logs) {
    const d = dayOf(l.date);
    if (d > t) continue;
    if (monthOf(d) === month) monthMins += l.durationMins;
    if (d >= yearStart) subjects.add(l.subjectId);
  }
  return { monthMins, subjectsThisYear: subjects.size };
}

/** "With a teacher · 45 min" */
export function studySubtitle(modeName: string, mins: number): string {
  return modeName ? `${modeName} · ${formatDuration(mins)}` : formatDuration(mins);
}

/** "45 min of Tafsir logged" (GR-Study-logged). */
export function studyLoggedToast(mins: number, subjectName: string): string {
  return `${formatDuration(mins)} of ${subjectName} logged`;
}

/** Typed minutes ("90", " 45 ") as a whole number, or null when it isn't one. */
export function parseMinutes(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  return Number(t);
}
