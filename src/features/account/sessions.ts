import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/api/auth';
import { queryKeys } from '@/api/users';

/** GET /auth/sessions: the Account count (42) and the device list (50). */
export function useSessions() {
  return useQuery({ queryKey: queryKeys.sessions, queryFn: authApi.sessions });
}
