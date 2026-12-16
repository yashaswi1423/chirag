/**
 * Run DDL to create all tables if they don't exist.
 * Called at server startup — idempotent.
 */
import { sqlite } from './client';

export function runMigrations(): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      username      TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role          TEXT NOT NULL,
      display_name  TEXT,
      created_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS public_keys (
      id             TEXT PRIMARY KEY,
      user_id        TEXT NOT NULL REFERENCES users(id),
      public_key     TEXT NOT NULL,
      created_at     TEXT NOT NULL,
      revoked_at     TEXT,
      revoke_reason  TEXT
    );

    CREATE TABLE IF NOT EXISTS species (
      id                   TEXT PRIMARY KEY,
      name                 TEXT NOT NULL UNIQUE,
      common_name          TEXT,
      conservation_status  TEXT NOT NULL,
      season_start         INTEGER NOT NULL,
      season_end           INTEGER NOT NULL,
      note                 TEXT,
      data_synthetic       INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS collection_zones (
      id                  TEXT PRIMARY KEY,
      species_id          TEXT NOT NULL REFERENCES species(id),
      name                TEXT NOT NULL,
      geojson             TEXT NOT NULL,
      quota_kg_per_season REAL NOT NULL,
      data_synthetic      INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS zone_quota_usage (
      id          TEXT PRIMARY KEY,
      zone_id     TEXT NOT NULL REFERENCES collection_zones(id),
      species_id  TEXT NOT NULL REFERENCES species(id),
      season      TEXT NOT NULL,
      used_kg     REAL NOT NULL DEFAULT 0,
      updated_at  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batches (
      id                   TEXT PRIMARY KEY,
      species              TEXT NOT NULL,
      current_stage        TEXT NOT NULL,
      status               TEXT NOT NULL DEFAULT 'ACTIVE',
      created_at           TEXT NOT NULL,
      sustainability_score REAL,
      risk_score           REAL,
      risk_flagged         INTEGER NOT NULL DEFAULT 0,
      recall_reason        TEXT,
      recalled_at          TEXT,
      recalled_by          TEXT
    );

    CREATE TABLE IF NOT EXISTS events (
      id                       TEXT PRIMARY KEY,
      batch_id                 TEXT NOT NULL REFERENCES batches(id),
      stage                    TEXT NOT NULL,
      actor_id                 TEXT NOT NULL,
      event_hash               TEXT NOT NULL UNIQUE,
      signature                TEXT NOT NULL,
      signer_public_key_id     TEXT NOT NULL,
      payload                  TEXT NOT NULL,
      timestamp                TEXT NOT NULL,
      created_at               TEXT NOT NULL,
      lat                      REAL,
      lng                      REAL,
      accuracy_m               REAL,
      mock_location_flag       INTEGER,
      geo_flags                TEXT,
      geo_violation            INTEGER DEFAULT 0,
      risk_score               REAL,
      risk_flagged             INTEGER DEFAULT 0,
      risk_features            TEXT,
      sustainability_score     REAL,
      sustainability_reasons   TEXT
    );

    CREATE TABLE IF NOT EXISTS image_checks (
      id          TEXT PRIMARY KEY,
      actor_id    TEXT NOT NULL,
      sha256      TEXT NOT NULL,
      phash       TEXT NOT NULL,
      status      TEXT NOT NULL,
      plant_score REAL NOT NULL,
      label       TEXT NOT NULL,
      model       TEXT NOT NULL,
      batch_id    TEXT,
      created_at  TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_image_checks_sha   ON image_checks (sha256, actor_id);
    CREATE INDEX IF NOT EXISTS idx_image_checks_batch ON image_checks (batch_id);

    CREATE TABLE IF NOT EXISTS replay_nonces (
      event_hash TEXT PRIMARY KEY,
      seen_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incentive_ledger (
      id                   TEXT PRIMARY KEY,
      batch_id             TEXT NOT NULL REFERENCES batches(id),
      collector_id         TEXT NOT NULL REFERENCES users(id),
      base_price_per_kg    REAL NOT NULL,
      multiplier           REAL NOT NULL,
      credited_amount      REAL NOT NULL,
      sustainability_score REAL NOT NULL,
      created_at           TEXT NOT NULL,
      note                 TEXT DEFAULT 'plain_db_ledger_not_cryptocurrency'
    );

    CREATE TABLE IF NOT EXISTS unit_serials (
      id         TEXT PRIMARY KEY,
      batch_id   TEXT NOT NULL REFERENCES batches(id),
      serial     TEXT NOT NULL UNIQUE,
      qr_data    TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scan_log (
      id          TEXT PRIMARY KEY,
      serial_id   TEXT NOT NULL REFERENCES unit_serials(id),
      batch_id    TEXT NOT NULL,
      ip          TEXT,
      user_agent  TEXT,
      scanned_at  TEXT NOT NULL,
      flag_cloned INTEGER DEFAULT 0
    );
  `);
}
