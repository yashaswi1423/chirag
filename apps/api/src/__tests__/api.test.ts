/**
 * Integration tests for AyuVerify API — Phase 1
 *
 * Covers:
 *  - register + login
 *  - full ingest chain: COLLECTION → PROCESSING → QC_TESTING → PACKAGING
 *  - tamper detection (401)
 *  - wrong role (403)
 *  - missing batch (404)
 *  - replay protection (409)
 *  - out-of-zone flag (GEO_VIOLATION — accepted but flagged)
 *  - key revocation
 *  - FHIR-style bundle
 *  - recall
 */
import request from 'supertest';
import { createApp } from '../app';
import { runMigrations } from '../db/migrate';
import { sqlite } from '../db/client';
import { generateKeyPair, signPayload } from '@ayuverify/crypto';

// Seed the in-memory DB once before all tests
beforeAll(() => {
  runMigrations();

  // Seed one collection zone for Withania somnifera
  sqlite.prepare(`
    INSERT OR IGNORE INTO species (id, name, common_name, conservation_status, season_start, season_end, data_synthetic)
    VALUES ('sp-ash', 'Withania somnifera', 'Ashwagandha', 'LC', 10, 2, 1)
  `).run();

  sqlite.prepare(`
    INSERT OR IGNORE INTO collection_zones (id, species_id, name, geojson, quota_kg_per_season, data_synthetic)
    VALUES ('zone-test', 'sp-ash', 'Test Zone', ?, 5000, 1)
  `).run(JSON.stringify({
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [[[73.5, 26.5], [75.5, 26.5], [75.5, 28.0], [73.5, 28.0], [73.5, 26.5]]],
    },
  }));
});

afterAll(() => {
  sqlite.close();
});

const app = createApp();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function registerAndLogin(
  username: string,
  role: string,
): Promise<{ token: string; userId: string; kp: Awaited<ReturnType<typeof generateKeyPair>> }> {
  const kp = await generateKeyPair();
  await request(app).post('/api/v1/auth/register').send({
    username,
    password: 'Password1!',
    role,
    publicKey: kp.publicKey,
    displayName: `${username} display`,
  });
  const loginRes = await request(app).post('/api/v1/auth/login').send({
    username,
    password: 'Password1!',
  });
  return { token: loginRes.body.token, userId: loginRes.body.userId, kp };
}

function nowIso() {
  return new Date().toISOString();
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('Health', () => {
  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});

describe('Auth', () => {
  it('registers a new user', async () => {
    const kp = await generateKeyPair();
    const res = await request(app).post('/api/v1/auth/register').send({
      username: 'test_farmer_auth',
      password: 'Password1!',
      role: 'FARMER',
      publicKey: kp.publicKey,
    });
    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
  });

  it('rejects duplicate username with 409', async () => {
    const kp = await generateKeyPair();
    await request(app).post('/api/v1/auth/register').send({
      username: 'dup_user',
      password: 'Password1!',
      role: 'FARMER',
      publicKey: kp.publicKey,
    });
    const res = await request(app).post('/api/v1/auth/register').send({
      username: 'dup_user',
      password: 'Password1!',
      role: 'FARMER',
      publicKey: kp.publicKey,
    });
    expect(res.status).toBe(409);
  });

  it('login returns a JWT token', async () => {
    const { token } = await registerAndLogin('login_test_user', 'FARMER');
    expect(typeof token).toBe('string');
    expect(token.split('.').length).toBe(3); // valid JWT
  });

  it('rejects bad password with 401', async () => {
    const kp = await generateKeyPair();
    await request(app).post('/api/v1/auth/register').send({
      username: 'bad_pass_user',
      password: 'Password1!',
      role: 'FARMER',
      publicKey: kp.publicKey,
    });
    const res = await request(app).post('/api/v1/auth/login').send({
      username: 'bad_pass_user',
      password: 'wrongpass',
    });
    expect(res.status).toBe(401);
  });

  it('GET /me returns user payload', async () => {
    const { token } = await registerAndLogin('me_test_user', 'PROCESSOR');
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('PROCESSOR');
  });

  it('rejects unauthenticated request with 401', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });
});

