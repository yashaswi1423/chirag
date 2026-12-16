/**
 * Typed API client for the AyuVerify REST API.
 * Used by both server components (fetch with no-store) and client components.
 */

const BASE = typeof window === 'undefined'
  ? 'http://localhost:3001'  // server-side
  : '';                       // client-side — uses Next.js rewrite proxy

export interface ApiOk<T>    { ok: true;  data: T }
export interface ApiErr      { ok: false; error: string; status: number }
export type ApiResult<T>     = ApiOk<T> | ApiErr

async function req<T>(
  path: string,
  opts: RequestInit = {},
  token?: string,
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers as Record<string, string> ?? {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  try {
    const res = await fetch(`${BASE}${path}`, { ...opts, headers, cache: 'no-store' });
    const body = await res.json() as T;
    if (!res.ok) return { ok: false, error: (body as { error?: string }).error ?? 'Error', status: res.status };
    return { ok: true, data: body };
  } catch (e) {
    return { ok: false, error: String(e), status: 0 };
  }
}

// Auth
export const apiLogin = (username: string, password: string) =>
  req<{ token: string; role: string; userId: string; publicKeyId: string }>(
    '/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });

export const apiRegister = (body: { username: string; password: string; role: string; publicKey: string; displayName?: string }) =>
  req<{ userId: string; publicKeyId: string }>('/api/v1/auth/register', { method: 'POST', body: JSON.stringify(body) });

export const apiMe = (token: string) =>
  req<{ user: { sub: string; username: string; role: string; publicKeyId: string } }>('/api/v1/auth/me', {}, token);

export const apiRevokeKey = (token: string, body: { userId: string; reason: string }) =>
  req<{ ok: true }>('/api/v1/auth/revoke-key', { method: 'POST', body: JSON.stringify(body) }, token);

// Batches
export const apiBatches = (token: string) =>
  req<{ batches: BatchRow[] }>('/api/v1/batches', {}, token);

export const apiBatch = (id: string, token: string) =>
  req<{ batch: BatchRow; events: EventRow[]; photo_check?: PhotoCheckRow | null }>(`/api/v1/batches/${id}`, {}, token);

export const apiBatchBundle = (id: string, token: string) =>
  req<FhirBundle>(`/api/v1/batches/${id}/bundle`, {}, token);

export const apiRecall = (token: string, batchId: string, reason: string) =>
  req<{ ok: true; status: string }>(`/api/v1/batches/${batchId}/recall`,
    { method: 'POST', body: JSON.stringify({ batchId, reason }) }, token);

// Analytics
export const apiAnalyticsOverview = (token: string) =>
  req<{ overview: Overview }>('/api/v1/analytics/overview', {}, token);

export const apiHarvestMap = (token: string) =>
  req<{ points: HarvestPoint[] }>('/api/v1/analytics/harvest-map', {}, token);

export const apiQuotaUsage = (token: string) =>
  req<{ quotaUsage: QuotaRow[] }>('/api/v1/analytics/quota-usage', {}, token);

export const apiIncentives = (token: string) =>
  req<{ incentives: IncentiveRow[] }>('/api/v1/analytics/incentives', {}, token);

export const apiRecalls = (token: string) =>
  req<{ recalls: BatchRow[] }>('/api/v1/analytics/recalls', {}, token);

// Ingest
export const apiIngest = (token: string, envelope: unknown) =>
  req<IngestResponse>('/api/v1/ingest', { method: 'POST', body: JSON.stringify(envelope) }, token);

// Role-specific analytics
export const apiFarmerStats = (token: string) =>
  req<{ points: HarvestPoint[]; incentives: IncentiveRow[]; quotaUsage: QuotaRow[] }>(
    '/api/v1/analytics/farmer-stats', {}, token);

export const apiLabStats = (token: string) =>
  req<{ events: QcEventRow[] }>('/api/v1/analytics/lab-stats', {}, token);

export const apiManufacturerStats = (token: string) =>
  req<{ events: PackagingEventRow[] }>('/api/v1/analytics/manufacturer-stats', {}, token);

// Types
export interface BatchRow {
  id: string; species: string; current_stage: string; status: string;
  created_at: string; sustainability_score: number | null;
  risk_score: number | null; risk_flagged: number;
  recall_reason: string | null; recalled_at: string | null;
}
export interface EventRow {
  id: string; stage: string; timestamp: string;
  risk_score: number | null; risk_flagged: number;
  sustainability_score: number | null; geo_violation: number;
  geo_flags: string | null; lat: number | null; lng: number | null;
  event_hash: string; signer_public_key_id: string;
}
export interface FhirBundle {
  resourceType: string; _disclaimer: string; type: string;
  batchId: string; generated_at: string;
  batch: Partial<BatchRow>; entry: FhirEntry[];
}
export interface FhirEntry {
  resourceType: string; id: string; stage: string; timestamp: string;
  actorId: string; eventHash: string; signature: string; data: Record<string, unknown>;
  geo?: { lat: number; lng: number; geo_flags: string[]; geo_violation: boolean };
  risk?: { score: number; flagged: boolean };
  sustainability?: { score: number; reasons: string[]; data_source: string };
}
export interface Overview {
  totalBatches: number; totalEvents: number; flagged: number;
  recalled: number; geoViolations: number; totalIncentiveINR: number;
}
export interface HarvestPoint {
  id: string; batch_id: string; lat: number; lng: number;
  timestamp: string; geo_violation: number; sustainability_score: number | null; species: string;
}
export interface QuotaRow {
  zone_id: string; season: string; used_kg: number;
  quota_kg_per_season: number; zone_name: string; species_name: string;
}
export interface IncentiveRow {
  collector_id: string; username: string; display_name: string | null;
  entries: number; total_credited: number; avg_sustainability_score: number;
}
export interface IngestResponse {
  ok: boolean; eventId: string; batchId: string; stage: string;
  eventHash: string; risk_score: number; risk_flagged: boolean;
  sustainability?: { score: number; data_source: string };
  warnings: string[];
}

export interface QcEventRow {
  id: string; batch_id: string; timestamp: string; actor_id: string;
  risk_score: number | null; risk_flagged: number;
  event_hash: string;
  purity_pct: number | null; moisture_pct: number | null;
  heavy_metal_flag: number | null; pesticide_flag: number | null;
  certificate_ref: string | null; lab_id: string | null;
  species: string;
}

export interface PackagingEventRow {
  id: string; batch_id: string; timestamp: string; actor_id: string;
  risk_score: number | null; risk_flagged: number;
  event_hash: string;
  product_name: string | null; unit_count: number | null;
  unit_weight_g: number | null; expiry_date: string | null;
  species: string; status: string;
}

/** AI plant check of the harvest photo; null if the batch has no checked photo */
export interface PhotoCheckRow {
  status: 'PLANT' | 'NOT_PLANT' | 'UNCLEAR';
  plant_score: number;
  label: string;
}
