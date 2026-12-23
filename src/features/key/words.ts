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
};

/** "6 January", the day something waits for. */
export const dayOf = (at: string): string => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** "One change", "4 changes": things on this device that the server doesn't have. */
export const changes = (n: number): string => (n === 1 ? 'One change' : `${n} changes`);
/** "One record", "12 records": a record is about a day of entries. */
export const records = (n: number): string => (n === 1 ? 'One record' : `${n} records`);
