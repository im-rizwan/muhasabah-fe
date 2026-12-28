import { createKeyValueStorage, type KeyValueStorage } from './kv-storage';

/**
 * The small copies the app keeps beside a person's locked records, for a quick
 * start and for reminders. They say something about that person's days, so they
 * go when the records go: signed out, the account deleted, or everything
 * erased. While the records stay on the device, locked, so may these.
 *
 * Anything new that is kept on the device about a person belongs in here, with
 * how to tell whose it is. `personal.test.ts` fails for a store that isn't.
 */

/** Belongs to the file, or is the same for everyone. */
const SHARED = true;
type Whose = string | null | undefined | typeof SHARED;
const FILES: Record<string, (key: string, value: any) => Whose> = {
  /** Rhythm's numbers, a range to a key, and in what order they were read. */
  'rhythm-insights': (_, v) => (Array.isArray(v) ? SHARED : v?.owner),
  /** Lists with the person's own names in them, and lists that everyone has. */
  'worship-lists': (_, v) => (v?.owner === null ? SHARED : v?.owner),
  /** The dhikr count that isn't saved yet. */
  worship: (_, v) => v?.owner,
  /** The day's times, which show roughly where someone lives. */
  'prayer-times': (_, v) => v?.userId,
  /** Before which apps they want a pause, by account. Goes at every sign-out, unlike the reminders' choices. */
  pause: (key) => key.slice(key.indexOf('.') + 1),
  /** What they put elsewhere in one day. */
  day: (key) => key.slice(key.indexOf('.') + 1),
  /** Which notes on Today they closed. */
  notes: (key) => key.slice(key.indexOf('.') + 1),
  /** What the reminders are planned from. How someone wants to be reminded stays for the next time (forgetChoices). */
  reminders: (key) => (key.startsWith('settings.') ? SHARED : key.slice(key.indexOf('.') + 1)),
};

const open = new Map<string, KeyValueStorage>();
/** Nobody's records are open since somebody left: whatever still wants to write is about them. */
let shut = false;
let visit = 0;

export function personalStorage(id: string): KeyValueStorage {
  if (!FILES[id]) throw new Error(`personal.ts doesn't know "${id}"`);
  const file = createKeyValueStorage(id);
  open.set(id, file);
  return { ...file, set: (key, value) => void (shut || file.set(key, value)) };
}

/** Asked before something is read that takes a while. False once that person left, or erased what they had: then it isn't kept. */
export function stillHere(): () => boolean {
  const mine = visit;
  return () => mine === visit;
}

const alsoForget = new Set<() => void>();
/** For what a part of the app holds elsewhere: in memory, or with the phone's own part. Called once the files are emptied. */
export function whenForgotten(forgets: () => void): void {
  alsoForget.add(forgets);
}

/** Someone's records are open. */
export function someoneIsHere(): void {
  shut = false;
}

/** Their records leave this device, and these with them. `again`: they go on here, from nothing. */
export function forgetPersonal({ again = false } = {}): void {
  visit += 1;
  shut = !again;
  forget(null);
  for (const forgets of alsoForget) forgets();
}

/** The account is deleted: there is no next time. */
export function forgetChoices(userId: string): void {
  try {
    const file = open.get('reminders') ?? createKeyValueStorage('reminders');
    file.clear(file.keys().filter((key) => key !== `settings.${userId}`));
  } catch {
    // Nothing could be written there either
  }
}

/** At the start: what earlier versions left behind of people who aren't signed in here. */
export const forgetOthers = (userId: string | null): void => forget(userId);

function forget(staying: string | null): void {
  for (const [id, whose] of Object.entries(FILES)) {
    try {
      const file = open.get(id) ?? createKeyValueStorage(id);
      const keys = file.keys();
      const gone = keys.filter((key) => {
        const owner = whose(key, parsed(file.getString(key)));
        if (owner === SHARED) return staying === null && !key.startsWith('settings.');
        return staying === null || owner !== staying;
      });
      // Also with nothing to remove when nobody is here: earlier versions only removed keys, which leaves their old words in the file
      if (gone.length || staying === null) file.clear(keys.filter((key) => !gone.includes(key)));
    } catch (error) {
      // One that can't be opened must not keep the others from being emptied
      if (__DEV__) console.warn(`[personal] "${id}" could not be emptied`, error);
    }
  }
}

function parsed(raw: string | undefined): unknown {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
