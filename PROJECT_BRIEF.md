# AyuVerify v2 — Project Brief

> **Academic prototype.** Every simulated component is labelled "simulated" in the UI and docs.
> This file is the single source of truth for all AI-assisted development.
> Read this file before writing any code.

---

## Role

You are a senior full-stack engineer building **AyuVerify v2**: a cryptographic and AI-driven
traceability system for Ayurvedic medicinal-plant supply chains with geo-tagging and real-time
sustainability incentives.

---

## Problem Context

Ayurvedic herb supply chains are fragmented (smallholders, wild collectors, intermediaries).

**Problems:** mislabeling, adulteration, over-harvesting of vulnerable species, undocumented
provenance, poor connectivity at collection sites.

**Goal:** tamper-evident, geo-verified, offline-capable provenance from GPS-tagged harvest through
processing, lab testing, formulation, and consumer QR scan — with incentives for sustainable
collection.

---

## Existing Base (extend, do not rewrite)

Monorepo with:

- `apps/mobile` — Expo/React Native farmer app (`expo-sqlite` queue, `expo-secure-store` keys)
- `apps/web` — Next.js stakeholder + consumer portals
- `apps/api` — Express REST API (`/api/v1`) on SQLite
- `services/ml` — ML/AI service (Python 3.11 + FastAPI)
- `packages/crypto` — shared libsodium crypto package
- `packages/schemas` — shared Zod schemas

**Signing pipeline:**

```
canonical JSON (recursively sorted keys, UTF-8)
  → SHA-256
  → Ed25519 detached signature (libsodium)
  → signed on device
```

Server recomputes hash, verifies signature against actor's registered public key, binds JWT role
to stage, rejects replays (409), enforces ±24 h timestamp window.

**Roles:** `FARMER→COLLECTION`, `PROCESSOR→PROCESSING`, `QC_LAB→QC_TESTING`,
`MANUFACTURER→PACKAGING`.

Isolation Forest risk score displayed **separately** from cryptographic authenticity (never
override a failed signature).

---

## New Features to Add

### 1. Geo-Tagging

- `COLLECTION` payload includes `lat`, `lng`, `accuracy_m`, `captured_at`,
  `device_mock_location_flag` — all **inside** the signed canonical payload.
- Approved collection zones stored as GeoJSON polygons per species (seed ~5 synthetic zones).
  Server does point-in-polygon (use `@turf/turf`).
- Outside zone → event accepted but flagged `GEO_VIOLATION` with risk boost; never silently
  dropped.
- Geo anomaly checks: impossible travel, low GPS accuracy, mock-location flag, repeated identical
  coordinates across batches.

### 2. Sustainability Engine

- Species table with conservation status (synthetic data, labelled as such), seasonal harvest
  windows, per-zone per-season quota (kg).
- On each `COLLECTION` ingest compute: `in_season`, `within_quota`, `zone_valid`,
  `harvest_method`.
- Output **Sustainability Score 0–100** plus reasons list.
- Incentive ledger: verified sustainable batch → premium multiplier (1.0×–1.3×) credited as a
  ledger entry. Plain DB ledger, **NOT** a cryptocurrency. Real-time updates via Server-Sent
  Events.

### 3. FHIR-Style Provenance Bundles

- `GET /api/v1/batches/:id/bundle` returns a FHIR-inspired Bundle (`type: "collection"`)
  containing `CollectionEvent`, `ProcessingStep`, `QualityTest`, `Formulation` entries.
- Each entry embeds `eventHash` + `signature` + `signer public key id`.
- Docs clearly state: **"FHIR-inspired, not full HL7 compliance."**

### 4. SMS Fallback (Simulated Gateway)

- Compact signed payload: `base64url(compact JSON + 64-byte Ed25519 sig)` split into ≤3 numbered
  SMS segments (`AYV1|1/3|...`).
- Mock gateway endpoint `POST /api/v1/sms/inbound` reassembles and runs the same ingest path.
- "Simulate SMS" button in mobile app.
- Docs note: real gateway (e.g. Twilio) is future work.

### 5. IoT (Simulated)

- Optional sensor readings (`temp`, `humidity`) in payload from a simulator script/endpoint.
- Labelled **"simulated sensor"** everywhere.

### 6. Serialised QR + Consumer App

- Manufacturer generates serialised unit QR codes per batch (`batchId + unit serial`).
- Consumer page `/verify/[batchId]/[serial]` re-verifies full signature chain, shows map of
  collection origin, FHIR-style timeline, sustainability score, risk assessment, incentive info.
- Track duplicate scans; flag serials scanned from many distant locations/IPs as possible cloned
  label (heuristic, labelled as such).

### 7. Recall Management

- Admin/regulator can mark a batch `RECALLED` with signed reason; consumer page shows recall
  banner instantly. Cascade to all unit serials.

### 8. Analytics Dashboard (regulator/admin)

- Map of harvest points, quota usage per zone, risk distribution, scan analytics, recall list,
  incentive totals.

### 9. AI / Risk

- **Isolation Forest** (scikit-learn in FastAPI service), features: harvest mass, moisture, yield
  ratio, purity, heavy-metal flag, inter-stage gap, distance-from-zone-centroid, GPS accuracy.
