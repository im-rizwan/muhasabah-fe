import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useToastStore } from '@/components/ui/Toast';

/**
 * Registers where toasts sit while this screen (or layout) is focused:
 * `useToastAnchorOnFocus(bottomActionTop + space[4])` on a screen with a
 * bottom action. Tab screens get theirs from the tabs layout. Pass null to
 * register nothing.
 */
export function useToastAnchorOnFocus(bottom: number | null): void {
  useFocusEffect(
    useCallback(() => {
      if (bottom === null) return undefined;
      const id = useToastStore.getState().addAnchor(bottom);
      return () => useToastStore.getState().removeAnchor(id);
    }, [bottom])
  );
}
