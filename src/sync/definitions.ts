/**
 * Every module that defines offline mutations, imported once by the sync
 * engine before the queue starts sending (`useSyncEngine`, before `attach`).
 *
 * Tabs load lazily, so a section's `mutations.ts` may not have run when the
 * queue restored from the device starts sending. Its entries would then have
 * no conflict handler, no `onSuccess` and no optimistic updater. Importing
 * every definition here registers them all up front. (An entry whose `key`
 * still isn't registered waits, unsent, until it is.)
 *
 * When you add `src/features/<area>/mutations.ts`, add a line here:
 *
 *   import '@/features/prayers/mutations';
 *
 * Never remove a module (or a definition from it) while a shipped build may
 * still have its writes queued: they would wait for it forever.
 */
import '@/features/prayer-times/mutations';
import '@/features/today/mutations';
import '@/features/growth/shared/mutations';
import '@/features/growth/study/mutations';
import '@/features/growth/health/mutations';
import '@/features/worship/mutations';
import '@/features/growth/intentions/mutations';
import '@/features/lists/mutations';
import '@/features/settings/mutations';
import '@/features/routine/mutations';
import '@/features/own/mutations';
import '@/features/reminders/mutations';

export {};
