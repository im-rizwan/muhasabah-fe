import { PUBLIC, request, WAKE_TIMEOUT_MS } from './client';
import { isApiError } from './errors';
import type { AuthTokens } from './types';
import { withKey } from './vault';

/**
 * /v1/auth endpoints. Screens map their errors as flows.md describes;
 * `ApiError.code` and `status` carry what's needed.
 */
/**
 * The number of each sign-up begun since the app was opened. The code in the
 * email works only together with it, so nobody else's password can end up on
 * the account. In memory here; features/auth/begun.ts keeps the one that waits
 * for its code, and otherwise the right password gives the number again.
 */
const signUps = new Map<string, string>();
const remember = (email: string, signUp: unknown) => {
  if (typeof signUp === 'string') signUps.set(email.toLowerCase(), signUp);
};
const withSignUp = (email: string) => {
  const signUp = signUps.get(email.toLowerCase());
  return signUp ? { signUp } : null;
};

/**
 * Asks the server to say it when an address has an account: 409 EMAIL_TAKEN,
 * and 404 SIGN_UP_NOT_FOUND. Without it an app from before gets the old answers.
 */
const SAY = { sayIfTaken: true };

export const authApi = {
  /**
   * 201 for a new address, and for one that was never confirmed.
   * 409 EMAIL_TAKEN when it has an account (Rizwan, 28 December 2026: "Say it straight away"),
   * though not always: past 10 a day for one network and 50 for everybody it is 201 there too,
   * so that nobody can check a long list of addresses. Then only the email tells.
   * `agreed` is the version of the Terms they ticked (features/auth/agreement.ts).
   * 403 TERMS_NOT_AGREED when the server wants another one.
   */
  register: async (email: string, password: string, agreed?: string) => {
    const answer = await request('POST /auth/register', { body: { email, password, ...SAY, ...(agreed ? { agreed } : null) }, config: PUBLIC });
    remember(email, (answer as { signUp?: unknown }).signUp);
    return answer;
  },
  /** The number of the sign-up that this app began with that address. */
  signUpOf: (email: string) => signUps.get(email.toLowerCase()) ?? null,
  /** Goes on with a sign-up from before the app was closed (features/auth/begun.ts). */
  goOnWith: remember,

  /** 200 signs in. 422 wrong or expired code. 409 EMAIL_TAKEN: confirmed already (422 too, from an older server). 429 too many tries. */
  verifyEmail: (email: string, otp: string) =>
    request('POST /auth/verify-email', { body: { email, otp, ...SAY, ...withSignUp(email) }, config: PUBLIC }),

  /**
   * 409 EMAIL_TAKEN, 404 SIGN_UP_NOT_FOUND and 503 say why no code comes; an older server
   * answers 200 whatever happens. 429 after 5 codes in 15 minutes.
   * TODO(api-issue-42): no server cooldown; the client waits 60 s between sends.
   */
  resendVerification: (email: string) =>
    request('POST /auth/resend-verification', { body: { email, ...SAY, ...withSignUp(email) }, config: PUBLIC }),

  /**
   * 401 INVALID_CREDENTIALS | PASSWORD_RESET_REQUIRED (no code is sent by itself) |
   * EMAIL_NOT_VERIFIED | ACCOUNT_DEACTIVATED.
   */
  login: async (email: string, password: string) => {
    try {
      return await request('POST /auth/login', { body: { email, password }, config: PUBLIC });
    } catch (error) {
      if (isApiError(error) && error.code === 'EMAIL_NOT_VERIFIED') remember(email, error.details?.signUp);
      throw error;
    }
  },

  /** Always succeeds vaguely (never confirms an account). 429 after 5 in 15 minutes. */
  forgotPassword: (email: string) =>
    request('POST /auth/forgot-password', { body: { email }, config: PUBLIC }),

  /** TODO(api-issue-42): client-side 60 s cooldown. */
  resendResetOtp: (email: string) =>
    request('POST /auth/resend-reset-otp', { body: { email }, config: PUBLIC }),

  /** 200 { resetToken, expiresInSeconds: 600 }. 422 wrong or expired code. */
  verifyResetOtp: (email: string, otp: string) =>
    request('POST /auth/verify-reset-otp', { body: { email, otp }, config: PUBLIC }),

  /**
   * Signs this device in, signs out every other one, and verifies the email
   * if needed. 422 INVALID_RESET_TOKEN after 10 minutes; 422 (no code) when
   * the password breaks a rule.
   */
  resetPassword: (resetToken: string, newPassword: string) =>
    request('POST /auth/reset-password', { body: { resetToken, newPassword }, config: PUBLIC }),

  /** Ends this session on the server. Public so it works with an expired access token. */
  logout: (refreshToken: string) => request('POST /auth/logout', { body: { refreshToken }, config: PUBLIC }),

  /** Signs out every device, this one included. */
  logoutAll: () => request('POST /auth/logout-all'),

  /**
   * Fresh tokens for this device; other devices signed out.
   * 403 INVALID_PASSWORD, 422 PASSWORD_UNCHANGED, 429 shared password budget.
   */
  changePassword: (currentPassword: string, newPassword: string) =>
    request('PUT /auth/password', { body: { currentPassword, newPassword } }),

  sessions: () => request('GET /auth/sessions'),

  /** 404 SESSION_NOT_FOUND when it was already signed out. */
  revokeSession: (id: string) => request('DELETE /auth/sessions/{id}', { path: { id } }),

  /** The current user. Used at launch, so it allows for a waking server. */
  session: () => request('GET /auth/session', { config: { timeout: WAKE_TIMEOUT_MS } }),

  /** Emails a code. 403 INVALID_PASSWORD, 429 shared password budget. */
  initiateDeletion: (password: string) =>
    request('POST /auth/delete-account/initiate', { body: { password } }),

  /**
   * Deletes immediately with the key (`keep.proof`), and gives null. Without it,
   * the day it will happen. 422 wrong or expired code, 409 REMOVAL_HELD.
   */
  confirmDeletion: async (otp: string, writeToken?: string) =>
    (await request('POST /auth/delete-account/confirm', { body: { otp }, config: withKey(writeToken) })).removalDue ?? null,
};

export type { AuthTokens };
