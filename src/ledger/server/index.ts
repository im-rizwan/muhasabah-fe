import { sha256 } from '@noble/hashes/sha2';
import { utf8 } from '@/vault/bytes';
import { uuid } from '@/utils/uuid';
import type { Ledger } from '../ledger';
import { waiting } from '../sync';
import { answerer, type Answered, type Asked } from './answers';
import { dayRoutes } from './day';
import type { Desk } from './desk';
import { listRoutes } from './lists';
import { logRoutes } from './logs';
import { ownRoutes } from './own';
import { profileRoutes, type World } from './profile';
import { PLACE, quranRoutes } from './quran';
import { reminderRoutes } from './reminders';
import { routineRoutes } from './routine';
import { bringSideBySide, versionRoutes } from './versions';

export type { Answered, Asked, World };

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Shaped like the server's own ids, so both kinds pass the same checks. */
export const newId = (key?: string): string => `c${key === undefined ? uuid().replace(/-/g, '').slice(0, 24) : hex(sha256(utf8(key))).slice(0, 24)}`;

export interface LocalServerOptions {
  ledger: Ledger;
  userId: string;
  account: () => Record<string, unknown>;
  world: World;
  now?: () => number;
}

/** Answers one person's requests from their records. One at a time, and nothing is answered before it is kept. */
export function localServer({ ledger, userId, account, world, now = Date.now }: LocalServerOptions): (asked: Asked) => Promise<Answered> {
  const desk: Desk = { ledger, userId, account, now, newId };
  const answer = answerer([...dayRoutes(desk), ...logRoutes(desk), ...listRoutes(desk), ...routineRoutes(desk), ...versionRoutes(desk), ...ownRoutes(desk), ...profileRoutes(desk, world), ...quranRoutes(desk), ...reminderRoutes(desk)]);
  const once = (asked: Asked) =>
    ledger.turn(async () => {
      // A record that has nothing else to send has nothing to send after this either
      const waits = asked.method === 'PUT' && asked.path === PLACE ? new Set(waiting(ledger)) : null;
      bringSideBySide(desk);
      const answered = await answer(asked);
      await ledger.save([], (name) => !!waits && !waits.has(name));
      return answered;
    });
  return (asked) =>
    once(asked).catch((error: unknown) => {
      // The turn starts by reading what the other tab saved. Asked twice, a new thing has the same id
      if ((error as Error | null)?.name === 'SavedInBetween') return once(asked);
      throw error;
    });
}
