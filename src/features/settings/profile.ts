import type { Sex } from '@/api/schemas';
import type { ProfileInput, User } from '@/api/types';
import { AGE_MAX, AGE_MIN, messages } from '@/utils/validators';

/**
 * Settings › Profile (PR-Profile, flows/13): the fields PUT /users/profile
 * takes, with the onboarding profile step's checks (track-your-life
 * update-profile.dto.ts) and this page's words for them.
 */

/** What the form holds, as typed. */
export interface ProfileForm {
  displayName: string;
  /** Digits as typed; empty for none. */
  age: string;
  sex: Sex | null;
  city: string;
  country: string;
}

/** Coordinates for the place in the form, from the device's location or looked up for a typed city. */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

export type ProfileField = 'displayName' | 'age' | 'city';
export type ProfileErrors = Partial<Record<ProfileField, string>>;

/** What PUT /users/profile is sent: only what changed. `age: null` clears an age. */
export type ProfileBody = ProfileInput;

/** The page's words (PR-Profile-errors); the others the onboarding step's (PROPOSED there). */
export const PROFILE_MESSAGES = {
  nameCharacters: 'Use letters, spaces, hyphens and apostrophes',
  nameEmpty: messages.nameEmpty,
  nameLength: messages.nameLength,
  age: `Age can be from ${AGE_MIN} to ${AGE_MAX}`, // the design's words, 13 for its 6 (DESIGN_NOTES: minimum age 13)
  // PROPOSED: a new country clears the city, which then has to be chosen again
  city: 'Choose your city.',
} as const;

/** The backend's DISPLAY_NAME_PATTERN: letters and marks in any script, spaces, ' ’ -, ZWNJ. */
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}\s'’\-‌]+$/u;
export const NAME_MAX = 50;
export { AGE_MAX, AGE_MIN };

/** Spaces trimmed and folded, as the API stores names and places. */
export const tidy = (value: string) => value.trim().replace(/\s+/g, ' ');

export function formOf(user: Pick<User, 'displayName' | 'age' | 'sex' | 'city' | 'country'> | null | undefined): ProfileForm {
  return {
    displayName: user?.displayName ?? '',
    age: user?.age == null ? '' : String(user.age),
    sex: user?.sex ?? null,
    city: user?.city ?? '',
    country: user?.country ?? '',
  };
}

/** The age the form holds: a whole number, null when left empty, NaN when it isn't one. */
export function ageOf(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  return /^\d+$/.test(v) ? Number(v) : NaN;
}

/**
 * The checks Save runs. City and country come from the sheets and the device, already checked;
 * a new country clears the city, so a country with no city is the one place check.
 * The age is checked only when it isn't the saved one (`saved`): an account saved under the old
 * 6+ rule may hold an age under 13, and Save leaves an unchanged age out of what it sends, as the
 * backend leaves it unchecked, so the rest of the profile can still be saved.
 */
export function profileErrors(form: ProfileForm, saved?: ProfileForm): ProfileErrors {
  const errors: ProfileErrors = {};
  const name = tidy(form.displayName);
  if (!name) errors.displayName = PROFILE_MESSAGES.nameEmpty;
  else if (!DISPLAY_NAME_PATTERN.test(name)) errors.displayName = PROFILE_MESSAGES.nameCharacters;
  else if (name.length < 2 || name.length > NAME_MAX) errors.displayName = PROFILE_MESSAGES.nameLength;
  const age = ageOf(form.age);
  const ageKept = saved !== undefined && age === ageOf(saved.age);
  if (!ageKept && age !== null && (!Number.isInteger(age) || age < AGE_MIN || age > AGE_MAX)) errors.age = PROFILE_MESSAGES.age;
  if (tidy(form.country) && !tidy(form.city)) errors.city = PROFILE_MESSAGES.city;
  return errors;
}

/** True when the city or country in the form isn't the saved one: prayer times will follow the new place. */
export function placeChanged(saved: ProfileForm, form: ProfileForm): boolean {
  return tidy(form.city) !== tidy(saved.city) || tidy(form.country) !== tidy(saved.country);
}

/** 2 decimals is about 1 km: plenty for prayer times, and no more precise than needed (as onboarding sends). */
export const roundCoordinate = (n: number) => Math.round(n * 100) / 100;

/**
 * The PUT body for what changed, or null when nothing did. A new place is
 * sent with its coordinates when the phone has them, so old coordinates never
 * stay with a new city; without them the backend clears the old ones (and the
 * time zone), and calculated prayer times ask for the city again.
 * `coords` alone (the same place, a fresh fix from the device) is sent too.
 */
export function profileBody(saved: User, form: ProfileForm, coords: Coordinates | null): ProfileBody | null {
  const body: ProfileBody = {};
  const name = tidy(form.displayName);
  if (name !== (saved.displayName ?? '')) body.displayName = name;
  const age = ageOf(form.age);
  if (age !== saved.age) body.age = age;
  if (form.sex !== (saved.sex ?? null)) body.sex = form.sex;
  const city = tidy(form.city);
  const country = tidy(form.country);
  const moved = city !== (saved.city ?? '') || country !== (saved.country ?? '');
  if (moved) {
    if (city) body.city = city;
    if (country) body.country = country;
  }
  if (coords) {
    const latitude = roundCoordinate(coords.latitude);
    const longitude = roundCoordinate(coords.longitude);
    if (moved || latitude !== saved.latitude || longitude !== saved.longitude) {
      body.latitude = latitude;
      body.longitude = longitude;
    }
  }
  return Object.keys(body).length ? body : null;
}

/** Whether a body moves the place prayer times are worked out for. */
export const movesPlace = (body: ProfileBody) =>
  body.city !== undefined || body.country !== undefined || body.latitude !== undefined || body.longitude !== undefined;

/**
 * The account as the server will hold it once `body` is saved, for the
 * screens meanwhile (pure, idempotent). Mirrors users.service.ts: new
 * coordinates are kept (the time zone follows when the server answers); a new
 * place without them clears the old coordinates and time zone.
 */
export function applyProfile(user: User, body: ProfileBody): User {
  const next: User = { ...user };
  if (body.displayName !== undefined) next.displayName = body.displayName;
  if (body.age !== undefined) next.age = body.age;
  if (body.sex !== undefined) next.sex = body.sex;
  if (body.birthDate !== undefined) next.birthDate = body.birthDate && `${body.birthDate}T00:00:00.000Z`;
  if (body.timeAhead !== undefined) next.timeAhead = body.timeAhead;
  const placeMoves =
    (body.city !== undefined && body.city !== user.city) || (body.country !== undefined && body.country !== user.country);
  if (body.city !== undefined) next.city = body.city;
  if (body.country !== undefined) next.country = body.country;
  if (body.latitude !== undefined && body.longitude !== undefined) {
    next.latitude = body.latitude;
    next.longitude = body.longitude;
  } else if (placeMoves) {
    next.latitude = null;
    next.longitude = null;
    next.timezone = null;
  }
  return next;
}

/** "Pune, India", or whichever of the two is known. */
export const placeLine = (user: Pick<User, 'city' | 'country'> | null | undefined) =>
  [user?.city, user?.country].filter(Boolean).join(', ');
