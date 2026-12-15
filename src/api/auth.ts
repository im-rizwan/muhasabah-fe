import { api, PUBLIC, WAKE_TIMEOUT_MS } from './client';
import type { AuthResponse, AuthTokens, MessageResponse, RegisterResponse, ResetTokenResponse, Session, User } from './types';

/**
 * /v1/auth endpoints. Screens map their errors as flows.md describes;
 * `ApiError.code` and `status` carry what's needed.
 */
export const authApi = {
  /** 201. 409 when the email has an account (Notice with Sign in / Reset password). */
  register: (email: string, password: string) =>
    api.post<RegisterResponse>('/auth/register', { email, password }, PUBLIC),

  /** 200 signs in. 422 wrong or expired code. 409 already verified. 429 too many tries. */
  verifyEmail: (email: string, otp: string) =>
    api.post<AuthResponse>('/auth/verify-email', { email, otp }, PUBLIC),

  /**
   * Always the same vague success. 429 after 5 codes in 15 minutes.
   * TODO(api-issue-42): no server cooldown; the client waits 60 s between sends.
   */
  resendVerification: (email: string) =>
    api.post<MessageResponse>('/auth/resend-verification', { email }, PUBLIC),

  /**
   * 401 INVALID_CREDENTIALS | PASSWORD_RESET_REQUIRED (code emailed) |
   * EMAIL_NOT_VERIFIED | ACCOUNT_DEACTIVATED.
   */
  login: (email: string, password: string) =>
    api.post<AuthResponse>('/auth/login', { email, password }, PUBLIC),

  /** Always succeeds vaguely (never confirms an account). 429 after 5 in 15 minutes. */
  forgotPassword: (email: string) =>
    api.post<MessageResponse>('/auth/forgot-password', { email }, PUBLIC),

  /** TODO(api-issue-42): client-side 60 s cooldown. */
  resendResetOtp: (email: string) =>
    api.post<MessageResponse>('/auth/resend-reset-otp', { email }, PUBLIC),

  /** 200 { resetToken, expiresInSeconds: 600 }. 422 wrong or expired code. */
  verifyResetOtp: (email: string, otp: string) =>
    api.post<ResetTokenResponse>('/auth/verify-reset-otp', { email, otp }, PUBLIC),

  /**
   * Signs this device in, signs out every other one, and verifies the email
   * if needed. 422 INVALID_RESET_TOKEN after 10 minutes; 422 (no code) when
   * the password breaks a rule.
   */
  resetPassword: (resetToken: string, newPassword: string) =>
    api.post<AuthResponse>('/auth/reset-password', { resetToken, newPassword }, PUBLIC),

  /** Ends this session on the server. Public so it works with an expired access token. */
  logout: (refreshToken: string) => api.post<null>('/auth/logout', { refreshToken }, PUBLIC),

  /** Signs out every device, this one included. */
  logoutAll: () => api.post<null>('/auth/logout-all'),

  /**
   * Fresh tokens for this device; other devices signed out.
   * 403 INVALID_PASSWORD, 422 PASSWORD_UNCHANGED, 429 shared password budget.
   */
  changePassword: (currentPassword: string, newPassword: string) =>
    api.put<AuthResponse>('/auth/password', { currentPassword, newPassword }),

  sessions: () => api.get<Session[]>('/auth/sessions'),

  /** 404 SESSION_NOT_FOUND when it was already signed out. */
  revokeSession: (id: string) => api.delete<null>(`/auth/sessions/${encodeURIComponent(id)}`),

  /** The current user. Used at launch, so it allows for a waking server. */
  session: () => api.get<User>('/auth/session', { timeout: WAKE_TIMEOUT_MS }),

  /** Emails a code. 403 INVALID_PASSWORD, 429 shared password budget. */
  initiateDeletion: (password: string) =>
    api.post<MessageResponse>('/auth/delete-account/initiate', { password }),

  /** Deletes immediately. 422 wrong or expired code. */
  confirmDeletion: (otp: string) => api.post<MessageResponse>('/auth/delete-account/confirm', { otp }),
};

export type { AuthTokens };
