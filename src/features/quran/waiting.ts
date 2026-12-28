import { create } from 'zustand';
import { shiftDay, today, type Day } from '@/features/shared/dates';
import { keep } from '@/ledger/here';
import { whenForgotten } from '@/services/personal';
import { runsOf, type Run } from './reading';

/**
 * What was read and hasn't been logged or let go yet. It's written down while
 * someone reads, so it is there however they leave: also when the phone closes
 * the app, or they do. It stands beside their records on this device, locked
 * like them, and never goes to the server (`Keep.beside`): a reading that waits
 * mustn't show there.
 */
export interface Waiting {
  /** The visit to the reader it is from. */
  id: string;
  day: Day;
  runs: Run[];
}
interface Kept {
  waiting: Waiting[];
  /** Logged from the reader a little while ago, in ms. Seen again right after, those verses count nothing twice. */
  logged: { runs: Run[]; at: number }[];
  /** How many words a second this person reads. */
  pace: number | null;
}

const ROW = '~reading';
/** After a week nobody knows any more what they read that day. */
const DAYS = 7;
const JUST_NOW = 30 * 60_000;
const NOTHING: Kept = { waiting: [], logged: [], pace: null };

const isRun = (r: unknown): r is Run => Number.isInteger((r as Run)?.from) && Number.isInteger((r as Run)?.to);
function parsed(json: string | null): Kept {
  try {
    const { waiting = [], logged = [], pace = null } = JSON.parse(json ?? '{}') as Partial<Kept>;
    const [oldest, now] = [shiftDay(today(), -DAYS), Date.now()];
    return { waiting: waiting.filter((w) => w.day >= oldest && w.runs.length && w.runs.every(isRun)), logged: logged.filter((l) => now - l.at < JUST_NOW && l.runs.every(isRun)), pace };
  } catch {
    return NOTHING;
  }
}

/** `open`: visits still going on in this app. Nobody is asked about those. */
export const useWaiting = create<Kept & { open: readonly string[] }>(() => ({ ...NOTHING, open: [] }));
whenForgotten(() => useWaiting.setState({ ...NOTHING, open: [] }));

let going = 0;
/** At once for the screens, and then on the device. */
async function change(how: (was: Kept) => Kept): Promise<void> {
  useWaiting.setState(how);
  going += 1;
  try {
    const json = await keep.beside(ROW, (was) => {
      const now = how(parsed(was));
      return now.waiting.length || now.logged.length || now.pace ? JSON.stringify({ waiting: now.waiting, logged: now.logged, pace: now.pace } satisfies Kept) : null;
    });
    // Another tab may have logged some of it. What this one did meanwhile comes with its own answer
    if (going === 1 && json) useWaiting.setState(parsed(json));
  } catch (error) {
    // No room left, or the records just closed. The app itself still knows, and the next change tries again
    if (__DEV__) console.warn('[quran] what was read could not be kept', error);
  } finally {
    going -= 1;
  }
}

export const waiting = {
  /** What waits for whoever is here now, and nothing of anybody before them. */
  async load(): Promise<void> {
    const json = await keep.beside(ROW, (was) => was).catch(() => null);
    if (!going) useWaiting.setState(parsed(json));
  },
  /** A visit begins. What still waits from today goes on in it. */
  open(id: string, day: Day): Run[] {
    const { waiting: all, open } = useWaiting.getState();
    const mine = all.filter((w) => w.day === day && !open.includes(w.id));
    useWaiting.setState({ open: [...open, id] });
    if (mine.length) void change((was) => ({ ...was, waiting: [...was.waiting.filter((w) => !mine.some((m) => m.id === w.id)), { id, day, runs: joined(mine) }] }));
    return joined(mine);
  },
  hold: (id: string, day: Day, runs: readonly Run[], pace?: number) =>
    change((was) => ({ ...was, pace: pace ?? was.pace, waiting: [...was.waiting.filter((w) => w.id !== id), ...(runs.length ? [{ id, day, runs: [...runs] }] : [])] })),
  /** They left the reader: from now on it is offered elsewhere. */
  close: (id: string) => useWaiting.setState((s) => ({ open: s.open.filter((o) => o !== id) })),
  /** Logged, or let go (`runs` is empty then). */
  done: (ids: readonly string[], runs: readonly Run[] = []) =>
    change((was) => ({ ...was, waiting: was.waiting.filter((w) => !ids.includes(w.id)), logged: runs.length ? [...was.logged, { runs: [...runs], at: Date.now() }] : was.logged })),
  /** That was undone. */
  unlogged: (runs: readonly Run[]) => change((was) => ({ ...was, logged: was.logged.filter((l) => JSON.stringify(l.runs) !== JSON.stringify(runs)) })),
};

export const joined = (all: readonly Waiting[]): Run[] => runsOf(all.flatMap(({ runs }) => runs.flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, i) => from + i))));

/** The oldest day with something to offer, all of that day together. */
export function offerOf({ waiting: all, open }: { waiting: readonly Waiting[]; open: readonly string[] }): { day: Day; ids: string[]; runs: Run[] } | null {
  const left = all.filter((w) => !open.includes(w.id)).sort((a, b) => a.day.localeCompare(b.day));
  const same = left.filter((w) => w.day === left[0]!.day);
  return same.length ? { day: same[0]!.day, ids: same.map((w) => w.id), runs: joined(same) } : null;
}
