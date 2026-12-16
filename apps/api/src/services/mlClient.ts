/**
 * HTTP client for the AyuVerify ML Risk Service (services/ml).
 *
 * Calls POST /score with the feature vector extracted from a supply-chain event.
 * Falls back gracefully (returns null) if the ML service is unavailable —
 * the ingest pipeline continues with rule-based score only.
 *
 * SYNTHETIC MODEL: all risk scores are illustrative; labelled as such.
 */

const ML_SERVICE_URL = process.env['ML_SERVICE_URL'] ?? 'http://localhost:8000';
const ML_TIMEOUT_MS  = 2000; // don't block ingest if ML is slow
const PHOTO_TIMEOUT_MS = 15000;

export interface MlScoreRequest {
  harvest_mass_kg:               number;
  moisture_pct:                  number;
  yield_ratio:                   number;
  purity_pct:                    number;
  heavy_metal_flag:              number;
  inter_stage_gap_h:             number;
  distance_from_zone_centroid_m: number;
  gps_accuracy_m:                number;
}

export interface FeatureContribution {
  feature:      string;
  value:        number;
  contribution: number;
  method:       string;
}

export interface MlScoreResponse {
  score_if:    number;
  score_rule:  number;
  score:       number;
  flagged:     boolean;
  top_features: FeatureContribution[];
  data_source: string;
}

/**
 * Call the ML service synchronously with a timeout.
 * Returns null if the service is unavailable or times out.
 */
export async function callMlScore(req: MlScoreRequest): Promise<MlScoreResponse | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ML_TIMEOUT_MS);

  try {
    const response = await fetch(`${ML_SERVICE_URL}/score`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(req),
      signal:  controller.signal,
    });

    if (!response.ok) return null;
    return await response.json() as MlScoreResponse;
  } catch {
    return null; // ML service unavailable — graceful degradation
  } finally {
    clearTimeout(timer);
  }
}

export interface MlPhotoResult {
  status:      'PLANT' | 'NOT_PLANT' | 'UNCLEAR';
  plant_score: number;
  label:       string;
  phash:       string;
  model:       string;
}

export type MlPhotoResponse =
  | { ok: true; result: MlPhotoResult }
  | { ok: false; reason: 'UNREADABLE' | 'UNAVAILABLE'; error: string };

/**
 * Ask the ML service whether a photo shows a plant.
 * Unlike callMlScore there is no silent fallback: without the model we cannot
 * vouch for the photo, so the caller must be told.
 */
export async function callVerifyImage(image: Buffer): Promise<MlPhotoResponse> {
  try {
    const response = await fetch(`${ML_SERVICE_URL}/verify-image`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body:    new Uint8Array(image),
      signal:  AbortSignal.timeout(PHOTO_TIMEOUT_MS),
    });
    if (response.ok) return { ok: true, result: await response.json() as MlPhotoResult };
    if (response.status === 422) {
      const { detail } = await response.json() as { detail?: unknown };
      return { ok: false, reason: 'UNREADABLE', error: typeof detail === 'string' ? detail : 'Photo could not be read' };
    }
  } catch { /* fall through */ }
  return { ok: false, reason: 'UNAVAILABLE', error: 'Photo check is not available right now. Please try again.' };
}

/**
 * Build the ML feature vector from supply-chain event data.
 * Fields not available for a given stage use sensible defaults.
 */
export function buildFeatureVector(params: {
  harvest_mass_kg?:               number;
  moisture_pct?:                  number;
  yield_ratio?:                   number;
  purity_pct?:                    number;
  heavy_metal_flag?:              boolean;
  inter_stage_gap_h?:             number;
  distance_from_zone_centroid_m?: number;
  gps_accuracy_m?:                number;
}): MlScoreRequest {
  return {
    harvest_mass_kg:               params.harvest_mass_kg               ?? 10,
    moisture_pct:                  params.moisture_pct                  ?? 10,
    yield_ratio:                   params.yield_ratio                   ?? 1.0,
    purity_pct:                    params.purity_pct                    ?? 95,
    heavy_metal_flag:              params.heavy_metal_flag ? 1.0 : 0.0,
    inter_stage_gap_h:             params.inter_stage_gap_h             ?? 0,
    distance_from_zone_centroid_m: params.distance_from_zone_centroid_m ?? 0,
    gps_accuracy_m:                params.gps_accuracy_m                ?? 0,
  };
}
