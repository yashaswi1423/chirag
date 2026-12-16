# AyuVerify — Complete User Guide

## 🚀 Starting the System

### Start All Services (run each in a separate terminal)

```bash
# Terminal 1 — API Server (port 3001)
cd apps/api
pnpm build && node --experimental-sqlite dist/index.js

# Terminal 2 — Web Portal (port 3000)
cd apps/web
pnpm dev

# Terminal 3 — ML Service (port 8000)
cd services/ml
.venv\Scripts\python.exe run.py

# Terminal 4 — Mobile App (web mode, port 8081)
cd apps/mobile
set REACT_NATIVE_PACKAGER_HOSTNAME=192.168.1.111
npx expo start --web --clear
```

### Quick health check
```
http://localhost:3001/health  → {"ok":true,"service":"ayuverify-api"}
http://localhost:8000/health  → {"ok":true,"service":"ayuverify-ml","model_trained":true}
http://localhost:3000         → Home page
http://localhost:8081         → Mobile app (web mode)
```

---

## 🌐 Web Portal — All Pages

### Home Page · http://localhost:3000
- Project overview, benchmark numbers, quick links to all portals
- No login required

### 📊 Dashboard · http://localhost:3000/dashboard
**Login:** Any role (admin, farmer_ravi, processor_priya, lab_analyst, manufacturer_amv, regulator)

**What you can do:**
1. **View all batches** — left column shows all herb batches with status, stage, risk score
2. **Click any batch** — right panel shows the full cryptographic event chain
3. **📱 QR Code button** — generates a QR code PNG for the batch. The QR encodes the consumer verify URL (`https://ayuverify.app/verify/:batchId`). Click "Download QR PNG" to save it.
4. **📄 FHIR button** — shows the FHIR-inspired provenance bundle JSON
5. **Search/filter** — search by batch ID or species; filter by stage

**Demo credentials:**
| Username | Password | Role |
|---|---|---|
| admin | Password1! | ADMIN — full access |
| farmer_ravi | Password1! | FARMER |
| processor_priya | Password1! | PROCESSOR |
| lab_analyst | Password1! | QC_LAB |
| manufacturer_amv | Password1! | MANUFACTURER |
| regulator | Password1! | REGULATOR (read-only) |

---

### 🗺️ Analytics · http://localhost:3000/admin
**Login:** ADMIN or REGULATOR only

**Tabs:**
- **Overview** — total batches, events, risk flagged, recalls, geo violations, total incentive paid
- **Harvest Map** — Leaflet map showing GPS coordinates of all COLLECTION events (green = valid, red = geo violation)
- **Quota** — zone-by-zone quota usage bar chart (synthetic quota values)
- **Incentives** — farmer incentive leaderboard with sustainability scores
- **Recalls** — list of recalled batches + issue new recall form

**Role dashboard cards at top:**
- 🌿 Farmer Dashboard → `/admin/farmers`
- 🔬 Lab Dashboard → `/admin/lab`
- 🏭 Manufacturer Dashboard → `/admin/manufacturer`

---

### 🌿 Farmer Dashboard · http://localhost:3000/admin/farmers
**Login:** ADMIN or REGULATOR

**Three tabs:**
1. **Harvest Map** — GPS map of all COLLECTION events, color coded by geo-violation status
2. **Incentives** — table of all farmers with total INR earned, harvest count, avg sustainability score
3. **Quota Usage** — per-zone, per-species harvest quota utilization progress bars

---

### 🔬 Lab Dashboard · http://localhost:3000/admin/lab
**Login:** ADMIN or REGULATOR

**Features:**
- Summary cards: total QC tests, avg purity %, heavy metal flags, pesticide flags, risk flagged count
- **Filter buttons:** All / Risk Flagged / Heavy Metal / Pesticide
- **Search:** by batch ID or species
- Full table with purity %, moisture %, pass/fail flags, certificate reference, risk score badge

---

### 🏭 Manufacturer Dashboard · http://localhost:3000/admin/manufacturer
**Login:** ADMIN or REGULATOR

**Features:**
- Summary: total batches packaged, total units, unique products, recalled count, expiring ≤90 days
- Filter: All / Recalled / Risk Flagged
- Table: product name, unit count, unit weight, expiry date (color coded), batch status badge, risk score
- Expiry warning: batches expiring within 90 days shown in orange; expired in red

---

### 🔍 Consumer Verify · http://localhost:3000/verify
**No login required** — public page for end consumers

**How to use:**
1. Enter **Batch ID** (from product packaging, e.g. `a1b2c3d4-...`)
2. Enter **Unit Serial** (from QR sticker, e.g. `a1b2c3d4-...-U00001`)
3. Click **🔍 Verify**

