/**
 * keypair.ts
 *
 * Ed25519 keypair generation and serialisation helpers using libsodium-wrappers.
 *
 * Serialisation format:
 *   publicKey  — base64 string (32 bytes)
 *   privateKey — base64 string (64 bytes, libsodium "secret key" = seed || public)
 *
 * The private key must NEVER leave the device / browser.
 * Only the publicKey is registered with the server.
 */

import _sodium from 'libsodium-wrappers';

async function sodium() {
  await _sodium.ready;
  return _sodium;
}

export interface KeyPair {
  publicKey: string;  // base64
  privateKey: string; // base64 — keep secret
}

/**
 * Generate a fresh Ed25519 keypair.
 */
export async function generateKeyPair(): Promise<KeyPair> {
  const lib = await sodium();
  const kp = lib.crypto_sign_keypair();
  return {
    publicKey: lib.to_base64(kp.publicKey, lib.base64_variants.ORIGINAL),
    privateKey: lib.to_base64(kp.privateKey, lib.base64_variants.ORIGINAL),
  };
}

/**
 * Decode a base64 public key string to Uint8Array.
 */
export async function decodePublicKey(b64: string): Promise<Uint8Array> {
  const lib = await sodium();
  return lib.from_base64(b64, lib.base64_variants.ORIGINAL);
}

/**
 * Decode a base64 private key string to Uint8Array.
 */
export async function decodePrivateKey(b64: string): Promise<Uint8Array> {
  const lib = await sodium();
  return lib.from_base64(b64, lib.base64_variants.ORIGINAL);
}
