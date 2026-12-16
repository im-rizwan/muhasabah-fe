import { AxiosError, AxiosHeaders, isCancel, type RawAxiosResponseHeaders } from 'axios';
import type { ErrorEnvelope } from './types';

/**
 * `error.code` values the backend sends (muhasabah-backend/src). Codes the
 * client adds itself: NETWORK_ERROR, TIMEOUT, SESSION_EXPIRED, CANCELED.
 */
export type ApiErrorCode =
  | 'INVALID_CREDENTIALS' // 401 sign-in: wrong email or password (never says which)
  | 'PASSWORD_RESET_REQUIRED' // 401 sign-in: 5th wrong password; a code was emailed
  | 'ACCOUNT_DEACTIVATED' // 401 sign-in, after the right password
  | 'EMAIL_NOT_VERIFIED' // 401 sign-in, after the right password
  | 'SESSION_REVOKED' // 401 any signed-in call: signed out elsewhere
  | 'INVALID_PASSWORD' // 403 current password wrong (change password, delete, change email)
  | 'PASSWORD_UNCHANGED' // 422 new password equals the current one
  | 'INVALID_RESET_TOKEN' // 422 confirmed code older than 10 minutes
  | 'SESSION_NOT_FOUND' // 404 device already signed out
  | 'RATE_LIMITED' // 429, wait in RateLimit-Reset
  | 'CONFLICT' // 409 from a unique constraint
  | 'OPERATIONAL_ERROR' // any AppError without a code, e.g. wrong/expired OTP (422) or 409s
  | 'INVALID_JSON'
  | 'INTERNAL_SERVER_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'SESSION_EXPIRED'
  | 'CANCELED'; // the caller aborted the request (e.g. a query was cancelled); says nothing about the connection

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | (string & {});
  /** Seconds until a 429 window resets (from RateLimit-Reset). */
  readonly retryAfterSeconds: number | null;

  constructor(status: number, code: string, message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }
  get isConflict(): boolean {
    return this.status === 409;
  }
  /** 422 without a code: the server rejected the input (wrong or expired code, validation). */
  get isUnprocessable(): boolean {
    return this.status === 422;
  }
  get isNetwork(): boolean {
    return this.code === 'NETWORK_ERROR' || this.code === 'TIMEOUT';
  }
  /** Whole minutes to wait, rounded up, for "try again in N minutes" copy. */
  get retryAfterMinutes(): number | null {
    return this.retryAfterSeconds === null ? null : Math.max(1, Math.ceil(this.retryAfterSeconds / 60));
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** True when the error has the given status and (optional) code. */
export function hasCode(error: unknown, code: ApiErrorCode): boolean {
  return isApiError(error) && error.code === code;
}

/**
 * Seconds from a `RateLimit-Reset` header (express-rate-limit standard
 * headers send delta-seconds). Falls back to Retry-After.
 */
export function readRetryAfter(headers: RawAxiosResponseHeaders | AxiosHeaders | undefined): number | null {
  if (!headers) return null;
  const get = (name: string): unknown =>
    headers instanceof AxiosHeaders ? headers.get(name) : (headers as Record<string, unknown>)[name] ?? (headers as Record<string, unknown>)[name.toLowerCase()];
  for (const name of ['RateLimit-Reset', 'ratelimit-reset', 'Retry-After', 'retry-after']) {
    const raw = get(name);
    const seconds = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : NaN;
    if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  }
  return null;
}

/** Turns anything axios throws into an ApiError. */
export function toApiError(error: unknown): ApiError {
  if (isApiError(error)) return error;
  if (isCancel(error)) return new ApiError(0, 'CANCELED', 'Request cancelled');
  if (error instanceof AxiosError) {
    if (!error.response) {
      const timedOut = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT';
      return new ApiError(0, timedOut ? 'TIMEOUT' : 'NETWORK_ERROR', error.message);
    }
    const { status, data, headers } = error.response;
    const body = (data ?? {}) as Partial<ErrorEnvelope>;
    const code = body.error?.code || 'OPERATIONAL_ERROR';
    const message = body.error?.message || error.message;
    return new ApiError(status, code, message, status === 429 ? readRetryAfter(headers) : null);
  }
  return new ApiError(0, 'NETWORK_ERROR', error instanceof Error ? error.message : String(error));
}
