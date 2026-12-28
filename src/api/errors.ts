import { AxiosError, AxiosHeaders, isCancel, type RawAxiosResponseHeaders } from 'axios';
import type { FieldError } from './schemas';
import type { ErrorEnvelope } from './types';

/**
 * `error.code` values the backend sends (track-your-life/src). Codes the
 * client adds itself: NETWORK_ERROR, TIMEOUT, SESSION_EXPIRED, CANCELED,
 * SERVER_WAKING, CONTRACT_MISMATCH.
 */
export type ApiErrorCode =
  | 'INVALID_CREDENTIALS' // 401 sign-in: wrong email or password (never says which)
  | 'PASSWORD_RESET_REQUIRED' // 401 sign-in: 5th wrong password; a code was emailed
  | 'ACCOUNT_DEACTIVATED' // 401 sign-in, after the right password
  | 'EMAIL_NOT_VERIFIED' // 401 sign-in, after the right password
  | 'SESSION_REVOKED' // 401 any signed-in call: signed out elsewhere
  | 'INVALID_PASSWORD' // 403 current password wrong (change password, delete, change email)
  | 'PASSWORD_UNCHANGED' // 422 new password equals the current one
  | 'EMAIL_TAKEN' // 409 the address has an account: sign-up, its code, a new code, and changing the email
  | 'SIGN_UP_NOT_FOUND' // 404 a new code for a sign-up that has run out
  | 'EMAIL_LIMIT' // 503 today's emails are used up
  | 'EMAIL_SERVICE_ERROR' // 503 the email couldn't be sent
  | 'INVALID_RESET_TOKEN' // 422 confirmed code older than 10 minutes
  | 'TERMS_NOT_AGREED' // 403 sign-up: without the version of the Terms that counts now (an older app)
  | 'SESSION_NOT_FOUND' // 404 device already signed out
  | 'RATE_LIMITED' // 429, wait in RateLimit-Reset
  | 'CONFLICT' // 409 from a unique constraint
  | 'VALIDATION_ERROR' // 422 the request broke a rule; `fieldErrors` lists each field
  | 'ITEM_IN_USE' // 409 deleting a list item logs use; details { usageCount, canArchive }
  | 'ITEM_ARCHIVED' // 422 a log uses an archived item; details { field, id }
  | 'PRAYER_ALREADY_LOGGED' // 409 that prayer is already logged on that day
  | 'JUMMAH_NOT_FRIDAY' // 400 Jumu'ah on a day that isn't a Friday
  | 'SLEEP_OVERLAP' // 409 a night overlapping one already logged
  | 'IDEMPOTENCY_KEY_REUSED' // 422 the same Idempotency-Key with a different body
  | 'IDEMPOTENCY_REQUEST_IN_PROGRESS' // 409 the first request with this key hasn't finished
  | 'OPERATIONAL_ERROR' // any AppError without a code, e.g. wrong/expired OTP (422), 404 not found, or 409s
  | 'INVALID_JSON'
  | 'INTERNAL_SERVER_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'SESSION_EXPIRED'
  | 'SERVER_WAKING' // 502/503/504 from the host's proxy (or its HTML page) while the server starts, and it didn't wake in time (api/wake.ts)
  | 'CANCELED' // the caller aborted the request (e.g. a query was cancelled); says nothing about the connection
  | 'CONTRACT_MISMATCH'; // development and tests only: the answer didn't match src/api/responses.ts (validation.ts)

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | (string & {});
  /** Seconds to wait before trying again: a 429's RateLimit-Reset, or a Retry-After on any answer (e.g. a 503). */
  readonly retryAfterSeconds: number | null;
  /**
   * The error's `details`, when the server sends them: e.g. 409 ITEM_IN_USE
   * `{ usageCount, canArchive }`, 422 ITEM_ARCHIVED `{ field, id }`, a 409 for
   * a taken name `{ archived, id }`.
   */
  readonly details: Record<string, unknown> | null;
  /** A 422 VALIDATION_ERROR's fields, one entry per invalid field (empty otherwise). */
  readonly fieldErrors: FieldError[];

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfterSeconds: number | null = null,
    details: Record<string, unknown> | null = null,
    fieldErrors: FieldError[] = []
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.details = details;
    this.fieldErrors = fieldErrors;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }
  get isConflict(): boolean {
    return this.status === 409;
  }
  /** 422: the server rejected the input (a wrong or expired code: OPERATIONAL_ERROR; a broken rule: VALIDATION_ERROR). */
  get isUnprocessable(): boolean {
    return this.status === 422;
  }
  /** The server was asleep and didn't finish starting in time (api/wake.ts): say it is waking, not that something broke. */
  get isWaking(): boolean {
    return this.code === 'SERVER_WAKING';
  }
  get isNetwork(): boolean {
    return this.code === 'NETWORK_ERROR' || this.code === 'TIMEOUT';
  }
  /** Whole minutes to wait, rounded up, for "try again in N minutes" copy. */
  get retryAfterMinutes(): number | null {
    return this.retryAfterSeconds === null ? null : Math.max(1, Math.ceil(this.retryAfterSeconds / 60));
  }
}

/**
 * An answer that didn't match the response contract (validation.ts). Only
 * raised in tests; development builds log it instead, release builds never check.
 */
export class ContractError extends ApiError {
  readonly route: string;
  constructor(route: string, status: number, problem: string) {
    super(status, 'CONTRACT_MISMATCH', `${route} answered ${status} with a body that doesn't match the API contract:\n${problem}`);
    this.name = 'ContractError';
    this.route = route;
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
 * Seconds to wait, from a `RateLimit-Reset` header (express-rate-limit
 * standard headers send delta-seconds), falling back to Retry-After (seconds
 * or an HTTP date). With `retryAfterOnly`, Retry-After alone: express-rate-limit
 * sends RateLimit-Reset on every answer, so outside a 429 it says nothing.
 */
export function readRetryAfter(
  headers: RawAxiosResponseHeaders | AxiosHeaders | undefined,
  options: { retryAfterOnly?: boolean; now?: number } = {}
): number | null {
  if (!headers) return null;
  const get = (name: string): unknown =>
    headers instanceof AxiosHeaders ? headers.get(name) : (headers as Record<string, unknown>)[name] ?? (headers as Record<string, unknown>)[name.toLowerCase()];
  const names = options.retryAfterOnly ? ['Retry-After', 'retry-after'] : ['RateLimit-Reset', 'ratelimit-reset', 'Retry-After', 'retry-after'];
  for (const name of names) {
    const raw = get(name);
    const seconds = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : NaN;
    if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
    if (typeof raw === 'string' && /retry-after/i.test(name)) {
      const at = Date.parse(raw);
      if (Number.isFinite(at)) return Math.max(0, Math.ceil((at - (options.now ?? Date.now())) / 1000));
    }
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
    const details = body.error?.details;
    return new ApiError(
      status,
      code,
      message,
      readRetryAfter(headers, { retryAfterOnly: status !== 429 }),
      details && typeof details === 'object' && !Array.isArray(details) ? (details as Record<string, unknown>) : null,
      Array.isArray(details) ? (details as FieldError[]) : []
    );
  }
  return new ApiError(0, 'NETWORK_ERROR', error instanceof Error ? error.message : String(error));
}
