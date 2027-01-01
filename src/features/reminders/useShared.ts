import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { answersHere } from '@/api/client';
import { reminderKeys, remindersApi, type SharedReminders } from '@/api/reminders';
import { keep } from '@/ledger/here';
import { meet, meetPhones } from './shared';
import { useReminderSettings } from './settings';

/** What the person's devices share. Undefined until it is read. */
export const useShared = (enabled = true): SharedReminders | undefined => useQuery({ queryKey: reminderKeys.shared, queryFn: remindersApi.shared, enabled }).data;

/** The question above has its answer, or won't get one now: nobody waits for it. */
export function useSharedRead(enabled: boolean): boolean {
  const { data, isError, fetchStatus } = useQuery({ queryKey: reminderKeys.shared, queryFn: remindersApi.shared, enabled });
  return data !== undefined || isError || fetchStatus === 'paused';
}

/** What their other devices sent is here: everything was fetched since the app started, or there is nothing to fetch. */
export const useAllHere = (): boolean => keep.state((k) => !answersHere() || (k.standing === 'open' && (k.sentAt !== null || !!k.apart)));

/** Keeps this device and the others alike for as long as the app is open. */
export function useMeetOthers(userId: string | null): void {
  const loaded = useReminderSettings((s) => s.userId === userId && userId !== null);
  const settings = useReminderSettings((s) => s.settings);
  const shared = useShared(loaded);
  const ready = useAllHere();
  useEffect(() => {
    if (!loaded || !userId || !shared) return;
    meet(userId, shared, ready);
    meetPhones(userId, shared, ready);
  }, [loaded, userId, settings, shared, ready]);
}
