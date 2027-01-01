import path from 'path';
import { addDays, eachDay } from '@/features/rhythm/dates';
import { goalView } from '../goals';
import { rangeInsights } from '../insights';
import type { HabitPlan } from '../record';
import { bookOf, readTwins } from '../__testutils__/twin';

// The server asked for a fast on Eid too. The app doesn't (own-lists.test.ts), and nothing else may differ
jest.mock('../falls', () => {
  const actual = jest.requireActual<typeof import('../falls')>('../falls');
  return { ...actual, leftOut: () => false, asksOn: (_kind: unknown, span: Parameters<typeof actual.asksOn>[1], day: string) => !span.excused && actual.fallsOn(span, day) };
});

/**
 * The counting on the device against the server's own answers, for made-up
 * people: the empty, the new, a busy year, sizes changed, habits paused.
 * TWINS=<folder> runs it over a folder of more of them.
 */
const twins = readTwins(process.env.TWINS ?? path.join(__dirname, 'twins'));

const only = (habits: HabitPlan[]) => ({ real: habits, usual: habits, calendar: { versions: [], switches: [], excused: [], beside: null } });

it.each(twins.map((t) => [t.seed, t] as const))('person %i: every number is the server’s', (_, twin) => {
  const book = bookOf(twin);
  for (const { start, end, today, insights } of twin.answers) {
    expect({ start, end, today, ...rangeInsights(book, start, end, today) }).toEqual({ start, end, today, ...insights });
  }
  const goals = twin.book.goals.map((g) => goalView(g, only(book.habits.filter((h) => h.id === g.itemId)), book.day, addDays(twin.latest, -1)));
  expect(goals).toEqual(twin.goals);
});

it.each(twins.map((t) => [t.seed, t] as const))('person %i with places, bookmarks and notes in the Quran on every day: every number is still the server’s', (_, twin) => {
  const row = (id: string) => [{ id, at: 1, changed: 1, surah: 67, verse: 1 }];
  const { answers } = twin;
  const days = Object.fromEntries(eachDay(answers.map((a) => a.start).sort()[0]!, answers.map((a) => a.end).sort().at(-1)!).map((d) => [d, { ...twin.book.days[d], place: row(`p${d}`), marks: row(`m${d}`), verseNotes: [{ ...row(`v${d}`)[0]!, notes: 'x' }] }]));
  const book = bookOf({ book: { ...twin.book, days } });
  for (const { start, end, today, insights } of answers) expect({ start, end, today, ...rangeInsights(book, start, end, today) }).toEqual({ start, end, today, ...insights });
  const goals = twin.book.goals.map((g) => goalView(g, only(book.habits.filter((h) => h.id === g.itemId)), book.day, addDays(twin.latest, -1)));
  expect(goals).toEqual(twin.goals);
});
