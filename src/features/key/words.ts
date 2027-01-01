import type { Tried } from '@/vault/door';

type Why = Extract<Tried, { ok: false }>['why'];

/** What to say when a code doesn't open anything: what will help, not what is wrong with them. */
export const WHY: Record<Why, string> = {
  short: 'A few letters are missing. Compare it with the code you have.',
  long: 'That’s more than the code has. Compare it with the code you have.',
  character: 'A code has only letters and numbers.',
  mistake: 'One of the letters isn’t right. Compare it once more.',
  wrong: 'This code doesn’t open your entries. If you made a new one since, only the newest works.',
  used: 'This code has been used, or it’s older than ten minutes. Make another one on your other device.',
  this: 'That’s your new code. Your earlier entries open with the code you had before, or with one from a device that still has them.',
};

/** "6 January", the day something waits for. */
export const dayOf = (at: string): string => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** Where a code comes from. For the first days nobody has a recovery code, and someone who signed up in a browser has no phone to ask. */
export const WHERE = 'On a phone: Settings, Recovery code, Add a device. In the browser where you signed up: Settings, Recovery code, Show my code.';

/** Without the key, the server erases what was logged this long after it has told them by email. */
export const ERASED_AFTER_MS = 14 * 86_400_000;

/** What is so about the earlier entries after starting again here. */
export const earlier = (due: string | null | undefined): string =>
  due ? `Your earlier entries are erased on ${dayOf(due)}` : due === null ? 'Your earlier entries are still there' : 'You began again on this device';

/** "One change", "4 changes": things on this device that the server doesn't have. */
export const changes = (n: number): string => (n === 1 ? 'One change' : `${n} changes`);
/** "One record", "12 records": a record is about a day of entries. */
export const records = (n: number): string => (n === 1 ? 'One record' : `${n} records`);
