#!/usr/bin/env node
/**
 * bench.js — performance benchmarks for AyuVerify cryptographic operations.
 *
 * Measures:
 *  - SHA-256 hash (canonical JSON → hex)
 *  - Ed25519 sign/verify
 *  - Full ingest flow latency (HTTP → DB persist)
 *  - Chain verification (reconstruct + verify 4-stage batch)
 *
 * Usage: node bench.js   (API server should be running on :3001)
 */
'use strict';
const { createHash } = require('node:crypto');
const sodium = require('libsodium-wrappers');

const API = 'http://localhost:3001';
const N_ITERATIONS = 1000;

function canonicalJson(val) {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return '[' + val.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(val).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalJson(val[k])).join(',') + '}';
}

const b64enc = buf => sodium.to_base64(buf, sodium.base64_variants.ORIGINAL);
const b64dec = s   => sodium.from_base64(s,   sodium.base64_variants.ORIGINAL);

function benchmark(name, fn, iterations = N_ITERATIONS) {
  const times = [];
  for (let i = 0; i < iterations; i++) {
    const start = process.hrtime.bigint();
    fn();
    const end = process.hrtime.bigint();
    times.push(Number(end - start) / 1e6); // convert ns → ms
  }
  times.sort((a, b) => a - b);
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  const p95  = times[Math.floor(times.length * 0.95)];
  console.log(`  ${name.padEnd(40)}  mean: ${mean.toFixed(3)} ms  p95: ${p95.toFixed(3)} ms`);
}