- Combined score `s = max(s_IF, s_rule)`; flag if `s >= 0.6`.
- **Explainability:** top contributing features per flagged event (perturbation/z-score).
- Evaluate on 800 normal + 200 injected anomalies; report precision, recall, FPR, F1.
- Label as synthetic.

### 10. Security Fixes

- Remove embedded demo signing keys from web portals.
- Per-user keypairs; public key server-side, private key in browser IndexedDB (documented as
  demo-grade).
- Key revocation (`revoked_at` on public keys; verifier checks key validity at event timestamp).
- Regulator/`ADMIN` role (read-all, recall).

---

## Tech Constraints

| Concern         | Choice                                          |
| --------------- | ----------------------------------------------- |
| Language        | TypeScript everywhere except ML service         |
| ML service      | Python 3.11 + FastAPI                           |
| Package manager | pnpm workspaces                                 |
| Mobile          | Expo / React Native                             |
| Web             | Next.js (App Router)                            |
| API             | Express + Drizzle ORM + better-sqlite3          |
| Node            | 20                                              |
| Crypto          | libsodium-wrappers (packages/crypto only)       |
| Validation      | Zod (packages/schemas)                          |
| Geo             | @turf/turf (server), react-leaflet (web maps)   |
| No paid services required; everything runs locally with seed data |

---

## Non-Negotiable Rules

1. Hash/signature logic lives **ONLY** in `packages/crypto` and is shared by mobile, web, and API.
2. Risk score **never** changes authenticity status. Both shown separately.
3. Never claim real blockchain, real IoT, real SMS, or full FHIR compliance.
4. Every API route validated with Zod; return `400/401/403/404/409` exactly as specified.
5. Unit tests for crypto (valid, tampered payload, bad signature, hash consistency, key revocation).
6. E2E script: register → collect → process → QC → package → verify, plus tamper (401), wrong
   role (403), missing batch (404), replay (409), out-of-zone flag, quota exceeded.
7. `bench.js` measuring SHA-256, Ed25519 sign/verify, ingest, chain-verify latency (mean/p95).
8. Seed script + scripted demo walkthrough (README) for viva.

---

## Working Process

Work **one phase at a time**. After each phase: run tests, summarise what exists, list known gaps,
and **STOP for approval**.

| Phase | Scope |
| ----- | ----- |
| **0** | Monorepo scaffold, `packages/crypto`, `packages/schemas`, tests |
| **1** | API (auth, RBAC, ingest, replay, geo checks, sustainability engine, ledger, SSE) |
| **2** | ML service + risk integration + explainability + evaluation script |
| **3** | Mobile app (offline queue, GPS capture, signing, sync, simulated SMS) |
| **4** | Web portals (stakeholder dashboards, admin analytics map, key handling) |
| **5** | Consumer verify page, serialised QR, scan analytics, recall, FHIR-style bundle |
| **6** | Benchmarks, e2e, seed data, README, architecture diagram (Mermaid), implemented vs simulated vs future work table |

---

## Background

The Ayurvedic herbal supply chain in India is characterised by fragmented networks of smallholder
farmers, wild collectors and multiple intermediaries, leading to challenges in ensuring consistent
quality, authenticity and sustainable sourcing of medicinal plants. Variations in harvesting
practices, environmental conditions and manual record-keeping introduce risks of mislabeling,
adulteration and over-harvesting of vulnerable species, undermining consumer trust and compliance
with regulatory standards. Geographic provenance is often undocumented or opaque, making it
difficult for manufacturers and regulators to verify that herbs originate from approved regions or
follow sustainable collection guidelines.

---

## Implemented vs Simulated vs Future Work

> Keep this table updated after every phase.

| Feature | Status | Notes |
| ------- | ------ | ----- |
| Ed25519 signing pipeline | 🟡 Phase 0 | packages/crypto |
| SHA-256 canonical hash | 🟡 Phase 0 | packages/crypto |
| Geo-tagging in payload | 🟡 Phase 1 | |
| Point-in-polygon zone check | 🟡 Phase 1 | turf.js |
| Sustainability engine | 🟡 Phase 1 | Synthetic data |
| Incentive ledger (SSE) | 🟡 Phase 1 | Plain DB, not crypto |
| FHIR-style bundle | 🟡 Phase 5 | Inspired, not compliant |
| SMS fallback | 🔵 Simulated | Mock gateway only |
| IoT sensor readings | 🔵 Simulated | Script-generated |
| Isolation Forest risk | 🟡 Phase 2 | Synthetic training data |
| Serialised QR | 🟡 Phase 5 | |
| Recall management | 🟡 Phase 5 | |
| Consumer verify page | 🟡 Phase 5 | |
| Analytics dashboard | 🟡 Phase 4 | |
| Real blockchain | ❌ Not implemented | Out of scope |
| Real IoT hardware | ❌ Not implemented | Future work |
| Real SMS gateway (Twilio) | ❌ Not implemented | Future work |
| Full HL7 FHIR compliance | ❌ Not implemented | Future work |
