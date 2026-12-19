import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import type { User } from '@/api/types';
import { queryKeys, usersApi } from '@/api/users';
import { useAuthStore } from '@/store/auth';
import { useOfflineMutation } from '@/sync';
import { beforeOf, saveProfile } from './mutations';
import { applyProfile, type ProfileBody } from './profile';

const PROFILE_FIELDS = ['displayName', 'age', 'city', 'country', 'latitude', 'longitude', 'timezone', 'email'] as const;
const sameProfile = (a: User, b: User) => PROFILE_FIELDS.every((k) => a[k] === b[k]);

/**
 * GET /users/profile (with this device's unsent profile saves laid over it).
 * The signed-in account follows what it answers, so a change made on another
 * device reaches Today's greeting and the account copy kept on this device.
 */
export function useProfile() {
  const query = useQuery({ queryKey: queryKeys.profile, queryFn: usersApi.profile });
  const data = query.data;
  useEffect(() => {
    if (!data) return;
    const store = useAuthStore.getState();
    const current = store.user;
    // An older answer never undoes a newer account (a session check, a save answered since)
    if (!current || current.id !== data.id || data.updatedAt < current.updatedAt || sameProfile(current, data)) return;
    store.setUser({ ...current, ...data });
  }, [data]);
  return query;
}

/**
 * Saves the profile: queued like every write, with the "Profile saved" toast
 * (no Undo: Save is deliberate, flows/13). The signed-in account shows the
 * change straight away; the server's answer replaces it once sent.
 */
export function useSaveProfile() {
  const { mutate } = useOfflineMutation(saveProfile);
  return useCallback(
    (user: User, body: ProfileBody) => {
      mutate({ userId: user.id, body, before: beforeOf(user) }, { toast: { message: 'Profile saved' } });
      const store = useAuthStore.getState();
      if (store.user?.id === user.id) store.setUser(applyProfile(store.user, body));
    },
    [mutate]
  );
}
