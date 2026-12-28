import { useQuery } from '@tanstack/react-query';
import { ownApi, ownKeys } from '@/api/own';
import { deviceCopied } from '@/features/worship/deviceCopy';
import { outbox } from '@/sync';

/** Every list of the person's own, so Today and Growth open with them offline. */
export function useOwnLists() {
  const copy = deviceCopied('own-lists', 'account', ownApi.lists);
  return useQuery({
    queryKey: ownKeys.lists,
    ...copy,
    initialData: () => {
      const saved = copy.initialData();
      return saved === undefined ? undefined : outbox.pendingOver(ownKeys.lists, saved);
    },
  });
}

/** Everything logged for one thing, newest first. */
export function useOwnEntries(itemId: string | null) {
  return useQuery({ queryKey: ownKeys.entries(itemId ?? ''), queryFn: () => ownApi.entries(itemId!), enabled: itemId !== null });
}
