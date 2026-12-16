/**
 * Analytics routes (ADMIN / REGULATOR only).
 *
 * GET /api/v1/analytics/overview      — counts, risk distribution
 * GET /api/v1/analytics/harvest-map   — lat/lng points for map
 * GET /api/v1/analytics/quota-usage   — per-zone quota utilisation
 * GET /api/v1/analytics/incentives    — ledger totals per collector
 * GET /api/v1/analytics/recalls       — recalled batches list
 */
import { Router } from 'express';
import { sqlite } from '../db/client';
import { authenticate, requireRole, AuthRequest } from '../middleware/auth';

const router = Router();

// Overview — available to all authenticated roles (farmers see totals only,
// which the mobile wallet screen uses for context display).
router.get('/overview', authenticate, (req: AuthRequest, res) => {
  const totalBatches = (sqlite.prepare('SELECT COUNT(*) as c FROM batches').get() as { c: number }).c;
  const totalEvents  = (sqlite.prepare('SELECT COUNT(*) as c FROM events').get() as { c: number }).c;
  const flagged      = (sqlite.prepare('SELECT COUNT(*) as c FROM events WHERE risk_flagged = 1').get() as { c: number }).c;
  const recalled     = (sqlite.prepare("SELECT COUNT(*) as c FROM batches WHERE status = 'RECALLED'").get() as { c: number }).c;
  const geoViolations = (sqlite.prepare('SELECT COUNT(*) as c FROM events WHERE geo_violation = 1').get() as { c: number }).c;
  const totalIncentive = (sqlite.prepare('SELECT COALESCE(SUM(credited_amount), 0) as s FROM incentive_ledger').get() as { s: number }).s;

  // Farmer-scoped extras: their own incentive total (for the wallet screen)
  let myIncentiveINR: number | null = null;
  let myCollections = 0;
  if (req.user && req.user.role === 'FARMER') {
    const mine = (sqlite.prepare('SELECT COALESCE(SUM(credited_amount), 0) as s FROM incentive_ledger WHERE collector_id = ?').get(req.user.sub) as { s: number }).s;
    myIncentiveINR = mine;
    myCollections = (sqlite.prepare('SELECT COUNT(*) as c FROM events WHERE actor_id = ? AND stage = ?').get(req.user.sub, 'COLLECTION') as { c: number }).c;
  }

  res.json({
    ok: true,
    overview: { totalBatches, totalEvents, flagged, recalled, geoViolations, totalIncentiveINR: totalIncentive },
    farmer: (myIncentiveINR !== null)
      ? { myIncentiveINR, myCollections }
      : undefined,
  });
});

// My incentives — farmer's own ledger entries (JWT-scoped, any role)
router.get('/my-incentives', authenticate, (req: AuthRequest, res) => {
  const rows = sqlite.prepare(`
    SELECT il.*, b.species, b.status as batch_status
    FROM incentive_ledger il
    LEFT JOIN batches b ON b.id = il.batch_id
    WHERE il.collector_id = ?
    ORDER BY il.created_at DESC
  `).all(req.user!.sub);
  res.json({ ok: true, incentives: rows });
});

router.get('/harvest-map', authenticate, requireRole('ADMIN', 'REGULATOR'), (_req, res) => {
  const points = sqlite.prepare(`
    SELECT e.id, e.batch_id, e.lat, e.lng, e.timestamp, e.geo_violation, e.sustainability_score,
           b.species
    FROM events e
    JOIN batches b ON b.id = e.batch_id
    WHERE e.stage = 'COLLECTION' AND e.lat IS NOT NULL
    ORDER BY e.timestamp DESC
    LIMIT 500
  `).all();

  res.json({ ok: true, points });
});

router.get('/quota-usage', authenticate, requireRole('ADMIN', 'REGULATOR'), (_req, res) => {
  const rows = sqlite.prepare(`
    SELECT qu.zone_id, qu.season, qu.used_kg, cz.quota_kg_per_season, cz.name as zone_name,
           s.name as species_name
    FROM zone_quota_usage qu
    JOIN collection_zones cz ON cz.id = qu.zone_id
    JOIN species s ON s.id = qu.species_id
    ORDER BY qu.season DESC, qu.used_kg DESC
  `).all();

  res.json({ ok: true, quotaUsage: rows, _note: 'Quota values are SYNTHETIC' });
});

router.get('/incentives', authenticate, requireRole('ADMIN', 'REGULATOR'), (_req, res) => {
  const rows = sqlite.prepare(`
    SELECT il.collector_id, u.username, u.display_name,
           COUNT(*) as entries,
           SUM(il.credited_amount) as total_credited,
           AVG(il.sustainability_score) as avg_sustainability_score
    FROM incentive_ledger il
    JOIN users u ON u.id = il.collector_id
    GROUP BY il.collector_id
    ORDER BY total_credited DESC
  `).all();

  res.json({ ok: true, incentives: rows, _note: 'Plain DB ledger — not cryptocurrency' });
});

router.get('/recalls', authenticate, requireRole('ADMIN', 'REGULATOR'), (_req, res) => {
  const rows = sqlite.prepare(`
    SELECT b.*, u.username as recalled_by_username
    FROM batches b
    LEFT JOIN users u ON u.id = b.recalled_by
    WHERE b.status = 'RECALLED'
    ORDER BY b.recalled_at DESC
  `).all();

  res.json({ ok: true, recalls: rows });
});

