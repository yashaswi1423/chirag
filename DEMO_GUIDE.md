# AyuVerify: Step-by-Step Demo Guide

This guide walks one batch of **Ashwagandha** through its whole life:

**Farmer harvests → Processor dries it → Lab tests it → Manufacturer packs it → Customer verifies it → Admin recalls it**

At every step, the person's device **digitally signs** the record. If anyone changes the data afterwards, the system detects it.

---

## Part 0: Before you start (5 minutes before the demo)

### 1. Start the 4 services
Open **4 terminals** in the `chirag` folder and run one command in each:

| # | What it is | Folder | Command |
|---|---|---|---|
| 1 | Backend API (port 3001) | `apps/api` | `pnpm start` |
| 2 | ML risk service (port 8000) | `services/ml` | `python run.py` |
| 3 | Web portal (port 3000) | `apps/web` | `pnpm start` |
| 4 | Mobile app (port 8081) | `apps/mobile` | `node server.js` |

> If a terminal says **"EADDRINUSE"**, that service is already running. Skip it.

### 2. Check everything is up
Open these in the browser. Each one should show `"ok":true`:
- http://localhost:3001/health (API)
- http://localhost:8000/health (ML)

### 3. Open two browser tabs
- **Tab A: Mobile app (the farmer's phone):** http://localhost:8081
- **Tab B: Web portal (everyone else):** http://localhost:3000

### 4. Login accounts
Every account uses the password **`Password1!`**

| Username | Who they are | Where they log in |
|---|---|---|
| `farmer_ravi` | Farmer | Mobile app (Tab A) |
| `processor_priya` | Processor | Web → Submit Event |
| `lab_analyst` | QC Lab | Web → Submit Event |
| `manufacturer_amv` | Manufacturer | Web → Submit Event |
| `admin` | System admin | Web → Dashboard / 🗺️ Analytics |
| `regulator` | Government regulator | Web → 🗺️ Analytics |

> **Changing users on the web:** click **Sign out** (top right), then log in as the next person.

---

## Part 1: The Farmer records a harvest (Mobile app, Tab A)

1. Log in as **`farmer_ravi`**.
2. Tap **🌾 Log New Harvest**.
3. **Step 1/4: Photo + GPS**
   - Tap **Upload Pic** and first choose a photo that is **not** a plant (a person, a car). The app answers **❌ This is not a plant** and will not continue.
   - Tap **Choose another photo** and pick a herb photo not used in an earlier demo (reused photos are refused). Allow location access if the browser asks.
   - A **🔒 Geo-Commitment Locked** box appears with the GPS location, time, and a hash.
   - **Say:** *"The photo, GPS and time are locked together with a SHA-256 hash, so the location can't be changed later."*
   - Tap **Next: AI Verification →**.
4. **Step 2/4: AI & Geo check**
   - Shows the plant match %, a rough location check, and a duplicate-photo check.
   - Tap **Next: Harvest Details →**.
5. **Step 3/4: Harvest details**
   - Species: **Ashwagandha**. Mass: e.g. **20** kg.
   - Fill the **🌍 Eco-Practice Checklist**. The green options earn points.
   - **Say:** *"Good eco-practices raise the sustainability score, and that becomes a ₹ bonus for the farmer."* (Watch the **💰 Incentive Preview** update.)
   - Tap **Next: Submit →**.
6. **Step 4/4: Sign & Submit**
   - **Write down the Batch ID** (looks like `batch-1a2b3c4d`). You'll need it all the way through.
   - Tap **☁️ Sign & Submit**.
   - **Say:** *"The record is signed on the phone with the farmer's private key (Ed25519). The server checks the signature before accepting it."*

> **Why you'll see "GEO VIOLATION" later:** your real GPS is wherever you are now (e.g. Bangalore). The approved Ashwagandha zones are in **Rajasthan and Madhya Pradesh**, so the server accepts the harvest but **flags** it. This is the system working correctly. To show a *clean* batch instead, see **Part 8**.

---

## Part 2: The Processor dries it (Web, Tab B)

1. Go to **📝 Submit Event** and log in as **`processor_priya`**.
2. Wait for **✅ Key registered**. (The browser creates its own signing key.)
3. Choose your batch in **Quick select**, or paste the Batch ID.
4. Fill in: Input Mass **20**, Output Mass **16**, Moisture **10**, and pick a Processing Method.
5. Submit. You should see **✅ PROCESSING event accepted!**

## Part 3: The Lab tests it

1. **Sign out**, then log in as **`lab_analyst`**.
2. Same Batch ID. Purity **98.5**, Heavy Metals **✅ PASS**, Pesticide **✅ PASS**, Certificate **LAB-2026-001**.
3. Submit. You should see **✅ QC_TESTING event accepted!**

## Part 4: The Manufacturer packs it

1. **Sign out**, then log in as **`manufacturer_amv`**.
2. Same Batch ID. Product name **Ashwagandha Capsules 500mg**, Unit Count **100**, and an Expiry Date about a year ahead.
3. Submit. You should see **✅ PACKAGING event accepted!**

---

## Part 5: See the whole chain (Web → Dashboard)

1. **Sign out**, then log in as **`admin`**, and open **📊 Dashboard**. Click your batch.
2. Show the **⛓ Cryptographic Event Chain**: Collection → Processing → QC → Packaging.
   - **Say:** *"Every step stores the hash of the step before it, like a blockchain. If one record is changed, the chain breaks."*
   - Point out the **risk score** and **GEO VIOLATION** badge on Collection, and that the batch stays **FLAGGED** even though later steps were clean.
   - **Say:** *"The risk score comes from a machine-learning model (Isolation Forest) plus rules."*
3. **Optional:** click **📄 FHIR** to show the healthcare-style data export.

## Part 6: Make unit serials and verify as a customer

1. On the same batch, find the **🏷️ Unit Serials** box. Enter **100** and click **Generate serials**.
2. Click **🔍 Verify** next to `…-U00001`. A new tab opens: this is what a **customer** sees after scanning the pack's QR code. No login is needed.
3. Show:
   - **✅ AUTHENTIC — VERIFIED**
   - The **Provenance Timeline** (every step, with ✅ SIG VALID on each)
   - The **🗺️ Collection Map** (where it was harvested)
   - The **scan count**. Click Verify again and the count goes up.
   - **Say:** *"If the same serial is scanned from many different places, the system warns that the label may be a fake copy."*
4. **Optional:** click **📱 QR Code** on the dashboard to show the batch QR you'd print on the box.

## Part 7: Recall the batch (Web → Analytics)

1. Still logged in as **`admin`**, go to **🗺️ Analytics**.
2. Briefly show the tabs: **📊 Overview** (totals), **🗺️ Harvest Map**, **📏 Quota** (how much of each zone's limit is used), and **💰 Incentives** (farmer bonuses).
3. Open **🚨 Recalls**. Under **Issue Recall**, paste the Batch ID, enter a reason such as *"Harvested outside approved zone"*, and click **🚨 Issue Recall**.
4. Go back to the customer verify tab and click **Verify** again. It now shows **🚨 RECALLED**.
   - **Say:** *"The moment a regulator recalls a batch, every customer who scans it is warned."*

**🎉 Demo complete.** That's the full journey from farm to customer.

---

## Part 8 (optional): Show a clean batch with no flags

This makes the browser pretend to be in Rajasthan, inside the approved Ashwagandha zone.

1. In **Tab A (mobile app)** press **F12** → click **⋮** (top right of the panel) → **More tools** → **Sensors**.
2. Under **Location**, pick **Other…** and enter Latitude **27.0** and Longitude **74.5**.
3. Repeat **Parts 1–4** with a new harvest. This time there's **no GEO VIOLATION**, a low risk score, and a higher sustainability score.
4. Showing both batches side by side on the Dashboard is a strong way to explain the geo-check.

## Part 9 (optional): Extra things to show

| Feature | How |
|---|---|
| **Farmer's earnings** | Mobile app → **💚 Sustainability Wallet** |
| **Farmer's batch list** | Mobile app → **📦 My Batches** |
| **Works offline** | Mobile tab: F12 → **Network** → set to **Offline** → log a harvest → it waits in **📶 Offline Queue** → set back to **No throttling** → sync |
| **Indian languages** | Mobile app language switcher: Hindi, Kannada, Tamil, Telugu, Marathi |
| **Replay attack blocked** | Submit the same step twice for one batch. The second is rejected. |
| **Regulator view** | Log in as `regulator` → 🗺️ Analytics: sees every batch and can issue recalls, but can't submit supply-chain steps |

---

## If something goes wrong

| Problem | Fix |
|---|---|
| Page says "Network error" | The API isn't running. Start terminal 1 (`apps/api` → `pnpm start`). |
| Mobile app shows **⚫ Offline — Local Save** | The API was unreachable. Start it, wait ~10 seconds for 🟢 Online, then **⬅ Sign Out** and log in again. Go to **📶 Offline Queue** → **⬆ Sync Now**. ⚠️ **Don't refresh the mobile tab:** in browser mode the queue is kept only in memory and a refresh loses it. |
| "Your account no longer exists" | The database was reset after you logged in. Sign out and log in again. |
| Strange login errors after a database reset | Click **Sign out** and log in again (old logins point to deleted users). |
| Risk shows "rule-based" / ML unavailable | Start the ML service (terminal 2). Everything still works without it. |
| "Serial not found" on Verify | Generate serials first (Part 6, step 1). |
| "Key issue" on Submit Event | Sign out and log in again; the key re-registers automatically. |
| Old data in the mobile app | Mobile app → **📶 Offline Queue** → clear any old pending items. |

## Start over with an empty database

In a terminal in the `apps/api` folder (the API can stay running), run:

```
pnpm db:reset
```

It saves a backup copy (`ayuverify-backup-<number>.db` in `apps/api`), empties everything, and puts the 6 demo accounts back.
Then **sign out and log back in** on every tab, including the mobile app, and clear the mobile **📶 Offline Queue**.

> ⚠️ This deletes all batches, events, serials and scans. Only the backup file keeps them.

---

## Honest notes for questions

- **Simulated parts:** the IoT sensor and SMS sending are simulated. All species, zone and quota data is **synthetic** (made up for the prototype). Everything else is real code: signatures, hashing, the hash chain, geo-checks, the AI plant-photo check (a pretrained CLIP model; it detects plants, not the species), ML risk scoring, serials, verification and recall.
- **Two geo checks:** the phone does a quick "is this in India?" check (Step 2). The **server** does the real check against the approved zone map. That's why Step 2 shows ✅ but the server still flags GEO VIOLATION.
- **"FHIR-inspired":** the export follows the FHIR healthcare format's style, but isn't fully certified FHIR.
