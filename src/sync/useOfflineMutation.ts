import { useCallback } from 'react';
import { toast, type ToastOptions } from '@/components/ui/Toast';
import { isReachable } from './connection';
import { outbox, SYNC_MESSAGES } from './engine';
import type { EnqueueResult } from './outbox';
import type { OfflineMutationDefinition } from './types';

export interface ConfirmToast extends ToastOptions {
  /**
   * The shorter subject the design draws offline, when it differs from the
   * online one: "Dhuhr logged" for "Dhuhr logged as prayed", "Task marked done"
   * for "“Call Nani about Sunday” marked done".
   */
  offline?: string;
}

export interface MutateOptions {
  /**
   * The confirmation toast ("Asr logged", with Undo). Pass null for no toast.
   * While offline it becomes the design's offline toast (TD-Offline, OP-, QR-,
   * DK-, FC-, GR-, HL-, IN-, PR-Offline): the check icon, the short subject
   * (`offline`, or the message) and the suffix, "Asr logged · saved on this
   * device, will sync", with no action: the entry is still there to change or
   * clear, and the toast stays on two lines. A delete keeps its Undo offline
   * (PROPOSED, no design draws it): once cleared there's no entry to undo from.
   */
  toast?: ConfirmToast | null;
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

/**
 * The toast as shown: online as given, offline as the design draws it.
 * `removes`: the write is a delete, whose Undo is kept (see MutateOptions).
 */
export function confirmToast(t: ConfirmToast, reachable: boolean, removes = false): ToastOptions {
  const { offline, ...online } = t;
  if (reachable) return online;
  const message = offlineMessage(offline ?? t.message);
  if (removes) return { ...online, message };
  return { message, icon: 'check', ...(t.tone ? { tone: t.tone } : {}) };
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
      if (t) {
        const removes = outbox.entries.find((e) => e.id === result.entryId)?.method === 'DELETE';
        toast.show(confirmToast(t, isReachable(), removes));
      }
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
