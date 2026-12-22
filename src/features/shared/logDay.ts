import { canLogOn, today, type Day } from './dates';

/** How long a day chosen elsewhere waits for the form it was chosen for. */
const WAIT_MS = 10_000;

let waiting: { day: Day; at: number } | null = null;

/** A past day's page says which day the form it is about to open is for. */
export function logFor(day: Day): void {
  waiting = { day, at: Date.now() };
}

/** The day a new log starts on: the one just asked for, once, or today. */
export function newLogDay(): Day {
  const asked = waiting;
  waiting = null;
  return asked && Date.now() - asked.at < WAIT_MS && canLogOn(asked.day) ? asked.day : today();
}
