import { useEffect } from 'react';
import { useAuthStore } from '@/store/auth';
import { useReminderSettings } from './settings';
import { useMeetOthers } from './useShared';

/** A website can't remind anyone by itself. What their phones go by can be seen and changed here all the same. */
export function ReminderSync() {
  const userId = useAuthStore((s) => (s.status === 'signedIn' ? (s.user?.id ?? null) : null));
  useEffect(() => useReminderSettings.getState().load(userId), [userId]);
  useMeetOthers(userId);
  return null;
}
export const useNoRemindersSignedOut = (): void => undefined;
