/**
 * Ingest route — the core of the system.
 *
 * POST /api/v1/ingest
 *
 * Flow:
 *  1. Validate envelope schema (Zod)
 *  2. Replay check — reject 409 if eventHash seen before
 *  3. Timestamp window — reject 400 if > ±24h
 *  4. Role→Stage binding — reject 403 if actor's JWT role doesn't match payload stage
 *  5. Load signer's public key; check not revoked at event time
 *  6. verifyEnvelope (hash recompute + Ed25519 signature check)
 *  6b. Harvest photo must have passed the plant check (COLLECTION only)
 *  7. Geo checks (COLLECTION only)
 *  8. Sustainability engine (COLLECTION only)
 *  9. ML risk score (Isolation Forest) + rule-based fallback
 * 10. Persist event + update batch
 * 11. Credit incentive ledger (COLLECTION only)
 * 12. SSE broadcast
 */
import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import {
  IngestEnvelopeSchema,
  ROLE_STAGE_MAP,
  type CollectionPayload,
  type ProcessingPayload,
  type QCTestingPayload,
} from '@ayuverify/schemas';
import { verifyEnvelope } from '@ayuverify/crypto';
import { sqlite } from '../db/client';
import type { PublicKey } from '../db/schema';
import { validate } from '../middleware/validate';
import { authenticate, type AuthRequest } from '../middleware/auth';
import { checkGeo } from '../services/geo';
import { computeSustainabilityScore, computeMultiplier } from '../services/sustainability';
import { callMlScore, buildFeatureVector } from '../services/mlClient';
import { findPhotoCheck, isPhotoUsedElsewhere, linkPhotoToBatch } from '../services/photoCheck';
import type { ImageCheck } from '../db/schema';
import { sseBroker } from '../services/sse';

const router = Router();
const TIMESTAMP_WINDOW_MS = 24 * 60 * 60 * 1000;

