/**
 * Schema documentation for AyuVerify API (SQLite via node:sqlite).
 * Actual DDL lives in migrate.ts — this file documents the table shapes
 * as TypeScript interfaces for type-safe query results.
 */

export interface User {
  id: string;
  username: string;
  password_hash: string;
  role: string;
  display_name: string | null;
  created_at: string;
}

export interface PublicKey {
  id: string;
  user_id: string;
  public_key: string;
  created_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
}

export interface Species {
  id: string;
  name: string;
  common_name: string | null;
  conservation_status: string;
  season_start: number;
  season_end: number;
  note: string | null;
  data_synthetic: number;
}

export interface CollectionZone {
  id: string;
  species_id: string;
  name: string;
  geojson: string;
  quota_kg_per_season: number;
  data_synthetic: number;
}

export interface ZoneQuotaUsage {
  id: string;
  zone_id: string;
  species_id: string;
  season: string;
  used_kg: number;
  updated_at: string;
}

export interface Batch {
  id: string;
  species: string;
  current_stage: string;
  status: string;
  created_at: string;
  sustainability_score: number | null;
  risk_score: number | null;
  risk_flagged: number;
  recall_reason: string | null;
  recalled_at: string | null;
  recalled_by: string | null;
}

export interface Event {
  id: string;
  batch_id: string;
  stage: string;
  actor_id: string;
  event_hash: string;
  signature: string;
  signer_public_key_id: string;
  payload: string;
  timestamp: string;
  created_at: string;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  mock_location_flag: number | null;
  geo_flags: string | null;
  geo_violation: number | null;
  risk_score: number | null;
  risk_flagged: number | null;
  risk_features: string | null;
  sustainability_score: number | null;
  sustainability_reasons: string | null;
}

export interface ImageCheck {
  id: string;
  actor_id: string;
  sha256: string;
  phash: string;
  status: 'PLANT' | 'NOT_PLANT' | 'UNCLEAR';
  plant_score: number;
  label: string;
  model: string;
  /** Set once the photo is used in an accepted COLLECTION event */
  batch_id: string | null;
  created_at: string;
}

export interface IncentiveLedgerEntry {
  id: string;
  batch_id: string;
  collector_id: string;
  base_price_per_kg: number;
  multiplier: number;
  credited_amount: number;
  sustainability_score: number;
  created_at: string;
  note: string | null;
}

export interface UnitSerial {
  id: string;
  batch_id: string;
  serial: string;
  qr_data: string;
  created_at: string;
}

export interface ScanLog {
  id: string;
  serial_id: string;
  batch_id: string;
  ip: string | null;
  user_agent: string | null;
  scanned_at: string;
  flag_cloned: number | null;
}
