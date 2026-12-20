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
  /**
   * Keep the Undo offline (PROPOSED, docs/DESIGN_NOTES.md). For a write that
   * takes something off screen or changes what was there: an archive, "ends
   * today", an edit or a rename. Once it's gone or changed there's no entry to
   * put right from, so the toast is the only way back. A DELETE keeps its Undo
   * without this; a log or "Task marked done" leaves it out (the designs draw
   * them with no Undo offline).
   */
  keepUndo?: boolean;
}

export interface MutateOptions {
  /**
   * The confirmation toast ("Asr logged", with Undo). Pass null for no toast.
   * While offline it becomes the design's offline toast (TD-Offline, OP-, QR-,
   * DK-, FC-, GR-, HL-, IN-, PR-Offline): the check icon (or the caller's), the
   * short subject (`offline`, or the message) and the suffix, "Asr logged ·
   * saved on this device, will sync", with no action: the entry is still there
   * to change or clear, and the toast stays on two lines. A delete (decided by
   * the request's method) and a write marked `keepUndo` keep their Undo
   * offline (PROPOSED, no design draws it).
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
 * `keepUndo`: the write is a delete, or the caller asked (see ConfirmToast).
 */
export function confirmToast(t: ConfirmToast, reachable: boolean, keepUndo = false): ToastOptions {
  const { offline, keepUndo: asked, ...online } = t;
  if (reachable) return online;
  const message = offlineMessage(offline ?? t.message);
  if (keepUndo || asked) return { ...online, message };
  return { message, icon: t.icon !== undefined ? t.icon : 'check', ...(t.tone ? { tone: t.tone } : {}) };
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
        // From the request, not the queue: a delete that cancelled a create never sent queues nothing
        toast.show(confirmToast(t, isReachable(), result.method === 'DELETE'));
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
