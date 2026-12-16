/**
 * A random (version 4) UUID, for Idempotency-Keys and local ids.
 *
 * Uses what the runtime already has, so no package is needed: Expo's native
 * generator (installed by expo-modules-core on every Expo app), then the Web
 * Crypto API (web, Node in tests), then Math.random as a last resort. Keys
 * only have to be unique per person for 24 hours, so the fallback is enough.
 */
export function uuid(): string {
  const g = globalThis as { expo?: { uuidv4?: () => string }; crypto?: { randomUUID?: () => string } };
  try {
    const native = g.expo?.uuidv4?.();
    if (native) return native;
  } catch {
    // fall through
  }
  try {
    const web = g.crypto?.randomUUID?.();
    if (web) return web;
  } catch {
    // fall through
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
