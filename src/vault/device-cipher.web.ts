import type { Cipher } from './format';
import { webCipher } from './webCipher';

export const deviceCipher = (): Cipher | null => webCipher() as unknown as Cipher;
