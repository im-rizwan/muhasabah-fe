import type { Cipher } from './format';

/**
 * AES-256-GCM on a phone comes with `expo-crypto` 55, which needs the newer
 * Expo. Until then a phone build has no vault: it keeps everything on the
 * phone and sends nothing.
 */
export const deviceCipher = (): Cipher | null => null;
