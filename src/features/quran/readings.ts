import type { RoutineItem } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { toast } from '@/components/ui/Toast';
import { routineOn } from '@/features/routine/logic';
import { today, type Day } from '@/features/shared/dates';
import { clearQuran, logQuran } from '@/features/worship/mutations';
import { spanWords } from '@/features/worship/quran';
import { surah as surahOf } from '@/ledger/catalogue';
import { indexOf, juzOf, pageOf, verseAt, versesIn } from '@/quran/places';
import { outbox } from '@/sync';

/** One surah's part of what was read. */
export interface Span {
  surah: number;
  from: number;
  to: number;
}

/** What was read, by surah: a reading over two surahs is two entries, as it always was. */
export function spansOf(from: number, to: number): Span[] {
  const spans: Span[] = [];
  for (let at = from; at <= to; ) {
    const { surah, verse } = verseAt(at);
    const last = Math.min(to, indexOf({ surah, verse: versesIn(surah) }));
    spans.push({ surah, from: verse, to: verseAt(last).verse });
    at = last + 1;
  }
  return spans;
}

const name = (surah: number) => surahOf(surah)!.name;
/** "Al-Mulk 1 to 15", "Al-Mulk 15", "Al-Mulk 28 to Al-Qalam 7" */
export function readingWords(from: number, to: number): string {
  const [a, b] = [verseAt(from), verseAt(to)];
  if (from === to) return `${name(a.surah)} ${a.verse}`;
  return a.surah === b.surah ? spanWords(name(a.surah), a.verse, b.verse) : `${name(a.surah)} ${a.verse} to ${name(b.surah)} ${b.verse}`;
}

/** "on page 562", "on pages 562 and 563", "on pages 562 to 570" */
export function pagesWords(from: number, to: number): string {
  const [a, b] = [pageOf(verseAt(from)), pageOf(verseAt(to))];
  return a === b ? `on page ${a}` : `on pages ${a} ${b === a + 1 ? 'and' : 'to'} ${b}`;
}

/** What of today's routine these verses finish: "Quran, one page a day". */
export function ticks(items: readonly RoutineItem[] | undefined, day: Day, summary: DaySummary | undefined, spans: readonly Span[]): string[] {
  if (!summary) return [];
  const more = spans.map((s, i) => ({ id: `new${i}`, surahName: '', surahNumber: s.surah, versesCount: s.to - s.from + 1, fromVerse: s.from, toVerse: s.to }));
  const after = routineOn(items, day, { ...summary, quran: [...summary.quran, ...more] });
  const open = new Set(routineOn(items, day, summary).filter((r) => !r.credit.kept).map((r) => r.item.id));
  return after.filter((r) => r.item.kind === 'QURAN' && r.credit.kept && open.has(r.item.id)).map((r) => r.item.name);
}

/** Logs what was read, today, with one Undo for all of it. `how` is an activity's id. */
export function logReading(from: number, to: number, how: string, day: Day = today()): void {
  const made = spansOf(from, to).map(
    (s) =>
      outbox.enqueue(logQuran, {
        date: day, surahNumber: s.surah, surahName: name(s.surah), quranActivityTypeId: how, versesCount: s.to - s.from + 1, fromVerse: s.from, toVerse: s.to, juzzNumber: juzOf({ surah: s.surah, verse: s.from }),
      }).clientId
  );
  toast.show({ message: `${readingWords(from, to)} logged`, action: 'Undo', onAction: () => made.forEach((id) => outbox.enqueue(clearQuran, { id, date: day })) });
}
