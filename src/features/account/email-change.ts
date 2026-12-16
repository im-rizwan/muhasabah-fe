import { create } from 'zustand';

/**
 * The address being confirmed, and the password that asked for it: sending a
 * new code repeats POST /users/email/request, which needs both. Memory only.
 */
interface EmailChangeState {
  newEmail: string;
  password: string;
  sentAt: number | null;
  set: (v: { newEmail: string; password: string }) => void;
  clear: () => void;
}

export const useEmailChangeStore = create<EmailChangeState>((set) => ({
  newEmail: '',
  password: '',
  sentAt: null,
  set: (v) => set({ ...v, sentAt: Date.now() }),
  clear: () => set({ newEmail: '', password: '', sentAt: null }),
}));
