import { Platform } from 'react-native';
import { keep } from '@/ledger/here';
import type { KeepState } from '@/ledger/keep';

/**
 * Whether this device can let another one in.
 * - now: it has the key, and after starting again that is the new one, from the first minute
 * - later: they started again here, and the new key isn't made yet. The page says why
 * - phone: a browser has no key that it could give away. The page says so
 */
export type Adding = 'now' | 'later' | 'phone' | null;
export function adding({ standing, hasKey, apart }: Pick<KeepState, 'standing' | 'hasKey' | 'apart'>, web = Platform.OS === 'web'): Adding {
  if (hasKey && (!apart || apart.own)) return 'now';
  if (standing !== 'open') return null;
  return web ? 'phone' : apart ? 'later' : null;
}
export const useAdding = (): Adding => keep.state((s) => adding(s));

/** The row in Settings. */
export const ADDING: Record<NonNullable<Adding>, string> = {
  now: 'Scan a browser or your other phone',
  later: 'As soon as you have your new code here',
  phone: 'The phone app does this',
};