describe('Ingest — full chain', () => {
  let farmerToken: string;
  let processorToken: string;
  let labToken: string;
  let mfgToken: string;
  let farmerKp: Awaited<ReturnType<typeof generateKeyPair>>;
  let processorKp: Awaited<ReturnType<typeof generateKeyPair>>;
  let labKp: Awaited<ReturnType<typeof generateKeyPair>>;
  let mfgKp: Awaited<ReturnType<typeof generateKeyPair>>;
  const batchId = `batch-chain-${Date.now()}`;
  let collectionHash: string;
  let processingHash: string;
  let qcHash: string;

  beforeAll(async () => {
    ({ token: farmerToken, kp: farmerKp } = await registerAndLogin('chain_farmer', 'FARMER'));
    ({ token: processorToken, kp: processorKp } = await registerAndLogin('chain_processor', 'PROCESSOR'));
    ({ token: labToken, kp: labKp } = await registerAndLogin('chain_lab', 'QC_LAB'));
    ({ token: mfgToken, kp: mfgKp } = await registerAndLogin('chain_mfg', 'MANUFACTURER'));
  });

  it('COLLECTION event accepted (201)', async () => {
    const payload = {
      stage: 'COLLECTION',
      batchId,
      actorId: 'chain_farmer',
      timestamp: nowIso(),
      species: 'Withania somnifera',
      mass_kg: 20,
      harvest_method: 'cultivated',
      geo: {
        lat: 27.0,
        lng: 74.5,
        accuracy_m: 10,
        captured_at: nowIso(),
        device_mock_location_flag: false,
      },
    };
    const env = await signPayload(payload, farmerKp.privateKey, farmerKp.publicKey);
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(res.body.stage).toBe('COLLECTION');
    expect(res.body.sustainability).toBeDefined();
    expect(res.body.sustainability.data_source).toBe('synthetic');
    collectionHash = env.eventHash;
  });

  it('REPLAY rejected with 409', async () => {
    // Re-submit the exact same envelope
    const payload = {
      stage: 'COLLECTION',
      batchId: `replay-batch-${Date.now()}`,
      actorId: 'chain_farmer',
      timestamp: nowIso(),
      species: 'Withania somnifera',
      mass_kg: 5,
      harvest_method: 'cultivated',
      geo: { lat: 27.0, lng: 74.5, accuracy_m: 10, captured_at: nowIso(), device_mock_location_flag: false },
    };
    const env = await signPayload(payload, farmerKp.privateKey, farmerKp.publicKey);
    // First submission
    await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });
    // Replay
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('REPLAY');
  });

  it('WRONG ROLE rejected with 403 — farmer cannot submit PROCESSING', async () => {
    const payload = {
      stage: 'PROCESSING',
      batchId,
      actorId: 'chain_farmer',
      timestamp: nowIso(),
      prevEventHash: collectionHash ?? 'a'.repeat(64),
      process_type: 'drying',
      input_mass_kg: 20,
      output_mass_kg: 16,
      moisture_pct: 8,
      facility_id: 'fac-01',
    };
    const env = await signPayload(payload, farmerKp.privateKey, farmerKp.publicKey);
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmerToken}`) // farmer token!
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('WRONG_ROLE');
  });

  it('TAMPERED payload rejected with 401', async () => {
    const payload = {
      stage: 'COLLECTION',
      batchId: `tamper-batch-${Date.now()}`,
      actorId: 'chain_farmer',
      timestamp: nowIso(),
      species: 'Withania somnifera',
      mass_kg: 5,
      harvest_method: 'cultivated',
      geo: { lat: 27.0, lng: 74.5, accuracy_m: 10, captured_at: nowIso(), device_mock_location_flag: false },
    };
    const env = await signPayload(payload, farmerKp.privateKey, farmerKp.publicKey);
    // Tamper mass_kg after signing
    const tamperedPayload = { ...payload, mass_kg: 999 };
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ payload: tamperedPayload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('HASH_MISMATCH');
  });

  it('PROCESSING event accepted (201)', async () => {
    const payload = {
      stage: 'PROCESSING',
      batchId,
      actorId: 'chain_processor',
      timestamp: nowIso(),
      prevEventHash: collectionHash ?? 'a'.repeat(64),
      process_type: 'drying',
      input_mass_kg: 20,
      output_mass_kg: 16,
      moisture_pct: 8,
      facility_id: 'fac-01',
    };
    const env = await signPayload(payload, processorKp.privateKey, processorKp.publicKey);
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${processorToken}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });
    expect(res.status).toBe(201);
    processingHash = env.eventHash;
  });

  it('QC_TESTING event accepted (201)', async () => {
    const payload = {
      stage: 'QC_TESTING',
      batchId,
      actorId: 'chain_lab',
      timestamp: nowIso(),
      prevEventHash: processingHash ?? 'a'.repeat(64),
      lab_id: 'lab-01',
      purity_pct: 96,
      moisture_pct: 7,
      heavy_metal_flag: false,
      pesticide_flag: false,
      microbial_flag: false,
      certificate_ref: 'CERT-001',
    };
    const env = await signPayload(payload, labKp.privateKey, labKp.publicKey);
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${labToken}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });
    expect(res.status).toBe(201);
    qcHash = env.eventHash;
  });

  it('PACKAGING event accepted (201)', async () => {
    const payload = {
      stage: 'PACKAGING',
      batchId,
      actorId: 'chain_mfg',
      timestamp: nowIso(),
      prevEventHash: qcHash ?? 'a'.repeat(64),
      product_name: 'Ashwagandha 500mg Capsules',
      unit_count: 500,
      unit_weight_g: 500,
      expiry_date: '2027-12-31',
    };
    const env = await signPayload(payload, mfgKp.privateKey, mfgKp.publicKey);
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });
    expect(res.status).toBe(201);
  });

  it('GET /batches/:id returns full batch + events', async () => {
    const res = await request(app)
      .get(`/api/v1/batches/${batchId}`)
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.batch.id).toBe(batchId);
    expect(res.body.events.length).toBeGreaterThanOrEqual(4);
  });

  it('GET /batches/:id/bundle returns FHIR-inspired bundle', async () => {
    const res = await request(app)
      .get(`/api/v1/batches/${batchId}/bundle`)
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.resourceType).toBe('Bundle');
    expect(res.body._disclaimer).toMatch(/FHIR-inspired/);
    expect(res.body.entry.length).toBeGreaterThanOrEqual(4);
  });

  it('GET /batches/unknown returns 404', async () => {
    const res = await request(app)
      .get('/api/v1/batches/does-not-exist')
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(res.status).toBe(404);
  });
});

describe('Geo checks', () => {
  let farmerToken: string;
  let farmerKp: Awaited<ReturnType<typeof generateKeyPair>>;

  beforeAll(async () => {
    ({ token: farmerToken, kp: farmerKp } = await registerAndLogin(`geo_farmer_${Date.now()}`, 'FARMER'));
  });

  it('out-of-zone COLLECTION accepted but flagged GEO_VIOLATION', async () => {
    const payload = {
      stage: 'COLLECTION',
      batchId: `geo-violation-${Date.now()}`,
      actorId: 'geo_farmer',
      timestamp: nowIso(),
      species: 'Withania somnifera',
      mass_kg: 10,
      harvest_method: 'cultivated',
      geo: {
        lat: 10.0,  // Kerala — not in Rajasthan zone
        lng: 76.5,
        accuracy_m: 5,
        captured_at: nowIso(),
        device_mock_location_flag: false,
      },
    };
    const env = await signPayload(payload, farmerKp.privateKey, farmerKp.publicKey);
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });

    // Event should be ACCEPTED (201), not rejected
    expect(res.status).toBe(201);
    expect(res.body.geo.zone_valid).toBe(false);
    expect(res.body.geo.flags).toContain('GEO_VIOLATION');
    // Warnings array should mention GEO
    expect(res.body.warnings.some((w: string) => w.includes('GEO_VIOLATION'))).toBe(true);
  });

  it('mock location flag is recorded and penalises sustainability score', async () => {
    const payload = {
      stage: 'COLLECTION',
      batchId: `mock-loc-${Date.now()}`,
      actorId: 'geo_farmer',
      timestamp: nowIso(),
      species: 'Withania somnifera',
      mass_kg: 5,
      harvest_method: 'cultivated',
      geo: {
        lat: 27.0,
        lng: 74.5,
        accuracy_m: 5,
        captured_at: nowIso(),
        device_mock_location_flag: true, // <-- mock location
      },
    };
    const env = await signPayload(payload, farmerKp.privateKey, farmerKp.publicKey);
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });

    expect(res.status).toBe(201);
    expect(res.body.geo.flags).toContain('MOCK_LOCATION');
    // Score should be penalised (< a clean score)
    expect(res.body.sustainability.score).toBeLessThan(100);
  });
});

describe('Stale sessions and async errors', () => {
  it('a token for a deleted user is rejected with 401 (no crash on update-key)', async () => {
    const { token, userId } = await registerAndLogin(`ghost_${Date.now()}`, 'PROCESSOR');
    sqlite.exec('PRAGMA foreign_keys = OFF');
    sqlite.prepare('DELETE FROM public_keys WHERE user_id = ?').run(userId);
    sqlite.prepare('DELETE FROM users WHERE id = ?').run(userId);
    sqlite.exec('PRAGMA foreign_keys = ON');

    const { publicKey } = await generateKeyPair();
    const res = await request(app)
      .post('/api/v1/auth/update-key')
      .set('Authorization', `Bearer ${token}`)
      .send({ publicKey });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('USER_NOT_FOUND');
  });

  it('an error thrown in an async route becomes a 500, not a process crash', async () => {
    const express = (await import('express')).default;
    const probe = express();
    const router = express.Router();
    router.get('/boom', async () => { throw new Error('async failure'); });
    probe.use(router);
    probe.use((_err: Error, _req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }, _next: unknown) => {
      res.status(500).json({ ok: false });
    });
    const res = await request(probe).get('/boom');
    expect(res.status).toBe(500);
  });
});

describe('Key re-registration', () => {
  it('a key revoked in a rotation and then re-registered can sign again (no false KEY_REVOKED)', async () => {
    const farmer = await registerAndLogin(`rereg_${Date.now()}`, 'FARMER');
    const other  = await generateKeyPair();
    const post = (publicKey: string) => request(app).post('/api/v1/auth/update-key')
      .set('Authorization', `Bearer ${farmer.token}`).send({ publicKey });

    expect((await post(other.publicKey)).status).toBe(200);          // rotate away → original key revoked
    const back  = await post(farmer.kp.publicKey);                     // re-register the original key
    const again = await post(farmer.kp.publicKey);                     // page reload: same key again
    expect(again.body.publicKeyId).toBe(back.body.publicKeyId);       // reused, no new row

    const payload = {
      stage: 'COLLECTION', batchId: `rereg-${Date.now()}`, actorId: 'x', timestamp: nowIso(),
      species: 'Withania somnifera', mass_kg: 10, harvest_method: 'cultivated',
      geo: { lat: 27.0, lng: 74.5, accuracy_m: 10, captured_at: nowIso(), device_mock_location_flag: false },
    };
    const env = await signPayload(payload, farmer.kp.privateKey, farmer.kp.publicKey);
    const res = await request(app).post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });
    expect(res.status).toBe(201);
  });
});

describe('Batch risk is sticky across stages', () => {
  it('a clean later stage does not clear a flag raised at an earlier stage', async () => {
    const farmer    = await registerAndLogin(`sticky_farmer_${Date.now()}`, 'FARMER');
    const processor = await registerAndLogin(`sticky_proc_${Date.now()}`, 'PROCESSOR');
    const batchId   = `sticky-risk-${Date.now()}`;

    const collection = {
      stage: 'COLLECTION', batchId, actorId: 'sticky_farmer', timestamp: nowIso(),
      species: 'Withania somnifera', mass_kg: 20, harvest_method: 'cultivated',
      geo: { lat: 27.0, lng: 74.5, accuracy_m: 10, captured_at: nowIso(), device_mock_location_flag: false },
    };
    const cEnv = await signPayload(collection, farmer.kp.privateKey, farmer.kp.publicKey);
    const cRes = await request(app).post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmer.token}`)
      .send({ payload: cEnv.payload, eventHash: cEnv.eventHash, signature: cEnv.signature, signerPublicKey: cEnv.signerPublicKey });
    expect(cRes.status).toBe(201);

    // Simulate the collection stage having been scored as high-risk
    sqlite.prepare('UPDATE batches SET risk_score = 0.9, risk_flagged = 1 WHERE id = ?').run(batchId);

    const processing = {
      stage: 'PROCESSING', batchId, actorId: 'sticky_proc', timestamp: nowIso(),
      prevEventHash: cEnv.eventHash, process_type: 'drying',
      input_mass_kg: 20, output_mass_kg: 16, moisture_pct: 8, facility_id: 'fac-01',
    };
    const pEnv = await signPayload(processing, processor.kp.privateKey, processor.kp.publicKey);
    const pRes = await request(app).post('/api/v1/ingest')
      .set('Authorization', `Bearer ${processor.token}`)
      .send({ payload: pEnv.payload, eventHash: pEnv.eventHash, signature: pEnv.signature, signerPublicKey: pEnv.signerPublicKey });
    expect(pRes.status).toBe(201);

    const batch = sqlite.prepare('SELECT risk_score, risk_flagged FROM batches WHERE id = ?')
      .get(batchId) as { risk_score: number; risk_flagged: number };
    expect(batch.risk_flagged).toBe(1);
    expect(batch.risk_score).toBeGreaterThanOrEqual(0.9);
  });
});

