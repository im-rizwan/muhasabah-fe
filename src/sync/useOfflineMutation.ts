import { useCallback } from 'react';
import { toast, type ToastOptions } from '@/components/ui/Toast';
import { isReachable } from './connection';
import { outbox, SYNC_MESSAGES } from './engine';
import type { EnqueueResult } from './outbox';
import type { OfflineMutationDefinition } from './types';

export interface MutateOptions {
  /**
   * The confirmation toast ("Asr logged", with Undo). While offline the
   * design's suffix is added: "Asr logged · saved on this device, will sync".
   * Pass null for no toast.
   */
  toast?: ToastOptions | null;
}

export interface OfflineMutation<TVars> {
  /**
   * Applies the change to the cache, saves it on the device and queues it to
   * send. Returns at once; the write is sent in order, with retries.
   * `clientId` is the local id of anything this write creates: use it for an
   * Undo (a DELETE of a create that was never sent cancels it; otherwise the
   * DELETE is queued and goes to the server's id).
   */
  mutate: (vars: TVars, options?: MutateOptions) => EnqueueResult;
  /** Like mutate, but resolves with the server's answer once sent (rejects if refused). */
  mutateAndWait: (vars: TVars, options?: MutateOptions) => Promise<unknown>;
}

/** Withholds the offline suffix from messages that already say it. */
export function offlineMessage(message: string): string {
  return message.includes(SYNC_MESSAGES.offlineSuffix) ? message : `${message}${SYNC_MESSAGES.offlineSuffix}`;
}

/**
 * Every create, update and delete in a section module goes through here.
 *
 *   const logPrayer = useOfflineMutation(logPrayerMutation);
 *   logPrayer.mutate({ prayerName: 'ASR', ... }, { toast: { message: 'Asr logged', action: 'Undo', onAction } });
 */
export function useOfflineMutation<TVars, TData = unknown>(
  definition: OfflineMutationDefinition<TVars, TData>
): OfflineMutation<TVars> {
  const mutate = useCallback(
    (vars: TVars, options?: MutateOptions): EnqueueResult => {
      const result = outbox.enqueue(definition, vars);
      const t = options?.toast;
      if (t) toast.show(isReachable() ? t : { ...t, message: offlineMessage(t.message) });
      return result;
    },
    [definition]
  );

  const mutateAndWait = useCallback(
    (vars: TVars, options?: MutateOptions): Promise<unknown> => {
      const { entryId } = mutate(vars, options);
      return entryId ? outbox.waitFor(entryId) : Promise.resolve(undefined);
    },
    [mutate]
  );

  return { mutate, mutateAndWait };
}
