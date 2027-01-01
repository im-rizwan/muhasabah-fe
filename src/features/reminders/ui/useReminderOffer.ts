import type { TodayNote } from '@/features/today/notes';
import { canRemind } from '../phone';
import { useReminderSettings } from '../settings';
import { hasToChoose, mineEverywhere, namesOf, onlyHere, otherPhones, stayApart, theirsHere } from '../shared';
import { useAllHere, useShared, useSharedRead } from '../useShared';
import { useTurnOn } from './useTurnOn';

/** The one note of these that only offers something new. */
export const OFFER_ID = 'reminders';

/** Whether this phone has never been asked. True only once the settings are read, so nothing flashes by. */
function useOffered(): boolean {
  return useReminderSettings((s) => canRemind && s.userId !== null && !s.settings.offered && !s.settings.on);
}

/** Whether this phone's settings are read, and what the others have, so the answers here won't change by themselves. */
export function useRemindersRead(): boolean {
  const shared = useSharedRead(canRemind);
  return useReminderSettings((s) => !canRemind || s.userId !== null) && (!canRemind || shared);
}

/** About reminders and the phones that bring them: said on Today, one at a time. Closing it is "not now". */
export function useReminderOffer(): TodayNote | null {
  const offered = useOffered();
  const { userId, settings, change } = useReminderSettings();
  const shared = useShared(canRemind);
  const allHere = useAllHere();
  const { turnOn, notNow, asking } = useTurnOn();
  // Before everything is here, a phone set up elsewhere would be offered what it has already
  if (!canRemind || !userId || !shared || !allHere) return null;
  const others = otherPhones(shared);

  if (hasToChoose(settings, shared)) {
    return {
      id: 'reminders:two',
      icon: 'bell',
      title: 'Your phones remind you differently',
      words: 'They can all have the same reminders now. Which should it be?',
      action: 'This phone’s, on all of them',
      onAction: () => mineEverywhere(userId),
      second: `Those of ${others.length ? namesOf(others) : 'your other phone'}`,
      onSecond: () => theirsHere(userId, shared),
      onClose: () => stayApart(userId),
    };
  }
  if (settings.movedTo) {
    return {
      id: `reminders:moved:${settings.turnedAt ?? 0}`,
      icon: 'bell',
      title: 'Your reminders moved',
      words: `They come on ${settings.movedTo} now, and not here any more.`,
      action: 'Have them here too',
      onAction: () => void (asking || turnOn()),
      onClose: () => change({ movedTo: undefined }),
    };
  }
  if (!offered) return null;
  // Set up on another phone: nothing to do again but the one thing each phone has to be asked for
  if (shared.how !== null && shared.phones.some((p) => p.on)) {
    return {
      id: 'reminders:here',
      icon: 'bell',
      title: 'Your reminders came along',
      words: `Everything you set on ${others.length ? namesOf(others) : 'your other phone'} is here.`,
      action: 'Turn them on here',
      onAction: () => void (asking || turnOn()),
      ...(others.length ? { second: 'Only on this phone', onSecond: () => void (asking || turnOn().then((allowed) => allowed && onlyHere())) } : null),
      onClose: notNow,
    };
  }
  return {
    id: OFFER_ID,
    icon: 'bell',
    title: 'Log without opening the app',
    words: 'One tap on a reminder logs the prayer.',
    // How many come belongs to the yes, also where large text leaves only the action
    action: 'Turn on about ten a day',
    onAction: () => void (asking || turnOn()),
    onClose: notNow,
  };
}
