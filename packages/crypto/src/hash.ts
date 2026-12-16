/**
 * hash.ts
 *
 * SHA-256 over the canonical JSON representation of a payload.
 * Returns hex string (lowercase, 64 chars).
 *
 * Uses Node's built-in `crypto` module so it works in Node and in
 * React Native via the `crypto` polyfill provided by expo.
 * On React Native, import from '@ayuverify/crypto/hash-rn' instead
 * (see hash-rn.ts) which uses expo-crypto.
 */

import { createHash } from 'node:crypto';
import { canonicalJson } from './canonical.js';

/**
 * Hash an already-serialised canonical JSON string.
 */
export function sha256Hex(canonicalString: string): string {
  return createHash('sha256').update(canonicalString, 'utf8').digest('hex');
}

/**
 * Canonicalise then hash a payload object.
 */
export function hashPayload(payload: unknown): { canonical: string; hash: string } {
  const canonical = canonicalJson(payload);
  const hash = sha256Hex(canonical);
  return { canonical, hash };
}