router.post('/', authenticate, validate(IngestEnvelopeSchema), async (req: AuthRequest, res) => {
  const envelope = req.body as {
    payload: { stage: string; batchId: string; timestamp: string; [key: string]: unknown };
    eventHash: string;
    signature: string;
    signerPublicKey: string;
  };

  const { payload, eventHash, signature, signerPublicKey } = envelope;
  const { stage, batchId, timestamp } = payload;

  // Typed payload casts — used throughout
  const cp  = stage === 'COLLECTION' ? (payload as unknown as CollectionPayload)  : null;
  const pp  = stage === 'PROCESSING' ? (payload as unknown as ProcessingPayload)  : null;
  const qp  = stage === 'QC_TESTING' ? (payload as unknown as QCTestingPayload)   : null;

  // -------------------------------------------------------------------------
  // 2. Replay check
  // -------------------------------------------------------------------------
  const replay = sqlite
    .prepare('SELECT event_hash FROM replay_nonces WHERE event_hash = ?')
    .get(eventHash);
  if (replay) {
    res.status(409).json({ ok: false, error: 'Replay detected: eventHash already ingested', code: 'REPLAY' });
    return;
  }

  // -------------------------------------------------------------------------
  // 3. Timestamp window (±24 h)
  // -------------------------------------------------------------------------
  const eventTime = new Date(timestamp).getTime();
  if (Math.abs(Date.now() - eventTime) > TIMESTAMP_WINDOW_MS) {
    res.status(400).json({ ok: false, error: 'Event timestamp outside ±24h window', code: 'TIMESTAMP_WINDOW' });
    return;
  }

  // -------------------------------------------------------------------------
  // 4. Role → Stage binding
  // -------------------------------------------------------------------------
  const userRole    = req.user!.role;
  const allowedStage = ROLE_STAGE_MAP[userRole];
  if (!allowedStage || allowedStage !== stage) {
    res.status(403).json({
      ok: false,
      error: `Role ${userRole} cannot submit stage ${stage}. Expected: ${allowedStage ?? 'none'}`,
      code: 'WRONG_ROLE',
    });
    return;
  }

  // -------------------------------------------------------------------------
  // 5. Load & validate signer public key
  // -------------------------------------------------------------------------
  // The same key can have several rows (e.g. revoked during a rotation, then
  // re-registered). Prefer an active row; only a key with no active row is revoked.
  const keyRow = sqlite
    .prepare(`
      SELECT * FROM public_keys WHERE public_key = ? AND user_id = ?
      ORDER BY (revoked_at IS NOT NULL), created_at DESC
      LIMIT 1
    `)
    .get(signerPublicKey, req.user!.sub) as PublicKey | undefined;

  if (!keyRow) {
    res.status(401).json({ ok: false, error: 'Signer public key not registered for this user', code: 'KEY_UNKNOWN' });
    return;
  }

  // -------------------------------------------------------------------------
  // 6. Cryptographic verification
  // -------------------------------------------------------------------------
  const verifyResult = await verifyEnvelope(
    { payload, eventHash, signature, signerPublicKey },
    keyRow.revoked_at ?? null,
    TIMESTAMP_WINDOW_MS,
  );

  if (!verifyResult.ok) {
    const statusMap: Record<string, number> = {
      HASH_MISMATCH:      401,
      INVALID_SIGNATURE:  401,
      KEY_REVOKED:        403,
      TIMESTAMP_EXPIRED:  400,
    };
    res.status(statusMap[verifyResult.reason] ?? 401).json({
      ok: false,
      error: `Signature verification failed: ${verifyResult.reason}`,
      code: verifyResult.reason,
    });
    return;
  }

  const warnings: string[] = [];

  // -------------------------------------------------------------------------
  // 6b. Harvest photo (COLLECTION only)
  //     Uses the verdict this server stored, never one claimed by the client.
  //     Events without a photo are accepted but marked as unverified.
  // -------------------------------------------------------------------------
  let photo: ImageCheck | undefined;
  if (cp?.image_sha256) {
    photo = findPhotoCheck(cp.image_sha256, req.user!.sub);
    const problem =
      !photo                    ? { code: 'PHOTO_NOT_CHECKED', error: 'This photo has not been checked yet' }
      : photo.status === 'NOT_PLANT' ? { code: 'NOT_A_PLANT', error: `The photo is not a plant (it looks like ${photo.label})` }
      : photo.status === 'UNCLEAR'   ? { code: 'PHOTO_UNCLEAR', error: 'The photo is not clear enough to confirm it shows a plant' }
      : isPhotoUsedElsewhere(photo.phash, batchId) ? { code: 'PHOTO_DUPLICATE', error: 'This photo was already used for another batch' }
      : null;
    if (problem) {
      res.status(422).json({ ok: false, ...problem });
      return;
    }
  } else if (cp) {
    warnings.push('PHOTO: no verified harvest photo attached');
  }

  // -------------------------------------------------------------------------
  // 7 & 8. Geo checks + Sustainability engine (COLLECTION only)
  // -------------------------------------------------------------------------
  let geoResult: ReturnType<typeof checkGeo> | undefined;
  let sustainResult: ReturnType<typeof computeSustainabilityScore> | undefined;
  let ruleRiskBoost = 0;

  if (cp) {
    geoResult = checkGeo({
      lat:                      cp.geo.lat,
      lng:                      cp.geo.lng,
      accuracy_m:               cp.geo.accuracy_m,
      device_mock_location_flag: cp.geo.device_mock_location_flag,
      speciesName:              cp.species,
      actorId:                  req.user!.sub,
      capturedAt:               cp.geo.captured_at,
    });

    ruleRiskBoost = geoResult.risk_boost;
    if (geoResult.flags.length > 0) {
      warnings.push(...geoResult.flags.map((f) => `GEO: ${f}`));
    }

    sustainResult = computeSustainabilityScore({
      speciesName:   cp.species,
      massKg:        cp.mass_kg,
      harvestMethod: cp.harvest_method,
      capturedAt:    cp.geo.captured_at,
      zoneValid:     geoResult.zone_valid,
      geoFlags:      geoResult.flags,
      nearestZoneId: geoResult.nearestZoneId,
    });
  }

  // -------------------------------------------------------------------------
  // 9. ML risk score (Isolation Forest) + rule-based fallback
  //    ML service is optional — ingest continues if unavailable.
  //    SYNTHETIC MODEL — scores are illustrative only.
  //    Risk score NEVER overrides cryptographic authenticity status.
  // -------------------------------------------------------------------------
  let mlResult: Awaited<ReturnType<typeof callMlScore>> = null;

  if (cp) {
    mlResult = await callMlScore(buildFeatureVector({
      harvest_mass_kg:               cp.mass_kg,
      gps_accuracy_m:                cp.geo.accuracy_m,
      distance_from_zone_centroid_m: geoResult?.distance_from_zone_m ?? 0,
      heavy_metal_flag:              false,
      yield_ratio:                   1.0,
      purity_pct:                    95,
    }));
  } else if (pp) {
    mlResult = await callMlScore(buildFeatureVector({
      harvest_mass_kg: pp.input_mass_kg,
      moisture_pct:    pp.moisture_pct,
      yield_ratio:     pp.output_mass_kg / pp.input_mass_kg,
    }));
  } else if (qp) {
    mlResult = await callMlScore(buildFeatureVector({
      purity_pct:       qp.purity_pct,
      moisture_pct:     qp.moisture_pct,
      heavy_metal_flag: qp.heavy_metal_flag,
    }));
  }

  const mlScore    = mlResult?.score ?? 0;
  const riskScore  = Math.min(1, Math.max(mlScore, ruleRiskBoost));
  const riskFlagged = riskScore >= 0.6;
  const riskFeatures: string[] = mlResult?.top_features.map(
    (f) => `${f.feature}(${f.value.toFixed(2)}):${f.contribution.toFixed(3)}`
  ) ?? [];

  if (riskFlagged) {
    const src = mlResult ? 'isolation-forest+rule-based' : 'rule-based-only';
    warnings.push(`RISK: score=${riskScore.toFixed(2)} flagged [${src}] [SYNTHETIC MODEL]`);
  }

  // -------------------------------------------------------------------------
  // 10. Persist event + upsert batch
  // -------------------------------------------------------------------------
  const eventId = uuid();
  const now     = new Date().toISOString();

  const speciesOrProduct =
    (payload as Record<string, unknown>)['species'] as string ??
    (payload as Record<string, unknown>)['product_name'] as string ??
    'unknown';

  const existingBatch = sqlite
    .prepare('SELECT id FROM batches WHERE id = ?')
    .get(batchId) as { id: string } | undefined;

  if (!existingBatch) {
    sqlite.prepare(`
      INSERT INTO batches
        (id, species, current_stage, status, created_at, sustainability_score, risk_score, risk_flagged)
      VALUES (?,?,?,'ACTIVE',?,?,?,?)
    `).run(batchId, speciesOrProduct, stage, now,
      sustainResult?.score ?? null, riskScore, riskFlagged ? 1 : 0);
  } else {
    sqlite.prepare(`
      UPDATE batches
      SET current_stage = ?,
          sustainability_score = COALESCE(?, sustainability_score),
          -- Batch risk is the worst seen across its whole chain: a flag raised at
          -- an earlier stage must not be erased by a later, clean stage.
          risk_score   = MAX(COALESCE(risk_score, 0), ?),
          risk_flagged = MAX(COALESCE(risk_flagged, 0), ?)
      WHERE id = ?
    `).run(stage, sustainResult?.score ?? null, riskScore, riskFlagged ? 1 : 0, batchId);
  }

  sqlite.prepare(`
    INSERT INTO events (
      id, batch_id, stage, actor_id, event_hash, signature, signer_public_key_id,
      payload, timestamp, created_at,
      lat, lng, accuracy_m, mock_location_flag, geo_flags, geo_violation,
      risk_score, risk_flagged, risk_features,
      sustainability_score, sustainability_reasons
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    eventId, batchId, stage, req.user!.sub, eventHash, signature, keyRow.id,
    JSON.stringify(payload), timestamp, now,
    cp?.geo.lat               ?? null,
    cp?.geo.lng               ?? null,
    cp?.geo.accuracy_m        ?? null,
    cp?.geo.device_mock_location_flag ? 1 : 0,
    geoResult  ? JSON.stringify(geoResult.flags) : null,
    geoResult  && !geoResult.zone_valid ? 1 : 0,
    riskScore, riskFlagged ? 1 : 0,
    riskFeatures.length ? JSON.stringify(riskFeatures) : null,
    sustainResult?.score   ?? null,
    sustainResult ? JSON.stringify(sustainResult.reasons) : null,
  );

  sqlite.prepare('INSERT INTO replay_nonces (event_hash, seen_at) VALUES (?,?)').run(eventHash, now);
  if (photo) linkPhotoToBatch(photo.id, batchId);

  // -------------------------------------------------------------------------
  // 11. Incentive ledger (COLLECTION only, score >= 60)
  // -------------------------------------------------------------------------
  if (cp && sustainResult && sustainResult.score >= 60) {
    const multiplier     = computeMultiplier(sustainResult.score);
    const basePricePerKg = 50; // INR — illustrative
    const creditedAmount = cp.mass_kg * basePricePerKg * multiplier;
    const ledgerId       = uuid();

    sqlite.prepare(`
      INSERT INTO incentive_ledger
        (id, batch_id, collector_id, base_price_per_kg, multiplier, credited_amount, sustainability_score, created_at)
      VALUES (?,?,?,?,?,?,?,?)
    `).run(ledgerId, batchId, req.user!.sub, basePricePerKg, multiplier, creditedAmount, sustainResult.score, now);

    sseBroker.broadcast('incentive_credited', {
      ledgerId, batchId,
      collectorId:       req.user!.sub,
      multiplier,        creditedAmount,
      sustainabilityScore: sustainResult.score,
      timestamp:         now,
      note:              'plain_db_ledger_not_cryptocurrency',
    });
  }

  // -------------------------------------------------------------------------
  // 12. SSE broadcast
  // -------------------------------------------------------------------------
  sseBroker.broadcast('event_ingested', {
    eventId, batchId, stage, riskFlagged,
    geoViolation: geoResult && !geoResult.zone_valid,
    timestamp: now,
  });

  res.status(201).json({
    ok: true,
    eventId, batchId, stage, eventHash,
    risk_score:   riskScore,
    risk_flagged: riskFlagged,
    risk_features: riskFeatures.length ? riskFeatures : undefined,
    ml_available: mlResult !== null,
    photo_verified: cp ? photo !== undefined : undefined,
    geo: geoResult ?? undefined,
    sustainability: sustainResult ? {
      score:                   sustainResult.score,
      in_season:               sustainResult.in_season,
      within_quota:            sustainResult.within_quota,
      zone_valid:              sustainResult.zone_valid,
      harvest_method_approved: sustainResult.harvest_method_approved,
      reasons:                 sustainResult.reasons,
      data_source:             'synthetic',
    } : undefined,
    warnings,
  });
});

export default router;
