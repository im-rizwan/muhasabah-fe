import { router } from 'expo-router';
import { Notice } from '@/components/ui/Notice';
import { EDIT_PROFILE_HREF } from '@/features/navigation';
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

export function ElsewhereNotice() {
  const city = useAuthStore((s) => s.user?.city);
  return (
    <Notice icon="location" title="Are you travelling?" actionLabel="Change your place" onAction={() => router.push(EDIT_PROFILE_HREF)}>
      {`Your phone is in another time zone. Prayer times and reminders are still ${city ? `for ${city}` : 'for the place you gave'}.`}
    </Notice>
  );
}
