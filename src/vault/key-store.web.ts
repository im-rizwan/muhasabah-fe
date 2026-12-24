import { browserKeyStore } from './browser-key-store';
import type { Cipher } from './format';
import type { KeyStore } from './held';

/** One account's keys in this browser. */
export const keyStore = (_cipher: Cipher<CryptoKey>, userId: string): KeyStore<CryptoKey> => browserKeyStore(userId);
