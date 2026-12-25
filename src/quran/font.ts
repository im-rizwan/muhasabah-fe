import { useFonts } from 'expo-font';

/** The font King Fahd Complex made for its own text, unchanged. Loaded when a reader opens, not when the app does. */
export const QURAN_FONT = 'KFGQPC-Hafs-18';

export function useQuranFont(): { loaded: boolean; failed: boolean } {
  const [loaded, error] = useFonts({ [QURAN_FONT]: require('../../assets/fonts/KFGQPC-Hafs-18.ttf') });
  return { loaded, failed: !!error };
}
