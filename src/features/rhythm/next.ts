import type { InsightArea, RangeInsights } from '@/api/rhythm';
import type { Goal, RoutineItem, RoutineKind, RoutineSpan } from '@/api/routine';
import type { IconName } from '@/components/ui/Icon';
import { latestSpan, spanOn } from '@/features/routine/credit';
import { amountWords, goalState, ICON_OF, isPaused, nextMilestone, nextSize, nextWords } from '@/features/routine/logic';
import { areaInfo, AREAS } from './areas';
<<<<<<< HEAD
import { fallsOn } from '@/ledger/falls';
=======
import { asksOn } from '@/ledger/falls';
>>>>>>> feat/own-lists
import { eachDay, maxDay, minDay, type Day } from './dates';
import type { InsightDay } from './shades';
import { PRAYER_WORDS } from './reports';
import type { RoutineRow } from './show';

/**
 * "One thing to try": the one thing most worth doing next, from what the range
 * shows. It says what it saw, and it can be done with one press. It looks
 * for the prayer that needs care, what got hard, what is close, and what has
 * gone quiet, in that order; when everything holds, it offers to grow one
 * thing. It never suggests doing less of what can be owed (prayers, fasts,
 * zakat), and never asks after a fast: most fasts have a season.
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
/** One thing at a time: a list of what's missing is not an invitation. */
const SHOWN = 1;

/** Things that may be asked of a person (Witr to many, a Ramadan fast to make up, zakat): how much is not the app's to lighten. */
const NEVER_LIGHTER: readonly RoutineKind[] = ['PRAYERS', 'OTHER_PRAYER', 'FASTING', 'CHARITY'];

const share = (r: Pick<RoutineRow, 'kept' | 'planned'>) => r.kept / r.planned;

const areaDays = (days: readonly InsightDay[], area: InsightArea) => days.filter((d) => d.areas.includes(area)).length;

/** Kept of asked at the size it has now: days at another size say nothing about this one, and on excused days, left out ones and before day one nothing was asked. */
function sinceSize({ data, firstDay, today }: Pick<NextInput, 'data' | 'firstDay' | 'today'>, row: RoutineRow, item: RoutineItem, usual: RoutineSpan): Pick<RoutineRow, 'kept' | 'planned'> {
  const kept = new Set(row.keptDays);
  const asked = usual.perWeek ? new Set(row.askedDays) : null;
  const planned = eachDay(firstDay ? maxDay(data.startDate, firstDay) : data.startDate, minDay(data.endDate, today)).filter((d) => {
    const span = spanOn(item, d);
    if (!span || span.excused || span.unit !== usual.unit || span.target !== usual.target || span.perWeek !== usual.perWeek) return false;
<<<<<<< HEAD
    return (asked ? asked.has(d) : fallsOn(span, d)) && (d < today || kept.has(d));
=======
    return (asked ? asked.has(d) : asksOn(item.kind, span, d)) && (d < today || kept.has(d));
>>>>>>> feat/own-lists
  });
  return { kept: planned.filter((d) => kept.has(d)).length, planned: planned.length };
}
/** "Done on 6 of 14 days", or of 6 times for what is asked so many times a week. */
const doneWords = ({ kept, planned }: Pick<RoutineRow, 'kept' | 'planned'>, { perWeek }: RoutineSpan) => (perWeek ? `Done ${kept} of ${planned} times.` : `Done on ${kept} of ${planned} days.`);

export interface NextInput {
  data: RangeInsights;
  /** Its days with this device's unsent logs on them. */
  days: readonly InsightDay[];
  /** The range before this one, once it has been read. */
  before: RangeInsights | undefined;
  /** "in November", "last week": how the range before is named in a sentence. */
  beforeWords: string;
  items: readonly RoutineItem[];
  goals: readonly Goal[];
  today: Day;
  /** The day this person began: null until it is known. */
  firstDay: Day | null;
  /** Days of the range gone by. */
  passed: number;
}

export function nextSteps({ data, days, before, beforeWords, items, goals, today, firstDay, passed: gone }: NextInput): NextStep[] {
  const current = items.filter((i) => !i.archivedAt && !isPaused(i, today));
  if (current.length === 0) {
    return [{ kind: 'start', key: 'start', icon: 'plus', title: 'Choose a small daily routine', words: 'One to three things you could keep even on a hard day.' }];
  }
  // Excused days ask for nothing, so nothing is held against them
  const isExcused = (day: Day) => {
    // All of them: one alone is something that was done though a version left it out
    const on = current.flatMap((i) => spanOn(i, day) ?? []);
    return on.length > 0 && on.every((s) => s.excused);
  };
  const passed = gone - eachDay(firstDay ? maxDay(data.startDate, firstDay) : data.startDate, minDay(data.endDate, today)).filter(isExcused).length;
  const rows = (data.routine?.items ?? []).flatMap((row) => {
    const item = current.find((i) => i.id === row.id);
    if (!item) return [];
    const span = latestSpan(item);
    return [{ row: { ...row, ...sinceSize({ data, firstDay, today }, row, item, span) }, item, span }];
  });

  const hard = rows
    // (and only what has a smaller size: "fewer days" could be said of something owed, in their own words)
    .filter(({ row, span }) => !NEVER_LIGHTER.includes(row.kind) && nextSize(span.unit, span.target, 'down') !== null && row.planned >= HARD_FROM && share(row) < HARD_BELOW)
    .sort((a, b) => share(a.row) - share(b.row))
    .slice(0, 1)
    .map(({ row, item, span }): NextStep => {
      const smaller = nextSize(span.unit, span.target, 'down')!;
      return {
        kind: 'lighter',
        key: `lighter-${row.id}`,
        icon: ICON_OF[item.kind],
        title: `Make “${item.name}” lighter`,
        words: `${doneWords(row, span)} ${amountWords(span, smaller)} instead of ${amountWords(span, span.target)} may be easier to keep.`,
        itemId: item.id,
      };
    });

  // One prayer to begin with: the one logged least, named without a word on the rest
  // (only among those they are building, when they chose some of the five)
  const chosen = current.find((i) => i.kind === 'PRAYERS');
  const mine = chosen ? latestSpan(chosen).prayers : null;
  const least = data.prayers.byPrayer.filter((p) => !mine || mine.includes(p.name)).sort((a, b) => a.days - b.days)[0];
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
    : AREAS.filter((a) => a.area !== 'tasks' && a.area !== 'fasting' && areaDays(before.days, a.area) >= QUIET_BEFORE && areaDays(days, a.area) === 0)
        .sort((a, b) => areaDays(before.days, b.area) - areaDays(before.days, a.area))
        .slice(0, 1)
        .map(({ area, icon }): NextStep => {
          const n = areaDays(before.days, area);
          return { kind: 'quiet', key: `quiet-${area}`, icon, title: `Come back to ${areaInfo(area).lower}`, words: `You kept it on ${n} days ${beforeWords}. Today is a good day to pick it up again.`, area };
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
      words: `${doneWords(row, span)} You could go from ${amountWords(span, span.target)} to ${amountWords(span, nextSize(span.unit, span.target, 'up')!)}.`,
      itemId: item.id,
    }));

  return (isExcused(today) ? close : [...prayer, ...hard, ...close, ...quiet, ...grow]).slice(0, SHOWN);
}
