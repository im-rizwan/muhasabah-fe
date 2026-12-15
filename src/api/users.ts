import { api } from './client';
import type { Country, MessageResponse, OnboardingInput, OnboardingStatus, PrayerConfigInput, ProfileInput, User } from './types';

export const usersApi = {
  profile: () => api.get<User>('/users/profile'),

  /** Used when someone comes back and edits after onboarding was saved. */
  updateProfile: (input: ProfileInput) => api.put<User>('/users/profile', input),

  /** 409 when already onboarded: skip to Today. */
  onboard: (input: OnboardingInput) => api.post<User>('/users/onboarding', input),

  onboardingStatus: () => api.get<OnboardingStatus>('/users/onboarding/status'),

  /**
   * Sends a code to the new address. 409 when it can't be used, 403
   * INVALID_PASSWORD, 429 with RateLimit-Reset.
   * api-issue-38 is resolved in the backend: the current password is now
   * required (the designs predate this, so screen 65 gains a password field).
   */
  requestEmailChange: (newEmail: string, password: string) =>
    api.post<MessageResponse>('/users/email/request', { newEmail, password }),

  /**
   * 422 wrong or expired code; 409 if the address was taken meanwhile. The
   * old address is told about the change (api-issue-38, resolved).
   */
  confirmEmailChange: (otp: string) => api.post<MessageResponse>('/users/email/confirm', { otp }),
};

export const prayerTimesApi = {
  /** AUTOMATIC needs the user's latitude and longitude saved first (400 otherwise). */
  saveConfig: (input: PrayerConfigInput) => api.put<unknown>('/prayer-times/config', input),
};

export const referenceApi = {
  countries: () => api.get<Country[]>('/reference/countries'),
};

/** TanStack Query keys, kept next to the calls they cache. */
export const queryKeys = {
  session: ['auth', 'session'] as const,
  sessions: ['auth', 'sessions'] as const,
  profile: ['users', 'profile'] as const,
  countries: ['reference', 'countries'] as const,
};