describe('Recall', () => {
  let adminToken: string;
  let farmerToken: string;
  let farmerKp: Awaited<ReturnType<typeof generateKeyPair>>;
  const batchId = `recall-batch-${Date.now()}`;

  beforeAll(async () => {
    ({ token: adminToken } = await registerAndLogin(`admin_recall_${Date.now()}`, 'ADMIN'));
    ({ token: farmerToken, kp: farmerKp } = await registerAndLogin(`farmer_recall_${Date.now()}`, 'FARMER'));

    // Create a batch
    const payload = {
      stage: 'COLLECTION',
      batchId,
      actorId: 'farmer',
      timestamp: nowIso(),
      species: 'Withania somnifera',
      mass_kg: 10,
      harvest_method: 'cultivated',
      geo: { lat: 27.0, lng: 74.5, accuracy_m: 5, captured_at: nowIso(), device_mock_location_flag: false },
    };
    const env = await signPayload(payload, farmerKp.privateKey, farmerKp.publicKey);
    await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });
  });

  it('non-admin cannot recall (403)', async () => {
    const res = await request(app)
      .post(`/api/v1/batches/${batchId}/recall`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ batchId, reason: 'contamination found' });
    expect(res.status).toBe(403);
  });

  it('admin can recall a batch (200)', async () => {
    const res = await request(app)
      .post(`/api/v1/batches/${batchId}/recall`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ batchId, reason: 'Heavy metal contamination detected in QC retest' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('RECALLED');
  });

  it('recalled batch shows RECALLED status', async () => {
    const res = await request(app)
      .get(`/api/v1/batches/${batchId}`)
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(res.body.batch.status).toBe('RECALLED');
    expect(res.body.batch.recall_reason).toBeTruthy();
  });

  it('double recall returns 409', async () => {
    const res = await request(app)
      .post(`/api/v1/batches/${batchId}/recall`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ batchId, reason: 'duplicate' });
    expect(res.status).toBe(409);
  });
});

