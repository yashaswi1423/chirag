/**
 * Batch routes.
 *
 * GET  /api/v1/batches               — list all batches (ADMIN/REGULATOR)
 * GET  /api/v1/batches/:id           — get batch + events
 * GET  /api/v1/batches/:id/bundle    — FHIR-inspired provenance bundle
 * GET  /api/v1/batches/:id/qr        — QR code PNG for consumer verify URL
 * GET  /api/v1/batches/:id/qr-data   — QR data URL (base64 PNG)
 * POST /api/v1/batches/:id/recall    — mark batch RECALLED (ADMIN/REGULATOR)
 */
import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import QRCode from 'qrcode';
import { RecallBatchSchema } from '@ayuverify/schemas';
import { sqlite } from '../db/client';
import { authenticate, requireRole, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { sseBroker } from '../services/sse';

const router = Router();

// GET /api/v1/batches
// ADMIN/REGULATOR: all batches. Other roles (FARMER etc.): only batches
// where they are the actor of an event — via ?actorId= (uses JWT sub).
router.get('/', authenticate, (req: AuthRequest, res) => {
  const role = req.user!.role;
  const actorId = req.user!.sub;

  if (role === 'ADMIN' || role === 'REGULATOR') {
    const rows = sqlite.prepare('SELECT * FROM batches ORDER BY created_at DESC').all();
    res.json({ ok: true, batches: rows });
    return;
  }

  // Farmer/processor/lab/mfr: batches they contributed events to
  // PLUS batches at the stage that needs their attention next
  const nextStageMap: Record<string, string> = {
    PROCESSOR: 'COLLECTION',
    QC_LAB: 'PROCESSING',
    MANUFACTURER: 'QC_TESTING',
  };
  const pendingStage = nextStageMap[role];

  if (pendingStage) {
    // Show batches they've worked on + batches waiting for their stage
    const rows = sqlite.prepare(`
      SELECT DISTINCT b.* FROM batches b
      WHERE b.id IN (
        SELECT DISTINCT batch_id FROM events WHERE actor_id = ?
      )
      OR (b.current_stage = ? AND b.status = 'ACTIVE')
      ORDER BY b.created_at DESC
    `).all(actorId, pendingStage);
    res.json({ ok: true, batches: rows, filteredFor: actorId });
    return;
  }

  // Farmer: only their own batches
  const rows = sqlite.prepare(`
    SELECT DISTINCT b.* FROM batches b
    JOIN events e ON e.batch_id = b.id
    WHERE e.actor_id = ?
    ORDER BY b.created_at DESC
  `).all(actorId);
  res.json({ ok: true, batches: rows, filteredFor: actorId });
});

// GET /api/v1/batches/:id
router.get('/:id', authenticate, (req, res) => {
  const batch = sqlite.prepare('SELECT * FROM batches WHERE id = ?').get(req.params.id);
  if (!batch) {
    res.status(404).json({ ok: false, error: `Batch ${req.params.id} not found` });
    return;
  }
  const batchEvents = sqlite.prepare('SELECT * FROM events WHERE batch_id = ? ORDER BY timestamp ASC').all(req.params.id);
  const photoCheck = sqlite
    .prepare('SELECT status, plant_score, label, created_at FROM image_checks WHERE batch_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(req.params.id) ?? null;
  res.json({ ok: true, batch, events: batchEvents, photo_check: photoCheck });
});

// GET /api/v1/batches/:id/bundle — FHIR-inspired bundle
router.get('/:id/bundle', authenticate, (req, res) => {
  const batch = sqlite.prepare('SELECT * FROM batches WHERE id = ?').get(req.params.id) as any;
  if (!batch) {
    res.status(404).json({ ok: false, error: `Batch ${req.params.id} not found` });
    return;
  }

  const batchEvents = sqlite
    .prepare('SELECT * FROM events WHERE batch_id = ? ORDER BY timestamp ASC')
    .all(req.params.id) as any[];

  const resourceTypeMap: Record<string, string> = {
    COLLECTION: 'CollectionEvent',
    PROCESSING: 'ProcessingStep',
    QC_TESTING: 'QualityTest',
    PACKAGING: 'Formulation',
  };

  const entries = batchEvents.map((ev: any) => ({
    resourceType: resourceTypeMap[ev.stage] ?? ev.stage,
    id: ev.id,
    stage: ev.stage,
    timestamp: ev.timestamp,
    actorId: ev.actor_id,
    eventHash: ev.event_hash,
    signature: ev.signature,
    signerPublicKeyId: ev.signer_public_key_id,
    data: JSON.parse(ev.payload),
    geo: ev.lat !== null ? {
      lat: ev.lat,
      lng: ev.lng,
      accuracy_m: ev.accuracy_m,
      geo_flags: ev.geo_flags ? JSON.parse(ev.geo_flags) : [],
      geo_violation: ev.geo_violation === 1,
    } : undefined,
    risk: {
      score: ev.risk_score,
      flagged: ev.risk_flagged === 1,
    },
    sustainability: ev.sustainability_score !== null ? {
      score: ev.sustainability_score,
      reasons: ev.sustainability_reasons ? JSON.parse(ev.sustainability_reasons) : [],
      data_source: 'synthetic',
    } : undefined,
  }));

  res.json({
    resourceType: 'Bundle',
    _disclaimer: 'FHIR-inspired, not full HL7 FHIR compliance',
    type: 'collection',
    batchId: req.params.id,
    generated_at: new Date().toISOString(),
    batch: {
      species: batch.species,
      status: batch.status,
      currentStage: batch.current_stage,
      sustainabilityScore: batch.sustainability_score,
      riskScore: batch.risk_score,
      riskFlagged: batch.risk_flagged === 1,
      recallReason: batch.recall_reason,
      recalledAt: batch.recalled_at,
    },
    entry: entries,
  });
});

// GET /api/v1/batches/:id/qr — returns QR code as PNG image
router.get('/:id/qr', authenticate, async (req, res) => {
  const batch = sqlite.prepare('SELECT id, species, status FROM batches WHERE id = ?').get(req.params.id) as { id: string; species: string; status: string } | undefined;
  if (!batch) { res.status(404).json({ ok: false, error: 'Batch not found' }); return; }

  // Generate the consumer-facing verify URL
  // Uses the request origin so the QR works on any host (localhost, tunnel, etc.)
  const host = req.headers['x-forwarded-host'] ?? req.headers['host'] ?? 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] ?? 'http';
  const webBase = process.env['WEB_BASE_URL'] ?? `${proto}://${host.toString().replace('3001', '3000')}`;
  const verifyUrl = `${webBase}/verify?batchId=${batch.id}`;

  try {
    const pngBuffer = await QRCode.toBuffer(verifyUrl, {
      type: 'png',
      width: 400,
      margin: 2,
      color: { dark: '#1a7a4a', light: '#ffffff' },
      errorCorrectionLevel: 'H',
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `inline; filename="ayuverify-${batch.id.slice(0,8)}.png"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(pngBuffer);
  } catch (err) {
    res.status(500).json({ ok: false, error: 'QR generation failed' });
  }
});

// GET /api/v1/batches/:id/qr-data — returns QR as base64 data URL (for embedding in pages)
router.get('/:id/qr-data', authenticate, async (req, res) => {
  const batch = sqlite.prepare('SELECT id, species FROM batches WHERE id = ?').get(req.params.id) as { id: string; species: string } | undefined;
  if (!batch) { res.status(404).json({ ok: false, error: 'Batch not found' }); return; }

  const host = req.headers['x-forwarded-host'] ?? req.headers['host'] ?? 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] ?? 'http';
  const webBase = process.env['WEB_BASE_URL'] ?? `${proto}://${host.toString().replace('3001', '3000')}`;
  const verifyUrl = `${webBase}/verify?batchId=${batch.id}`;

  try {
    const dataUrl = await QRCode.toDataURL(verifyUrl, {
      type: 'image/png',
      width: 400,
      margin: 2,
      color: { dark: '#1a7a4a', light: '#ffffff' },
      errorCorrectionLevel: 'H',
    });
    res.json({
      ok: true,
      batchId: batch.id,
      species: batch.species,
      verifyUrl,
      qrDataUrl: dataUrl,
      _note: 'Scan this QR to verify provenance at ayuverify.app/verify/:batchId',
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'QR generation failed' });
  }
});

// POST /api/v1/batches/:id/recall
router.post(
  '/:id/recall',
  authenticate,
  requireRole('ADMIN', 'REGULATOR'),
  validate(RecallBatchSchema),
  (req: AuthRequest, res) => {
    const batch = sqlite.prepare('SELECT * FROM batches WHERE id = ?').get(req.params.id) as any;
    if (!batch) {
      res.status(404).json({ ok: false, error: `Batch ${req.params.id} not found` });
      return;
    }
    if (batch.status === 'RECALLED') {
      res.status(409).json({ ok: false, error: 'Batch already recalled' });
      return;
    }

    const { reason, recalled_at } = req.body;
    const ts = recalled_at ?? new Date().toISOString();

    sqlite.prepare(`
      UPDATE batches SET status = 'RECALLED', recall_reason = ?, recalled_at = ?, recalled_by = ? WHERE id = ?
    `).run(reason, ts, req.user!.sub, req.params.id);

    // SSE broadcast
    sseBroker.broadcast('batch_recalled', {
      batchId: req.params.id,
      reason,
      recalledAt: ts,
      recalledBy: req.user!.sub,
    });

    res.json({ ok: true, batchId: req.params.id, status: 'RECALLED', recalledAt: ts });
  },
);

export default router;
