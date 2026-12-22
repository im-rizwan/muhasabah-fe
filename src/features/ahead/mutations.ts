import { useCallback } from 'react';
import { applyProfile, type ProfileBody } from '@/features/settings/profile';
import { beforeOf, saveProfile } from '@/features/settings/mutations';
import { useAuthStore } from '@/store/auth';
import { useOfflineMutation } from '@/sync';

/** Turns the time ahead on with a date of birth, or off, which also takes the date away. */
export function useTimeAhead() {
  const user = useAuthStore((s) => s.user);
  const { mutate } = useOfflineMutation(saveProfile);
  const save = useCallback(
    (body: ProfileBody, message: string) => {
      const now = useAuthStore.getState();
      if (!now.user) return;
      mutate({ userId: now.user.id, body, before: beforeOf(now.user) }, { toast: { message } });
      now.setUser(applyProfile(now.user, body));
    },
    [mutate]
  );
  return {
    /** Set once it is on. */
    birth: user?.timeAhead ? (user.birthDate?.slice(0, 10) ?? null) : null,
    /** An age given on Profile: under 18, it isn't offered. */
    age: user?.age ?? null,
    turnOn: (birthDate: string) => save({ birthDate, timeAhead: true }, 'The time ahead is on'),
    turnOff: () => save({ birthDate: null, timeAhead: false }, 'Hidden, and your date of birth removed'),
  };
}
