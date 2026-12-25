import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useRef } from 'react';

/**
 * A page opened to log something (`&log=…`, `&day=…`) that is left before its
 * form could open forgets it: the form never opens later, out of sight, for a
 * day no longer asked for. A page that is gone for good (Growth, after Back)
 * has nothing to forget.
 */
export function useLogLink(log: string | undefined): void {
  const navigation = useNavigation<{ setParams: (params: Record<string, undefined>) => void; getState: () => { index: number; routes: { key: string }[] } }>();
  const waiting = useRef(log);
  waiting.current = log;
  useFocusEffect(
    useCallback(() => {
      const { index, routes } = navigation.getState();
      const here = routes[index]?.key;
      return () => {
        if (waiting.current && navigation.getState().routes.some((r) => r.key === here)) navigation.setParams({ log: undefined, day: undefined });
      };
    }, [navigation])
  );
}
