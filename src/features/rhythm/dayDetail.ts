import type { DaySummary } from '@/api/tracking-summary';
import { creditDay } from '@/features/routine/credit';
import type { RoutineItem } from '@/api/routine';
import { progressWords } from '@/features/routine/logic';
import type { Day } from './dates';
import { isMasjid, PRAYER_WORDS } from './reports';
import { andList } from './shades';

const FIVE = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const;
const slotOf = (name: string) => (name === 'JUMMAH' ? 'ZUHR' : name);

/** The five prayers of a day too old to change, in a line: "All five · 2 at the masjid"; null when none were logged. */
export function prayersLine(summary: DaySummary, isMissed: (statusId: string) => boolean): string | null {
  const logged = summary.dailyPrayers.filter((p) => !(p.prayerStatus?.name === 'MISSED' || isMissed(p.prayerStatusId)));
  const slots = new Set(logged.map((p) => slotOf(p.prayerName)));
  if (slots.size === 0) return null;
  const jumuah = logged.some((p) => p.prayerName === 'JUMMAH');
  const names = slots.size === 5 ? 'All five' : andList(FIVE.filter((s) => slots.has(s)).map((s) => (s === 'ZUHR' && jumuah ? PRAYER_WORDS.JUMMAH! : PRAYER_WORDS[s]!)));
  const masjid = logged.filter((p) => isMasjid(p.prayerLocation)).length;
  return masjid > 0 ? `${names} · ${masjid} at the masjid` : names;
}

/** The routine on a day too old to change: what was done of it, in words. */
export function routineLines(items: readonly RoutineItem[], day: Day, summary: DaySummary): { id: string; title: string; words: string }[] {
  return items.flatMap((item) => {
    if (item.kind === 'PRAYERS') return [];
    const credit = creditDay(item, day, summary);
    return credit && credit.amount > 0 ? [{ id: item.id, title: item.name, words: progressWords(credit) ?? 'Done' }] : [];
  });
}