describe('Harvest photo check', () => {
  const realFetch = global.fetch;
  let farmer: Awaited<ReturnType<typeof registerAndLogin>>;
  let other: Awaited<ReturnType<typeof registerAndLogin>>;

  beforeAll(async () => {
    farmer = await registerAndLogin(`photo_farmer_${Date.now()}`, 'FARMER');
    other  = await registerAndLogin(`photo_other_${Date.now()}`, 'FARMER');
  });
  afterEach(() => { global.fetch = realFetch; });

  /** Stand in for the ML service */
  function mockMl(httpStatus: number, body: unknown) {
    global.fetch = (async (url: unknown) => {
      if (!String(url).endsWith('/verify-image')) throw new Error('ML /score not running');
      return new Response(JSON.stringify(body), { status: httpStatus });
    }) as typeof fetch;
  }
  const verdict = (status: string, label: string, phash: string) =>
    ({ status, label, phash, plant_score: status === 'PLANT' ? 0.97 : 0.02, model: 'test' });

  const upload = (token: string, bytes: string, query = '') =>
    request(app).post(`/api/v1/images/verify${query}`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from(bytes));

  async function submit(who: typeof farmer, batchId: string, image_sha256?: string) {
    const env = await signPayload({
      stage: 'COLLECTION', batchId, actorId: who.userId, timestamp: nowIso(),
      species: 'Withania somnifera', mass_kg: 5, harvest_method: 'cultivated',
      geo: { lat: 27.0, lng: 74.5, accuracy_m: 5, captured_at: nowIso(), device_mock_location_flag: false },
      ...(image_sha256 ? { image_sha256 } : {}),
    }, who.kp.privateKey, who.kp.publicKey);
    return request(app).post('/api/v1/ingest').set('Authorization', `Bearer ${who.token}`).send(env);
  }

  it('a non-plant photo is reported and cannot be submitted', async () => {
    mockMl(200, verdict('NOT_PLANT', 'a dog', '00000000000000ff'));
    const res = await upload(farmer.token, 'dog-photo');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'NOT_PLANT', label: 'a dog', duplicate: false });

    const ingest = await submit(farmer, 'batch-dog', res.body.image_sha256);
    expect(ingest.status).toBe(422);
    expect(ingest.body.code).toBe('NOT_A_PLANT');
  });

  it('an unclear photo cannot be submitted', async () => {
    mockMl(200, verdict('UNCLEAR', 'a blank surface', '0000000000ff0000'));
    const res = await upload(farmer.token, 'dark-photo');
    expect((await submit(farmer, 'batch-dark', res.body.image_sha256)).body.code).toBe('PHOTO_UNCLEAR');
  });

  it('a plant photo is accepted once, then rejected as a duplicate for another batch', async () => {
    mockMl(200, verdict('PLANT', 'leaves', 'f0f0f0f0f0f0f0f0'));
    const first = await upload(farmer.token, 'leaf-photo');
    const ok = await submit(farmer, 'batch-leaf', first.body.image_sha256);
    expect(ok.status).toBe(201);
    expect(ok.body.photo_verified).toBe(true);

    const detail = await request(app).get('/api/v1/batches/batch-leaf').set('Authorization', `Bearer ${farmer.token}`);
    expect(detail.body.photo_check).toMatchObject({ status: 'PLANT', label: 'leaves' });

    // Same picture re-saved by another farmer: different bytes, 1 bit of pHash apart
    mockMl(200, verdict('PLANT', 'leaves', 'f0f0f0f0f0f0f0f1'));
    const copy = await upload(other.token, 'leaf-photo-resaved');
    expect(copy.body.duplicate).toBe(true);
    expect((await submit(other, 'batch-leaf-2', copy.body.image_sha256)).body.code).toBe('PHOTO_DUPLICATE');

    // Re-checking it for its own batch is fine
    expect((await upload(farmer.token, 'leaf-photo', '?batchId=batch-leaf')).body.duplicate).toBe(false);
  });

  it("an unchecked photo, or one checked by someone else, is rejected", async () => {
    expect((await submit(farmer, 'batch-x', 'a'.repeat(64))).body.code).toBe('PHOTO_NOT_CHECKED');
    mockMl(200, verdict('PLANT', 'leaves', '123456789abcdef0'));
    const theirs = await upload(other.token, 'their-photo');
    expect((await submit(farmer, 'batch-y', theirs.body.image_sha256)).body.code).toBe('PHOTO_NOT_CHECKED');
  });

  it('no photo is accepted with a warning', async () => {
    const res = await submit(farmer, 'batch-nophoto');
    expect(res.status).toBe(201);
    expect(res.body.photo_verified).toBe(false);
    expect(res.body.warnings).toContain('PHOTO: no verified harvest photo attached');
  });

  it('reports ML downtime, unreadable, oversized and unauthorised uploads distinctly', async () => {
    global.fetch = (async () => { throw new Error('ECONNREFUSED'); }) as typeof fetch;
    expect((await upload(farmer.token, 'x')).status).toBe(503);
    mockMl(422, { detail: 'not a photo' });
    expect((await upload(farmer.token, 'x')).body).toMatchObject({ code: 'PHOTO_UNREADABLE', error: 'not a photo' });
    expect((await upload(farmer.token, 'x'.repeat(10 * 1024 * 1024 + 1))).status).toBe(413);
    expect((await upload(farmer.token, '')).status).toBe(400);
    expect((await upload('bad-token', 'x')).status).toBe(401);
    const lab = await registerAndLogin(`photo_lab_${Date.now()}`, 'QC_LAB');
    expect((await upload(lab.token, 'x')).status).toBe(403);
  });
});

