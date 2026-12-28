import type { Href } from 'expo-router';
import { answersHere } from '@/api/client';
import { keep } from '@/ledger/here';
import type { KeepState } from '@/ledger/keep';
import { useAuthStore } from '@/store/auth';

export const UNLOCK_HREF = '/unlock' as const;
export const RECOVERY_HREF = '/settings/recovery' as const;
/** On the phone that has the key: scan a new device, or get a code for it. */
export const ADD_DEVICE_HREF = '/account/add-device' as const;
/** On a new device: shows the QR code for that phone. */
export const WITH_PHONE_HREF = '/with-your-phone' as const;

/** Where a signed-in person has to go before anything else, or null when their entries are open. */
export function gateOf({ standing }: Pick<KeepState, 'standing'>): Href | null {
  if (!answersHere()) return null;
  return standing === 'open' || standing === 'closed' ? null : UNLOCK_HREF;
}
export const useGate = (): Href | null => keep.state(gateOf);

/** Where someone who just signed in, or opened the app, begins. */
export function homeHref(back?: Href | null): Href {
  const gate = gateOf(keep.state.getState());
  if (gate) return gate;
  return useAuthStore.getState().user?.isOnboarded ? (back ?? '/today') : '/onboarding/about';
}
