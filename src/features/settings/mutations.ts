import type { QueryKey } from '@tanstack/react-query';
import { prayerTimesKeys } from '@/api/prayer-times';
import type { ProfileInput, User } from '@/api/types';
import { queryKeys, usersApi } from '@/api/users';
import { write } from '@/api/endpoint';
import { timesCache } from '@/features/prayer-times/device-cache';
import { useAuthStore } from '@/store/auth';
import { defineOfflineMutation } from '@/sync';
import { applyProfile, movesPlace, type ProfileBody } from './profile';

/** The account fields a profile save changes, as they were before it (to put back if the server refuses it). */
export type ProfileBefore = Pick<User, 'displayName' | 'age' | 'city' | 'country' | 'latitude' | 'longitude' | 'timezone'>;

export interface SaveProfileVars {
  /** Whose profile: the device's account copy is only touched while they are the one signed in. */
  userId: string;
  body: ProfileBody;
  before: ProfileBefore;
}

export const beforeOf = (user: User): ProfileBefore => ({
  displayName: user.displayName,
  age: user.age,
  city: user.city,
  country: user.country,
  latitude: user.latitude,
  longitude: user.longitude,
  timezone: user.timezone,
});

/** Puts `user` in the auth store (and so the account copy kept with the tokens), if it is the one signed in. */
function keepSignedInUser(userId: string, make: (current: User) => User): void {
  const store = useAuthStore.getState();
  if (store.user?.id === userId) store.setUser(make(store.user));
}

/**
 * Save on Profile (PR-Profile): PUT /users/profile with what changed. Offline
 * it waits on the device like every write ("Profile saved · saved on this
 * device, will sync", PR-Offline). The signed-in account follows straight
 * away (`useSaveProfile`), and takes the server's answer once it is sent: its
 * time zone comes from the new coordinates. A new place drops today's prayer
 * times, which the server works out again for it.
 */
export const saveProfile = defineOfflineMutation<SaveProfileVars, User>({
  key: 'users.profile', // persisted with queued entries: never rename
  // The same account row as onboarding's POST: never reordered with it
  orderGroup: 'user-profile',
  // A cleared age is null, which the backend takes and its spec doesn't type (ProfileBody)
  request: (v) => write('PUT /users/profile', { body: v.body as ProfileInput }),
  optimistic: [
    {
      queryKey: () => queryKeys.profile,
      update: (old, v) => (old ? applyProfile(old as User, v.body) : old),
    },
  ],
  invalidate: (v) => {
    const keys: QueryKey[] = [queryKeys.profile];
    if (movesPlace(v.body)) keys.push(prayerTimesKeys.all);
    return keys;
  },
  onSuccess: (user, v) => {
    keepSignedInUser(v.userId, () => user);
    // The times saved on this device were for the old place
    if (movesPlace(v.body)) timesCache.clear();
  },
  // Refused (a 422 the form's checks didn't catch): the change is rolled back with the calm
  // toast, and the account goes back to what the server holds (or to what it was before).
  onConflict: async (_error, { vars }) => {
    const fresh = await usersApi.profile().catch(() => null);
    keepSignedInUser(vars.userId, (current) => (fresh && fresh.id === current.id ? fresh : { ...current, ...vars.before }));
    return null;
  },
});
