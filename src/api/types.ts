/**
 * API types as the backend actually sends them.
 *
 * `generated/schema.ts` comes from the handoff's swagger.json and is used to
 * check that every URL we call exists in the contract (see `ApiPath`). Its
 * models are stale, so the shapes below are taken from the backend source
 * (muhasabah-backend/src) and say where they differ:
 *
 * - User: swagger has firstName/lastName; the server returns the Prisma User
 *   without password/tokenVersion, i.e. displayName, age, city, country,
 *   latitude, longitude, timezone, isOnboarded, isEmailVerified, isActive.
 *   (api-issue-39: resolved in the backend, not yet in the swagger.)
 * - Sessions: swagger has no model; the server adds deviceName and appVersion
 *   parsed from our User-Agent (api-issue-40: resolved in the backend).
 * - POST /users/email/request: the server requires `password` as well as
 *   `newEmail` (api-issue-38: resolved in the backend; the design predates it).
 */
import type { paths } from './generated/schema';

/** Every path in the contract, without the /v1 prefix that `Config.apiUrl` already has. */
export type ApiPath = keyof paths extends infer P ? (P extends `/v1${infer Rest}` ? Rest : never) : never;

/** Success envelope: `{ success: true, data, message }`. */
export interface Envelope<T> {
  success: true;
  data: T;
  message?: string;
}

/** Every tracking list (track-your-life tracking.repository.ts, `paginate`): one page of rows. */
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
  limit: number;
}

/** Error envelope: `{ success: false, error: { code, message, details? } }`. */
export interface ErrorEnvelope {
  success: false;
  error: { code?: string; message?: string; details?: unknown };
}

export interface User {
  id: string;
  email: string;
  isEmailVerified: boolean;
  displayName: string | null;
  age: number | null;
  city: string | null;
  country: string | null;
  isOnboarded: boolean;
  latitude: number | null;
  longitude: number | null;
  timezone: string | null;
  lastLoginAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/** Returned by login, verify-email, reset-password and change password. */
export interface AuthResponse {
  user: User;
  tokens: AuthTokens;
}

export interface MessageResponse {
  message: string;
}

export interface RegisterResponse {
  email: string;
  message: string;
}

export interface ResetTokenResponse {
  resetToken: string;
  /** 600: a confirmed code is good for 10 minutes. */
  expiresInSeconds: number;
}

export interface Session {
  id: string;
  /** e.g. "iPhone · iOS 18", "Chrome on Windows", "Unknown device". */
  deviceName: string;
  appVersion: string | null;
  userAgent: string | null;
  /** Returned by the API but never shown: the design shows no location. */
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
}

export interface OnboardingInput {
  /** 2–50 characters: letters and marks in any script, spaces, apostrophes, hyphens, ZWNJ. */
  displayName: string;
  /** Whole number, 6–120. */
  age?: number;
  /** 2–100 characters. */
  city: string;
  /** 2–100 characters. */
  country: string;
  /** Sent together with longitude, or not at all. */
  latitude?: number;
  longitude?: number;
}

export type ProfileInput = Partial<OnboardingInput> & { timezone?: string };

export interface OnboardingStatus {
  isOnboarded: boolean;
}

export type CalculationMode = 'AUTOMATIC' | 'MANUAL';
export type CalculationMethod = 'MWL' | 'ISNA' | 'EGYPT' | 'MAKKAH' | 'KARACHI' | 'TEHRAN';
export type PrayerName = 'fajr' | 'zuhr' | 'asr' | 'maghrib' | 'isha';
/** "HH:MM", 24-hour. */
export type ManualTimes = Record<PrayerName, string>;

export interface PrayerConfigInput {
  calculationMode: CalculationMode;
  apiMethod?: CalculationMethod;
  manualTimes?: ManualTimes;
}

export interface Country {
  name: string;
  code: string;
}
