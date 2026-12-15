import { QueryClient } from '@tanstack/react-query';
import { isApiError } from './errors';

/**
 * Shared cache. Client errors (4xx) are answers, not glitches, so they are
 * never retried; network errors and 5xx get one quiet retry.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
        return failureCount < 1;
      },
      staleTime: 30_000,
    },
    mutations: { retry: false },
  },
});
