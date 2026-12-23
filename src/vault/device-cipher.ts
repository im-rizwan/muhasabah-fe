import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha2';
import { aesDecryptAsync, aesEncryptAsync, AESEncryptionKey, AESSealedData, getRandomBytes } from 'expo-crypto';
import type { Cipher } from './format';

/** An AES key as the system holds it, or the bytes of a key for `mac`. */
type PhoneKey = AESEncryptionKey | Uint8Array;
const TAG = 16;
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, n) => x === b[n]);

/**
 * AES-256-GCM as the phone itself has it: CryptoKit on an iPhone, the system's
 * own cipher on Android, both through `expo-crypto`. HMAC and the random
 * numbers are those the rest of the vault uses on a phone.
 */
const phoneCipher: Cipher<PhoneKey> = {
  key: (raw) => AESEncryptionKey.import(raw),
  lock: async (key, nonce, plain, tied) => {
    const sealed = await aesEncryptAsync(plain, key as AESEncryptionKey, { nonce: { bytes: nonce }, tagLength: TAG, additionalData: tied });
    // One that the system chose instead would make a box that nobody can open
    if (!same(new Uint8Array(await sealed.iv()), nonce)) throw new Error('Locked with another nonce than the one given');
    return new Uint8Array(await sealed.ciphertext({ includeTag: true }));
  },
  open: async (key, nonce, locked, tied) => new Uint8Array(await aesDecryptAsync(AESSealedData.fromParts(nonce, locked, TAG), key as AESEncryptionKey, { additionalData: tied })),
  macKey: async (raw) => raw.slice(),
  mac: async (key, bytes) => hmac(sha256, key as Uint8Array, bytes),
  random: getRandomBytes,
};

export const deviceCipher = (): Cipher | null => phoneCipher as Cipher;
