import { request } from './client';
import type { PrayerConfigBody } from './prayer-times';
import type { OnboardingInput, ProfileInput } from './types';
import { withKey } from './vault';

export const usersApi = {
  profile: () => request('GET /users/profile'),

  /** Used when someone comes back and edits after onboarding was saved. */
  updateProfile: (input: ProfileInput) => request('PUT /users/profile', { body: input }),

  /** 409 when already onboarded: skip to Today. */
  onboard: (input: OnboardingInput) => request('POST /users/onboarding', { body: input }),

  onboardingStatus: () => request('GET /users/onboarding/status'),

  /**
   * Sends a code to the new address. 409 when it can't be used, 403
   * INVALID_PASSWORD, 429 with RateLimit-Reset.
   * api-issue-38 is resolved in the backend: the current password is now
   * required (the designs predate this, so screen 65 gains a password field).
   */
  requestEmailChange: (newEmail: string, password: string) =>
    request('POST /users/email/request', { body: { newEmail, password } }),

  /**
   * 422 wrong or expired code; 409 if the address was taken meanwhile. The
   * old address is told about the change (api-issue-38, resolved). Null when
   * it's done; without the key (`keep.proof`), the day it will happen.
   */
  confirmEmailChange: async (otp: string, writeToken?: string) =>
    (await request('POST /users/email/confirm', { body: { otp }, config: withKey(writeToken) })).changeDue ?? null,
};

export const prayerTimesApi = {
  /** AUTOMATIC needs the user's latitude and longitude saved first (400 otherwise). */
  saveConfig: (input: PrayerConfigBody) => request('PUT /prayer-times/config', { body: input }),
};

export const referenceApi = {
  countries: () => request('GET /reference/countries'),
};

/** TanStack Query keys, kept next to the calls they cache. */
export const queryKeys = {
  session: ['auth', 'session'] as const,
  sessions: ['auth', 'sessions'] as const,
  profile: ['users', 'profile'] as const,
  countries: ['reference', 'countries'] as const,
};
