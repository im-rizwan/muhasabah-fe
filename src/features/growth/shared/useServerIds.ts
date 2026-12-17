import { useCallback, useEffect, useState } from 'react';
import { outbox } from '@/sync';

/** A local id (`local-…`) becomes the server's once its create is sent; any other id stays as it is. */
export type IdResolver = (id: string) => string;

/**
 * Ids a screen keeps in its own state (a form's chosen chips, the log it
 * edits, a route param) as the server knows them. The outbox swaps a create's
 * local id for the server's in the cache and in queued writes, but can't
 * reach React state: a form opened with an item just added would otherwise
 * keep the local id, show its chip as not chosen (the list now holds the
 * server's id) and, for several at once, list one item twice.
 *
 * Re-renders whenever a create is sent, so what it returns is current. Reads
 * the outbox's id map, so an id swapped before the screen mounted resolves too.
 */
export function useServerIds(): IdResolver {
  const [swaps, setSwaps] = useState(0);
  useEffect(
    () =>
      outbox.subscribe((e) => {
        if (e.type === 'sent' && e.entry.creates) setSwaps((n) => n + 1);
      }),
    []
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((id: string) => outbox.serverIdOf(id), [swaps]);
}

/** `id` resolved, keeping null. */
export function resolveId(resolve: IdResolver, id: string | null): string | null {
  return id === null ? null : resolve(id);
}

/** Items by id, resolved, each once (the first stays): two local ids of one item, or a local and its server id, become one. */
export function resolveItems<T extends { id: string }>(resolve: IdResolver, items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const id = resolve(item.id);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id === item.id ? item : { ...item, id });
  }
  return out;
}
