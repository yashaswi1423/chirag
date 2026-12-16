/**
 * Unit serial routes — PACKAGING stage generates serialised QR codes.
 *
 * POST /api/v1/serials/generate      — generate unit serials for a batch
 * GET  /api/v1/serials/:batchId      — list serials for a batch
 * GET  /api/v1/verify/:batchId/:serial — public consumer verify endpoint
 */
import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { sqlite } from '../db/client';
import { authenticate, requireRole, type AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import type { Batch, Event, UnitSerial, ScanLog } from '../db/schema';

const router = Router();

const GenerateSchema = z.object({
  batchId:    z.string().min(1),
  unitCount:  z.number().int().positive().max(10000),
});

// POST /api/v1/serials/generate — MANUFACTURER only
router.post('/generate', authenticate, requireRole('MANUFACTURER', 'ADMIN'), validate(GenerateSchema), (req: AuthRequest, res) => {
  const { batchId, unitCount } = req.body as { batchId: string; unitCount: number };

  const batch = sqlite.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as Batch | undefined;
  if (!batch) { res.status(404).json({ ok: false, error: `Batch ${batchId} not found` }); return; }
  if (batch.current_stage !== 'PACKAGING') {
    res.status(400).json({ ok: false, error: 'Serials can only be generated after PACKAGING stage' }); return;
  }

  const existing = sqlite.prepare('SELECT COUNT(*) as c FROM unit_serials WHERE batch_id = ?').get(batchId) as { c: number };
  if (existing.c > 0) {
    res.status(409).json({ ok: false, error: `Serials already generated for batch ${batchId} (${existing.c} units)` }); return;
  }

  const now = new Date().toISOString();
  const serials: Array<{ id: string; serial: string; qr_data: string }> = [];

  const insert = sqlite.prepare('INSERT INTO unit_serials (id, batch_id, serial, qr_data, created_at) VALUES (?,?,?,?,?)');

  for (let i = 1; i <= unitCount; i++) {
    const serial  = `${batchId}-U${String(i).padStart(5, '0')}`;
    const qrData  = `http://localhost:3000/verify?batchId=${batchId}&serial=${serial}`;
    const id      = uuid();
    insert.run(id, batchId, serial, qrData, now);
    serials.push({ id, serial, qr_data: qrData });
  }

  res.status(201).json({ ok: true, batchId, unitCount, serials: serials.slice(0, 10), note: `${unitCount} serials generated; showing first 10` });
});

// GET /api/v1/serials/:batchId
router.get('/:batchId', authenticate, (req, res) => {
  const rows = sqlite.prepare('SELECT * FROM unit_serials WHERE batch_id = ? ORDER BY serial ASC').all(req.params.batchId) as UnitSerial[];
  res.json({ ok: true, serials: rows });
});

// GET /api/v1/verify/:batchId/:serial — PUBLIC (no auth required)
router.get('/verify/:batchId/:serial', async (req, res) => {
  const { batchId, serial } = req.params as { batchId: string; serial: string };

  // Look up serial
  const unitRow = sqlite.prepare('SELECT * FROM unit_serials WHERE batch_id = ? AND serial = ?').get(batchId, serial) as UnitSerial | undefined;
  if (!unitRow) {
    res.status(404).json({ ok: false, error: `Serial ${serial} not found for batch ${batchId}` }); return;
  }

  // Record scan
  const scanId = uuid();
  const ip = req.ip ?? 'unknown';
  const ua = req.headers['user-agent'] ?? '';
  sqlite.prepare('INSERT INTO scan_log (id, serial_id, batch_id, ip, user_agent, scanned_at) VALUES (?,?,?,?,?,?)').run(scanId, unitRow.id, batchId, ip, ua, new Date().toISOString());

  // Total scans of this serial (regardless of IP)
  const totalScans = sqlite.prepare('SELECT COUNT(*) as c FROM scan_log WHERE serial_id = ?').get(unitRow.id) as { c: number };
  const scanCount = totalScans.c;

  // Clone detection heuristic: same serial scanned from >3 distinct IPs
  const distinctIps = sqlite.prepare('SELECT COUNT(DISTINCT ip) as c FROM scan_log WHERE serial_id = ?').get(unitRow.id) as { c: number };
  const flagCloned = distinctIps.c > 3;
  if (flagCloned) {
    sqlite.prepare('UPDATE scan_log SET flag_cloned = 1 WHERE serial_id = ?').run(unitRow.id);
  }

  // Full batch + events
  const batch = sqlite.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as Batch;
  const events = sqlite.prepare('SELECT * FROM events WHERE batch_id = ? ORDER BY timestamp ASC').all(batchId) as Event[];

  // FHIR-inspired bundle entries
  const resourceTypeMap: Record<string, string> = {
    COLLECTION: 'CollectionEvent', PROCESSING: 'ProcessingStep',
    QC_TESTING: 'QualityTest',     PACKAGING: 'Formulation',
  };

  const entry = events.map((ev) => ({
    resourceType: resourceTypeMap[ev.stage] ?? ev.stage,
    id: ev.id, stage: ev.stage, timestamp: ev.timestamp,
    actorId: ev.actor_id, eventHash: ev.event_hash, signature: ev.signature,
    data: JSON.parse(ev.payload) as unknown,
    geo: ev.lat !== null ? {
      lat: ev.lat, lng: ev.lng, accuracy_m: ev.accuracy_m,
      geo_flags: ev.geo_flags ? JSON.parse(ev.geo_flags) as string[] : [],
      geo_violation: ev.geo_violation === 1,
    } : undefined,
    risk:          { score: ev.risk_score, flagged: ev.risk_flagged === 1 },
    sustainability: ev.sustainability_score !== null ? {
      score: ev.sustainability_score,
      reasons: ev.sustainability_reasons ? JSON.parse(ev.sustainability_reasons) as string[] : [],
      data_source: 'synthetic',
    } : undefined,
  }));

  res.json({
    ok: true,
    serial, batchId,
    scan_count: scanCount,
    flag_cloned: flagCloned,
    clone_note: flagCloned ? 'HEURISTIC: serial scanned from >3 distinct IPs — possible cloned label. This is a heuristic, not proof of cloning.' : null,
    batch: {
      species: batch.species, status: batch.status, current_stage: batch.current_stage,
      sustainability_score: batch.sustainability_score, risk_score: batch.risk_score,
      risk_flagged: batch.risk_flagged === 1, recall_reason: batch.recall_reason, recalled_at: batch.recalled_at,
    },
    provenance: {
      resourceType: 'Bundle',
      _disclaimer: 'FHIR-inspired, not full HL7 FHIR compliance',
      type: 'collection', batchId, generated_at: new Date().toISOString(), entry,
    },
  });
});

export default router;
