import { useState } from 'react';
import { Button } from '@/components/ui/Button';

/** Day groups shown at first, and added by each "Show earlier". */
export const GROUPS_PER_PAGE = 10;

/** The first few day groups of a long list, and how to show more. */
export function useShownGroups<T>(groups: T[], perPage = GROUPS_PER_PAGE): { shown: T[]; more: boolean; showMore: () => void } {
  const [count, setCount] = useState(perPage);
  return { shown: groups.slice(0, count), more: groups.length > count, showMore: () => setCount((c) => c + perPage) };
}

/**
 * Under a list of days that goes on further back. PROPOSED: the pictures show a
 * few days only; the logs of the past year are all read, and shown ten days at a time.
 */
export function ShowEarlier({ onPress }: { onPress: () => void }) {
  return (
    <Button variant="secondary" size="lg" block onPress={onPress}>
      Show earlier days
    </Button>
  );
}
