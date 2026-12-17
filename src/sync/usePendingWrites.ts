import { hashKey, type QueryKey } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { outbox } from './engine';

/**
 * `base` with this device's pending writes laid over it, as they would show
 * in `queryKey` (Outbox.pendingOver), kept up to date as writes are queued,
 * undone or sent. For a query that has no data to lay them on (offline on a
 * cold start, or a load that failed): a write's optimistic update never
 * creates a query's data, so without this it wouldn't show anywhere.
 * Returns `base` unchanged while `enabled` is false.
 */
export function usePendingWrites<T>(queryKey: QueryKey, base: T, enabled = true): T {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    return outbox.subscribe((e) => {
      if (e.type === 'changed' || e.type === 'sent' || e.type === 'reset') setVersion((v) => v + 1);
    });
  }, [enabled]);
  const hash = hashKey(queryKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is compared by its hash; version is the outbox's
  return useMemo(() => (enabled ? outbox.pendingOver(queryKey, base) : base), [hash, base, enabled, version]);
}
