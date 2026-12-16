/**
 * sms.ts
 *
 * Compact SMS payload encoding/decoding for offline fallback.
 * [SIMULATED — no real SMS gateway. Future work: integrate Twilio or similar.]
 *
 * Format per segment:  AYV1|<n>/<total>|<base64url-chunk>
 * Full payload:        base64url( compact-json-bytes || 64-byte-ed25519-sig )
 *
 * Segment size limit: 160 chars per SMS → prefix "AYV1|1/3|" = 9 chars → 151 data chars.
 * base64url encoding: 4 chars per 3 bytes.
 * Max payload bytes ≈ floor(151 * 3/4) * 3 segments ≈ 339 bytes of compact JSON + sig.
 */

import _sodium from 'libsodium-wrappers';

async function sodium() {
  await _sodium.ready;
  return _sodium;
}

const SMS_SEGMENT_PREFIX_LEN = 9; // "AYV1|1/3|"
const SMS_MAX_CHARS = 160;
const DATA_CHARS_PER_SEGMENT = SMS_MAX_CHARS - SMS_SEGMENT_PREFIX_LEN; // 151

export interface SmsSegment {
  raw: string; // full SMS text: "AYV1|1/3|<data>"
  index: number;
  total: number;
  data: string; // base64url chunk
}

/**
 * Encode a SignedEnvelope into ≤3 SMS segments.
 * Throws if the payload is too large to fit in 3 segments.
 */
export async function encodeToSms(
  compactPayload: Record<string, unknown>,
  signatureB64: string,
): Promise<SmsSegment[]> {
  const lib = await sodium();

  const sigBytes = lib.from_base64(signatureB64, lib.base64_variants.ORIGINAL);
  const payloadBytes = new TextEncoder().encode(JSON.stringify(compactPayload));
  const combined = new Uint8Array(payloadBytes.length + sigBytes.length);
  combined.set(payloadBytes, 0);
  combined.set(sigBytes, payloadBytes.length);

  const encoded = lib.to_base64(combined, lib.base64_variants.URLSAFE_NO_PADDING);

  if (encoded.length > DATA_CHARS_PER_SEGMENT * 3) {
    throw new Error(
      `SMS payload too large: ${encoded.length} chars, max ${DATA_CHARS_PER_SEGMENT * 3}`,
    );
  }

  const chunks: string[] = [];
  for (let i = 0; i < encoded.length; i += DATA_CHARS_PER_SEGMENT) {
    chunks.push(encoded.slice(i, i + DATA_CHARS_PER_SEGMENT));
  }

  const total = chunks.length;
  return chunks.map((data, idx) => ({
    raw: `AYV1|${idx + 1}/${total}|${data}`,
    index: idx + 1,
    total,
    data,
  }));
}

/**
 * Parse a single SMS segment string.
 */
export function parseSmsSegment(raw: string): SmsSegment {
  const parts = raw.split('|');
  if (parts.length !== 3 || parts[0] !== 'AYV1') {
    throw new Error(`Invalid SMS segment format: ${raw}`);
  }
  const [indexStr, totalStr] = (parts[1] as string).split('/');
  const index = parseInt(indexStr as string, 10);
  const total = parseInt(totalStr as string, 10);
  if (isNaN(index) || isNaN(total)) {
    throw new Error(`Invalid SMS segment indices: ${parts[1]}`);
  }
  return { raw, index, total, data: parts[2] as string };
}

export interface ReassembledSms {
  compactPayload: Record<string, unknown>;
  signatureB64: string;
}

/**
 * Reassemble segments (must all have the same total, indices 1..total).
 * Returns the compact payload object and signature.
 */
export async function reassembleSms(segments: SmsSegment[]): Promise<ReassembledSms> {
  const lib = await sodium();

  if (segments.length === 0) throw new Error('No segments provided');
  const total = segments[0]!.total;
  if (segments.some((s) => s.total !== total)) {
    throw new Error('Segments have mismatched total counts');
  }

  const sorted = [...segments].sort((a, b) => a.index - b.index);
  const encoded = sorted.map((s) => s.data).join('');
  const combined = lib.from_base64(encoded, lib.base64_variants.URLSAFE_NO_PADDING);

  // Last 64 bytes are the Ed25519 signature
  if (combined.length < 64) throw new Error('SMS payload too short to contain signature');
  const sigBytes = combined.slice(combined.length - 64);
  const payloadBytes = combined.slice(0, combined.length - 64);

  const signatureB64 = lib.to_base64(sigBytes, lib.base64_variants.ORIGINAL);
  const compactPayload = JSON.parse(new TextDecoder().decode(payloadBytes)) as Record<string, unknown>;

  return { compactPayload, signatureB64 };
}
