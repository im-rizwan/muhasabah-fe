import { Platform } from 'react-native';
import { authApi } from '@/api/auth';
import { signUpStore } from '@/services/tokens';
import { carryEmail } from './carried-email';

/**
 * A sign-up that waits for the code from the email. People leave the app to
 * read that email, and a phone short of memory closes it meanwhile. So the
 * address and the number of the sign-up (api/auth.ts) are kept with the
 * session's tokens until the code is in, they go back, or a day is over, and
 * the app opens on the page for the code again. The password isn't kept.
 */
const FOR = 24 * 60 * 60 * 1000;
let sentAt: number | null = null;
const web = Platform.OS === 'web';

/** A code went out for this address, just now. */
export function codeSent(email: string): void {
  sentAt = Date.now();
  carryEmail(email);
  const signUp = authApi.signUpOf(email);
  if (!web && signUp) signUpStore.set({ email, signUp, sentAt }).catch(() => undefined);
}

/** When the last code went out, for the page that asks for it. */
export const lastCodeAt = (): number | undefined => sentAt ?? undefined;

/** They went back or are signed in: the app doesn't open on that page again. */
export function forgetBegun(): void {
  sentAt = null;
  if (!web) signUpStore.clear().catch(() => undefined);
}

/** At the start of the app: whether somebody was in the middle of signing up. */
export async function resumeBegun(): Promise<boolean> {
  if (web) return false;
  const begun = await signUpStore.get().catch(() => null);
  if (!begun) return false;
  const age = Date.now() - begun.sentAt;
  if (age < 0 || age > FOR) {
    forgetBegun();
    return false;
  }
  sentAt = begun.sentAt;
  authApi.goOnWith(begun.email, begun.signUp);
  carryEmail(begun.email);
  return true;
}
