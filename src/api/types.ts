/**
 * API types. None are written by hand:
 *
 * - what the API answers comes from the response contract's zod schemas
 *   (`schemas.ts`), which are compared with the backend's OpenAPI spec at
 *   compile time and with its real answers in development and tests
 *   (`responses.ts`, `validation.ts`);
 * - what the app sends comes from the spec itself (`Body` / `Query` of a
 *   route in `contract.ts`, generated into `generated/schema.ts` by
 *   `npm run api:types`).
 */
import type { z } from 'zod';
import type { Body } from './contract';
import type { errorEnvelope } from './schemas';

export type { ApiPath } from './contract';
export type {
  AccountAnswer,
  AuthResponse,
  AuthTokens,
  CalculationMethod,
  CalculationMode,
  Country,
  FieldError,
  MessageResponse,
  OnboardingStatus,
  Paginated,
  RegisterResponse,
  ResetTokenResponse,
  Session,
  User,
} from './schemas';

/** Success envelope: `{ success: true, data, message }`. */
export interface Envelope<T> {
  success: true;
  data: T;
  message?: string;
}

/** Error envelope: `{ success: false, error: { code, message, details? } }`. */
export type ErrorEnvelope = z.infer<typeof errorEnvelope>;

/** POST /users/onboarding: name 2–50 letters, age 13–120 (optional), city and country 2–100; latitude with longitude or neither. */
export type OnboardingInput = Body<'POST /users/onboarding'>;

/** PUT /users/profile: any of the onboarding fields. */
export type ProfileInput = Body<'PUT /users/profile'>;

/** PUT /prayer-times/config, as the spec describes it (prayer-times.ts narrows it to the two valid shapes). */
export type PrayerConfigInput = Body<'PUT /prayer-times/config'>;

export type PrayerName = 'fajr' | 'zuhr' | 'asr' | 'maghrib' | 'isha';
/** "HH:MM", 24-hour: all five, as manual mode needs them. */
export type ManualTimes = Record<PrayerName, string>;
