import type { QuranLog, ReferenceRow, Surah } from '@/api/worship';
import { dayHeading, type Day } from '@/features/shared/dates';
import { spanOf } from '@/quran/places';

/** The app's words for each activity (flows/06), in the order the chips show. */
export const ACTIVITY_WORDS: Record<string, string> = {
  RECITATION: 'Reading',
  MEMORIZATION: 'Memorising',
  REVISION: 'Revising',
  LISTENING: 'Listening',
  TAFSIR: 'Tafsir',
  TRANSLATION: 'Translation',
};
const ACTIVITY_ORDER = Object.keys(ACTIVITY_WORDS);

export function activityWord(type: Pick<ReferenceRow, 'name' | 'label'> | undefined): string {
  if (!type) return '';
  return ACTIVITY_WORDS[type.name] ?? type.label;
}

/** Activity types in the design's order; any the app doesn't know yet go last. */
export function orderedActivities(types: ReferenceRow[] | undefined): ReferenceRow[] {
  const rank = (t: ReferenceRow) => {
    const i = ACTIVITY_ORDER.indexOf(t.name);
    return i === -1 ? ACTIVITY_ORDER.length + t.sortOrder : i;
  };
  return [...(types ?? [])].sort((a, b) => rank(a) - rank(b));
}

export function versesText(n: number): string {
  return `${n} ${n === 1 ? 'verse' : 'verses'}`;
}

/** "Memorising · 30 verses · Juz 29" */
export function quranRowSubtitle(log: QuranLog, activity: ReferenceRow | undefined): string {
  const parts = [activityWord(activity ?? log.quranActivityType), versesText(log.versesCount)];
  if (log.juzzNumber) parts.push(`Juz ${log.juzzNumber}`);
  return parts.filter(Boolean).join(' · ');
}

/** "Al-Mulk 1 to 15" when it is known which verses, else "Al-Mulk". */
export function quranRowTitle(log: QuranLog): string {
  const span = spanOf(log.versesCount, log.fromVerse, log.toVerse);
  return span ? spanWords(log.surahName, span.from, span.to) : log.surahName;
}
/** "Al-Mulk 15", "Al-Mulk 1 to 15" */
export const spanWords = (surahName: string, from: number, to: number): string => (from === to ? `${surahName} ${from}` : `${surahName} ${from} to ${to}`);

/** "18 · Al-Kahf" for the Surah field. */
export function surahValue(s: Pick<Surah, 'number' | 'name'>): string {
  return `${s.number} · ${s.name}`;
}

/** "The Cave · 110 verses · Juz 15–16" in the surah list. */
export function surahMeta(s: Surah): string {
  // Kept together at the end of a line: a no-break space, and word joiners round the dash
  const juz = s.juzStart === s.juzEnd ? `Juz\u00A0${s.juzStart}` : `Juz\u00A0${s.juzStart}\u2060–\u2060${s.juzEnd}`;
  return `${s.meaning} · ${versesText(s.verseCount)} · ${juz}`;
}

/** Search by number ("67") or by name ("al-k", "kahf", "mulk"), ignoring case, dashes and apostrophes. */
export function searchSurahs(surahs: Surah[], query: string): Surah[] {
  const q = query.trim();
  if (!q) return surahs;
  if (/^\d+$/.test(q)) {
    const n = Number(q);
    return surahs.filter((s) => String(s.number).startsWith(q) || s.number === n);
  }
  const norm = (x: string) => x.toLowerCase().replace(/['’ʼ`\-\s]/g, '');
  const nq = norm(q);
  const bare = (x: string) => norm(x).replace(/^(al|an|ar|as|at|ad|az|ash|adh)/, '');
  return surahs.filter((s) => norm(s.name).includes(nq) || bare(s.name).startsWith(nq) || norm(s.meaning).includes(nq));
}

/** The client check before saving (the API also answers 422 VERSES_EXCEED_SURAH): "Al-Mulk has 30 verses". */
export function versesError(verses: number, surah: Surah | undefined): string | undefined {
  if (!surah || verses <= surah.verseCount) return undefined;
  return `${surah.name} has ${versesText(surah.verseCount)}`;
}

/** The juz a reading of this surah can be in. */
export function juzOptions(surah: Surah | undefined): number[] {
  if (!surah) return Array.from({ length: 30 }, (_, i) => i + 1);
  return Array.from({ length: surah.juzEnd - surah.juzStart + 1 }, (_, i) => surah.juzStart + i);
}

/** QR-Juz caption: "Al-Kahf runs across Juz 15 and 16. Pick the one you read in." */
export function juzCaption(surah: Surah | undefined): string {
  if (!surah) return 'Pick the juz you read in.';
  if (surah.juzStart === surah.juzEnd) return `${surah.name} is in Juz ${surah.juzStart}.`;
  const span =
    surah.juzEnd - surah.juzStart === 1 ? `Juz ${surah.juzStart} and ${surah.juzEnd}` : `Juz ${surah.juzStart} to ${surah.juzEnd}`;
  return `${surah.name} runs across ${span}. Pick the one you read in.`;
}

/** The juz suggested for a surah: where it starts. */
export function suggestedJuz(surah: Surah | undefined): number | null {
  return surah ? surah.juzStart : null;
}

/** Keeps a chosen juz only while it is inside the surah. */
export function juzFor(surah: Surah | undefined, juz: number | null): number | null {
  if (juz === null || !surah) return juz;
  return juz >= surah.juzStart && juz <= surah.juzEnd ? juz : suggestedJuz(surah);
}

/** Cumulative figures for the stat cards: verses and different surahs. They only ever grow. */
export function quranStats(logs: QuranLog[]): { verses: number; surahs: number } {
  return {
    verses: logs.reduce((n, l) => n + l.versesCount, 0),
    surahs: new Set(logs.map((l) => l.surahNumber)).size,
  };
}

export interface DayGroup<T> {
  day: Day;
  title: string;
  items: T[];
}

/** Logs grouped by day, newest day first, keeping the order within a day. */
export function groupByDay<T extends { date: string }>(logs: T[], now: Date = new Date()): DayGroup<T>[] {
  const groups = new Map<Day, T[]>();
  for (const log of logs) {
    const day = log.date.slice(0, 10);
    groups.set(day, [...(groups.get(day) ?? []), log]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([day, items]) => ({ day, title: dayHeading(day, now), items }));
}

/** "10 verses of Al-Kahf logged" (QR-Logged). */
export function quranToast(verses: number, surahName: string): string {
  return `${versesText(verses)} of ${surahName} logged`;
}

/** Compact number for a StatCard: 1,240. */
export function figure(n: number): string {
  return n.toLocaleString('en-GB');
}