// ---------------------------------------------------------------------------
// Role-specific dashboards
// ---------------------------------------------------------------------------

// Farmer stats — COLLECTION events enriched with sustainability + incentives
router.get('/farmer-stats', authenticate, requireRole('ADMIN', 'REGULATOR'), (_req, res) => {
  const points = sqlite.prepare(`
    SELECT e.id, e.batch_id, e.lat, e.lng, e.timestamp, e.geo_violation,
           e.sustainability_score, e.risk_score, e.risk_flagged,
           e.geo_flags, e.sustainability_reasons,
           b.species
    FROM events e
    JOIN batches b ON b.id = e.batch_id
    WHERE e.stage = 'COLLECTION' AND e.lat IS NOT NULL
    ORDER BY e.timestamp DESC
    LIMIT 500
  `).all();

  const incentives = sqlite.prepare(`
    SELECT il.collector_id, u.username, u.display_name,
           COUNT(*) as entries,
           SUM(il.credited_amount) as total_credited,
           AVG(il.sustainability_score) as avg_sustainability_score
    FROM incentive_ledger il
    JOIN users u ON u.id = il.collector_id
    GROUP BY il.collector_id
    ORDER BY total_credited DESC
  `).all();

  const quotaUsage = sqlite.prepare(`
    SELECT qu.zone_id, qu.season, qu.used_kg, cz.quota_kg_per_season, cz.name as zone_name,
           s.name as species_name
    FROM zone_quota_usage qu
    JOIN collection_zones cz ON cz.id = qu.zone_id
    JOIN species s ON s.id = qu.species_id
    ORDER BY qu.season DESC, qu.used_kg DESC
  `).all();

  res.json({ ok: true, points, incentives, quotaUsage });
});

// Lab stats — QC_TESTING events with parsed payload fields
router.get('/lab-stats', authenticate, requireRole('ADMIN', 'REGULATOR'), (_req, res) => {
  const rows = sqlite.prepare(`
    SELECT e.id, e.batch_id, e.timestamp, e.actor_id,
           e.risk_score, e.risk_flagged, e.event_hash,
           e.payload, b.species
    FROM events e
    JOIN batches b ON b.id = e.batch_id
    WHERE e.stage = 'QC_TESTING'
    ORDER BY e.timestamp DESC
    LIMIT 200
  `).all() as Array<{ id: string; batch_id: string; timestamp: string; actor_id: string; risk_score: number | null; risk_flagged: number; event_hash: string; payload: string; species: string }>;

  const events = rows.map(r => {
    let p: Record<string, unknown> = {};
    try { p = JSON.parse(r.payload) as Record<string, unknown>; } catch { /* skip */ }
    return {
      id:               r.id,
      batch_id:         r.batch_id,
      timestamp:        r.timestamp,
      actor_id:         r.actor_id,
      risk_score:       r.risk_score,
      risk_flagged:     r.risk_flagged,
      event_hash:       r.event_hash,
      species:          r.species,
      purity_pct:       (p['purity_pct'] as number)        ?? null,
      moisture_pct:     (p['moisture_pct'] as number)      ?? null,
      heavy_metal_flag: (p['heavy_metal_flag'] as boolean) ? 1 : 0,
      pesticide_flag:   (p['pesticide_flag'] as boolean)   ? 1 : 0,
      microbial_flag:   (p['microbial_flag'] as boolean)   ? 1 : 0,
      certificate_ref:  (p['certificate_ref'] as string)   ?? null,
      lab_id:           (p['lab_id'] as string)            ?? null,
    };
  });

  res.json({ ok: true, events });
});

// Manufacturer stats — PACKAGING events with parsed payload fields
router.get('/manufacturer-stats', authenticate, requireRole('ADMIN', 'REGULATOR'), (_req, res) => {
  const rows = sqlite.prepare(`
    SELECT e.id, e.batch_id, e.timestamp, e.actor_id,
           e.risk_score, e.risk_flagged, e.event_hash,
           e.payload, b.species, b.status
    FROM events e
    JOIN batches b ON b.id = e.batch_id
    WHERE e.stage = 'PACKAGING'
    ORDER BY e.timestamp DESC
    LIMIT 200
  `).all() as Array<{ id: string; batch_id: string; timestamp: string; actor_id: string; risk_score: number | null; risk_flagged: number; event_hash: string; payload: string; species: string; status: string }>;

  const events = rows.map(r => {
    let p: Record<string, unknown> = {};
    try { p = JSON.parse(r.payload) as Record<string, unknown>; } catch { /* skip */ }
    return {
      id:            r.id,
      batch_id:      r.batch_id,
      timestamp:     r.timestamp,
      actor_id:      r.actor_id,
      risk_score:    r.risk_score,
      risk_flagged:  r.risk_flagged,
      event_hash:    r.event_hash,
      species:       r.species,
      status:        r.status,
      product_name:  (p['product_name'] as string)  ?? null,
      unit_count:    (p['unit_count'] as number)     ?? null,
      unit_weight_g: (p['unit_weight_g'] as number)  ?? null,
      expiry_date:   (p['expiry_date'] as string)    ?? null,
    };
  });

  res.json({ ok: true, events });
});

export default router;
