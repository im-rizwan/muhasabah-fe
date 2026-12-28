import type { User } from '@/api/types';
import { applyProfile, formOf, movesPlace, placeChanged, placeLine, profileBody, profileErrors, PROFILE_MESSAGES, type ProfileForm } from '../profile';
import { PRAYER_TIMES_UNKNOWN, prayerTimesLine } from '../summaries';
import { ApiError } from '@/api/errors';

const user: User = {
  id: 'u1',
  email: 'aisha@example.com',
  isEmailVerified: true,
  displayName: 'Āʼishah Rahman',
  age: 29,
  city: 'Pune',
  country: 'India',
  isOnboarded: true,
  latitude: 18.52,
  longitude: 73.86,
  timezone: 'Asia/Kolkata',
  lastLoginAt: null,
  isActive: true,
  createdAt: '2026-10-01T09:00:00.000Z',
  updatedAt: '2026-12-14T09:00:00.000Z',
};

const form = (patch: Partial<ProfileForm> = {}): ProfileForm => ({ ...formOf(user), ...patch });

describe('the profile form', () => {
  it('starts from the account, an unknown age as an empty field', () => {
    expect(formOf(user)).toEqual({ displayName: 'Āʼishah Rahman', age: '29', city: 'Pune', country: 'India', sex: null });
    expect(formOf({ ...user, age: null, city: null, displayName: null })).toEqual({ displayName: '', age: '', city: '', country: 'India', sex: null });
    expect(formOf(null)).toEqual({ displayName: '', age: '', city: '', country: '', sex: null });
  });

  it('checks the name and age as the backend does, in this page’s words (PR-Profile-errors)', () => {
    expect(profileErrors(form())).toEqual({});
    expect(profileErrors(form({ displayName: 'Aisha 2', age: '4' }))).toEqual({ displayName: PROFILE_MESSAGES.nameCharacters, age: PROFILE_MESSAGES.age });
    expect(PROFILE_MESSAGES.nameCharacters).toBe('Use letters, spaces, hyphens and apostrophes');
    expect(PROFILE_MESSAGES.age).toBe('Age can be from 18 to 120');
    expect(profileErrors(form({ displayName: '   ' })).displayName).toBe(PROFILE_MESSAGES.nameEmpty);
    expect(profileErrors(form({ displayName: 'A' })).displayName).toBe(PROFILE_MESSAGES.nameLength);
    expect(profileErrors(form({ displayName: 'a'.repeat(51) })).displayName).toBe(PROFILE_MESSAGES.nameLength);
    // Any script, apostrophes (straight and curly), hyphens, the joiner Persian names use
    for (const name of ['عائشة', 'Zoë O’Neil-Ahmed', "Abd'Allah", 'می‌نا']) expect(profileErrors(form({ displayName: name }))).toEqual({});
    for (const age of ['', '18', '120']) expect(profileErrors(form({ age }))).toEqual({});
    for (const age of ['17', '13', '5', '121', '2.5', 'ten', '-7']) expect(profileErrors(form({ age })).age).toBe(PROFILE_MESSAGES.age);
    // A new country clears the city: one has to be chosen there
    expect(profileErrors(form({ country: 'Pakistan', city: '' }))).toEqual({ city: PROFILE_MESSAGES.city });
    expect(PROFILE_MESSAGES.city).toBe('Choose your city.');
  });

  it('minimum age 18: 17 is refused, 18 taken and sent', () => {
    const saved = formOf(user);
    expect(profileErrors(form({ age: '17' }), saved)).toEqual({ age: PROFILE_MESSAGES.age });
    expect(profileErrors(form({ age: '18' }), saved)).toEqual({});
    expect(profileBody(user, form({ age: '18' }), null)).toEqual({ age: 18 });
  });

  it('an older account’s age under 18 is kept: the rest still saves, a new age gets the new rule', () => {
    const young: User = { ...user, age: 15 };
    const saved = formOf(young);
    expect(saved.age).toBe('15');
    // Unchanged: no age error, and the age isn't sent
    expect(profileErrors({ ...saved, displayName: 'Aisha' }, saved)).toEqual({});
    expect(profileBody(young, { ...saved, displayName: 'Aisha' }, null)).toEqual({ displayName: 'Aisha' });
    // Typed again with spaces round it, it's still the saved age
    expect(profileErrors({ ...saved, age: ' 15 ' }, saved)).toEqual({});
    // Changed to another age under 18: refused
    expect(profileErrors({ ...saved, age: '16' }, saved)).toEqual({ age: PROFILE_MESSAGES.age });
    // Cleared or raised to 18: fine
    expect(profileErrors({ ...saved, age: '' }, saved)).toEqual({});
    expect(profileBody(young, { ...saved, age: '' }, null)).toEqual({ age: null });
    expect(profileErrors({ ...saved, age: '18' }, saved)).toEqual({});
  });

  it('sees a new city or country as a move, not a name or age', () => {
    expect(placeChanged(form(), form({ displayName: 'Aisha', age: '30' }))).toBe(false);
    expect(placeChanged(form(), form({ city: ' Pune ' }))).toBe(false);
    expect(placeChanged(form(), form({ city: 'Mumbai' }))).toBe(true);
    expect(placeChanged(form(), form({ country: 'Pakistan' }))).toBe(true);
  });

  it('reads the place as one line', () => {
    expect(placeLine(user)).toBe('Pune, India');
    expect(placeLine({ city: null, country: 'India' })).toBe('India');
    expect(placeLine(null)).toBe('');
  });
});

