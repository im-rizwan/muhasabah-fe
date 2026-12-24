import type { Cipher } from './format';

/**
 * AES-256-GCM as every browser has it. The key it makes can be used but not
 * read out again, which is why the vault asks for a `Key` and not for bytes.
 */
export function webCipher(crypto: Crypto = globalThis.crypto): Cipher<CryptoKey> {
  const way = (nonce: Uint8Array, tied: Uint8Array): AesGcmParams => ({
    name: 'AES-GCM',
    iv: nonce as BufferSource,
    additionalData: tied as BufferSource,
    tagLength: 128,
  });
  return {
    key: (raw) => crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']),
    lock: async (key, nonce, plain, tied) =>
      new Uint8Array(await crypto.subtle.encrypt(way(nonce, tied), key, plain as BufferSource)),
    open: async (key, nonce, locked, tied) =>
      new Uint8Array(await crypto.subtle.decrypt(way(nonce, tied), key, locked as BufferSource)),
    macKey: (raw) => crypto.subtle.importKey('raw', raw as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
    mac: async (key, bytes) => new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes as BufferSource)),
    random: (length) => crypto.getRandomValues(new Uint8Array(length)),
  };
}