**Result shows:**
- ✅ AUTHENTIC VERIFIED banner (or 🚨 RECALLED warning in red)
- Clone detection alert if serial scanned from >3 different IPs
- Scan count (how many times this unit has been verified)
- **Provenance Timeline** tab — full event chain with:
  - Stage, timestamp (IST), actor
  - GPS coordinates
  - Sustainability score + eco-practice reasons
  - ML risk score badge
  - Ed25519 hash (first 32 chars shown)
  - ✅ SIG VALID indicator
- **Collection Map** tab — Leaflet map of GPS collection point
- **Raw Bundle** tab — full JSON provenance bundle with download button

**How to get a Batch ID and Serial for testing:**
```bash
# 1. Run the e2e test to generate a fresh batch with all 4 stages
node --experimental-sqlite apps/api/e2e.js

# 2. Get the batch ID from the output, or via API:
curl http://localhost:3001/api/v1/batches -H "Authorization: Bearer <token>"

# 3. Generate serials (requires manufacturer login):
curl -X POST http://localhost:3001/api/v1/serials/generate \
  -H "Authorization: Bearer <manufacturer_token>" \
  -H "Content-Type: application/json" \
  -d '{"batchId": "<batchId>", "unitCount": 50}'

# 4. Use the first serial returned, e.g. <batchId>-U00001
```

---

### 🔐 Keys · http://localhost:3000/keys
**Login:** ADMIN

Manage public key registrations, revoke compromised keys, view key-to-user mapping.

---

## 📱 Mobile App · http://localhost:8081

The mobile app runs in web mode in your browser. For Expo Go on Android, use `exp://192.168.1.111:8081`.

### Login
- Username: `farmer` / Password: `1234` (offline demo mode)
- Or: `farmer_ravi` / `Password1!` (connects to real API at localhost:3001)

### 4-Step Collection Wizard

**Step 1 — Geo-Tagged Photo Capture**
- Tap "Upload Pic" and take a photo or choose one from the gallery
- The AI checks the photo at once. If it is not a plant, the app says so, names what it sees, and will not continue until another photo is chosen
- GPS coordinates are locked at capture moment (simulated in web mode)
- Geo-Commitment Hash is computed: `SHA-256(imageHash + GPS + timestamp + farmerID)`
- Mock GPS detection runs automatically

**Step 2 — AI & Geo Verification**
- Plant match % from a real image model (CLIP, runs in the ML service). It confirms the photo shows a plant, not which species
- Duplicate check: a photo already used for another batch is refused
- Rough location check; the approved zones are checked by the server on submit
- Offline: the photo is checked during sync, and a non-plant photo is rejected then

**Step 3 — Eco-Practice Checklist**
- 5 sustainability questions (chemical-free, water conservation, biodiversity, fair labor, compost)
- Real-time incentive calculator updates as you check each box
- Shows score (0–100), multiplier (1.0x–1.5x), estimated ₹ bonus

**Step 4 — Receipt & Sync**
- QR Code generated from Batch ID (shown in the app)
- Sync mode: 🟢 Online (API upload) / 🟡 SMS (compressed packet) / ⚫ Offline (local queue)

### Other Screens
- **My Batches** — list of submitted harvests with status tags
- **Sustainability Wallet** — eco score, multiplier, ₹ bonus breakdown
- **Offline Queue** — pending events waiting for sync
- **Language Switcher** — EN, हिंदी, ಕನ್ನಡ, தமிழ், తెలుగు, मराठी

---

## ⚙️ API Endpoints Reference

### Auth
```
POST /api/v1/auth/register   Register with Ed25519 public key
POST /api/v1/auth/login      Returns JWT token
GET  /api/v1/auth/me         Get current user info
```

### Ingest (requires JWT)
```
POST /api/v1/ingest          Submit signed supply-chain event
```
Rejects: tampered payload (401), wrong role (403), replay (409), bad timestamp (400)

### Batches (requires JWT)
```
GET  /api/v1/batches                     List all batches
GET  /api/v1/batches/:id                 Batch + full event chain
GET  /api/v1/batches/:id/bundle          FHIR-inspired provenance bundle
GET  /api/v1/batches/:id/qr             QR code PNG image (download)
GET  /api/v1/batches/:id/qr-data        QR as base64 data URL + verify URL
POST /api/v1/batches/:id/recall         Recall a batch (ADMIN/REGULATOR)
```

### QR Code Generation
```bash
# Get QR as PNG (save to file):
curl http://localhost:3001/api/v1/batches/<batchId>/qr \
  -H "Authorization: Bearer <token>" \
  --output batch-qr.png

# Get QR as base64 data URL (for embedding in HTML/app):
curl http://localhost:3001/api/v1/batches/<batchId>/qr-data \
  -H "Authorization: Bearer <token>"
# Returns: { ok, batchId, species, verifyUrl, qrDataUrl }
```

