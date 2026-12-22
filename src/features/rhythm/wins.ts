import type { InsightArea } from '@/api/rhythm';
import type { IconName } from '@/components/ui/Icon';
import { ICON_OF } from '@/features/routine/logic';
import { areaInfo, AREAS } from './areas';
import { addDays, daysFrom, type Day } from './dates';
import { keptBetween, type ShowContext } from './show';

/**
 * "Going well": what a range has to be glad of, before anything is suggested.
 * At most three, each only what the person did, in plain numbers: a habit that
 * held, an area that keeps coming back, days in a row up to now. Nothing is
 * said when there is nothing to say, never "none" and never a rank.
 */
export interface Win {
  key: string;
  icon: IconName;
  title: string;
  words: string;
}

const SHOWN = 3;
/** Half a week of a habit before it is called one that holds. */
const HOLDS_FROM = 3;
const HOLDS_ABOVE = 0.7;
const AREA_FROM = 3;
/** Three days in a year is not what a year was like. */
const AREA_ABOVE = 0.1;
const IN_A_ROW = 3;

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** `passed`: the days of the range gone by since `firstDay`, oldest first. */
export function wins(ctx: ShowContext, passed: readonly Day[], firstDay: Day | null): Win[] {
  const logged = passed.filter((d) => (ctx.days.get(d)?.areas.length ?? 0) > 0);
  if (!logged.length) return [];
  // The first days: having begun is the news
  if (firstDay && daysFrom(firstDay, ctx.today) < HOLDS_FROM - 1) {
    return [{ key: 'begun', icon: 'check', title: 'You’ve begun', words: logged.length === 1 ? 'Your first day is on the page. Every rhythm starts with one.' : 'Two days in a row. That’s how a rhythm starts.' }];
  }

  const last = passed[passed.length - 1]!;
  const habits = ctx.items
    .filter((i) => !i.archivedAt)
    .map((item) => ({ item, ...keptBetween(ctx, item.id, passed[0]!, last) }))
    .filter((x) => x.planned >= HOLDS_FROM && x.kept / x.planned >= HOLDS_ABOVE)
    .sort((a, b) => b.kept / b.planned - a.kept / a.planned || b.kept - a.kept)
    .map(({ item, kept, planned }): Win & { area: InsightArea | null } => ({
      key: `habit-${item.id}`,
      icon: ICON_OF[item.kind],
      title: item.name,
      words: kept === planned ? `Done every time, ${days(kept)} of it.` : `Done on ${kept} of ${days(planned)}.`,
      area: KIND_AREA[item.kind] ?? null,
    }));

  const said = new Set(habits.slice(0, 2).map((h) => h.area));
  const areas = AREAS.filter((a) => !said.has(a.area))
    .map((a) => ({ ...a, n: passed.filter((d) => ctx.days.get(d)?.areas.includes(a.area)).length }))
    .filter((a) => a.n >= AREA_FROM && a.n / passed.length >= AREA_ABOVE)
    .sort((a, b) => b.n - a.n)
    .map((a): Win => ({ key: `area-${a.area}`, icon: a.icon, title: areaInfo(a.area).label, words: `Logged on ${days(a.n)}.` }));

  // Up to now, or to yesterday while today is still open
  let row = 0;
  for (let d = logged.includes(last) ? last : addDays(last, -1); logged.includes(d); d = addDays(d, -1)) row += 1;
  // A run that fills the range may have begun before it: its length isn't known here
  const cut = passed[0] !== firstDay && row >= passed.length - (logged.includes(last) ? 0 : 1);
  const streak: Win[] =
    last === ctx.today && row >= IN_A_ROW
      ? [{ key: 'row', icon: 'rhythm', title: cut ? 'Every day so far' : `${days(row)} in a row`, words: 'With something logged on each of them.' }]
      : [];

  return [...habits.slice(0, 2), ...streak, ...areas].slice(0, SHOWN).map(({ key, icon, title, words }) => ({ key, icon, title, words }));
}

/** The area each kind of habit shows in, so one thing isn't praised twice. */
const KIND_AREA: Partial<Record<string, InsightArea>> = {
  PRAYERS: 'prayer',
  OTHER_PRAYER: 'prayer',
  QURAN: 'quran',
  DHIKR: 'dhikr',
  FASTING: 'fasting',
  CHARITY: 'charity',
  STUDY: 'study',
  MOVEMENT: 'health',
};
