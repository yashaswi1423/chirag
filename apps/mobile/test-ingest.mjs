/**
 * Simulates the mobile app's full flow:
 *   login → update-key (register device Ed25519 pubkey) → build payload
 *   → canonical JSON → SHA-256 → Ed25519 sign → ingest
 * Uses the same libsodium scheme as the app.
 */
import _sodium from 'libsodium-wrappers';
import crypto from 'node:crypto';

const BASE = process.env.BASE ?? 'http://localhost:3001';
const USER = 'farmer_ravi';
const PASS = 'Password1!';

await _sodium.ready;
const lib = _sodium;

// 1. Login
const loginRes = await fetch(`${BASE}/api/v1/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: USER, password: PASS }),
});
const login = await loginRes.json();
console.log('1. Login:', login.ok ? `OK (${login.role})` : `FAIL ${loginRes.status}`);
if (!login.ok) process.exit(1);
const token = login.token;

// 2. Generate real Ed25519 keypair, register via update-key
const kp = lib.crypto_sign_keypair();
const pubB64 = lib.to_base64(kp.publicKey, lib.base64_variants.ORIGINAL);
const privB64 = lib.to_base64(kp.privateKey, lib.base64_variants.ORIGINAL);

const keyRes = await fetch(`${BASE}/api/v1/auth/update-key`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ publicKey: pubB64 }),
});
const keyBody = await keyRes.json();
console.log('2. Key update:', keyBody.ok ? `OK (keyId ${keyBody.publicKeyId.slice(0, 8)}...)` : `FAIL ${keyRes.status}: ${JSON.stringify(keyBody)}`);
if (!keyBody.ok) process.exit(1);

// 3. Build the payload exactly like CollectionScreen
const batchId = `batch-${Date.now()}`;
const payload = {
  stage: 'COLLECTION',
  batchId,
  actorId: login.userId,
  timestamp: new Date().toISOString(),
  species: 'Ashwagandha',
  mass_kg: 15.5,
  harvest_method: 'cultivated',
  harvest_state: 'shade_dried',
  geo: {
    lat: 23.2599,
    lng: 77.4126,
    accuracy_m: 8,
    captured_at: new Date().toISOString(),
    device_mock_location_flag: false,
  },
  geo_commitment_hash: 'a'.repeat(64),
  eco_practices: { chemical_free: true, water: 'rainfed', biodiversity: 'partial', labor: 'fair', compost: true },
  sustainability_score_client: 100,
};

// 4. Canonical JSON (sorted keys) → SHA-256 → Ed25519 sign
function sortKeys(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sortKeys);
  return Object.keys(value).sort().reduce((acc, k) => { acc[k] = sortKeys(value[k]); return acc; }, {});
}
const canonical = JSON.stringify(sortKeys(payload));
const hash = crypto.createHash('sha256').update(canonical).digest('hex');

const hashBytes = new TextEncoder().encode(hash);
const sigBytes = lib.crypto_sign_detached(hashBytes, lib.from_base64(privB64, lib.base64_variants.ORIGINAL));
const signature = lib.to_base64(sigBytes, lib.base64_variants.ORIGINAL);

// 5. Ingest
const envelope = { payload, eventHash: hash, signature, signerPublicKey: pubB64 };
const ingRes = await fetch(`${BASE}/api/v1/ingest`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify(envelope),
});
const ing = await ingRes.json();
console.log('3. Ingest:', ingRes.status === 201 ? 'OK — ACCEPTED (201)' : `FAIL ${ingRes.status}: ${ing.error}`);

// 6. Verify the batch now appears for this farmer
const bRes = await fetch(`${BASE}/api/v1/batches`, {
  headers: { Authorization: `Bearer ${token}` },
});
const b = await bRes.json();
console.log('4. My batches:', b.ok ? `OK — count=${b.batches.length}` : `FAIL ${bRes.status}`);
if (b.batches.length > 0) {
  console.log('   first batch:', b.batches[0].id, '— species:', b.batches[0].species);
}
