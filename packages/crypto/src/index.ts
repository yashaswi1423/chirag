/**
 * @ayuverify/crypto
 *
 * Shared cryptographic primitives for AyuVerify v2.
 *
 * ALL hash and signature logic lives here and is imported by:
 *   - apps/api      (server-side verification)
 *   - apps/mobile   (device-side signing, via React Native compatible build)
 *   - apps/web      (browser-side signing, via browser-compatible build)
 *
 * Do NOT copy or re-implement these functions in other packages.
 */

export { canonicalJson } from './canonical.js';
export { sha256Hex, hashPayload } from './hash.js';
export { generateKeyPair, decodePublicKey, decodePrivateKey } from './keypair.js';
export type { KeyPair } from './keypair.js';
export { signPayload, verifyEnvelope } from './sign.js';
export type { SignedEnvelope, VerifyResult } from './sign.js';
export {
  encodeToSms,
  parseSmsSegment,
  reassembleSms,
} from './sms.js';
export type { SmsSegment, ReassembledSms } from './sms.js';
