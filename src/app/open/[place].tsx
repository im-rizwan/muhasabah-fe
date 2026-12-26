import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { isShortcut, SHORTCUTS } from '@/features/quick/shortcuts';
import { rememberReturnTo } from '@/features/web/return-to';
import { useAuthStore } from '@/store/auth';

/**
 * From a long press on the app's icon (/open/dhikr) to that place. The app may
 * be closed: then the session is checked first, and Opening goes on to it.
 */
export default function OpenPlace() {
  const { place } = useLocalSearchParams<{ place?: string }>();
  useFocusEffect(
    useCallback(() => {
      const to = isShortcut(place) ? SHORTCUTS[place] : null;
      if (to && useAuthStore.getState().status === 'signedIn') return router.dismissTo(to);
      if (to) rememberReturnTo(to);
      router.replace('/');
    }, [place])
  );
  return null;
}
