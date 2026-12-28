import { IN_THE_PHONE_APP } from '@/components/ui/PhoneOnly';
import { today } from '@/features/shared/dates';
import { canRemind } from './phone';
import { useReminderSettings } from './settings';

/** The Reminders row's line in Settings. */
export function useRemindersLine(): string {
  const { on, pausedUntil } = useReminderSettings((s) => s.settings);
  if (!canRemind) return IN_THE_PHONE_APP;
  if (!on) return 'Off';
  return pausedUntil && pausedUntil > today() ? 'Paused for now' : 'After each prayer, and in the evening';
}
