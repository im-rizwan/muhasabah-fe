import { hashKey, type QueryKey } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { outbox } from './engine';
import type { SentWrite } from './types';

/**
 * `base` with this device's writes laid over it, as they would show in
 * `queryKey` (Outbox.pendingOver), kept up to date as writes are queued,
 * undone or sent. For a query that has no data to lay them on (offline on a
 * cold start, or a load that failed): a write's optimistic update never
 * creates a query's data, so without this it wouldn't show anywhere.
 *
 * Writes still queued are laid over `base`, and so are the server's answers
 * to the writes sent while `enabled` (e.g. while a day that can't load is
 * shown), in the order they were sent: once sent, a write leaves the queue,
 * and a query with no data has nowhere else to show it. Pass `enabled` false
 * once the query has data (which includes them): they are forgotten then, as
 * on sign-out. Returns `base` unchanged while `enabled` is false.
 */
export function usePendingWrites<T>(queryKey: QueryKey, base: T, enabled = true): T {
  const [version, setVersion] = useState(0);
  const hash = hashKey(queryKey);
  const sent = useRef<SentWrite[]>([]);
  useEffect(() => {
    sent.current = [];
    if (!enabled) return;
    return outbox.subscribe((e) => {
      if (e.type === 'sent' && outbox.shows(e.entry, queryKey))
        sent.current = [...sent.current, { entry: e.entry, data: e.data, existing: e.existing }];
      if (e.type === 'reset') sent.current = [];
      if (e.type === 'changed' || e.type === 'sent' || e.type === 'reset') setVersion((v) => v + 1);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is compared by its hash
  }, [enabled, hash]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is compared by its hash; version is the outbox's
  return useMemo(() => (enabled ? outbox.pendingOver(queryKey, base, sent.current) : base), [hash, base, enabled, version]);
}
