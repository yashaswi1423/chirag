# AyuVerify v2 — Cryptographic & AI Traceability for Ayurvedic Supply Chains

**Academic prototype** for end-to-end provenance tracking with geo-verification, ML risk scoring, sustainability incentives, and consumer transparency.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Features](#features)
4. [Technology Stack](#technology-stack)
5. [Getting Started](#getting-started)
6. [Running the System](#running-the-system)
7. [Testing](#testing)
8. [Benchmarks](#benchmarks)
9. [API Documentation](#api-documentation)
10. [Implemented vs Simulated vs Future Work](#implemented-vs-simulated-vs-future-work)
11. [Security Model](#security-model)
12. [Known Limitations](#known-limitations)
13. [Project Structure](#project-structure)
14. [License](#license)

---

## Overview

**AyuVerify v2** is a proof-of-concept traceability system for Ayurvedic medicinal plant supply chains, addressing challenges in provenance verification, quality assurance, and sustainable sourcing.

### Problem Statement

Ayurvedic herb supply chains involve smallholder farmers, wild collectors, processors, testing labs, and manufacturers across fragmented networks. Key challenges:

- **Lack of provenance**: undocumented geographic origin, harvest conditions
- **Quality variation**: inconsistent testing, adulteration risk
- **Over-harvesting**: vulnerable species without quota enforcement
- **Information asymmetry**: consumers cannot verify authenticity

### Solution

A cryptographic traceability platform that:

1. **Signs events on-device** (Ed25519) with tamper-evident hashing (SHA-256)
2. **Geo-tags collection** (GPS + zone polygons + impossible travel detection)
3. **Tracks sustainability** (quotas, harvest windows, premium incentives)
4. **Scores risk** (Isolation Forest ML + rule-based fallback)
5. **Enables consumer verification** (QR → full provenance bundle + recall status)

---

## Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│  Expo Mobile App (Android)                                        │
│  ─────────────────────────────                                    │
│  • GPS capture (expo-location)                                    │
│  • On-device signing (Ed25519 via libsodium)                      │
│  • Offline queue (expo-sqlite)                                    │
│  • Role-aware screens: FARMER, PROCESSOR, QC_LAB, MANUFACTURER    │
│  • SMS simulator (AYV1 segments)                                  │
└──────────────────────┬─────────────────────────────────────────────┘
                       │ HTTPS (JWT)
┌──────────────────────▼─────────────────────────────────────────────┐
│  Express REST API (:3001)                                          │
│  ─────────────────────────                                         │
│  • /api/v1/ingest    — verify signatures, replay protection, RBAC │
│  • /api/v1/batches   — batch details, FHIR-inspired bundles       │
│  • /api/v1/serials   — generate unit QR codes, scan analytics     │
│  • /api/v1/verify    — public consumer verify endpoint (no auth)  │
│  • /api/v1/analytics — admin/regulator dashboards                 │
│  • /api/v1/events    — Server-Sent Events (real-time updates)     │
│  • SQLite (node:sqlite, file-based, no external DB)               │
└──────────────────────┬─────────────────────────────────────────────┘
                       │ HTTP POST
┌──────────────────────▼─────────────────────────────────────────────┐
│  ML Risk Service (FastAPI, Python 3.14)                            │
│  ───────────────────────────────────────                           │
│  • Isolation Forest (scikit-learn 1.9)                             │
│  • 8 features: mass, moisture, yield, purity, heavy_metal,         │
│                inter_stage_gap, distance_from_zone, gps_accuracy   │
│  • Explainability: top contributing features (perturbation)        │
│  • Evaluation: precision, recall, FPR, F1 (synthetic test set)    │
└────────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────────┐
│  Next.js Web Portals                                               │
│  ───────────────────────                                           │
│  • /dashboard   — stakeholder batch list + event chains            │
│  • /admin       — analytics map, quota usage, recall management    │
│  • /keys        — keypair management (IndexedDB, demo-grade)       │
│  • /verify      — consumer QR scan page (public, no login)         │
└────────────────────────────────────────────────────────────────────┘
```

**Data Flow:**

1. **FARMER** captures GPS + mass → signs payload on device → queues offline
2. **Sync** uploads to API when online
3. **API** verifies signature, checks geo (point-in-polygon), computes sustainability score, calls ML service
4. **PROCESSOR, QC_LAB, MANUFACTURER** each add subsequent events (linked by `prevEventHash`)
5. **Consumer** scans QR → retrieves full provenance bundle + recall status

---

## Features

### ✅ Implemented

#### 1. **Cryptographic Integrity**
- **Canonical JSON**: deterministic serialization (sorted keys, UTF-8)
- **SHA-256 hashing**: 64-char lowercase hex
- **Ed25519 signatures**: 64-byte detached signatures over hash bytes
- **Replay protection**: eventHash nonce table (409 on duplicate)
- **Key revocation**: timestamp-based validity checks
- **Timestamp window**: ±24h enforcement

#### 2. **Geo-Tagging & Validation**
- **GPS capture**: latitude, longitude, accuracy, mock-location flag
- **Collection zones**: 5 synthetic GeoJSON polygons (seed data)
- **Point-in-polygon**: @turf/boolean-point-in-polygon v7
- **Impossible travel**: distance vs time between consecutive events
- **Geo flags**: out-of-zone → `GEO_VIOLATION` flag (accepted but flagged)

#### 3. **Sustainability Engine**
- **Species table**: conservation status (LC, NT, VU), seasonal windows
- **Quota tracking**: cumulative kg per zone/species/season
- **Harvest method**: wild vs cultivated vs organic
- **Score 0–100**: in_season, within_quota, zone_valid, method_approved
- **Incentive ledger**: premium multiplier (1.0x–1.3x) per verified batch
- **Real-time updates**: Server-Sent Events (SSE) for ledger changes

#### 4. **ML Risk Scoring**
- **Isolation Forest**: n_estimators=300, contamination=0.2
- **8 features**: harvest_mass_kg, moisture_pct, yield_ratio, purity_pct, heavy_metal_flag, inter_stage_gap_h, distance_from_zone_centroid_m, gps_accuracy_m
- **Combined score**: max(score_IF, score_rule); flagged if ≥ 0.6
- **Explainability**: top 3 contributing features (perturbation method)
- **Evaluation**: 1.00 precision, 1.00 recall, 0.00 FPR, 1.00 F1 (synthetic data)
- **Fallback**: rule-based scoring if ML service unavailable

#### 5. **FHIR-Inspired Provenance**
- **Bundle type**: "collection"
- **Resource types**: CollectionEvent, ProcessingStep, QualityTest, Formulation
- **Each entry**: eventHash, signature, signerPublicKey, timestamp, risk/sustainability scores
- **Disclaimer**: "FHIR-inspired, not full HL7 FHIR compliance"

#### 6. **Consumer Verification**
- **Serialised QR codes**: batchId-U00001, batchId-U00002, ...
- **Scan tracking**: IP, user-agent, timestamp
- **Clone detection**: heuristic (>3 distinct IPs → flag_cloned)
- **Recall banner**: real-time RECALLED status display

#### 7. **Recall Management**
- **Admin/Regulator only**: signed reason, cascades to all unit serials
- **409 on double recall**
- **SSE broadcast**: batch_recalled event

#### 8. **Role-Based Access Control**
- **Roles**: FARMER, PROCESSOR, QC_LAB, MANUFACTURER, ADMIN, REGULATOR, CONSUMER
- **Stage binding**: FARMER→COLLECTION, PROCESSOR→PROCESSING, etc.
- **403 on wrong role**

#### 9. **Offline-First Mobile**
- **expo-sqlite queue**: stores signed events, retries on network
- **expo-secure-store**: private key (Android Keystore)
- **expo-location**: GPS with permissions

### 🔧 Simulated (Labelled as such in UI)

- **IoT sensors**: temperature, humidity (marked "simulated")
- **SMS gateway**: AYV1 segment encoding/decoding (no real Twilio integration)
- **Species & zone data**: 5 synthetic zones, 5 species (marked "SYNTHETIC DATA")
- **ML training data**: 800 normal + 200 injected anomalies (synthetic)

### 📋 Future Work

- **Real SMS gateway**: Twilio, Africa's Talking
- **Real IoT**: Arduino/ESP32 DHT22 sensors
- **Blockchain anchor**: periodic Merkle root to Ethereum/Polygon
- **Full FHIR compliance**: HL7 FHIR R4 schema validation
- **Multi-currency**: crypto payments for incentives
- **Advanced ML**: LSTM for time-series anomaly detection
- **Mobile iOS**: Expo build for iOS (currently Android-only)

---

## Technology Stack

| Layer       | Tech                                                                                     |
|-------------|------------------------------------------------------------------------------------------|
| **Mobile**  | Expo SDK 51, React Native 0.74, TypeScript, expo-sqlite, expo-secure-store, libsodium   |
| **API**     | Node.js 24, Express 5, node:sqlite (built-in), JWT, TypeScript, Zod, @turf/turf v7      |
| **ML**      | Python 3.14, FastAPI, scikit-learn 1.9, NumPy 2.5, Isolation Forest                     |
| **Web**     | Next.js 14 (App Router), React 18, TypeScript, IndexedDB (localForage)                  |
| **Crypto**  | libsodium-wrappers 0.7 (Ed25519, SHA-256), expo-crypto (mobile), node:crypto (server)   |
| **Testing** | Jest 29, ts-jest, pytest 9, supertest                                                    |
| **Tools**   | pnpm 9, TypeScript 5, ESLint, Drizzle (schema docs only, raw SQL used)                  |

---

## Getting Started

### Prerequisites

- **Node.js** 24+ (for node:sqlite)
- **pnpm** 9+
- **Python** 3.11+ (for ML service)
- **Android Emulator** or device (for mobile app)

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd ayuverify

# Install dependencies
pnpm install

# Build packages
pnpm --filter @ayuverify/crypto build
pnpm --filter @ayuverify/schemas build
pnpm --filter @ayuverify/api build

# Seed the database
cd apps/api
node --experimental-sqlite dist/db/seed.js

# Install Python ML dependencies
cd ../../services/ml
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt  # Windows
# or: .venv/bin/python -m pip install -r requirements.txt  # Unix
```

---

## Running the System

### 1. Start the API Server

```bash
cd apps/api
node --experimental-sqlite dist/index.js
# Server runs on http://localhost:3001
```

### Fresh clone: build the parts that are not in git

```bash
pnpm install && pnpm build                              # from the repo root
cd services/ml && python -m venv .venv                  # then install requirements (step 2)
cd ../../apps/mobile && npm install && npx expo export -p web   # creates dist/ for `node server.js`
```

### 2. Start the ML Service

Needed for the plant-photo check. Without it, harvests wait in the farmer's offline queue.
The first start downloads the photo model (~89 MB) to `services/ml/models/`.

```bash
cd services/ml
.venv/Scripts/python -m pip install -r requirements.txt  # first time, or after an update
.venv/Scripts/python run.py  # Windows
# or: .venv/bin/python run.py  # Unix
# Service runs on http://localhost:8000
```

### 3. Start the Web Portal (Development)

```bash
cd apps/web
pnpm dev
# Portal runs on http://localhost:3000
```

### 4. Start the Mobile App

```bash
cd apps/mobile
npx expo start --android
# Follow Expo CLI instructions to open in emulator or device
```

**Important:** Update `API_BASE_URL` in `apps/mobile/app.json` to point to your local API:
- **Android Emulator**: `http://10.0.2.2:3001`
- **Physical device**: `http://YOUR_LOCAL_IP:3001`

---

## Testing

### Unit & Integration Tests

```bash
# Crypto package (25 tests)
pnpm --filter @ayuverify/crypto test

# Schemas package (14 tests)
pnpm --filter @ayuverify/schemas test

# API integration tests (26 tests)
pnpm --filter @ayuverify/api test

# ML service (27 tests)
cd services/ml
.venv/Scripts/python -m pytest tests/ -v
```

### End-to-End Test

```bash
# Start API server first, then:
cd apps/api
node e2e.js
# 21 tests covering full COLLECTION→PACKAGING chain + tamper/replay/recall
```

**E2E Coverage:**
- ✅ Register actors + login
- ✅ COLLECTION (in-zone)
- ✅ Tamper detection (401 HASH_MISMATCH)
- ✅ Wrong role (403)
- ✅ PROCESSING, QC_TESTING, PACKAGING
- ✅ Batch details + FHIR bundle
- ✅ Missing batch (404)
- ✅ Replay (409)
- ✅ Out-of-zone (GEO_VIOLATION flag)
- ✅ Serial generation + consumer verify
- ✅ Scan count tracking
- ✅ Recall (admin-only) + consumer recall banner
- ✅ SMS inbound [SIMULATED]

### ML Evaluation Report

```bash
cd services/ml
.venv/Scripts/python eval_report.py
# Outputs: precision, recall, FPR, F1 on 500-sample holdout set
```

---

## Benchmarks

```bash
cd apps/api
node bench.js
```

**Typical Results (Node 24, Windows 11, Intel i7):**

| Operation                       | Mean      | P95       |
|---------------------------------|-----------|-----------|
| Canonical JSON                  | 0.012 ms  | 0.019 ms  |
| SHA-256                         | 0.008 ms  | 0.013 ms  |
| Ed25519 keypair generation      | 0.421 ms  | 0.502 ms  |
| Ed25519 sign                    | 0.051 ms  | 0.067 ms  |
| Ed25519 verify                  | 0.084 ms  | 0.103 ms  |
| Full sign envelope              | 0.071 ms  | 0.091 ms  |
| Full verify envelope            | 0.102 ms  | 0.124 ms  |
| **COLLECTION ingest (HTTP)**    | ~25 ms    |           |
| **PROCESSING ingest**           | ~22 ms    |           |
| **QC_TESTING ingest**           | ~20 ms    |           |
| **PACKAGING ingest**            | ~19 ms    |           |
| **Total (4 stages)**            | ~86 ms    |           |
| **Chain verify (4 events)**     | ~1.2 ms   |           |

---

## API Documentation

### Authentication

**POST** `/api/v1/auth/register`
- Body: `{ username, password, role, publicKey }`
- Returns: `{ ok: true, userId, publicKeyId }`

**POST** `/api/v1/auth/login`
- Body: `{ username, password }`
- Returns: `{ ok: true, token, role, userId, publicKeyId }`

**GET** `/api/v1/auth/me`
- Headers: `Authorization: Bearer <token>`
- Returns: `{ ok: true, user: { sub, username, role, publicKeyId } }`

### Ingest

**POST** `/api/v1/ingest`
- Headers: `Authorization: Bearer <token>`
- Body: `IngestEnvelope { payload, eventHash, signature, signerPublicKey }`
- Returns: `201` with `{ ok: true, eventId, batchId, stage, eventHash, risk_score, risk_flagged, geo, sustainability }`
- Errors:
  - `400` TIMESTAMP_WINDOW, Validation failed
  - `401` HASH_MISMATCH, INVALID_SIGNATURE, KEY_UNKNOWN
  - `403` WRONG_ROLE, KEY_REVOKED
  - `409` REPLAY

### Batches

**GET** `/api/v1/batches/:id`
- Returns: `{ ok: true, batch, events: [...] }`

**GET** `/api/v1/batches/:id/bundle`
- Returns: FHIR-inspired Bundle with `entry: [...]`

**POST** `/api/v1/batches/:id/recall`
- Headers: `Authorization: Bearer <token>` (ADMIN/REGULATOR only)
- Body: `{ batchId, reason, recalled_at? }`
- Returns: `200` with `{ ok: true, batchId, status: 'RECALLED', recalledAt }`
- Errors: `409` if already recalled

### Serials

**POST** `/api/v1/serials/generate`
- Headers: `Authorization: Bearer <token>` (MANUFACTURER/ADMIN only)
- Body: `{ batchId, unitCount }`
- Returns: `201` with `{ ok: true, batchId, unitCount, serials: [...] }`

**GET** `/api/v1/verify/verify/:batchId/:serial` (PUBLIC, no auth)
- Returns: `{ ok: true, serial, batchId, scan_count, flag_cloned, batch, provenance: {...} }`

### Analytics

**GET** `/api/v1/analytics/overview` (ADMIN/REGULATOR only)
- Returns: `{ ok: true, total_batches, total_events, ... }`

**GET** `/api/v1/analytics/harvest-map` (ADMIN/REGULATOR only)
- Returns: `{ ok: true, collection_points: [...] }`

### Real-Time

**GET** `/api/v1/events/stream` (SSE)
- Returns: `text/event-stream` with events: `event_ingested`, `batch_recalled`, `incentive_credited`

---

## Implemented vs Simulated vs Future Work

| Feature                          | Status         | Notes                                                       |
|----------------------------------|----------------|-------------------------------------------------------------|
| **Ed25519 signatures**           | ✅ Implemented | libsodium, on-device signing, server verification           |
| **SHA-256 hashing**              | ✅ Implemented | Canonical JSON → hex                                        |
| **Replay protection**            | ✅ Implemented | Nonce table, 409 on duplicate eventHash                     |
| **GPS geo-tagging**              | ✅ Implemented | expo-location, accuracy_m, mock-location flag               |
| **Point-in-polygon checks**      | ✅ Implemented | @turf/boolean-point-in-polygon, 5 synthetic zones           |
| **Sustainability scoring**       | ✅ Implemented | Quota tracking, seasonal windows, premium multiplier        |
| **Isolation Forest ML**          | ✅ Implemented | scikit-learn, 8 features, explainability                    |
| **AI plant-photo check**         | ✅ Implemented | Pretrained CLIP model; rejects non-plants, not species ID   |
| **FHIR-style bundles**           | ✅ Implemented | FHIR-inspired, **not** full HL7 compliance                  |
| **Consumer QR verify**           | ✅ Implemented | Serialised units, scan tracking, clone heuristic            |
| **Recall management**            | ✅ Implemented | Admin-only, cascades to serials, SSE broadcast              |
| **Offline mobile queue**         | ✅ Implemented | expo-sqlite, retry logic                                    |
| **IoT sensors**                  | 🔧 Simulated   | Synthetic temp/humidity, labelled "simulated"               |
| **SMS gateway**                  | 🔧 Simulated   | AYV1 encoding, no real Twilio                               |
| **Species & zone data**          | 🔧 Simulated   | 5 synthetic zones, 5 species, labelled "SYNTHETIC DATA"     |
| **ML training data**             | 🔧 Simulated   | 800 normal + 200 injected anomalies, synthetic              |
| **Real SMS gateway**             | 📋 Future      | Twilio, Africa's Talking integration                        |
| **Real IoT hardware**            | 📋 Future      | DHT22 sensors, ESP32/Arduino                                |
| **Blockchain anchor**            | 📋 Future      | Periodic Merkle root to Ethereum/Polygon                    |
| **Full FHIR compliance**         | 📋 Future      | HL7 FHIR R4 schema validation                               |
| **iOS mobile app**               | 📋 Future      | Expo build for iOS (currently Android-only)                 |

---

## Security Model

### Cryptographic Guarantees

1. **Tamper-evidence**: Any modification to `payload` → `eventHash` mismatch → 401
2. **Authenticity**: Only the holder of `privateKey` can produce a valid signature
3. **Non-repudiation**: Signed events cannot be denied by the signer
4. **Determinism**: Canonical JSON ensures identical payloads → identical hashes

### Threat Model

**Protected against:**
- ✅ Payload tampering (hash mismatch → 401)
- ✅ Signature forgery (Ed25519 security)
- ✅ Replay attacks (nonce table → 409)
- ✅ Role escalation (JWT + RBAC → 403)
- ✅ Timestamp manipulation (±24h window enforcement)
- ✅ Key reuse after revocation (timestamp-based validity)

**NOT protected against (by design — demo/academic prototype):**
- ❌ Stolen private keys (mobile secure storage is demo-grade, not HSM)
- ❌ Compromised devices (no device attestation)
- ❌ Malicious actors colluding (e.g., farmer + processor share keys)
- ❌ GPS spoofing (mock-location flag detected but not blocked)
- ❌ Sybil attacks (no identity verification beyond username/password)

**Improvements for production:**
- Hardware Security Modules (HSM) for key storage
- Device attestation (SafetyNet, Play Integrity API)
- Multi-party signatures (2-of-3 threshold)
- Zero-knowledge proofs for privacy-preserving verification
- Formal verification (TLA+, Coq)

---

## Known Limitations

1. **SQLite concurrency**: file-based DB, not suitable for high-concurrency production
2. **No TLS**: API runs on HTTP (use reverse proxy with Let's Encrypt in prod)
3. **Demo keys embedded**: web portal generates keys in IndexedDB (demo-grade)
4. **GPS accuracy**: relies on device GPS (can be inaccurate in dense forests)
5. **ML model drift**: Isolation Forest trained once on synthetic data (no retraining)
6. **Clone detection heuristic**: >3 IPs is a weak signal (false positives likely)
7. **Android-only mobile**: iOS build not tested (Expo should work but permissions differ)
8. **Windows-specific paths**: npm scripts use Windows-style paths (adjust for Unix)

---

## Project Structure

```
ayuverify/
├── packages/
│   ├── crypto/              # @ayuverify/crypto — Ed25519, SHA-256, SMS encoding
│   │   ├── src/
│   │   │   ├── canonical.ts
│   │   │   ├── hash.ts
│   │   │   ├── keypair.ts
│   │   │   ├── sign.ts
│   │   │   └── sms.ts
│   │   └── src/__tests__/   # 25 unit tests
│   └── schemas/             # @ayuverify/schemas — Zod schemas
│       ├── src/
│       │   ├── common.ts
│       │   ├── events.ts
│       │   ├── auth.ts
│       │   ├── sustainability.ts
│       │   └── api.ts
│       └── src/__tests__/   # 14 unit tests
├── apps/
│   ├── api/                 # Express REST API
│   │   ├── src/
│   │   │   ├── db/
│   │   │   │   ├── client.ts       # node:sqlite
│   │   │   │   ├── migrate.ts
│   │   │   │   ├── schema.ts
│   │   │   │   └── seed.ts         # 5 zones, 5 species, 6 users
│   │   │   ├── middleware/
│   │   │   │   ├── auth.ts
│   │   │   │   └── validate.ts
│   │   │   ├── routes/
│   │   │   │   ├── auth.ts
│   │   │   │   ├── ingest.ts       # core verification logic
│   │   │   │   ├── batches.ts
│   │   │   │   ├── serials.ts
│   │   │   │   ├── sms.ts
│   │   │   │   ├── stream.ts       # SSE
│   │   │   │   └── analytics.ts
│   │   │   ├── services/
│   │   │   │   ├── geo.ts
│   │   │   │   ├── sustainability.ts
│   │   │   │   ├── mlClient.ts
│   │   │   │   └── sse.ts
│   │   │   ├── app.ts
│   │   │   └── index.ts
│   │   ├── src/__tests__/   # 26 integration tests
│   │   ├── e2e.js           # 21 end-to-end tests
│   │   ├── bench.js         # performance benchmarks
│   │   └── smoke_test.mjs
│   ├── web/                 # Next.js portals
│   │   └── src/
│   │       ├── app/
│   │       │   ├── dashboard/
│   │       │   ├── admin/
│   │       │   ├── keys/
│   │       │   └── verify/[batchId]/[serial]/
│   │       └── lib/
│   └── mobile/              # Expo React Native
│       └── src/
│           ├── crypto/
│           ├── db/
│           ├── api/
│           ├── context/
│           ├── hooks/
│           └── screens/
├── services/
│   └── ml/                  # FastAPI ML service
│       ├── app/
│       │   ├── features.py
│       │   ├── synthetic_data.py
│       │   ├── model.py
│       │   ├── evaluate.py
│       │   ├── schemas.py
│       │   └── main.py
│       ├── tests/           # 27 pytest tests
│       ├── eval_report.py
│       └── run.py
├── PROJECT_BRIEF.md         # Master specification
├── README.md                # This file
└── pnpm-workspace.yaml
```

---

## License

MIT License (academic/research use)

---

## Acknowledgments

- **libsodium** for Ed25519 implementation
- **@turf/turf** for geospatial operations
- **scikit-learn** for Isolation Forest
- **Expo** for React Native tooling
- **FastAPI** for Python API framework

---

## Contact

For questions or collaboration: [your-email@example.com]

---

**🔬 Academic Prototype — All conservation/zone data is SYNTHETIC. Not for production use without hardening.**
