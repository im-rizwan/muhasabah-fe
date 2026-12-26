import type { RangeInsights } from '@/api/schemas';
import type { Day } from '@/features/shared/dates';
import type { DayRecord, OwnListRecord } from './record';

/** So many of the words someone wrote are shown with a report. */
const MOST_WORDS = 20;
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/**
 * What the person's own lists hold in a range of days. It is only what was
 * logged, never what wasn't, and it stands beside every other number: nothing
 * here is in the areas, the routine or a goal, and nothing of those is here.
 */
export function ownInsights(lists: readonly OwnListRecord[], days: readonly Day[], recordOf: (day: Day) => DayRecord | undefined): Pick<RangeInsights, 'own'> | null {
  if (!lists.length) return null;
  type Row = NonNullable<RangeInsights['own']>[number]['items'][number];
  const rows = new Map<string, Row>();
  const kinds = new Map(lists.flatMap((l) => l.items.map((i) => [i.id, i] as const)));
  for (const date of days) {
    for (const e of [...(recordOf(date)?.own ?? [])].sort((a, b) => a.at - b.at)) {
      const item = kinds.get(e.item);
      if (!item || item.dropped !== undefined) continue;
      let row = rows.get(item.id);
      if (!row) rows.set(item.id, (row = { id: item.id, name: item.name, kind: item.kind, word: item.word ?? null, pair: !!item.pair, days: [], times: 0, total: item.kind === 'COUNT' ? 0 : null, values: [], words: [] }));
      if (row.days[row.days.length - 1] !== date) row.days.push(date);
      row.times += 1;
      if (row.total !== null) row.total += e.n ?? 0;
      const n = item.kind === 'TIME' ? (e.t === undefined ? undefined : minutesOf(e.t)) : item.kind === 'AMOUNT' ? e.n : undefined;
      if (n !== undefined) {
        // The last of a day speaks for it
        if (row.values[row.values.length - 1]?.date === date) row.values.pop();
        row.values.push({ date, n, ...(e.m === undefined ? null : { m: e.m }) });
      }
      if (e.notes) row.words.push({ date, text: e.notes });
    }
  }
  for (const row of rows.values()) row.words = row.words.reverse().slice(0, MOST_WORDS);
  const own = lists.flatMap((l) => {
    const items = [...l.items].sort((a, b) => a.order - b.order || a.at - b.at).flatMap((i) => rows.get(i.id) ?? []);
    return items.length ? [{ id: l.id, name: l.name, icon: l.icon, place: l.place ?? null, archived: l.archived !== undefined, items }] : [];
  });
  return own.length ? { own } : null;
}
