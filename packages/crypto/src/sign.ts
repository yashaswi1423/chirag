/**
 * sign.ts
 *
 * Ed25519 detached signing and verification using libsodium-wrappers.
 *
 * Signing flow (on device):
 *   1. Build payload object (must include `timestamp` ISO string).
 *   2. canonicalJson(payload) → UTF-8 string
 *   3. sha256Hex(canonical)   → eventHash (hex)
 *   4. sign(eventHash, privateKey) → signature (base64)
 *   5. Submit { payload, eventHash, signature, signerPublicKey } to API.
 *
 * Verification flow (on server):
 *   1. Recompute canonical + hash from received payload.
 *   2. Assert recomputed hash === submitted eventHash (tamper check).
 *   3. verify(eventHash, signature, signerPublicKey) → boolean.
 *   4. Check key not revoked at event timestamp.
 */

import _sodium from 'libsodium-wrappers';
import { hashPayload } from './hash.js';
import { decodePrivateKey, decodePublicKey } from './keypair.js';

async function sodium() {
  await _sodium.ready;
  return _sodium;
}

export interface SignedEnvelope {
  /** Original payload (plain object, pre-canonicalisation). */
  payload: unknown;
  /** SHA-256 hex of the canonical JSON representation. */
  eventHash: string;
  /** Base64 Ed25519 detached signature over the eventHash bytes (UTF-8). */
  signature: string;
  /** Base64 public key of the signer — registered with the server. */
  signerPublicKey: string;
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'HASH_MISMATCH' | 'INVALID_SIGNATURE' | 'KEY_REVOKED' | 'TIMESTAMP_EXPIRED' };

/**
 * Sign a payload. Returns a full SignedEnvelope ready for submission.
 *
 * @param payload        Any JSON-serialisable object. Must contain `timestamp` (ISO 8601).
 * @param privateKeyB64  Base64 Ed25519 private key (64 bytes).
 * @param publicKeyB64   Base64 Ed25519 public key (32 bytes).
 */
export async function signPayload(
  payload: unknown,
  privateKeyB64: string,
  publicKeyB64: string,
): Promise<SignedEnvelope> {
  const lib = await sodium();
  const { canonical, hash } = hashPayload(payload);

  // Sign the UTF-8 bytes of the hex hash string (not the payload bytes directly).
  // This keeps the signature small and deterministic regardless of payload size.
  const hashBytes = new TextEncoder().encode(hash);
  const privateKey = await decodePrivateKey(privateKeyB64);
  const sigBytes = lib.crypto_sign_detached(hashBytes, privateKey);

  return {
    payload,
    eventHash: hash,
    signature: lib.to_base64(sigBytes, lib.base64_variants.ORIGINAL),
    signerPublicKey: publicKeyB64,
    // canonical is not sent in the envelope but can be used for debugging
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ...(process.env['NODE_ENV'] === 'test' ? { _canonical: canonical } : {}),
  };
}

/**
 * Verify a SignedEnvelope. Performs all checks in order:
 *  1. Recompute hash and compare to submitted eventHash.
 *  2. Verify Ed25519 signature.
 *  3. (Optional) Check key revocation and timestamp window — caller supplies these.
 *
 * @param envelope          The envelope to verify.
 * @param revokedAt         ISO string of key revocation time, or null if not revoked.
 * @param timestampWindowMs Allowed clock skew in ms (default: 24 h).
 */
export async function verifyEnvelope(
  envelope: SignedEnvelope,
  revokedAt: string | null = null,
  timestampWindowMs = 24 * 60 * 60 * 1000,
): Promise<VerifyResult> {
  const lib = await sodium();

  // 1. Recompute hash and compare
  const { hash: recomputed } = hashPayload(envelope.payload);
  if (recomputed !== envelope.eventHash) {
    return { ok: false, reason: 'HASH_MISMATCH' };
  }

  // 2. Verify signature
  const hashBytes = new TextEncoder().encode(envelope.eventHash);
  const sigBytes = lib.from_base64(envelope.signature, lib.base64_variants.ORIGINAL);
  const pubKeyBytes = await decodePublicKey(envelope.signerPublicKey);

  let valid: boolean;
  try {
    valid = lib.crypto_sign_verify_detached(sigBytes, hashBytes, pubKeyBytes);
  } catch {
    valid = false;
  }
  if (!valid) {
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }

  // 3. Timestamp window check
  const payloadObj = envelope.payload as Record<string, unknown>;
  if (typeof payloadObj['timestamp'] === 'string') {
    const eventTime = new Date(payloadObj['timestamp']).getTime();
    const now = Date.now();
    if (Math.abs(now - eventTime) > timestampWindowMs) {
      return { ok: false, reason: 'TIMESTAMP_EXPIRED' };
    }
  }

  // 4. Key revocation check — key must not have been revoked BEFORE the event timestamp
  if (revokedAt !== null) {
    const revocationTime = new Date(revokedAt).getTime();
    const eventTs = typeof payloadObj['timestamp'] === 'string'
      ? new Date(payloadObj['timestamp']).getTime()
      : Date.now();
    if (revocationTime <= eventTs) {
      return { ok: false, reason: 'KEY_REVOKED' };
    }
    // If revocation happened AFTER the event, the event was validly signed — allow it.
  }

  return { ok: true };
}
