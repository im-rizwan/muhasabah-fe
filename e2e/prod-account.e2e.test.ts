import { authApi } from '@/api/auth';
import { __setAdapterForTests, setSessionExpiredHandler } from '@/api/client';
import { __checkedRoutesForTests } from '@/api/validation';
import { tokenStore } from '@/services/tokens';
import { nodeHttpAdapter } from './node-adapter';
import { isProd } from './target';

/**
 * Production only: the auth routes that need a code emailed to the test
 * account, which the contract suite can't read there (locally it reads codes
 * from the database). Run one step at a time, as the test account's inbox
 * gets each code; each step checks its answers against the response contract
 * like every e2e call:
 *
 *   E2E_PROD_STEP=register   POST /auth/register (emails a code)
 *   E2E_PROD_STEP=verify     POST /auth/verify-email with E2E_CODE, then signs in
 *   E2E_PROD_STEP=forgot     POST /auth/forgot-password (emails a code)
 *   E2E_PROD_STEP=reset      POST /auth/verify-reset-otp with E2E_CODE, then
 *                            POST /auth/reset-password to E2E_NEW_PASSWORD, and signs in with it
 *
 * The account is E2E_EMAIL with E2E_PASSWORD. Skipped unless E2E_TARGET=prod and
 * E2E_PROD_STEP are set (docs/ARCHITECTURE.md › The contract against production).
 */

jest.mock('@/constants/config', () => ({
  Config: { apiUrl: process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1', appEnv: 'test', sentryDsn: '' },
}));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));
jest.mock('@/services/secure-storage', () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => void store.set(k, v),
      remove: async (k: string) => void store.delete(k),
    },
  };
});

const step = isProd ? process.env.E2E_PROD_STEP : undefined;
const email = process.env.E2E_EMAIL ?? '';
const password = process.env.E2E_PASSWORD ?? '';
const code = process.env.E2E_CODE ?? '';

function need(...vars: string[]): void {
  const missing = vars.filter((v) => !process.env[v]);
  if (missing.length) throw new Error(`E2E_PROD_STEP=${step} needs ${missing.join(', ')}`);
}
const answered = (...routes: string[]) => expect(routes.filter((r) => !__checkedRoutesForTests().has(r))).toEqual([]);

beforeAll(() => {
  __setAdapterForTests(nodeHttpAdapter);
  setSessionExpiredHandler(null);
});

(step ? describe : describe.skip)(`The test account's emailed-code steps on production${step ? `: ${step}` : ' (E2E_TARGET=prod with E2E_PROD_STEP only)'}`, () => {
  (step === 'register' ? it : it.skip)('register: the account is made and a code is emailed', async () => {
    need('E2E_EMAIL', 'E2E_PASSWORD');
    await expect(authApi.register(email, password)).resolves.toMatchObject({ email });
    answered('POST /auth/register');
  });

  (step === 'verify' ? it : it.skip)('verify: the emailed code verifies the address and signs in', async () => {
    need('E2E_EMAIL', 'E2E_PASSWORD', 'E2E_CODE');
    const res = await authApi.verifyEmail(email, code);
    expect(res.user).toMatchObject({ email, isEmailVerified: true });
    await tokenStore.set(res.tokens);
    await expect(authApi.login(email, password)).resolves.toMatchObject({ user: { email } });
    answered('POST /auth/verify-email', 'POST /auth/login');
  });

  (step === 'forgot' ? it : it.skip)('forgot: a reset code is emailed', async () => {
    need('E2E_EMAIL');
    await expect(authApi.forgotPassword(email)).resolves.toMatchObject({ message: expect.any(String) });
    answered('POST /auth/forgot-password');
  });

  (step === 'reset' ? it : it.skip)('reset: the emailed code gives a reset token, which sets the new password', async () => {
    need('E2E_EMAIL', 'E2E_CODE', 'E2E_NEW_PASSWORD');
    const { resetToken, expiresInSeconds } = await authApi.verifyResetOtp(email, code);
    expect(expiresInSeconds).toBeGreaterThan(0);
    const next = process.env.E2E_NEW_PASSWORD!;
    await expect(authApi.resetPassword(resetToken, next)).resolves.toMatchObject({ user: { email } });
    await expect(authApi.login(email, next)).resolves.toMatchObject({ user: { email } });
    answered('POST /auth/verify-reset-otp', 'POST /auth/reset-password', 'POST /auth/login');
  });
});
