# AyuVerify v2 — Running Services 🚀

**All services are now running!**

---

## ✅ Services Status

| Service | Status | URL | Description |
|---------|--------|-----|-------------|
| **API Server** | ✅ RUNNING | http://localhost:3001 | Express REST API with JWT auth |
| **ML Service** | ✅ RUNNING | http://localhost:8000 | FastAPI ML risk scoring |
| **Web Portal** | ✅ RUNNING | http://localhost:3000 | Next.js dashboard & admin |

---

## 🌐 Access the Application

### 1. Web Portal (Next.js)
**URL:** http://localhost:3000

**Available Pages:**
- **Home:** http://localhost:3000
- **Dashboard:** http://localhost:3000/dashboard (requires login)
- **Admin Panel:** http://localhost:3000/admin (requires ADMIN role)
- **Keys Management:** http://localhost:3000/keys
- **Consumer Verify:** http://localhost:3000/verify/[batchId]/[serial]

### 2. API Endpoints
**Base URL:** http://localhost:3001/api/v1

**Health Check:**
```bash
curl http://localhost:3001/health
```

**Key Endpoints:**
- `POST /api/v1/auth/register` — Register new user
- `POST /api/v1/auth/login` — Login
- `GET /api/v1/auth/me` — Get current user (requires JWT)
- `POST /api/v1/ingest` — Ingest signed event (requires JWT)
- `GET /api/v1/batches/:id` — Get batch details (requires JWT)
- `GET /api/v1/batches/:id/bundle` — Get FHIR bundle (requires JWT)
- `POST /api/v1/serials/generate` — Generate QR codes (requires JWT)
- `GET /api/v1/verify/verify/:batchId/:serial` — Consumer verify (public)
- `GET /api/v1/analytics/overview` — Analytics (ADMIN/REGULATOR)
- `GET /api/v1/events/stream` — Server-Sent Events (SSE)

### 3. ML Service
**Base URL:** http://localhost:8000

**Health Check:**
```bash
curl http://localhost:8000/health
```

**Endpoints:**
- `GET /health` — Service health
- `POST /train` — Train model (manual trigger)
- `POST /score` — Score single sample
- `POST /evaluate` — Get evaluation metrics
- `GET /feature-names` — Get feature list

---

## 🔑 Demo Credentials

| Username | Password | Role | Use Case |
|----------|----------|------|----------|
| `farmer_ravi` | `Password1!` | FARMER | Submit COLLECTION events |
| `processor_priya` | `Password1!` | PROCESSOR | Submit PROCESSING events |
| `lab_analyst` | `Password1!` | QC_LAB | Submit QC_TESTING events |
| `manufacturer_amv` | `Password1!` | MANUFACTURER | Submit PACKAGING events, generate serials |
| `admin` | `Password1!` | ADMIN | Access all features, recall batches |
| `regulator` | `Password1!` | REGULATOR | View analytics, access admin panel |

---

## 🧪 Quick Test

### Test 1: Login via API
```bash
curl -X POST http://localhost:3001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin\",\"password\":\"Password1!\"}"
```

Expected response:
```json
{
  "ok": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "role": "ADMIN",
  "userId": "...",
  "publicKeyId": "..."
}
```

### Test 2: Web Portal Login
1. Go to http://localhost:3000/dashboard
2. You'll be redirected to login
3. Use: `admin` / `Password1!`
4. You should see the dashboard

### Test 3: Check ML Service
```bash
curl http://localhost:8000/health
```

Expected response:
```json
{
  "ok": true,
  "service": "ayuverify-ml",
  "model_trained": true
}
```

---

## 📱 Mobile App (Optional)

The mobile app is not auto-started. To run it:

```bash
cd apps/mobile
npx expo start --android
```

**Configuration:**
- Update `API_BASE_URL` in `app.json`
- For Android Emulator: `http://10.0.2.2:3001`
- For Physical Device: `http://YOUR_LOCAL_IP:3001`

---

## 🔄 Server-Sent Events (Real-Time)

The API broadcasts real-time events via SSE:

```bash
curl -N http://localhost:3001/api/v1/events/stream
```

**Event Types:**
- `event_ingested` — New event added
- `batch_recalled` — Batch recalled
- `incentive_credited` — Sustainability incentive added

---

## 🛑 Stop All Services

To stop the running services, use these commands:

```bash
# Stop API server (Terminal ID: 4)
# Stop ML service (Terminal ID: 5)
# Stop Web portal (Terminal ID: 6)
```

Or simply close the terminal windows where they're running.

---

## 📊 Monitor Logs

You can check the output of each service using Kiro's process output tool or by viewing the terminal windows directly.

---

## 🧪 Run Tests (While Services Running)

### E2E Tests
```bash
node apps/api/e2e.js
# Should pass all 21 tests
```

### Benchmarks
```bash
node apps/api/bench.js
# Should show crypto + HTTP performance metrics
```

---

## 🎯 Demo Workflow

### Step 1: Web Portal Login
1. Open http://localhost:3000/dashboard
2. Login as `admin` / `Password1!`
3. View existing batches

### Step 2: View Analytics
1. Navigate to http://localhost:3000/admin
2. See harvest map
3. Check quota usage
4. View sustainability metrics

### Step 3: Generate QR Codes (via API)
```bash
# 1. Login as manufacturer
curl -X POST http://localhost:3001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"manufacturer_amv\",\"password\":\"Password1!\"}"

# 2. Generate serials (use token from above)
curl -X POST http://localhost:3001/api/v1/serials/generate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  -d "{\"batchId\":\"existing-batch-id\",\"unitCount\":10}"
```

### Step 4: Consumer Verify
1. Get a serial from step 3 (e.g., `batch-id-U00001`)
2. Open http://localhost:3000/verify/batch-id/batch-id-U00001
3. See full provenance bundle

### Step 5: Run E2E Test
```bash
node apps/api/e2e.js
# Watch it create a full batch from COLLECTION → PACKAGING
```

---

## 🔧 Troubleshooting

### API not responding?
Check if port 3001 is available:
```bash
netstat -ano | findstr :3001
```

### ML service not responding?
Check Python virtual environment:
```bash
cd services/ml
.venv\Scripts\python.exe run.py
```

### Web portal not loading?
Check if port 3000 is available:
```bash
netstat -ano | findstr :3000
```

### Database issues?
Re-seed the database:
```bash
cd apps/api
node --experimental-sqlite dist/db/seed.js
```

---

## 📚 Documentation

- **README.md** — Full documentation
- **IMPLEMENTATION_SUMMARY.md** — Test results & deliverables
- **FINAL_STATUS.md** — Complete status report
- **PROJECT_COMPLETION_CHECKLIST.md** — Completion checklist

---

## ✨ Features Available

- ✅ User registration & JWT auth
- ✅ 10-step event ingest with signature verification
- ✅ Geo-verification (point-in-polygon)
- ✅ Sustainability scoring
- ✅ ML risk scoring (Isolation Forest)
- ✅ FHIR-inspired provenance bundles
- ✅ Serialised QR codes
- ✅ Consumer verification (no login required)
- ✅ Batch recall (admin-only)
- ✅ Real-time SSE updates
- ✅ Analytics dashboard
- ✅ Scan tracking & clone detection

---

**All services are running successfully! 🎉**

**Start exploring:** http://localhost:3000
