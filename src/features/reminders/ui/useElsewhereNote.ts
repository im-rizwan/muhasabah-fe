import { useRouter } from 'expo-router';
import { EDIT_PROFILE_HREF } from '@/features/navigation';
import type { TodayNote } from '@/features/today/notes';
import { useNow } from '@/features/today/useNow';
import { useAuthStore } from '@/store/auth';
import { minutesIn } from '../plan';
import { useReminderSettings } from '../settings';

/** The phone's clock and the clock where the prayer times are for read differently: they have travelled. */
export const isElsewhere = (timezone: string | null, now: Date) => minutesIn(now, timezone) !== minutesIn(now, null);

/** With reminders on, whether they would ask by another place's prayer times. */
export function useElsewhere(): boolean {
  const now = useNow();
  const timezone = useAuthStore((s) => s.user?.timezone ?? null);
  const on = useReminderSettings((s) => s.settings.on);
  return on && isElsewhere(timezone, now);
}

/** Said on Today, once for each place they come to. */
export function useElsewhereNote(): TodayNote | null {
  const router = useRouter();
  const elsewhere = useElsewhere();
  const { city, timezone } = useAuthStore((s) => s.user) ?? {};
  return elsewhere
    ? {
        id: `travel:${Intl.DateTimeFormat().resolvedOptions().timeZone}:${timezone ?? ''}`,
        icon: 'location',
        title: 'Are you travelling?',
        words: `Prayer times and reminders are still ${city ? `for ${city}` : 'for the place you gave'}.`,
        action: 'Change your place',
        onAction: () => router.push(EDIT_PROFILE_HREF),
        after: 'Change your place for prayer times',
      }
    : null;
}