describe('what Save sends', () => {
  it('nothing when nothing changed, spaces folded as the API stores them', () => {
    expect(profileBody(user, form(), null)).toBeNull();
    expect(profileBody(user, form({ displayName: '  Āʼishah   Rahman ' }), null)).toBeNull();
  });

  it('only what changed', () => {
    expect(profileBody(user, form({ displayName: 'Aisha', age: '30' }), null)).toEqual({ displayName: 'Aisha', age: 30 });
  });

  it('a cleared age as null, which the backend takes to forget it', () => {
    expect(profileBody(user, form({ age: '' }), null)).toEqual({ age: null });
    expect(profileBody({ ...user, age: null }, form({ age: '' }), null)).toBeNull();
  });

  it('a new city with its coordinates (2 decimals), so old coordinates never stay with it', () => {
    expect(profileBody(user, form({ city: 'Mumbai' }), { latitude: 19.07609, longitude: 72.877426 })).toEqual({
      city: 'Mumbai',
      country: 'India',
      latitude: 19.08,
      longitude: 72.88,
    });
    // Couldn't look them up: the server clears the old ones
    expect(profileBody(user, form({ city: 'Mumbai' }), null)).toEqual({ city: 'Mumbai', country: 'India' });
  });

  it('a fresh fix of the same place, and not the same fix again', () => {
    expect(profileBody(user, form(), { latitude: 18.5601, longitude: 73.81 })).toEqual({ latitude: 18.56, longitude: 73.81 });
    expect(profileBody(user, form(), { latitude: 18.5249, longitude: 73.8611 })).toBeNull();
  });

  it('knows which saves move the place prayer times follow', () => {
    expect(movesPlace({ displayName: 'Aisha' })).toBe(false);
    expect(movesPlace({ city: 'Mumbai', country: 'India' })).toBe(true);
    expect(movesPlace({ latitude: 1, longitude: 2 })).toBe(true);
  });
});

describe('the account while a save waits (as users.service.ts will hold it)', () => {
  it('takes the new name and age', () => {
    expect(applyProfile(user, { displayName: 'Aisha', age: null })).toMatchObject({ displayName: 'Aisha', age: null, city: 'Pune', latitude: 18.52 });
  });

  it('a new place with coordinates keeps them; the time zone follows from the server', () => {
    expect(applyProfile(user, { city: 'Mumbai', country: 'India', latitude: 19.08, longitude: 72.88 })).toMatchObject({
      city: 'Mumbai',
      latitude: 19.08,
      longitude: 72.88,
      timezone: 'Asia/Kolkata',
    });
  });

  it('a new place without them forgets the old coordinates and time zone', () => {
    expect(applyProfile(user, { city: 'Mumbai', country: 'India' })).toMatchObject({ city: 'Mumbai', latitude: null, longitude: null, timezone: null });
  });

  it('is the same applied twice (laid again after every refetch)', () => {
    const body = { city: 'Mumbai', country: 'India' };
    expect(applyProfile(applyProfile(user, body), body)).toEqual(applyProfile(user, body));
  });
});

describe('the Prayer times row on Settings', () => {
  it('says how the times are worked out (ST-Settings: "Calculated for Pune")', () => {
    expect(prayerTimesLine({ mode: 'AUTOMATIC', city: 'Pune', hasLocation: true, configError: null })).toBe('Calculated for Pune');
    expect(prayerTimesLine({ mode: 'AUTOMATIC', city: 'Pune', hasLocation: false, configError: null })).toBe('Add your city to calculate times');
    expect(prayerTimesLine({ mode: 'MANUAL', city: 'Pune', hasLocation: true, configError: null })).toBe('Times you enter');
    expect(prayerTimesLine({ mode: undefined, city: 'Pune', hasLocation: true, configError: new ApiError(404, 'OPERATIONAL_ERROR', 'Not found') })).toBe('Not set up yet');
    // Not known yet (loading, offline with nothing on the device): what the row is for, never a guess,
    // so the row doesn't grow by a line when the mode arrives
    expect(prayerTimesLine({ mode: undefined, city: 'Pune', hasLocation: true, configError: null })).toBe(PRAYER_TIMES_UNKNOWN);
    expect(PRAYER_TIMES_UNKNOWN).toBe('How your times are worked out');
    expect(prayerTimesLine({ mode: undefined, city: 'Pune', hasLocation: true, configError: new ApiError(0, 'NETWORK_ERROR', 'Offline') })).toBe(PRAYER_TIMES_UNKNOWN);
  });
});
