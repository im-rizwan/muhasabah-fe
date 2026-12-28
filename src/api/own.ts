/**
 * Lists of the person's own (`/own/*`): a name, an icon, and anything they
 * like in it. Shapes in `schemas.ts`; what is kept and when, in
 * `src/ledger/server/own.ts`.
 */
import { request } from './client';

export type { OwnEntry, OwnItem, OwnKind, OwnList } from './schemas';

export const ownApi = {
  /** Every list, the ones put away included, each with what is in it. */
  lists: () => request('GET /own/lists'),
  /** Everything logged for one thing, newest first. */
  entries: (itemId: string) => request('GET /own/items/{itemId}/entries', { path: { itemId } }),
};

export const ownKeys = {
  lists: ['own', 'lists'] as const,
  entries: (itemId: string) => ['own', 'entries', itemId] as const,
  allEntries: ['own', 'entries'] as const,
};