The QR encodes: `https://ayuverify.app/verify/<batchId>`

### Serials (requires JWT)
```
POST /api/v1/serials/generate       Generate unit serials (MANUFACTURER)
GET  /api/v1/serials/:batchId       List all serials for a batch
GET  /api/v1/verify/:batchId/:serial  Consumer verify (PUBLIC, no auth)
```

### Analytics (ADMIN/REGULATOR)
```
GET /api/v1/analytics/overview
GET /api/v1/analytics/harvest-map
GET /api/v1/analytics/quota-usage
GET /api/v1/analytics/incentives
GET /api/v1/analytics/recalls
GET /api/v1/analytics/farmer-stats
GET /api/v1/analytics/lab-stats
GET /api/v1/analytics/manufacturer-stats
```

### ML Service (port 8000)
```
POST http://localhost:8000/score    Score an event for anomalies
POST http://localhost:8000/verify-image  Is this photo a plant? (raw image bytes)
GET  http://localhost:8000/health   Service health
```

### SSE Stream
```
GET /api/v1/events/stream   Real-time event stream (SSE)
```
Listen: `const es = new EventSource('/api/v1/events/stream')` — receives `batch_event`, `batch_recalled` events.

---

## 🏃 End-to-End Demo Flow

### Full 4-stage batch (21 e2e checks):
```bash
node --experimental-sqlite apps/api/e2e.js
```
Expected: `=== 21 passed, 0 failed ===`

### Manual flow via API:

```bash
# 1. Login as farmer
TOKEN=$(curl -s -X POST http://localhost:3001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"farmer_ravi","password":"Password1!"}' | jq -r .token)

# 2. Submit COLLECTION event (the mobile app does this automatically with signing)
# (Use the mobile app or e2e.js for signed events — raw curl won't have valid signature)

# 3. After all 4 stages, generate serials as manufacturer:
MFG_TOKEN=$(curl -s -X POST http://localhost:3001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"manufacturer_amv","password":"Password1!"}' | jq -r .token)

curl -X POST http://localhost:3001/api/v1/serials/generate \
  -H "Authorization: Bearer $MFG_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"batchId":"<batchId>","unitCount":50}'

# 4. Consumer verify (no auth needed):
curl "http://localhost:3001/api/v1/verify/verify/<batchId>/<batchId>-U00001"
```

---

## 🔐 Security Properties

| Attack | Protection |
|---|---|
| Tamper any event field | Ed25519 signature breaks → 401 |
| Replay an old event | EventHash stored in replay_nonces → 409 |
| Fake GPS (mock app) | device_mock_location_flag detected → score penalty |
| Submit from wrong zone | Turf.js point-in-polygon → GEO_VIOLATION |
| Wrong role submitting | JWT role vs ROLE_STAGE_MAP → 403 |
| Backdate event | ±24h timestamp window → 400 |
| Clone a QR label | >3 distinct IP scans → flag_cloned warning |

---

## 📊 Benchmark Numbers (from bench.js)

| Operation | Mean | P95 |
|---|---|---|
| SHA-256 hash | 0.006 ms | — |
| Ed25519 sign | 0.039 ms | 0.081 ms |
| Ed25519 verify | 0.049 ms | 0.056 ms |
| COLLECTION ingest | 2.15 ms | 2.79 ms |
| Chain verify | 0.50 ms | 0.66 ms |

```bash
# Run benchmarks:
node apps/api/bench.js
```

---

## 🧪 Run All Tests

```bash
# All 113 tests:
pnpm --filter @ayuverify/crypto test   # 25 tests
pnpm --filter @ayuverify/schemas test  # 14 tests
pnpm --filter @ayuverify/api test      # 26 tests
node --experimental-sqlite apps/api/e2e.js  # 21 e2e checks

# ML tests:
.venv\Scripts\python.exe -m pytest services/ml/tests -v  # 27 tests
```

---

## 📁 Project Structure

```
chirag/
├── apps/
│   ├── api/          Express API + SQLite (port 3001)
│   ├── mobile/       Expo React Native mobile app (port 8081)
│   └── web/          Next.js web portal (port 3000)
├── packages/
│   ├── crypto/       Ed25519 + SHA-256 shared package
│   └── schemas/      Zod validation schemas
└── services/
    └── ml/           FastAPI ML service — Isolation Forest (port 8000)
```

---

*AyuVerify v2 · New Horizon College of Engineering · CSE Data Science · 2026–27*  
*Archita Panda · Bhoomi Yadav · Chandana N · Chirag R Chandragiri*  
*Guide: Dr. J. Joshua Daniel Raj*