describe('Key revocation', () => {
  it('admin can revoke a key; subsequent events from that key are rejected', async () => {
    const { token: adminTok } = await registerAndLogin(`admin_revoke_${Date.now()}`, 'ADMIN');
    const { token: farmerTok, userId, kp } = await registerAndLogin(`revoke_farmer_${Date.now()}`, 'FARMER');

    // Revoke the key
    const revokeRes = await request(app)
      .post('/api/v1/auth/revoke-key')
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ userId, reason: 'key compromise test' });
    expect(revokeRes.status).toBe(200);

    // Attempt ingest with revoked key
    const payload = {
      stage: 'COLLECTION',
      batchId: `revoked-batch-${Date.now()}`,
      actorId: 'revoke_farmer',
      timestamp: nowIso(),
      species: 'Withania somnifera',
      mass_kg: 5,
      harvest_method: 'cultivated',
      geo: { lat: 27.0, lng: 74.5, accuracy_m: 5, captured_at: nowIso(), device_mock_location_flag: false },
    };
    const env = await signPayload(payload, kp.privateKey, kp.publicKey);
    const ingestRes = await request(app)
      .post('/api/v1/ingest')
      .set('Authorization', `Bearer ${farmerTok}`)
      .send({ payload: env.payload, eventHash: env.eventHash, signature: env.signature, signerPublicKey: env.signerPublicKey });

    // Should be rejected — key is revoked before event timestamp
    expect([401, 403]).toContain(ingestRes.status);
  });
});

describe('Analytics', () => {
  let adminToken: string;
  let farmerToken: string;

  beforeAll(async () => {
    ({ token: adminToken } = await registerAndLogin(`admin_analytics_${Date.now()}`, 'ADMIN'));
    ({ token: farmerToken } = await registerAndLogin(`farmer_analytics_${Date.now()}`, 'FARMER'));
  });

  it('GET /analytics/overview returns counts (admin)', async () => {
    const res = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.overview).toBeDefined();
    expect(typeof res.body.overview.totalBatches).toBe('number');
  });

  it('farmer gets own scoped analytics overview (200)', async () => {
    const res = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.overview).toBeDefined();
    expect(res.body.farmer).toBeDefined();
    expect(typeof res.body.farmer.myIncentiveINR).toBe('number');
  });
});
