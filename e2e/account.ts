import { authApi } from '@/api/auth';
import type { AuthResponse } from '@/api/schemas';
import { usersApi } from '@/api/users';
import { tokenStore } from '@/services/tokens';
import { latestOtp } from './db';
import { isProd } from './target';

/**
 * The account a suite signs in with. Locally, the suite's own fresh address
 * and password. In production, the test account from the environment:
 * E2E_EMAIL with E2E_PASSWORD, or tokens alone (E2E_ACCESS_TOKEN and
 * E2E_REFRESH_TOKEN; the refresh token rotates, so they serve one suite).
 */
export function testAccount(localEmail: string, localPassword: string): { email: string; password: string | null } {
  if (!isProd) return { email: localEmail, password: localPassword };
  return { email: process.env.E2E_EMAIL ?? '', password: process.env.E2E_PASSWORD || null };
}

/**
 * Signs in and stores the tokens, as after signing up. Locally: registers the
 * address and verifies it with the code from the database. In production:
 * signs in to the test account (with its password, else with the tokens given)
 * and answers what /auth/login would have, so the suite can read the user.
 */
export async function openAccount(email: string, password: string | null): Promise<AuthResponse> {
  if (!isProd) {
    await authApi.register(email, password!);
    const res = await authApi.verifyEmail(email, latestOtp(email, 'EMAIL_VERIFICATION'));
    await tokenStore.set(res.tokens);
    return res;
  }
  if (email && password) {
    const res = await authApi.login(email, password);
    await tokenStore.set(res.tokens);
    return res;
  }
  const accessToken = process.env.E2E_ACCESS_TOKEN;
  const refreshToken = process.env.E2E_REFRESH_TOKEN;
  if (!accessToken || !refreshToken) {
    throw new Error(
      'E2E_TARGET=prod needs the test account: E2E_EMAIL with E2E_PASSWORD, or E2E_EMAIL with E2E_ACCESS_TOKEN and E2E_REFRESH_TOKEN ' +
        '(docs/ARCHITECTURE.md › "The contract against production")'
    );
  }
  await tokenStore.set({ accessToken, refreshToken });
  const user = await usersApi.profile();
  // The tokens must be the test account's own, the address checked as a test account's (e2e/target.ts)
  if (user.email.trim().toLowerCase() !== email.trim().toLowerCase()) {
    await tokenStore.clear();
    throw new Error('[e2e prod] E2E_ACCESS_TOKEN and E2E_REFRESH_TOKEN belong to an account other than E2E_EMAIL: stopping');
  }
  return { user, tokens: tokenStore.get()! };
}

type Onboarding = Parameters<typeof usersApi.onboard>[0];

/**
 * Onboards the account. Production's test account was onboarded on its first
 * run, and onboarding is once only, so there the same details are saved to
 * the profile instead.
 */
export async function onboardOnce(body: Onboarding): Promise<Awaited<ReturnType<typeof usersApi.onboard>>> {
  if (isProd && (await usersApi.profile()).isOnboarded) return usersApi.updateProfile(body);
  return usersApi.onboard(body);
}
