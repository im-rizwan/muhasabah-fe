import { create } from 'zustand';

/** A confirmed reset code works for 10 minutes (screen 38). */
export const RESET_TOKEN_LIFETIME_MS = 10 * 60 * 1000;

interface ResetState {
  email: string;
  /** From POST /auth/verify-reset-otp. Kept in memory only, never in a URL. */
  resetToken: string | null;
  confirmedAt: number | null;
  confirm: (email: string, resetToken: string) => void;
  clear: () => void;
}

export const useResetStore = create<ResetState>((set) => ({
  email: '',
  resetToken: null,
  confirmedAt: null,
  confirm: (email, resetToken) => set({ email, resetToken, confirmedAt: Date.now() }),
  clear: () => set({ email: '', resetToken: null, confirmedAt: null }),
}));
