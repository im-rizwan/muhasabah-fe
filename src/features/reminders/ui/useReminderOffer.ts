import type { TodayNote } from '@/features/today/notes';
import { canRemind } from '../phone';
import { useReminderSettings } from '../settings';
import { useTurnOn } from './useTurnOn';

/** Whether this phone has never been asked. True only once the settings are read, so nothing flashes by. */
function useOffered(): boolean {
  return useReminderSettings((s) => canRemind && s.userId !== null && !s.settings.offered && !s.settings.on);
}

/** Whether this phone's settings are read, so the answer above won't change by itself. */
export function useRemindersRead(): boolean {
  return useReminderSettings((s) => !canRemind || s.userId !== null);
}

/** For someone who already had the app when reminders came: said on Today, once. Closing it is "not now". */
export function useReminderOffer(): TodayNote | null {
  const offered = useOffered();
  const { turnOn, notNow, asking } = useTurnOn();
  return offered
    ? {
        id: 'reminders',
        icon: 'bell',
        title: 'Log without opening the app',
        words: 'The phone asks “Have you prayed Asr?”, and one tap logs it.',
        // How many come belongs to the yes, also where large text leaves only the action
        action: 'Turn on about ten a day',
        onAction: () => void (asking || turnOn()),
        onClose: notNow,
      }
    : null;
}
