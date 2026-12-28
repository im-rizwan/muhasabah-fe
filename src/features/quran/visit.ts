import { today, type Day } from '@/features/shared/dates';
import { stillHere } from '@/services/personal';
import { PACE, Reading, type Run } from './reading';
import { useWaiting, waiting } from './waiting';

let visits = 0;
/** Written down at most this often while someone reads, in ms. */
const APART = 3_000;

/** One visit to the reader, wherever in the Quran it goes, and what was read in it. `kept` false: nobody is signed in, so nothing is. */
export class Visit {
  readonly reading: Reading;
  private readonly id = `${Date.now().toString(36)}-${++visits}`;
  /** The day it is logged on: the one it began on, also when midnight passes. */
  private day: Day = today();
  /** False once this person left the device. */
  private readonly here = stillHere();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stop: (() => void) | null = null;

  constructor(readonly kept = true) {
    this.reading = new Reading(useWaiting.getState().pace ?? PACE);
  }

  begin(): void {
    if (!this.kept || this.stop) return;
    for (const { runs } of useWaiting.getState().logged) this.reading.skip(runs);
    this.reading.adopt(waiting.open(this.id, this.day));
    this.stop = this.reading.subscribe(() => {
      this.timer ??= setTimeout(this.hold, APART);
    });
  }
  /** What was read so far is written down. */
  hold = (): void => {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = null;
    if (this.here()) void waiting.hold(this.id, this.day, this.reading.runs(), this.reading.known ? this.reading.pace : undefined);
  };
  /** They left the reader. What wasn't answered is offered on the next screen. */
  end(): void {
    this.hold();
    this.stop?.();
    this.stop = null;
    waiting.close(this.id);
  }

  /** Logged, or let go when there are no `runs`. Reading on begins anew. */
  settle(runs: readonly Run[] = []): Day {
    const { day } = this;
    this.reading.settle(runs);
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.here()) void waiting.done([this.id], runs);
    this.day = today();
    return day;
  }
}
