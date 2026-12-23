import type { Ledger } from '../ledger';

/** What every handler works with: one person's records and the time. */
export interface Desk {
  ledger: Ledger;
  userId: string;
  /** What only the server knows about the account; the profile it answers is this and what the person keeps here. */
  account: () => Record<string, unknown>;
  now: () => number;
  /** A new id. The same key gives the same id, so a write sent twice is kept once. */
  newId: (key?: string) => string;
}
