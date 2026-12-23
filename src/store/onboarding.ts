import { create } from 'zustand';
import type { Sex } from '@/api/schemas';
import type { User } from '@/api/types';

export interface Located {
  latitude: number;
  longitude: number;
  /** Where the coordinates came from: the device's location, or the typed city. */
  source: 'device' | 'geocoded';
}

interface OnboardingState {
  displayName: string;
  age: string;
  sex: Sex | null;
  city: string;
  country: string;
  /** ISO code, for the method suggestion. */
  countryCode: string | null;
  located: Located | null;
  /** POST /users/onboarding has succeeded; later edits use PUT /users/profile. */
  saved: boolean;

  setAbout: (v: { displayName: string; age: string; sex: Sex | null }) => void;
  setWhere: (v: { city: string; country: string; countryCode: string | null; located: Located | null }) => void;
  markSaved: () => void;
  /** Prefill from an account that already has a profile. */
  fromUser: (user: User) => void;
  reset: () => void;
}

const empty = { displayName: '', age: '', sex: null, city: '', country: '', countryCode: null, located: null, saved: false };

export const useOnboardingStore = create<OnboardingState>((set) => ({
  ...empty,
  setAbout: (v) => set(v),
  setWhere: (v) => set(v),
  markSaved: () => set({ saved: true }),
  fromUser: (user) =>
    set((s) => ({
      displayName: s.displayName || user.displayName || '',
      age: s.age || (user.age ? String(user.age) : ''),
      sex: s.sex ?? user.sex ?? null,
      city: s.city || user.city || '',
      country: s.country || user.country || '',
      located:
        s.located ?? (user.latitude !== null && user.longitude !== null ? { latitude: user.latitude, longitude: user.longitude, source: 'geocoded' } : null),
      saved: s.saved || user.isOnboarded,
    })),
  reset: () => set(empty),
}));
