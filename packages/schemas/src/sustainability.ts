/**
 * sustainability.ts — Schemas for sustainability engine outputs and incentive ledger.
 *
 * NOTE: All species conservation data and harvest quotas are SYNTHETIC/SIMULATED
 * for academic prototype purposes. Labelled as such in the UI.
 */
import { z } from 'zod';
import { nonEmptyString, isoDateTime } from './common.js';

// ---------------------------------------------------------------------------
// Sustainability score output
// ---------------------------------------------------------------------------
export const SustainabilityScoreSchema = z.object({
  score: z.number().min(0).max(100),
  in_season: z.boolean(),
  within_quota: z.boolean(),
  zone_valid: z.boolean(),
  harvest_method_approved: z.boolean(),
  reasons: z.array(z.string()),
  /** Always "synthetic" in the prototype */
  data_source: z.literal('synthetic'),
});
export type SustainabilityScore = z.infer<typeof SustainabilityScoreSchema>;

// ---------------------------------------------------------------------------
// Incentive ledger entry
// ---------------------------------------------------------------------------
export const IncentiveLedgerEntrySchema = z.object({
  id: nonEmptyString,
  batchId: nonEmptyString,
  collectorId: nonEmptyString,
  base_price_per_kg: z.number().positive(),
  multiplier: z.number().min(1.0).max(1.3),
  credited_amount: z.number().positive(),
  sustainability_score: z.number().min(0).max(100),
  created_at: isoDateTime,
  /** NOT cryptocurrency — plain ledger entry */
  ledger_note: z.literal('plain_db_ledger_not_cryptocurrency'),
});
export type IncentiveLedgerEntry = z.infer<typeof IncentiveLedgerEntrySchema>;

// ---------------------------------------------------------------------------
// Geo violation flag
// ---------------------------------------------------------------------------
export const GeoCheckResultSchema = z.object({
  zone_valid: z.boolean(),
  flags: z.array(
    z.enum([
      'GEO_VIOLATION',
      'LOW_ACCURACY',
      'MOCK_LOCATION',
      'IMPOSSIBLE_TRAVEL',
      'REPEATED_COORDINATES',
    ]),
  ),
  risk_boost: z.number().min(0).max(1),
  nearest_zone_id: nonEmptyString.optional(),
  distance_from_zone_m: z.number().nonnegative().optional(),
});
export type GeoCheckResult = z.infer<typeof GeoCheckResultSchema>;
