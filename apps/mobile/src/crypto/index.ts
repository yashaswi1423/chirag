/**
 * Mobile crypto module — REAL Ed25519 via libsodium-wrappers.
 *
 * The mobile app now runs as a web app (browser on PC or phone), so
 * WebAssembly is available and libsodium works fully — same library and
 * key format as the server's packages/crypto.
 *
 * Flow:
 *   1. getOrCreateKeyPair() — generates a real Ed25519 keypair, persisted
 *      to localStorage on web (survives page reloads).
 *   2. ensureKeyRegistered() — POSTs the public key to /auth/update-key
 *      once, so the server can verify subsequent ingest signatures.
 *   3. signPayload() — real Ed25519 detached signature over the canonical
 *      SHA-256 event hash — identical scheme to the server's verifyEnvelope.
 */
import _sodium from 'libsodium-wrappers';

// v3 — LoginSchema now includes devicePublicKey (Zod no longer strips it)
const STORAGE_KEY = 'ayuverify.device.keypair.v3';

async function sodium(): Promise<typeof _sodium> {
  await _sodium.ready;
  return _sodium;
}

// ---------------------------------------------------------------------------
// Key management — real Ed25519, persisted to localStorage on web
// ---------------------------------------------------------------------------

export interface KeyPair {
  publicKey: string;   // base64 (32 bytes)
  privateKey: string;  // base64 (64 bytes)
}

let cached: KeyPair | null = null;

export async function getOrCreateKeyPair(): Promise<KeyPair> {
  if (cached) return cached;

  // Restore from localStorage (web)
  try {
    const stored = (globalThis as any).localStorage?.getItem(STORAGE_KEY);
    if (stored) {
      const kp = JSON.parse(stored) as KeyPair;
      if (kp.publicKey && kp.privateKey) {
        cached = kp;
        return kp;
      }
    }
  } catch { /* ignore */ }

  const lib = await sodium();
  const kp = lib.crypto_sign_keypair();
  const pair: KeyPair = {
    publicKey:  lib.to_base64(kp.publicKey,  lib.base64_variants.ORIGINAL),
    privateKey: lib.to_base64(kp.privateKey, lib.base64_variants.ORIGINAL),
  };

  try {
    (globalThis as any).localStorage?.setItem(STORAGE_KEY, JSON.stringify(pair));
  } catch { /* in-memory only */ }
  cached = pair;
  return pair;
}

export async function getPublicKey(): Promise<string | null> {
  return (await getOrCreateKeyPair()).publicKey;
}

export async function clearKeyPair(): Promise<void> {
  cached = null;
  try {
    (globalThis as any).localStorage?.removeItem(STORAGE_KEY);
  } catch { /* ignore */ }
}

/**
 * Register the device public key with the server (once).
 * Returns the new publicKeyId.
 */
export async function ensureKeyRegistered(
  token: string,
  apiFetch: (path: string, opts: RequestInit) => Promise<Response>,
): Promise<string | null> {
  const kp = await getOrCreateKeyPair();
  try {
    const res = await apiFetch('/api/v1/auth/update-key', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ publicKey: kp.publicKey }),
    });
    const body = await res.json() as { ok?: boolean; publicKeyId?: string };
    if (res.ok && body.ok && body.publicKeyId) {
      try {
        (globalThis as any).localStorage?.setItem('ayuverify.keyRegistered', '1');
      } catch { /* ignore */ }
      return body.publicKeyId;
    }
  } catch { /* network error — will retry next time */ }
  return null;
}

// ---------------------------------------------------------------------------
// UUID v4 (crypto-quality on web)
// ---------------------------------------------------------------------------

export function uuidv4(): string {
  const g = (globalThis as any).crypto;
  if (g?.randomUUID) return g.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ---------------------------------------------------------------------------
// Canonical JSON — must match packages/crypto exactly
// ---------------------------------------------------------------------------

function sortKeys(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sortKeys);
  const obj = value as Record<string, unknown>;
  return Object.keys(obj).sort().reduce<Record<string, unknown>>((acc, k) => {
    acc[k] = sortKeys(obj[k]);
    return acc;
  }, {});
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

// ---------------------------------------------------------------------------
// SHA-256 (via libsodium's generichash or WebCrypto)
// ---------------------------------------------------------------------------

export async function sha256Hex(input: string): Promise<string> {
  return sha256HexBytes(new TextEncoder().encode(input));
}

export async function sha256HexBytes(bytes: Uint8Array | ArrayBuffer): Promise<string> {
  const g = (globalThis as any).crypto;
  if (g?.subtle) {
    const buf = await g.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(buf))
      .map((b: number) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback: libsodium generichash (SHA-256 not directly exposed; use blake2b not compatible)
  throw new Error('No SHA-256 available');
}

export async function hashPayload(payload: unknown): Promise<{ canonical: string; hash: string }> {
  const canonical = canonicalJson(payload);
  const hash = await sha256Hex(canonical);
  return { canonical, hash };
}

// ---------------------------------------------------------------------------
// Ed25519 signing — identical scheme to server's packages/crypto/sign.ts
// ---------------------------------------------------------------------------

export interface SignedEnvelope {
  payload: unknown;
  eventHash: string;
  signature: string;      // base64, 64 bytes
  signerPublicKey: string; // base64, 32 bytes
}

export async function signPayload(
  payload: unknown,
  privateKeyB64: string,
  publicKeyB64: string,
): Promise<SignedEnvelope> {
  const lib = await sodium();
  const { hash } = await hashPayload(payload);

  // Sign the UTF-8 bytes of the hex hash string — same as the server
  const hashBytes = new TextEncoder().encode(hash);
  const privBytes = lib.from_base64(privateKeyB64, lib.base64_variants.ORIGINAL);
  const sigBytes = lib.crypto_sign_detached(hashBytes, privBytes);

  return {
    payload,
    eventHash: hash,
    signature: lib.to_base64(sigBytes, lib.base64_variants.ORIGINAL),
    signerPublicKey: publicKeyB64,
  };
}

// ---------------------------------------------------------------------------
// SMS encoding (SIMULATED for demo) — same AYV1 format as packages/crypto
// ---------------------------------------------------------------------------

export async function encodeToSmsSegments(
  compactPayload: Record<string, unknown>,
  signature: string,
): Promise<string[]> {
  const payloadJson = JSON.stringify(compactPayload);
  const combined = `${payloadJson}::SIG::${signature}`;
  // base64 (browser)
  const encoded = btoa(unescape(encodeURIComponent(combined)));

  const DATA_CHARS = 151; // 160 - len("AYV1|1/3|")
  const chunks: string[] = [];
  for (let i = 0; i < encoded.length; i += DATA_CHARS) {
    chunks.push(encoded.slice(i, i + DATA_CHARS));
  }
  const total = chunks.length;
  return chunks.map((data, idx) => `AYV1|${idx + 1}/${total}|${data}`);
}
