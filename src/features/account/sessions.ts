import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { authApi } from '@/api/auth';
import { queryKeys } from '@/api/users';

/** GET /auth/sessions: the Account count (42) and the device list (50). */
export function useSessions() {
  return useQuery({ queryKey: queryKeys.sessions, queryFn: authApi.sessions });
}

/**
 * The same, asked again each time the page comes to the front. Somebody who
 * just let a device in looks here whether it is theirs, and a list from half
 * a minute ago wouldn't have it.
 */
export function useSessionsNow() {
  const sessions = useSessions();
  const { refetch } = sessions;
  useFocusEffect(useCallback(() => void refetch({ cancelRefetch: false }), [refetch]));
  return sessions;
}
