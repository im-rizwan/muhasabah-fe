import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useRef } from 'react';

/**
 * A tab opened to log something (`&log=…`, `&day=…`) that is left before its
 * form could open forgets it: the form never opens later, out of sight, for a
 * day no longer asked for.
 */
export function useLogLink(log: string | undefined): void {
  const navigation = useNavigation<{ setParams: (params: Record<string, undefined>) => void }>();
  const waiting = useRef(log);
  waiting.current = log;
  useFocusEffect(
    useCallback(
      () => () => {
        if (waiting.current) navigation.setParams({ log: undefined, day: undefined });
      },
      [navigation]
    )
  );
}