(async () => {
  await sodium.ready;
  console.log('\n=== AyuVerify Crypto Benchmarks ===\n');
  console.log(`Iterations: ${N_ITERATIONS}\n`);

  // Sample payload
  const payload = {
    stage: 'COLLECTION',
    batchId: 'bench-123',
    actorId: 'actor-456',
    timestamp: new Date().toISOString(),
    species: 'Withania somnifera',
    mass_kg: 15,
    harvest_method: 'cultivated',
    geo: {
      lat: 26.9124,
      lng: 75.7873,
      accuracy_m: 10,
      captured_at: new Date().toISOString(),
      device_mock_location_flag: false,
    },
  };

  // 1. Canonical JSON serialization
  benchmark('Canonical JSON', () => {
    canonicalJson(payload);
  });

  // 2. SHA-256 hash
  const canon = canonicalJson(payload);
  benchmark('SHA-256', () => {
    createHash('sha256').update(canon, 'utf8').digest('hex');
  });

  // 3. Ed25519 keypair generation
  benchmark('Ed25519 keypair generation', () => {
    sodium.crypto_sign_keypair();
  }, 100); // fewer iterations (slower op)

  // 4. Ed25519 sign
  const kp   = sodium.crypto_sign_keypair();
  const hash = createHash('sha256').update(canon, 'utf8').digest('hex');
  const hashBytes = Buffer.from(hash, 'utf8');
  benchmark('Ed25519 sign', () => {
    sodium.crypto_sign_detached(hashBytes, kp.privateKey);
  });

  // 5. Ed25519 verify
  const sig = sodium.crypto_sign_detached(hashBytes, kp.privateKey);
  benchmark('Ed25519 verify', () => {
    sodium.crypto_sign_verify_detached(sig, hashBytes, kp.publicKey);
  });

  // 6. Full sign envelope (canonical + hash + sign)
  benchmark('Full sign envelope', () => {
    const c = canonicalJson(payload);
    const h = createHash('sha256').update(c, 'utf8').digest('hex');
    const hb = Buffer.from(h, 'utf8');
    sodium.crypto_sign_detached(hb, kp.privateKey);
  });

  // 7. Full verify envelope (canonical + hash + verify)
  const envelope = {
    payload,
    eventHash: hash,
    signature: b64enc(sig),
    signerPublicKey: b64enc(kp.publicKey),
  };
  benchmark('Full verify envelope', () => {
    const c = canonicalJson(envelope.payload);
    const h = createHash('sha256').update(c, 'utf8').digest('hex');
    if (h !== envelope.eventHash) throw new Error('hash mismatch');
    const hb = Buffer.from(h, 'utf8');
    const s  = b64dec(envelope.signature);
    const pk = b64dec(envelope.signerPublicKey);
    if (!sodium.crypto_sign_verify_detached(s, hb, pk)) throw new Error('sig invalid');
  });

  console.log('\n=== HTTP Ingest Latency (single batch, 4 stages) ===\n');

  try {
    // Setup: register + login
    const uid = Date.now();
    const farmerKp = sodium.crypto_sign_keypair();
    const procKp   = sodium.crypto_sign_keypair();
    const qcKp     = sodium.crypto_sign_keypair();
    const manufKp  = sodium.crypto_sign_keypair();

    async function registerAndLogin(username, role, kp) {
      await fetch(`${API}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: 'Password1!', role, publicKey: b64enc(kp.publicKey) }),
      });
      const r = await fetch(`${API}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: 'Password1!' }),
      });
      const { token, userId } = await r.json();
      return { token, userId, kp, pub: b64enc(kp.publicKey) };
    }

    function buildEnvelope(actor, payloadBase, prevHash) {
      const p = { ...payloadBase, actorId: actor.userId, timestamp: new Date().toISOString() };
      if (prevHash) p.prevEventHash = prevHash;
      if (p.stage === 'COLLECTION') delete p.prevEventHash;
      const c = canonicalJson(p);
      const h = createHash('sha256').update(c, 'utf8').digest('hex');
      const hb = Buffer.from(h, 'utf8');
      const s = sodium.crypto_sign_detached(hb, actor.kp.privateKey);
      return { payload: p, eventHash: h, signature: b64enc(s), signerPublicKey: actor.pub };
    }

    const farmer = await registerAndLogin(`bench_f_${uid}`, 'FARMER', farmerKp);
    const proc   = await registerAndLogin(`bench_p_${uid}`, 'PROCESSOR', procKp);
    const qc     = await registerAndLogin(`bench_q_${uid}`, 'QC_LAB', qcKp);
    const manuf  = await registerAndLogin(`bench_m_${uid}`, 'MANUFACTURER', manufKp);

    const batchId = `bench-batch-${uid}`;
    const zone = { lat: 26.9124, lng: 75.7873, accuracy_m: 10,
      captured_at: new Date().toISOString(), device_mock_location_flag: false };

    // Measure single COLLECTION ingest
    async function ingest(env, token) {
      const start = process.hrtime.bigint();
      const r = await fetch(`${API}/api/v1/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(env),
      });
      await r.json();
      const end = process.hrtime.bigint();
      return Number(end - start) / 1e6; // ms
    }

    const collEnv = buildEnvelope(farmer, {
      stage: 'COLLECTION', batchId, species: 'Withania somnifera',
      mass_kg: 15, harvest_method: 'cultivated', geo: zone,
    }, null);
    const collTime = await ingest(collEnv, farmer.token);
    console.log(`  COLLECTION ingest:                        ${collTime.toFixed(2)} ms`);

    const procEnv = buildEnvelope(proc, {
      stage: 'PROCESSING', batchId, process_type: 'drying',
      input_mass_kg: 15, output_mass_kg: 12, moisture_pct: 9.5, facility_id: 'FAC-001',
    }, collEnv.eventHash);
    const procTime = await ingest(procEnv, proc.token);
    console.log(`  PROCESSING ingest:                        ${procTime.toFixed(2)} ms`);

    const qcEnv = buildEnvelope(qc, {
      stage: 'QC_TESTING', batchId, lab_id: 'LAB-001', purity_pct: 96.5,
      moisture_pct: 9.5, heavy_metal_flag: false, pesticide_flag: false,
      microbial_flag: false, certificate_ref: 'CERT-001',
    }, procEnv.eventHash);
    const qcTime = await ingest(qcEnv, qc.token);
    console.log(`  QC_TESTING ingest:                        ${qcTime.toFixed(2)} ms`);

    const pkEnv = buildEnvelope(manuf, {
      stage: 'PACKAGING', batchId, product_name: 'Ashwagandha churna',
      unit_count: 100, unit_weight_g: 100, expiry_date: '2028-01-01',
    }, qcEnv.eventHash);
    const pkTime = await ingest(pkEnv, manuf.token);
    console.log(`  PACKAGING ingest:                         ${pkTime.toFixed(2)} ms`);

    const totalIngest = collTime + procTime + qcTime + pkTime;
    console.log(`  Total (4 stages):                         ${totalIngest.toFixed(2)} ms\n`);

    // Chain verification benchmark — verify 4 event signatures in-memory
    // (simulates what a verifier would do after fetching the events)
    const eventEnvelopes = [
      { payload: collEnv.payload, eventHash: collEnv.eventHash, signature: collEnv.signature, signerPublicKey: collEnv.signerPublicKey },
      { payload: procEnv.payload, eventHash: procEnv.eventHash, signature: procEnv.signature, signerPublicKey: procEnv.signerPublicKey },
      { payload: qcEnv.payload,   eventHash: qcEnv.eventHash,   signature: qcEnv.signature,   signerPublicKey: qcEnv.signerPublicKey },
      { payload: pkEnv.payload,   eventHash: pkEnv.eventHash,   signature: pkEnv.signature,   signerPublicKey: pkEnv.signerPublicKey },
    ];

    const chainStart = process.hrtime.bigint();
    for (const ev of eventEnvelopes) {
      const c = canonicalJson(ev.payload);
      const h = createHash('sha256').update(c, 'utf8').digest('hex');
      if (h !== ev.eventHash) throw new Error(`Chain broken: hash mismatch`);
      const hb = Buffer.from(h, 'utf8');
      const s  = b64dec(ev.signature);
      const pk = b64dec(ev.signerPublicKey);
      if (!sodium.crypto_sign_verify_detached(s, hb, pk)) throw new Error(`Chain broken: invalid sig`);
    }
    const chainEnd = process.hrtime.bigint();
    console.log(`  Chain verify (4 events):                  ${(Number(chainEnd - chainStart) / 1e6).toFixed(2)} ms\n`);

  } catch (e) {
    console.error('HTTP benchmark failed:', e.message);
  }

  console.log('=== Benchmark complete ===\n');
})().catch(e => { console.error('Benchmark crashed:', e); process.exit(1); });
