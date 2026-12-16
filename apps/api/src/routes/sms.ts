/**
 * Simulated SMS gateway inbound endpoint.
 *
 * [SIMULATED — not a real SMS gateway. Future work: integrate Twilio or similar.]
 *
 * POST /api/v1/sms/inbound
 * Body: { segments: string[], from?: string }
 *
 * Reassembles AYV1 SMS segments, extracts the compact payload + signature,
 * then runs the SAME ingest verification path.
 */
import { Router, Request, Response } from 'express';
import { parseSmsSegment, reassembleSms } from '@ayuverify/crypto';
import { SmsInboundSchema } from '@ayuverify/schemas';
import { validate } from '../middleware/validate';

const router = Router();

router.post('/inbound', validate(SmsInboundSchema), async (req: Request, res: Response) => {
  const { segments: rawSegments } = req.body as { segments: string[] };

  // Parse segments
  let parsed;
  try {
    parsed = rawSegments.map((s: string) => parseSmsSegment(s));
  } catch (err: unknown) {
    res.status(400).json({
      ok: false,
      error: `Invalid SMS segment format: ${err instanceof Error ? err.message : 'unknown'}`,
    });
    return;
  }

  // Reassemble
  let compactPayload: Record<string, unknown>;
  let signatureB64: string;
  try {
    const result = await reassembleSms(parsed);
    compactPayload = result.compactPayload;
    signatureB64 = result.signatureB64;
  } catch (err: unknown) {
    res.status(400).json({
      ok: false,
      error: `SMS reassembly failed: ${err instanceof Error ? err.message : 'unknown'}`,
    });
    return;
  }

  // The SMS payload must include signerPublicKey and eventHash at the compact level
  // We allow short names (eh→eventHash, pk→signerPublicKey) to save space
  let { signerPublicKey, eventHash } = compactPayload as {
    signerPublicKey?: string; eventHash?: string; pk?: string; eh?: string; [key: string]: unknown;
  };
  if (!signerPublicKey && (compactPayload as any).pk) signerPublicKey = (compactPayload as any).pk as string;
  if (!eventHash && (compactPayload as any).eh) eventHash = (compactPayload as any).eh as string;
  if (!signerPublicKey || !eventHash) {
    res.status(400).json({ ok: false, error: 'SMS payload missing signerPublicKey or eventHash' });
    return;
  }

  // Remove envelope-only fields from the payload body (they go in the envelope, not payload)
  const payloadBody = { ...compactPayload };
  delete (payloadBody as any).signerPublicKey;
  delete (payloadBody as any).eventHash;
  delete (payloadBody as any).pk;
  delete (payloadBody as any).eh;

  // Return the reassembled envelope for the caller to submit via /api/v1/ingest
  // (In a real gateway this would call ingest directly; here we return it for transparency)
  res.json({
    ok: true,
    _note: '[SIMULATED SMS GATEWAY] Real gateway (e.g. Twilio) is future work.',
    envelope: {
      payload: payloadBody,
      eventHash,
      signature: signatureB64,
      signerPublicKey,
    },
    segmentsReceived: parsed.length,
  });
});

export default router;
