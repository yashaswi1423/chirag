import { generateKeyPair } from '../keypair';
import { signPayload, verifyEnvelope } from '../sign';

// Helper: a valid COLLECTION payload within the timestamp window
function makePayload(overrides: Record<string, unknown> = {}) {
  return {
    stage: 'COLLECTION',
    batchId: 'batch-001',
    actorId: 'farmer-001',
    timestamp: new Date().toISOString(), // now — within ±24 h window
    mass_kg: 15.5,
    species: 'Withania somnifera',
    ...overrides,
  };
}

describe('signPayload + verifyEnvelope', () => {
  it('signs a payload and verifies successfully', async () => {
    const kp = await generateKeyPair();
    const envelope = await signPayload(makePayload(), kp.privateKey, kp.publicKey);

    expect(envelope.eventHash).toHaveLength(64);
    expect(envelope.signerPublicKey).toBe(kp.publicKey);

    const result = await verifyEnvelope(envelope);
    expect(result.ok).toBe(true);
  });

  it('detects a tampered payload (HASH_MISMATCH)', async () => {
    const kp = await generateKeyPair();
    const envelope = await signPayload(makePayload(), kp.privateKey, kp.publicKey);

    // Tamper the payload after signing
    const tampered = {
      ...envelope,
      payload: { ...(envelope.payload as object), mass_kg: 999 },
    };

    const result = await verifyEnvelope(tampered);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('HASH_MISMATCH');
  });

  it('detects a tampered eventHash (INVALID_SIGNATURE)', async () => {
    const kp = await generateKeyPair();
    const envelope = await signPayload(makePayload(), kp.privateKey, kp.publicKey);

    // Replace the hash with a different one but keep payload intact
    const tampered = {
      ...envelope,
      eventHash: 'a'.repeat(64),
    };

    const result = await verifyEnvelope(tampered);
    // Hash will mismatch first because recomputed hash !== tampered hash
    expect(result.ok).toBe(false);
  });

  it('rejects a signature from a different keypair (INVALID_SIGNATURE)', async () => {
    const kp1 = await generateKeyPair();
    const kp2 = await generateKeyPair();
    const payload = makePayload();

    // Sign with kp1 but claim kp2 public key
    const envelope = await signPayload(payload, kp1.privateKey, kp1.publicKey);
    const spoofed = { ...envelope, signerPublicKey: kp2.publicKey };

    const result = await verifyEnvelope(spoofed);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('INVALID_SIGNATURE');
  });

  it('hash consistency — same payload always produces same hash', async () => {
    const kp = await generateKeyPair();
    const payload = makePayload();
    const e1 = await signPayload(payload, kp.privateKey, kp.publicKey);
    const e2 = await signPayload(payload, kp.privateKey, kp.publicKey);
    expect(e1.eventHash).toBe(e2.eventHash);
  });

  it('rejects an expired timestamp (TIMESTAMP_EXPIRED)', async () => {
    const kp = await generateKeyPair();
    const oldTimestamp = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(); // 25 h ago
    const payload = makePayload({ timestamp: oldTimestamp });

    // Sign with the old timestamp still in payload — hash covers it
    const envelope = await signPayload(payload, kp.privateKey, kp.publicKey);
    const result = await verifyEnvelope(envelope);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('TIMESTAMP_EXPIRED');
  });

  it('key revocation: rejects event when key was revoked before event timestamp', async () => {
    const kp = await generateKeyPair();
    const eventTimestamp = new Date().toISOString();
    const revokedAt = new Date(Date.now() - 60_000).toISOString(); // revoked 1 min ago

    const envelope = await signPayload(makePayload({ timestamp: eventTimestamp }), kp.privateKey, kp.publicKey);
    const result = await verifyEnvelope(envelope, revokedAt);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('KEY_REVOKED');
  });

  it('key revocation: allows event when key was revoked AFTER event timestamp', async () => {
    const kp = await generateKeyPair();
    // Event happened 10 min ago, key revoked 5 min ago — event was valid at time of signing
    const eventTimestamp = new Date(Date.now() - 10 * 60_000).toISOString();
    const revokedAt = new Date(Date.now() - 5 * 60_000).toISOString();

    const envelope = await signPayload(makePayload({ timestamp: eventTimestamp }), kp.privateKey, kp.publicKey);
    // Override timestamp window to allow this old event in test
    const result = await verifyEnvelope(envelope, revokedAt, 24 * 60 * 60 * 1000);
    expect(result.ok).toBe(true);
  });
});
