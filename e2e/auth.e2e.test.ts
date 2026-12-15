import { execFileSync } from 'node:child_process';
import { authApi } from '@/api/auth';
import { __setAdapterForTests, setSessionExpiredHandler } from '@/api/client';
import type { ApiError } from '@/api/errors';
import { prayerTimesApi, referenceApi, usersApi } from '@/api/users';
import { tokenStore } from '@/services/tokens';
import { nodeHttpAdapter } from './node-adapter';

jest.mock('@/constants/config', () => ({
  Config: { apiUrl: process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1', appEnv: 'test', sentryDsn: '' },
}));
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

/** Latest unused code from the test database (the backend stores codes in plain text in test mode). */
function latestOtp(email: string, purpose: string): string {
  const sql = `SELECT ot.token FROM "OtpToken" ot JOIN "User" u ON ot."userId" = u.id
    WHERE u.email = '${email}' AND ot.purpose = '${purpose}' AND ot."isUsed" = false AND ot."expiresAt" > NOW()
    ORDER BY ot."createdAt" DESC LIMIT 1`;
  const out = execFileSync('docker', ['exec', 'muhasabah-test-db', 'psql', '-U', 'test_user', '-d', 'muhasabah_test', '-tAc', sql]);
  const code = out.toString().trim();
  if (!/^\d{6}$/.test(code)) throw new Error(`No ${purpose} code for ${email}`);
  return code;
}

const fails = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a failure'); }, (e: ApiError) => e);

const stamp = Date.now();
const email = `e2e.${stamp}@example.com`;
const newEmail = `e2e.moved.${stamp}@example.com`;
const password = 'Quiet-dawn24';
const password2 = 'Evening-light7';
const password3 = 'Gentle-rain9!';

beforeAll(() => {
  __setAdapterForTests(nodeHttpAdapter);
  setSessionExpiredHandler(null);
});

describe('auth lifecycle against the real API', () => {
  it('Step 1 · registers, and refuses the same email again with 409', async () => {
    await expect(authApi.register(email, password)).resolves.toMatchObject({ email });
    expect(await fails(authApi.register(email, password))).toMatchObject({ status: 409 });
  });

  it('Step 4 · reveals "unverified" only after the right password', async () => {
    expect(await fails(authApi.login(email, 'Wrong-pass1!'))).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(await fails(authApi.login(email, password))).toMatchObject({ status: 401, code: 'EMAIL_NOT_VERIFIED' });
  });

  it('Step 2 · a wrong code is a neutral 422; the right one signs in', async () => {
    expect(await fails(authApi.verifyEmail(email, '000000'))).toMatchObject({ status: 422, code: 'OPERATIONAL_ERROR' });
    await authApi.resendVerification(email);
    const res = await authApi.verifyEmail(email, latestOtp(email, 'EMAIL_VERIFICATION'));
    expect(res.user).toMatchObject({ email, isEmailVerified: true, isOnboarded: false });
    await tokenStore.set(res.tokens);
    expect(await fails(authApi.verifyEmail(email, '123456'))).toMatchObject({ status: 409 });
  });

  it('Step 3 · onboarding saves the profile, then 409s; prayer config saves', async () => {
    await expect(usersApi.onboardingStatus()).resolves.toEqual({ isOnboarded: false });
    const countries = await referenceApi.countries();
    expect(countries.find((c) => c.code === 'IN')).toMatchObject({ name: 'India' });
    const user = await usersApi.onboard({ displayName: 'Āʼishah', age: 29, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 });
    expect(user).toMatchObject({ displayName: 'Āʼishah', city: 'Pune', isOnboarded: true });
    expect(await fails(usersApi.onboard({ displayName: 'Again', city: 'Pune', country: 'India' }))).toMatchObject({ status: 409 });
    await expect(prayerTimesApi.saveConfig({ calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI' })).resolves.toBeDefined();
    await expect(
      prayerTimesApi.saveConfig({ calculationMode: 'MANUAL', manualTimes: { fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:45' } })
    ).resolves.toBeDefined();
  });

  it('Step 6 · lists this device by a readable name, never failing on the IP', async () => {
    const sessions = await authApi.sessions();
    const current = sessions.find((s) => s.current);
    expect(current).toMatchObject({ deviceName: 'iPhone · iOS 18', appVersion: '1.0' });
  });

  it('refreshes transparently when the access token is rejected, rotating the refresh token', async () => {
    const before = tokenStore.get()!;
    await tokenStore.set({ accessToken: 'not-a-valid-token', refreshToken: before.refreshToken });
    await expect(authApi.session()).resolves.toMatchObject({ email });
    const after = tokenStore.get()!;
    expect(after.refreshToken).not.toBe(before.refreshToken);
    // The old refresh token is single-use
    await tokenStore.set({ accessToken: 'not-a-valid-token', refreshToken: before.refreshToken });
    expect(await fails(authApi.session())).toMatchObject({ code: 'SESSION_EXPIRED' });
    await tokenStore.set(after); // (that refusal cleared the store)
  });

  it('Step 6 · change password: wrong current 403, unchanged 422, success returns a fresh session', async () => {
    expect(await fails(authApi.changePassword('Not-mine-1!', password2))).toMatchObject({ status: 403, code: 'INVALID_PASSWORD' });
    expect(await fails(authApi.changePassword(password, password))).toMatchObject({ status: 422, code: 'PASSWORD_UNCHANGED' });
    const res = await authApi.changePassword(password, password2);
    await tokenStore.set(res.tokens);
    await expect(authApi.session()).resolves.toMatchObject({ email });
  });

  it('Step 6 · signs out another device; a second attempt is 404 SESSION_NOT_FOUND', async () => {
    const other = await authApi.login(email, password2);
    const sessions = await authApi.sessions();
    const target = sessions.find((s) => !s.current)!;
    expect(target).toBeDefined();
    await authApi.revokeSession(target.id);
    expect(await fails(authApi.revokeSession(target.id))).toMatchObject({ status: 404, code: 'SESSION_NOT_FOUND' });
    // That device's refresh now fails
    const mine = tokenStore.get()!;
    await tokenStore.set({ accessToken: 'x', refreshToken: other.tokens.refreshToken });
    expect(await fails(authApi.session())).toMatchObject({ code: 'SESSION_EXPIRED' });
    await tokenStore.set(mine);
  });

  it('Step 4 · the 5th wrong password asks for a code, even with the right password after', async () => {
    for (let i = 0; i < 4; i++) {
      expect(await fails(authApi.login(email, `Wrong-pass${i}!`))).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    }
    expect(await fails(authApi.login(email, 'Wrong-pass4!'))).toMatchObject({ status: 401, code: 'PASSWORD_RESET_REQUIRED' });
    expect(await fails(authApi.login(email, password2))).toMatchObject({ code: 'PASSWORD_RESET_REQUIRED' });
  });

  it('Step 5 · reset: code → resetToken → new password signs in and ends other sessions', async () => {
    const oldTokens = tokenStore.get()!;
    // The 5th wrong password already emailed a PASSWORD_RESET code (screen 31 → 35)
    expect(await fails(authApi.verifyResetOtp(email, '000000'))).toMatchObject({ status: 422 });
    const { resetToken, expiresInSeconds } = await authApi.verifyResetOtp(email, latestOtp(email, 'PASSWORD_RESET'));
    expect(expiresInSeconds).toBe(600);
    expect(await fails(authApi.resetPassword(resetToken, 'short'))).toMatchObject({ status: 422 });
    const res = await authApi.resetPassword(resetToken, password3);
    expect(res.user.email).toBe(email);
    // Other sessions were signed out
    await tokenStore.set(oldTokens);
    expect(await fails(authApi.session())).toMatchObject({ code: 'SESSION_EXPIRED' });
    await tokenStore.set(res.tokens);
    // The forgot-password path always answers the same, for any email
    await expect(authApi.forgotPassword('nobody.here@example.com')).resolves.toBeDefined();
  });

  it('Step 8 · change email: needs the password, code goes to the new address', async () => {
    expect(await fails(usersApi.requestEmailChange(newEmail, 'Not-mine-1!'))).toMatchObject({ status: 403, code: 'INVALID_PASSWORD' });
    await usersApi.requestEmailChange(newEmail, password3);
    expect(await fails(usersApi.confirmEmailChange('000000'))).toMatchObject({ status: 422 });
    // The code row belongs to the user (still under the old address until confirmed)
    await usersApi.confirmEmailChange(latestOtp(email, 'EMAIL_CHANGE'));
    await expect(authApi.session()).resolves.toMatchObject({ email: newEmail });
    await expect(authApi.login(newEmail, password3)).resolves.toMatchObject({ user: { email: newEmail } });
  });

  it('Step 7 · delete: wrong password 403, then the emailed code deletes immediately', async () => {
    expect(await fails(authApi.initiateDeletion('Not-mine-1!'))).toMatchObject({ status: 403, code: 'INVALID_PASSWORD' });
    await authApi.initiateDeletion(password3);
    expect(await fails(authApi.confirmDeletion('000000'))).toMatchObject({ status: 422 });
    await authApi.confirmDeletion(latestOtp(newEmail, 'ACCOUNT_DELETION'));
    expect(await fails(authApi.session())).toMatchObject({ status: 401 });
    expect(await fails(authApi.login(newEmail, password3))).toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });
});
