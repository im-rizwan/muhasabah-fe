import { create } from 'zustand';
import type { ArabicSize } from '@/quran/Ayah';
import { createKeyValueStorage, type KeyValueStorage } from '@/services/kv-storage';

/** How the Quran looks to someone on this device: picture 06. Kept on the device, the same for whoever uses it. */
export interface Looks {
  /** 1 to 6; 3 to begin with. */
  arabic: number;
  /** 1 to 5; 2 to begin with. */
  words: number;
  /** Off: the Arabic alone, running on as on a page. */
  translated: boolean;
}

export const ARABIC_SIZES: readonly ArabicSize[] = [21, 24, 27, 31, 35, 40].map((fontSize) => ({ fontSize, lineHeight: fontSize * 2 }));
export const WORD_SIZES: readonly { fontSize: number; lineHeight: number }[] = [14, 16, 18, 21, 24].map((fontSize) => ({ fontSize, lineHeight: Math.round(fontSize * 1.55) }));
const FIRST: Looks = { arabic: 3, words: 2, translated: true };

export const arabicSize = (looks: Looks): ArabicSize => ARABIC_SIZES[looks.arabic - 1]!;
export const wordSize = (looks: Looks) => WORD_SIZES[looks.words - 1]!;

const step = (value: unknown, sizes: readonly unknown[], first: number): number => (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= sizes.length ? (value as number) : first);

/** What was kept, with anything missing or out of range as it was to begin with. */
export function readLooks(raw: string | undefined): Looks {
  try {
    const kept = JSON.parse(raw ?? '{}') as Partial<Looks>;
    return { arabic: step(kept.arabic, ARABIC_SIZES, FIRST.arabic), words: step(kept.words, WORD_SIZES, FIRST.words), translated: kept.translated !== false };
  } catch {
    return FIRST;
  }
}

const KEY = 'looks';
let storage: KeyValueStorage | null = null;
const store = () => (storage ??= createKeyValueStorage('quran'));

export const useLooks = create<{ looks: Looks; change: (to: Partial<Looks>) => void }>((set, get) => ({
  looks: readLooks(store().getString(KEY)),
  change: (to) => {
    const looks = { ...get().looks, ...to };
    set({ looks });
    store().set(KEY, JSON.stringify(looks));
  },
}));

/** A verse on a card or in a sheet: small, and the same whatever someone reads in. */
export const NOTE_SIZE = { arabic: ARABIC_SIZES[1]!, words: WORD_SIZES[1]! } as const;
/** As the records take it (ledger/server/quran.ts). */
export const VERSE_NOTE_MAX = 2000;
