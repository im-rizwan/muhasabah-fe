import type { OfflineMutationDefinition } from './types';

type AnyDefinition = OfflineMutationDefinition<any, any>;

const definitions = new Map<string, AnyDefinition>();
const listeners = new Set<(key: string) => void>();

/**
 * Declares an offline-first write. Call it once at module level in
 * `src/features/<area>/mutations.ts`, add that module to
 * `src/sync/definitions.ts`, and pass the result to `useOfflineMutation`.
 * Registering by `key` lets entries queued before a restart find their
 * optimistic updater and conflict handler again; an entry whose `key` isn't
 * registered yet waits, unsent, until it is.
 */
export function defineOfflineMutation<TVars, TData = unknown>(
  definition: OfflineMutationDefinition<TVars, TData>
): OfflineMutationDefinition<TVars, TData> {
  const existing = definitions.get(definition.key);
  if (existing && existing !== definition && __DEV__) {
    console.warn(`[sync] offline mutation "${definition.key}" is defined twice; the last one wins`);
  }
  definitions.set(definition.key, definition as AnyDefinition);
  if (!existing) for (const listener of listeners) listener(definition.key);
  return definition;
}

/** Called with the key of each newly registered definition (the outbox sends entries that were waiting on it). */
export function onDefinitionAdded(listener: (key: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDefinition(key: string): AnyDefinition | undefined {
  return definitions.get(key);
}

/** Tests only. */
export function __clearDefinitionsForTests(): void {
  definitions.clear();
}
