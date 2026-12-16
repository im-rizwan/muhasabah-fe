import type { OfflineMutationDefinition } from './types';

type AnyDefinition = OfflineMutationDefinition<any, any>;

const definitions = new Map<string, AnyDefinition>();

/**
 * Declares an offline-first write. Call it once at module level (in
 * `src/api/<area>.ts` or `src/features/<area>/mutations.ts`) and pass the
 * result to `useOfflineMutation`. Registering by `key` lets entries queued
 * before a restart find their optimistic updater and conflict handler again.
 */
export function defineOfflineMutation<TVars, TData = unknown>(
  definition: OfflineMutationDefinition<TVars, TData>
): OfflineMutationDefinition<TVars, TData> {
  const existing = definitions.get(definition.key);
  if (existing && existing !== definition && __DEV__) {
    console.warn(`[sync] offline mutation "${definition.key}" is defined twice; the last one wins`);
  }
  definitions.set(definition.key, definition as AnyDefinition);
  return definition;
}

export function getDefinition(key: string): AnyDefinition | undefined {
  return definitions.get(key);
}

/** Tests only. */
export function __clearDefinitionsForTests(): void {
  definitions.clear();
}
