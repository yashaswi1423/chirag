#!/usr/bin/env node
/**
 * e2e.js — end-to-end walkthrough of the full AyuVerify chain.
 *
 * Tests:
 *   1.  Actor registration
 *   2.  COLLECTION (in-zone)
 *   3.  Tamper detection → 401
 *   4.  Wrong role → 403
 *   5.  PROCESSING
 *   6.  QC_TESTING
 *   7.  PACKAGING
 *   8.  Batch details + FHIR bundle
 *   9.  Missing batch → 404
 *   10. Replay → 409
 *   11. Out-of-zone → GEO_VIOLATION flag
 *   12. Serial generation + consumer verify
 *   13. Recall + consumer recall banner
 *   14. SMS [SIMULATED]
 *
 * Usage: node e2e.js   (API running on localhost:3001, DB seeded)
 */
'use strict';
const { createHash } = require('node:crypto');
const sodium = require('libsodium-wrappers');

const API = 'http://localhost:3001';
let passed = 0, failed = 0;

function ok(name, cond, hint = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}${hint ? '  ' + hint : ''}`); }
  else       { failed++; console.error(`  ✗ FAILED: ${name}${hint ? '  ' + hint : ''}`); }
}

function canonicalJson(val) {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return '[' + val.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(val).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalJson(val[k])).join(',') + '}';
}

const b64enc = buf => sodium.to_base64(buf, sodium.base64_variants.ORIGINAL);
const b64dec = s   => sodium.from_base64(s,   sodium.base64_variants.ORIGINAL);
const b64url_enc = buf => sodium.to_base64(buf, sodium.base64_variants.URLSAFE_NO_PADDING);
const b64url_dec = s   => sodium.from_base64(s,   sodium.base64_variants.URLSAFE_NO_PADDING);

async function postJson(path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(API + path, { method: 'POST', headers, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function getJson(path, token) {
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  const r = await fetch(API + path, { headers });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

async function registerAndLogin(username, role) {
  const kp = sodium.crypto_sign_keypair();
  const pub = b64enc(kp.publicKey);
  const reg = await postJson('/api/v1/auth/register', { username, password: 'Password1!', role, publicKey: pub });
  if (!reg.body.ok) throw new Error(`Register failed: ${JSON.stringify(reg.body)}`);
  const login = await postJson('/api/v1/auth/login', { username, password: 'Password1!' });
  if (!login.body.token) throw new Error(`Login failed: ${JSON.stringify(login.body)}`);
  // userId is returned directly by login response
  const userId = login.body.userId;
  return { kp, token: login.body.token, userId, pub };
}

/**
 * Build a signed ingest envelope.
 * The API verifies: signature = Ed25519(hashBytes of eventHash hex string)
 * where eventHash = SHA-256(canonical(payload))
 */
function buildEnvelope(actor, payloadBase, prevHash) {
  const payload = { ...payloadBase, actorId: actor.userId, timestamp: new Date().toISOString() };
  if (prevHash) payload.prevEventHash = prevHash;
  // Remove undefined/null prevEventHash for COLLECTION (schema doesn't allow it)
  if (payload.stage === 'COLLECTION') delete payload.prevEventHash;

  const canon = canonicalJson(payload);
  const eventHash = createHash('sha256').update(canon, 'utf8').digest('hex');
  // Sign the UTF-8 bytes of the eventHash hex string (matches server verification in @ayuverify/crypto)
  const hashBytes = Buffer.from(eventHash, 'utf8');
  const sigBytes  = sodium.crypto_sign_detached(hashBytes, actor.kp.privateKey);
  const signature = b64enc(sigBytes);
  const signerPublicKey = actor.pub;
  return { payload, eventHash, signature, signerPublicKey };
}

(async () => {
  await sodium.ready;
  console.log('\n=== AyuVerify E2E (node e2e.js) ===\n');

  const uid     = Date.now();
  const batchId = `e2e-${uid}`;
  const zone    = { lat: 26.9124, lng: 75.7873, accuracy_m: 10,
    captured_at: new Date().toISOString(), device_mock_location_flag: false };

  // -------------------------------------------------------------------------
  // 1. Register actors
  // -------------------------------------------------------------------------
  console.log('1. Register actors');
  const farmer = await registerAndLogin(`e2e_f_${uid}`, 'FARMER');
  const proc   = await registerAndLogin(`e2e_p_${uid}`, 'PROCESSOR');
  const lab    = await registerAndLogin(`e2e_l_${uid}`, 'QC_LAB');
  const manuf  = await registerAndLogin(`e2e_m_${uid}`, 'MANUFACTURER');
  const admin  = await postJson('/api/v1/auth/login', { username: 'admin', password: 'Password1!' });
  ok('farmer registered',    !!farmer.token);
  ok('admin login (seeded)', !!admin.body.token);
  const adminToken = admin.body.token;

  // -------------------------------------------------------------------------
  // 2. COLLECTION
  // -------------------------------------------------------------------------
  console.log('2. COLLECTION');
  const collPayloadBase = { stage: 'COLLECTION', batchId,
    species: 'Withania somnifera', mass_kg: 15, harvest_method: 'cultivated', geo: zone };
  const collEnv = buildEnvelope(farmer, collPayloadBase, null);
  const coll    = await postJson('/api/v1/ingest', collEnv, farmer.token);
  ok('COLLECTION 201', coll.status === 201, coll.body.error ?? '');
  const collHash = coll.body.eventHash;

  // -------------------------------------------------------------------------
  // 3. Tamper → 401 (HASH_MISMATCH)
  // Build a NEW envelope with a different batchId so replay doesn't trigger first,
  // then mutate the payload after signing to produce a hash mismatch.
  // -------------------------------------------------------------------------
  console.log('3. Tamper');
  const tampBatchId = `${batchId}-tamp`;
  const tampEnv = buildEnvelope(farmer, { ...collPayloadBase, batchId: tampBatchId }, null);
  // Mutate the payload AFTER signing — hash and signature stay the same but payload changed
  tampEnv.payload.mass_kg = 9999;
  const tampRes = await postJson('/api/v1/ingest', tampEnv, farmer.token);
  ok('tamper → 401', tampRes.status === 401, `(${tampRes.body.code ?? tampRes.body.error})`);

  // -------------------------------------------------------------------------
  // 4. Wrong role → 403
  // -------------------------------------------------------------------------
  console.log('4. Wrong role');
  const ppWrong = { stage: 'PROCESSING', batchId,
    process_type: 'drying', input_mass_kg: 15, output_mass_kg: 12,
    moisture_pct: 9.5, facility_id: 'FAC-001' };
  const wrongRoleEnv = buildEnvelope(farmer, ppWrong, collHash);
  ok('wrong role → 403', (await postJson('/api/v1/ingest', wrongRoleEnv, farmer.token)).status === 403);

  // -------------------------------------------------------------------------
  // 5. PROCESSING
  // -------------------------------------------------------------------------
  console.log('5. PROCESSING');
  const procPayloadBase = { stage: 'PROCESSING', batchId,
    process_type: 'drying', input_mass_kg: 15, output_mass_kg: 12,
    moisture_pct: 9.5, facility_id: 'FAC-001' };
  const procEnv = buildEnvelope(proc, procPayloadBase, collHash);
  const pr      = await postJson('/api/v1/ingest', procEnv, proc.token);
  ok('PROCESSING 201', pr.status === 201, pr.body.error ?? '');
  const procHash = pr.body.eventHash;

  // -------------------------------------------------------------------------
  // 6. QC_TESTING
  // -------------------------------------------------------------------------
  console.log('6. QC_TESTING');
  const qcPayloadBase = { stage: 'QC_TESTING', batchId,
    lab_id: 'LAB-001', purity_pct: 96.5, moisture_pct: 9.5,
    heavy_metal_flag: false, pesticide_flag: false, microbial_flag: false,
    certificate_ref: 'CERT-001' };
  const qcEnv = buildEnvelope(lab, qcPayloadBase, procHash);
  const qc    = await postJson('/api/v1/ingest', qcEnv, lab.token);
  ok('QC_TESTING 201', qc.status === 201, qc.body.error ?? '');
  const qcHash = qc.body.eventHash;

  // -------------------------------------------------------------------------
  // 7. PACKAGING
  // -------------------------------------------------------------------------
  console.log('7. PACKAGING');
  const pkPayloadBase = { stage: 'PACKAGING', batchId,
    product_name: 'Ashwagandha churna', unit_count: 100,
    unit_weight_g: 100, expiry_date: '2028-01-01' };
  const pkEnv = buildEnvelope(manuf, pkPayloadBase, qcHash);
  const pk    = await postJson('/api/v1/ingest', pkEnv, manuf.token);
  ok('PACKAGING 201', pk.status === 201, pk.body.error ?? '');

  // -------------------------------------------------------------------------
  // 8. Batch details + FHIR bundle
  // -------------------------------------------------------------------------
  console.log('8. Batch & FHIR bundle');
  const batch = await getJson(`/api/v1/batches/${batchId}`, adminToken);
  ok('batch has 4 events', batch.body.events?.length === 4,
    `(got ${batch.body.events?.length ?? 'undefined'})`);
  const fhir = await getJson(`/api/v1/batches/${batchId}/bundle`, adminToken);
  ok('FHIR bundle has 4 entries', fhir.status === 200 && fhir.body.entry?.length === 4,
    `(got ${fhir.body.entry?.length ?? 'undefined'})`);

  // 9. Missing batch → 404
  ok('missing batch → 404',
    (await getJson('/api/v1/batches/does-not-exist', adminToken)).status === 404);

  // -------------------------------------------------------------------------
  // 10. Replay → 409
  // -------------------------------------------------------------------------
  console.log('9. Replay');
  ok('replay → 409', (await postJson('/api/v1/ingest', collEnv, farmer.token)).status === 409);

  // -------------------------------------------------------------------------
  // 11. Out-of-zone → GEO_VIOLATION
  // -------------------------------------------------------------------------
  console.log('10. Out-of-zone');
  const oobId  = `${batchId}-oob`;
  const oobEnv = buildEnvelope(farmer, {
    ...collPayloadBase, batchId: oobId,
    geo: { ...zone, lat: 28.6, lng: 77.2 }, // Delhi — outside all synthetic zones
  }, null);
  await postJson('/api/v1/ingest', oobEnv, farmer.token);
  const oobBatch = await getJson(`/api/v1/batches/${oobId}`, adminToken);
  const oobEvent = (oobBatch.body.events ?? [])[0];
  ok('out-of-zone → GEO_VIOLATION', oobEvent?.geo_violation === 1,
    `(geo_violation=${oobEvent?.geo_violation})`);

  // -------------------------------------------------------------------------
  // 12. Serials + consumer verify
  // -------------------------------------------------------------------------
  console.log('11. Serials & consumer verify');
  const ser = await postJson('/api/v1/serials/generate', { batchId, unitCount: 50 }, manuf.token);
  ok('serials generated', ser.status === 201 && ser.body.unitCount === 50,
    `(${ser.body.unitCount} units, error: ${ser.body.error ?? 'none'})`);
  const firstSerial = ser.body.serials?.[0]?.serial;
  const cv1 = await getJson(`/api/v1/verify/verify/${batchId}/${firstSerial}`);
  ok('consumer verify 200', cv1.status === 200 && cv1.body.provenance?.entry?.length === 4,
    `(${cv1.body.provenance?.entry?.length ?? cv1.body.error} entries)`);
  const cv2 = await getJson(`/api/v1/verify/verify/${batchId}/${firstSerial}`);
  ok('scan_count increments', cv2.body.scan_count >= 2,
    `(scan_count=${cv2.body.scan_count})`);

  // -------------------------------------------------------------------------
  // 13. Recall + consumer recall banner
  // -------------------------------------------------------------------------
  console.log('12. Recall');
  const rec = await postJson(`/api/v1/batches/${batchId}/recall`,
    { batchId, reason: 'E2E test: heavy metal trace found' }, adminToken);
  ok('admin recall 200', rec.status === 200, rec.body.error ?? '');
  const cv3 = await getJson(`/api/v1/verify/verify/${batchId}/${firstSerial}`);
  ok('consumer sees RECALLED', cv3.body.batch?.status === 'RECALLED');
  ok('double recall → 409', (await postJson(`/api/v1/batches/${batchId}/recall`,
    { batchId, reason: 'again' }, adminToken)).status === 409);

  // -------------------------------------------------------------------------
  // 14. SMS [SIMULATED]
  // -------------------------------------------------------------------------
  console.log('13. SMS [SIMULATED]');
  const smsBatch = `${batchId}-sms`;
  // Build a compact COLLECTION payload for SMS. The SMS route expects:
  // compactPayload with eventHash + signerPublicKey embedded
  const smsTs    = new Date().toISOString();
  const smsPayload = {
    stage: 'COLLECTION', batchId: smsBatch,
    actorId: farmer.userId,
    timestamp: smsTs,
    species: 'Withania somnifera', mass_kg: 5,
    harvest_method: 'cultivated', geo: zone,
  };
  const smsCanon     = canonicalJson(smsPayload);
  const smsHash      = createHash('sha256').update(smsCanon, 'utf8').digest('hex');
  const smsHashBytes = Buffer.from(smsHash, 'utf8');
  const smsSigBytes  = sodium.crypto_sign_detached(smsHashBytes, farmer.kp.privateKey);
  const smsSig       = b64enc(smsSigBytes);

  // Compact packet: payload + eventHash + signerPublicKey
  const smsCompact = { ...smsPayload, eventHash: smsHash, signerPublicKey: farmer.pub };

  // Encode: compact-json-bytes || 64-byte-sig → base64url → split into AYV1 segments
  const payBuf = Buffer.from(JSON.stringify(smsCompact), 'utf8');
  const sigBuf = Buffer.from(b64dec(smsSig));
  const combined = Buffer.concat([payBuf, sigBuf]);
  const encoded  = b64url_enc(combined);
  const D = 151; // DATA_CHARS_PER_SEGMENT
  const chunks   = [];
  for (let i = 0; i < encoded.length; i += D) chunks.push(encoded.slice(i, i + D));
  const segments = chunks.map((d, i) => `AYV1|${i + 1}/${chunks.length}|${d}`);

  const smsRes = await postJson('/api/v1/sms/inbound', { segments, from: '+919999000001' });
  console.log(`    [SMS debug] segments: ${segments.length}, total encoded length: ${encoded.length}`);
  if (smsRes.status !== 200) console.log(`    [SMS debug] response: ${JSON.stringify(smsRes.body)}`);
  ok('SMS inbound accepted [SIMULATED]', smsRes.status === 200 && !!smsRes.body.ok,
    smsRes.body.error ?? '');

  // Now ingest the SMS-derived envelope through the normal path
  if (smsRes.body.ok && smsRes.body.envelope) {
    const smsEnv = smsRes.body.envelope;
    const smsIngest = await postJson('/api/v1/ingest', {
      payload:        smsEnv.payload,
      eventHash:      smsEnv.eventHash,
      signature:      smsEnv.signature,
      signerPublicKey: smsEnv.signerPublicKey,
    }, farmer.token);
    ok('SMS event ingested [SIMULATED]', smsIngest.status === 201, smsIngest.body.error ?? '');
  }

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------
  console.log(`\n=== ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) process.exit(1);
})().catch(e => { console.error('E2E crashed:', e.message ?? e); process.exit(1); });
