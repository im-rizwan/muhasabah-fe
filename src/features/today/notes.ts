import { differenceInCalendarDays } from 'date-fns';
import type { StripNote } from '@/components/ui/NoteStrip';
import { closeNote, useClosedNotes, type Closed } from '@/features/shared/closed-notes';
import { parseDay } from './date';
import { useSteady } from './useSteady';

/** Something to say over the day. */
export interface TodayNote extends StripNote {
  /**
   * It can't wait for another day, so closing something else doesn't hold it
   * back: the page itself couldn't load. One that should come back the next
   day has the day in its id.
   */
  now?: boolean;
  /** It still matters once closed: these words then lead to it from the end of the page. */
  after?: string;
  /** Closed, it comes back after this many days for as long as it's still so. Without it, never for the same thing. */
  again?: number;
  /** What else closing it settles. */
  onClose?: () => void;
}

/** Whether they closed this one, and it isn't time for it again. */
function shut({ id, again }: TodayNote, closed: Closed, today: string): boolean {
  const day = closed[id];
  return day === null || (!!day && !(again && differenceInCalendarDays(parseDay(today), parseDay(day)) >= again));
}

/** Notes in the order in which they matter, and what of them stands over the day: one at most. */
export function choose(notes: readonly TodayNote[], closed: Closed, today: string): string | null {
  // They have just closed one: another in its place would only be one more to close
  if (Object.values(closed).includes(today)) return null;
  // And what stands under a more pressing one waits for another look: closing that one brings nothing else up
  if (notes.some((n) => n.now && !shut(n, closed, today))) return null;
  return notes.find((n) => !n.now && !shut(n, closed, today))?.id ?? null;
}

/**
 * Chosen when Today comes into view, once everything that could be said is
 * known, and kept until they leave: one that comes up later waits for the next
 * look, because it would push the day down under a finger.
 */
export function useNotes(notes: readonly TodayNote[], ready: boolean, today: string) {
  const closed = useClosedNotes();
  const held = useSteady(ready ? choose(notes, closed, today) : null, ready, today);
  const over = notes.find((n) => n.now && !shut(n, closed, today)) ?? notes.find((n) => n.id === held && !shut(n, closed, today)) ?? null;
  return {
    over,
    /** What matters and doesn't stand over the day: closed, or waiting its turn. */
    after: notes.filter((n) => n.after && n !== over),
    close: (id: string) => {
      const note = notes.find((n) => n.id === id);
      closeNote(id, note?.now ? null : today);
      note?.onClose?.();
    },
  };
}
