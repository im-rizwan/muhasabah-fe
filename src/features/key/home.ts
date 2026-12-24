import type { Href } from 'expo-router';
import { answersHere } from '@/api/client';
import { keep } from '@/ledger/here';
import type { KeepState } from '@/ledger/keep';
import { useAuthStore } from '@/store/auth';

export const CODE_HREF = '/onboarding/code' as const;
export const UNLOCK_HREF = '/unlock' as const;
export const RECOVERY_HREF = '/settings/recovery' as const;

/** Where a signed-in person has to go before anything else, or null when their entries are open. */
export function gateOf({ standing }: Pick<KeepState, 'standing'>): Href | null {
  if (!answersHere()) return null;
  if (standing === 'code') return CODE_HREF;
  return standing === 'open' || standing === 'closed' ? null : UNLOCK_HREF;
}
export const useGate = (): Href | null => keep.state(gateOf);

/** Where someone who just signed in, or opened the app, begins. */
export function homeHref(back?: Href | null): Href {
  const gate = gateOf(keep.state.getState());
  if (gate) return gate;
  if (useAuthStore.getState().user?.isOnboarded) return back ?? '/today';
  // A phone that made the first key: the code is there to be kept now, and only now
  return keep.recoveryCode() ? CODE_HREF : '/onboarding/about';
}
