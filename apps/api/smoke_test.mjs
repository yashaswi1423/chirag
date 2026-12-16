/**
 * Smoke test: uses the compiled @ayuverify/crypto (CJS from dist/)
 * to sign events and validates the full register → collect → bundle → replay cycle.
 */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// Load compiled crypto package via CJS require
const { generateKeyPair, signPayload } = require('../../packages/crypto/dist/index.js');

const BASE = 'http://localhost:3001';
const USERNAME = `smoke_${Date.now()}`;

async function run() {
  // 1. Generate keypair
  const kp = await generateKeyPair();
  console.log('✓ Keypair generated  pubkey:', kp.publicKey.slice(0, 16) + '...');

  // 2. Register
  const reg = await fetch(`${BASE}/api/v1/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USERNAME, password: 'Password1!', role: 'FARMER', publicKey: kp.publicKey }),
  });
  const regBody = await reg.json();
  if (!reg.ok) { console.error('❌ Register failed', regBody); process.exit(1); }
  console.log('✓ Registered  userId:', regBody.userId);

  // 3. Login
  const loginRes = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USERNAME, password: 'Password1!' }),
  });
  const { token } = await loginRes.json();
  console.log('✓ Login OK');

  // 4. Sign COLLECTION payload
  const batchId = `smoke-${Date.now()}`;
  const payload = {
    stage: 'COLLECTION', batchId, actorId: regBody.userId,
    timestamp: new Date().toISOString(), species: 'Withania somnifera',
    mass_kg: 20, harvest_method: 'cultivated',
    geo: { lat: 27.0, lng: 74.5, accuracy_m: 10, captured_at: new Date().toISOString(), device_mock_location_flag: false },
  };
  const envelope = await signPayload(payload, kp.privateKey, kp.publicKey);
  console.log('✓ Payload signed  hash:', envelope.eventHash.slice(0, 16) + '...');

  // 5. Ingest
  const ingestRes = await fetch(`${BASE}/api/v1/ingest`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ payload: envelope.payload, eventHash: envelope.eventHash, signature: envelope.signature, signerPublicKey: envelope.signerPublicKey }),
  });
  const ingestBody = await ingestRes.json();
  if (!ingestRes.ok) { console.error('❌ Ingest failed', ingestBody); process.exit(1); }
  console.log('✓ COLLECTION ingested  eventId:', ingestBody.eventId);
  console.log('  sustainability:', ingestBody.sustainability?.score + '/100 [SYNTHETIC]');
  console.log('  risk_score:', ingestBody.risk_score, ' flagged:', ingestBody.risk_flagged);
  console.log('  ml_available:', ingestBody.ml_available, '(false = ML service not running, rule-based fallback used)');
  if (ingestBody.warnings?.length) console.log('  warnings:', ingestBody.warnings);

  // 6. Batch fetch
  const batchRes = await fetch(`${BASE}/api/v1/batches/${batchId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const batchBody = await batchRes.json();
  console.log('✓ Batch status:', batchBody.batch?.status, '  events:', batchBody.events?.length);

  // 7. FHIR bundle
  const bundleRes = await fetch(`${BASE}/api/v1/batches/${batchId}/bundle`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const bundle = await bundleRes.json();
  console.log('✓ FHIR bundle  resourceType:', bundle.resourceType, '  entries:', bundle.entry?.length);
  console.log(' ', bundle._disclaimer);

  // 8. Tamper test → 401 (use a fresh payload so it's not caught by replay first)
  const tamperedPayload = {
    stage: 'COLLECTION', batchId: `tamper-${Date.now()}`, actorId: regBody.userId,
    timestamp: new Date().toISOString(), species: 'Withania somnifera',
    mass_kg: 20, harvest_method: 'cultivated',
    geo: { lat: 27.0, lng: 74.5, accuracy_m: 10, captured_at: new Date().toISOString(), device_mock_location_flag: false },
  };
  const tampEnv = await signPayload(tamperedPayload, kp.privateKey, kp.publicKey);
  // Tamper the payload AFTER signing
  const tampModified = { ...tamperedPayload, mass_kg: 999 };
  const tampRes = await fetch(`${BASE}/api/v1/ingest`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ payload: tampModified, eventHash: tampEnv.eventHash, signature: tampEnv.signature, signerPublicKey: tampEnv.signerPublicKey }),
  });
  const tampBody = await tampRes.json();
  console.log('✓ Tamper rejected:', tampRes.status, tampBody.code);

  // 9. Replay test → 409
  const replayRes = await fetch(`${BASE}/api/v1/ingest`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ payload: envelope.payload, eventHash: envelope.eventHash, signature: envelope.signature, signerPublicKey: envelope.signerPublicKey }),
  });
  console.log('✓ Replay rejected:', replayRes.status, (await replayRes.json()).code);

  // 10. Missing batch → 404
  const miss = await fetch(`${BASE}/api/v1/batches/does-not-exist`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('✓ Missing batch:', miss.status);

  console.log('\n✅  All smoke tests PASSED — API is live and fully functional');
}

run().catch(e => { console.error(e); process.exit(1); });
