import { PUBLIC, request, WAKE_TIMEOUT_MS } from './client';
import type { AuthTokens } from './types';

/**
 * /v1/auth endpoints. Screens map their errors as flows.md describes;
 * `ApiError.code` and `status` carry what's needed.
 */
export const authApi = {
  /** 201. 409 when the email has an account (Notice with Sign in / Reset password). */
  register: (email: string, password: string) =>
    request('POST /auth/register', { body: { email, password }, config: PUBLIC }),

  /** 200 signs in. 422 wrong or expired code. 409 already verified. 429 too many tries. */
  verifyEmail: (email: string, otp: string) =>
    request('POST /auth/verify-email', { body: { email, otp }, config: PUBLIC }),

  /**
   * Always the same vague success. 429 after 5 codes in 15 minutes.
   * TODO(api-issue-42): no server cooldown; the client waits 60 s between sends.
   */
  resendVerification: (email: string) =>
    request('POST /auth/resend-verification', { body: { email }, config: PUBLIC }),

  /**
   * 401 INVALID_CREDENTIALS | PASSWORD_RESET_REQUIRED (code emailed) |
   * EMAIL_NOT_VERIFIED | ACCOUNT_DEACTIVATED.
   */
  login: (email: string, password: string) =>
    request('POST /auth/login', { body: { email, password }, config: PUBLIC }),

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

  /** Deletes immediately. 422 wrong or expired code. */
  confirmDeletion: (otp: string) => request('POST /auth/delete-account/confirm', { body: { otp } }),
};

export type { AuthTokens };
