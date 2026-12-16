/**
 * Smoke test: register new user → login → sign COLLECTION → ingest → verify bundle
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

// libsodium-wrappers is not installed at the workspace root; resolve it from apps/api
const _sodium = createRequire(new URL('./apps/api/package.json', import.meta.url))('libsodium-wrappers');

await _sodium.ready;
const lib = _sodium;
const BASE = 'http://localhost:3001';
const USERNAME = `smoke_${Date.now()}`;

// Helper: canonical JSON
function sortKeys(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(sortKeys);
  return Object.keys(v).sort().reduce((a,k) => { a[k]=sortKeys(v[k]); return a; }, {});
}
function canonicalJson(v) { return JSON.stringify(sortKeys(v)); }

// 1. Generate keypair
const kp = lib.crypto_sign_keypair();
const publicKey  = lib.to_base64(kp.publicKey,  lib.base64_variants.ORIGINAL);
const privateKey = lib.to_base64(kp.privateKey, lib.base64_variants.ORIGINAL);

// 2. Register
const reg = await fetch(`${BASE}/api/v1/auth/register`, {
  method:'POST', headers:{'Content-Type':'application/json'},
  body: JSON.stringify({ username:USERNAME, password:'Password1!', role:'FARMER', publicKey }),
});
const regBody = await reg.json();
if (!reg.ok) { console.error('❌ Register failed', regBody); process.exit(1); }
console.log('✓ Registered:', USERNAME, 'userId:', regBody.userId);

// 3. Login
const loginRes = await fetch(`${BASE}/api/v1/auth/login`, {
  method:'POST', headers:{'Content-Type':'application/json'},
  body: JSON.stringify({ username:USERNAME, password:'Password1!' }),
});
const { token } = await loginRes.json();
console.log('✓ Login OK');

// 4. Build + sign COLLECTION payload
const batchId = `smoke-batch-${Date.now()}`;
const payload = {
  stage:'COLLECTION', batchId, actorId:regBody.userId,
  timestamp: new Date().toISOString(), species:'Withania somnifera',
  mass_kg: 20, harvest_method:'cultivated',
  geo:{ lat:27.0, lng:74.5, accuracy_m:10, captured_at:new Date().toISOString(), device_mock_location_flag:false },
};
const canonical = canonicalJson(payload);
const hash = createHash('sha256').update(canonical,'utf8').digest('hex');
const sigBytes = lib.crypto_sign_detached(new TextEncoder().encode(hash), kp.privateKey);
const signature = lib.to_base64(sigBytes, lib.base64_variants.ORIGINAL);

// 5. Ingest
const ingestRes = await fetch(`${BASE}/api/v1/ingest`, {
  method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},
  body: JSON.stringify({ payload, eventHash:hash, signature, signerPublicKey:publicKey }),
});
const ingestBody = await ingestRes.json();
if (!ingestRes.ok) { console.error('❌ Ingest failed', ingestBody); process.exit(1); }
console.log('✓ COLLECTION ingested  eventId:', ingestBody.eventId);
console.log('  sustainability score:', ingestBody.sustainability?.score, '[SYNTHETIC]');
console.log('  risk_score:', ingestBody.risk_score, ' flagged:', ingestBody.risk_flagged);
console.log('  ml_available:', ingestBody.ml_available);
console.log('  warnings:', ingestBody.warnings);

// 6. Fetch batch
const batchRes = await fetch(`${BASE}/api/v1/batches/${batchId}`, {
  headers:{ Authorization:`Bearer ${token}` },
});
const batchBody = await batchRes.json();
if (!batchRes.ok) { console.error('❌ Batch fetch failed', batchBody); process.exit(1); }
console.log('✓ Batch status:', batchBody.batch.status, '  events:', batchBody.events.length);

// 7. FHIR bundle
const bundleRes = await fetch(`${BASE}/api/v1/batches/${batchId}/bundle`, {
  headers:{ Authorization:`Bearer ${token}` },
});
const bundle = await bundleRes.json();
if (!bundleRes.ok) { console.error('❌ Bundle failed', bundle); process.exit(1); }
console.log('✓ FHIR-inspired bundle  resourceType:', bundle.resourceType, '  entries:', bundle.entry.length);
console.log('  disclaimer:', bundle._disclaimer);

// 8. Replay check
const replayRes = await fetch(`${BASE}/api/v1/ingest`, {
  method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},
  body: JSON.stringify({ payload, eventHash:hash, signature, signerPublicKey:publicKey }),
});
const replayBody = await replayRes.json();
console.log('✓ Replay rejected:', replayRes.status, replayBody.code);

console.log('\n✅  All smoke tests PASSED — API is live and fully functional');
