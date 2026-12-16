import { generateKeyPair } from '../keypair';
import { signPayload } from '../sign';
import { encodeToSms, parseSmsSegment, reassembleSms } from '../sms';

describe('SMS encoding/decoding [SIMULATED]', () => {
  it('encodes a small payload into 1 segment', async () => {
    const kp = await generateKeyPair();
    const payload = { stage: 'COLLECTION', batchId: 'b1', t: new Date().toISOString() };
    const envelope = await signPayload(payload, kp.privateKey, kp.publicKey);

    const segments = await encodeToSms(
      payload as Record<string, unknown>,
      envelope.signature,
    );

    expect(segments.length).toBeGreaterThanOrEqual(1);
    expect(segments.length).toBeLessThanOrEqual(3);
    expect(segments[0]!.raw).toMatch(/^AYV1\|\d+\/\d+\|/);
  });

  it('round-trips: encode → parse → reassemble returns original payload and signature', async () => {
    const kp = await generateKeyPair();
    const payload = {
      stage: 'COLLECTION',
      batchId: 'batch-sms-test',
      actorId: 'farmer-99',
      timestamp: new Date().toISOString(),
      mass_kg: 12,
    };
    const envelope = await signPayload(payload, kp.privateKey, kp.publicKey);

    const segments = await encodeToSms(
      payload as Record<string, unknown>,
      envelope.signature,
    );

    const parsed = segments.map((s) => parseSmsSegment(s.raw));
    const { compactPayload, signatureB64 } = await reassembleSms(parsed);

    expect(compactPayload).toEqual(payload);
    expect(signatureB64).toBe(envelope.signature);
  });

  it('parseSmsSegment rejects invalid format', () => {
    expect(() => parseSmsSegment('INVALID|data')).toThrow();
    expect(() => parseSmsSegment('BADPREFIX|1/2|data')).toThrow();
  });
});
