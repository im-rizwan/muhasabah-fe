import type { InsightArea, RangeInsights } from '@/api/rhythm';
import type { Goal, RoutineItem } from '@/api/routine';
import type { IconName } from '@/components/ui/Icon';
import { latestSpan } from '@/features/routine/credit';
import { amountWords, goalState, ICON_OF, isPaused, nextMilestone, nextSize, nextWords } from '@/features/routine/logic';
import { areaInfo, AREAS } from './areas';
import type { Day } from './dates';
import { PRAYER_WORDS } from './reports';
import type { RoutineRow } from './show';

/**
 * "What to do next": at most three things worth doing, from what the range
 * shows. Each says what it saw, and each can be done with one press. It looks
 * for the prayer that needs care, what got hard, what is close, and what has
 * gone quiet, in that order; when everything holds, it offers to grow one
 * thing. It never suggests doing less of the five prayers.
 */
export type NextStep =
  | { kind: 'lighter'; key: string; icon: IconName; title: string; words: string; itemId: string }
  | { kind: 'prayer'; key: string; icon: IconName; title: string; words: string }
  | { kind: 'grow'; key: string; icon: IconName; title: string; words: string; itemId: string }
  | { kind: 'goal'; key: string; icon: IconName; title: string; words: string; goalId: string }
  | { kind: 'quiet'; key: string; icon: IconName; title: string; words: string; area: InsightArea }
  | { kind: 'start'; key: string; icon: IconName; title: string; words: string };

/** A week of it before anything is called hard. */
const HARD_FROM = 5;
const HARD_BELOW = 0.5;
/** Two weeks of it before it is offered more. */
const GROW_FROM = 10;
const GROW_ABOVE = 0.9;
const QUIET_BEFORE = 3;
const QUIET_AFTER_DAYS = 7;
const SHOWN = 3;

const share = (r: Pick<RoutineRow, 'kept' | 'planned'>) => r.kept / r.planned;

const areaDays = (data: RangeInsights, area: InsightArea) => data.days.filter((d) => d.areas.includes(area)).length;

export interface NextInput {
  data: RangeInsights;
  /** The range before this one, once it has been read. */
  before: RangeInsights | undefined;
  /** "in November", "last week": how the range before is named in a sentence. */
  beforeWords: string;
  items: readonly RoutineItem[];
  goals: readonly Goal[];
  today: Day;
  /** Days of the range gone by. */
  passed: number;
}

export function nextSteps({ data, before, beforeWords, items, goals, today, passed }: NextInput): NextStep[] {
  const current = items.filter((i) => !i.archivedAt && !isPaused(i, today));
  if (current.length === 0) {
    return [{ kind: 'start', key: 'start', icon: 'plus', title: 'Choose a small daily routine', words: 'One to three things you could keep even on a hard day.' }];
  }
  const rows = (data.routine?.items ?? []).flatMap((row) => {
    const item = current.find((i) => i.id === row.id);
    return item ? [{ row, item, span: latestSpan(item) }] : [];
  });

  const hard = rows
    // The prayers are never something to do less of (see `prayer`)
    .filter(({ row }) => row.kind !== 'PRAYERS' && row.planned >= HARD_FROM && share(row) < HARD_BELOW)
    .sort((a, b) => share(a.row) - share(b.row))
    .slice(0, 1)
    .map(({ row, item, span }): NextStep => {
      const smaller = nextSize(span.unit, span.target, 'down');
      return {
        kind: 'lighter',
        key: `lighter-${row.id}`,
        icon: ICON_OF[item.kind],
        title: `Make “${item.name}” lighter`,
        words: `Done on ${row.kept} of ${row.planned} days. ${smaller ? `${amountWords(span.unit, smaller)} instead of ${amountWords(span.unit, span.target)}` : 'Fewer days'} may be easier to keep.`,
        itemId: item.id,
      };
    });

  // One prayer to begin with: the one logged least, named without a word on the rest
  const least = [...data.prayers.byPrayer].sort((a, b) => a.days - b.days)[0];
  const prayer: NextStep[] =
    least && passed >= HARD_FROM && data.prayers.days > 0 && least.days / passed < HARD_BELOW
      ? [{ kind: 'prayer', key: 'prayer', icon: 'salah', title: `Look after ${PRAYER_WORDS[least.name]} first`, words: `Logged on ${least.days} of ${passed} days. One prayer steadied makes the others easier.` }]
      : [];

  const close = goals
    .filter((g) => goalState(g, today) === 'open' && g.startDate <= today)
    .flatMap((g) => {
      const next = nextMilestone(g);
      const words = nextWords(g);
      if (!next || !words || g.kind === 'STEPS') return [];
      const from = Math.max(0, ...g.milestones.filter((m) => m.at < next.at).map((m) => m.at));
      return [{ g, words, left: (next.at - g.value) / Math.max(1, next.at - from) }];
    })
    .filter((x) => x.left <= 0.34)
    .sort((a, b) => a.left - b.left)
    .slice(0, 1)
    .map(({ g, words }): NextStep => ({ kind: 'goal', key: `goal-${g.id}`, icon: 'check', title: g.title, words: `${words}.`, goalId: g.id }));

  const quiet = !before || passed < QUIET_AFTER_DAYS
    ? []
    : AREAS.filter((a) => a.area !== 'tasks' && areaDays(before, a.area) >= QUIET_BEFORE && areaDays(data, a.area) === 0)
        .sort((a, b) => areaDays(before, b.area) - areaDays(before, a.area))
        .slice(0, 1)
        .map(({ area, icon }): NextStep => {
          const n = areaDays(before, area);
          return { kind: 'quiet', key: `quiet-${area}`, icon, title: `Come back to ${areaInfo(area).lower}`, words: `${n} days ${beforeWords}, and none yet since.`, area };
        });

  const grow = rows
    .filter(({ row, span }) => row.planned >= GROW_FROM && share(row) >= GROW_ABOVE && nextSize(span.unit, span.target, 'up') !== null)
    .sort((a, b) => share(b.row) - share(a.row))
    .slice(0, 1)
    .map(({ row, item, span }): NextStep => ({
      kind: 'grow',
      key: `grow-${row.id}`,
      icon: ICON_OF[item.kind],
      title: `Grow “${item.name}”`,
      words: `Done on ${row.kept} of ${row.planned} days. You could go from ${amountWords(span.unit, span.target)} to ${amountWords(span.unit, nextSize(span.unit, span.target, 'up')!)}.`,
      itemId: item.id,
    }));

  return [...prayer, ...hard, ...close, ...quiet, ...grow].slice(0, SHOWN);
}
