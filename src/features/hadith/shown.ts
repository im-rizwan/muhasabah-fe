import { create } from 'zustand';
import { createKeyValueStorage, type KeyValueStorage } from '@/services/kv-storage';

/**
 * Whether Today shows the hadith of the day. Kept on this device, like how the Quran looks (features/quran/looks.ts):
 * it is never sent, so nobody learns who reads it and who doesn't.
 */
const KEY = 'today';
let storage: KeyValueStorage | null = null;
const store = () => (storage ??= createKeyValueStorage('hadith'));

export const useHadithShown = create<{ shown: boolean; show: (on: boolean) => void }>((set) => ({
  shown: store().getString(KEY) !== 'off',
  show: (on) => {
    set({ shown: on });
    store().set(KEY, on ? 'on' : 'off');
  },
}));
