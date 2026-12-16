/**
 * Sustainability engine.
 *
 * NOTE: All species conservation data and harvest quotas are SYNTHETIC.
 * Scores are illustrative; not based on real ecological data.
 *
 * Scoring breakdown (0–100):
 *   +30  in_season
 *   +25  within_quota
 *   +25  zone_valid
 *   +20  harvest_method_approved
 */
import type { SustainabilityScore } from '@ayuverify/schemas';
import { sqlite } from '../db/client';
import { v4 as uuid } from 'uuid';
import type { Species, CollectionZone, ZoneQuotaUsage } from '../db/schema';

const APPROVED_HARVEST_METHODS = new Set([
  'cultivated',
  'organic_cultivated',
  'sustainable_wild_collection',
]);

function getSeason(date: Date): string {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  if (month >= 3 && month <= 5) return `${year}-spring`;
  if (month >= 6 && month <= 9) return `${year}-monsoon`;
  if (month >= 10 && month <= 11) return `${year}-autumn`;
  return `${year}-winter`;
}

function isInSeason(month: number, seasonStart: number, seasonEnd: number): boolean {
  if (seasonStart <= seasonEnd) return month >= seasonStart && month <= seasonEnd;
  return month >= seasonStart || month <= seasonEnd;
}

export interface SustainabilityInput {
  speciesName: string;
  massKg: number;
  harvestMethod: string;
  capturedAt: string;
  zoneValid: boolean;
  geoFlags: string[];
  nearestZoneId?: string;
}

export type SustainabilityResult = SustainabilityScore & {
  usedQuota: number;
  zoneId?: string;
};

export function computeSustainabilityScore(input: SustainabilityInput): SustainabilityResult {
  const reasons: string[] = [];
  let score = 0;
  const capturedDate = new Date(input.capturedAt);
  const month = capturedDate.getMonth() + 1;
  const season = getSeason(capturedDate);

  // --- Species lookup ---
  const sp = sqlite
    .prepare('SELECT * FROM species WHERE name = ?')
    .get(input.speciesName) as Species | undefined;

  // --- In-season check (+30) ---
  let inSeason = false;
  if (sp) {
    inSeason = isInSeason(month, sp.season_start, sp.season_end);
  } else {
    reasons.push('Species not in registry — assuming out of season [SYNTHETIC]');
  }
  if (inSeason) {
    score += 30;
    reasons.push('✓ Collected within approved harvest window');
  } else {
    reasons.push('✗ Outside seasonal harvest window');
  }

  // --- Zone valid check (+25) ---
  if (input.zoneValid) {
    score += 25;
    reasons.push('✓ Collection within approved zone');
  } else {
    reasons.push('✗ GEO_VIOLATION: outside approved collection zone');
  }

  // --- Quota check (+25) ---
  let withinQuota = false;
  let usedKg = 0;
  const zoneId = input.nearestZoneId;

  if (zoneId) {
    const existing = sqlite
      .prepare('SELECT * FROM zone_quota_usage WHERE zone_id = ? AND season = ?')
      .get(zoneId, season) as ZoneQuotaUsage | undefined;

    const zone = sqlite
      .prepare('SELECT quota_kg_per_season FROM collection_zones WHERE id = ?')
      .get(zoneId) as Pick<CollectionZone, 'quota_kg_per_season'> | undefined;

    const quota = zone?.quota_kg_per_season ?? 0;
    usedKg = existing?.used_kg ?? 0;

    if (quota > 0 && usedKg + input.massKg <= quota) {
      withinQuota = true;
      score += 25;
      reasons.push(`✓ Within seasonal quota (${(usedKg + input.massKg).toFixed(1)}/${quota} kg) [SYNTHETIC quota]`);

      if (existing) {
        sqlite
          .prepare('UPDATE zone_quota_usage SET used_kg = ?, updated_at = ? WHERE id = ?')
          .run(usedKg + input.massKg, new Date().toISOString(), existing.id);
      } else {
        // Get species_id from zone
        const zoneRow = sqlite
          .prepare('SELECT species_id FROM collection_zones WHERE id = ?')
          .get(zoneId) as { species_id: string } | undefined;
        if (zoneRow) {
          sqlite
            .prepare('INSERT INTO zone_quota_usage (id, zone_id, species_id, season, used_kg, updated_at) VALUES (?,?,?,?,?,?)')
            .run(uuid(), zoneId, zoneRow.species_id, season, usedKg + input.massKg, new Date().toISOString());
        }
      }
    } else if (quota > 0) {
      reasons.push(`✗ Quota exceeded (${(usedKg + input.massKg).toFixed(1)}/${quota} kg) [SYNTHETIC quota]`);
    } else {
      reasons.push('No quota data for zone — quota check skipped');
    }
  } else {
    reasons.push('No matching zone — quota check skipped');
  }

  // --- Harvest method check (+20) ---
  const harvestMethodApproved = APPROVED_HARVEST_METHODS.has(input.harvestMethod);
  if (harvestMethodApproved) {
    score += 20;
    reasons.push(`✓ Approved harvest method: ${input.harvestMethod}`);
  } else {
    reasons.push(`✗ Unapproved harvest method: ${input.harvestMethod}`);
  }

  // --- Penalty for mock location ---
  if (input.geoFlags.includes('MOCK_LOCATION')) {
    score = Math.max(0, score - 15);
    reasons.push('⚠ Mock location detected — score penalised');
  }

  score = Math.round(Math.max(0, Math.min(100, score)));

  return {
    score,
    in_season: inSeason,
    within_quota: withinQuota,
    zone_valid: input.zoneValid,
    harvest_method_approved: harvestMethodApproved,
    reasons,
    data_source: 'synthetic',
    usedQuota: usedKg,
    zoneId,
  };
}

export function computeMultiplier(score: number): number {
  if (score >= 90) return 1.3;
  if (score >= 75) return 1.2;
  if (score >= 60) return 1.1;
  return 1.0;
}
