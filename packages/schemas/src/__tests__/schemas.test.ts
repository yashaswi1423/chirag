import {
  CollectionPayloadSchema,
  ProcessingPayloadSchema,
  QCTestingPayloadSchema,
  PackagingPayloadSchema,
  IngestEnvelopeSchema,
  RegisterUserSchema,
  LoginSchema,
} from '../index';

const now = new Date().toISOString();
const fakeHash = 'a'.repeat(64);
const fakeBase64 = Buffer.from('x'.repeat(32)).toString('base64');

describe('CollectionPayloadSchema', () => {
  const valid = {
    stage: 'COLLECTION' as const,
    batchId: 'batch-001',
    actorId: 'farmer-1',
    timestamp: now,
    species: 'Withania somnifera',
    mass_kg: 15,
    harvest_method: 'wild_collection',
    geo: {
      lat: 20.5,
      lng: 78.9,
      accuracy_m: 5,
      captured_at: now,
      device_mock_location_flag: false,
    },
  };

  it('accepts a valid collection payload', () => {
    expect(() => CollectionPayloadSchema.parse(valid)).not.toThrow();
  });

  it('rejects negative mass_kg', () => {
    expect(() =>
      CollectionPayloadSchema.parse({ ...valid, mass_kg: -1 }),
    ).toThrow();
  });

  it('rejects invalid lat/lng', () => {
    expect(() =>
      CollectionPayloadSchema.parse({ ...valid, geo: { ...valid.geo, lat: 999 } }),
    ).toThrow();
    expect(() =>
      CollectionPayloadSchema.parse({ ...valid, geo: { ...valid.geo, lng: -999 } }),
    ).toThrow();
  });

  it('rejects missing required geo fields', () => {
    const { geo: _geo, ...noGeo } = valid;
    expect(() => CollectionPayloadSchema.parse(noGeo)).toThrow();
  });
});

describe('ProcessingPayloadSchema', () => {
  const valid = {
    stage: 'PROCESSING' as const,
    batchId: 'batch-001',
    actorId: 'processor-1',
    timestamp: now,
    prevEventHash: fakeHash,
    process_type: 'drying',
    input_mass_kg: 15,
    output_mass_kg: 12,
    moisture_pct: 8,
    facility_id: 'facility-01',
  };

  it('accepts a valid processing payload', () => {
    expect(() => ProcessingPayloadSchema.parse(valid)).not.toThrow();
  });

  it('rejects invalid prevEventHash', () => {
    expect(() =>
      ProcessingPayloadSchema.parse({ ...valid, prevEventHash: 'not-a-hash' }),
    ).toThrow();
  });
});

describe('QCTestingPayloadSchema', () => {
  const valid = {
    stage: 'QC_TESTING' as const,
    batchId: 'batch-001',
    actorId: 'lab-1',
    timestamp: now,
    prevEventHash: fakeHash,
    lab_id: 'lab-01',
    purity_pct: 95,
    moisture_pct: 7,
    heavy_metal_flag: false,
    pesticide_flag: false,
    microbial_flag: false,
    certificate_ref: 'CERT-001',
  };

  it('accepts a valid QC payload', () => {
    expect(() => QCTestingPayloadSchema.parse(valid)).not.toThrow();
  });

  it('rejects purity > 100', () => {
    expect(() =>
      QCTestingPayloadSchema.parse({ ...valid, purity_pct: 101 }),
    ).toThrow();
  });
});

describe('PackagingPayloadSchema', () => {
  const valid = {
    stage: 'PACKAGING' as const,
    batchId: 'batch-001',
    actorId: 'manufacturer-1',
    timestamp: now,
    prevEventHash: fakeHash,
    product_name: 'Ashwagandha Capsules',
    unit_count: 500,
    unit_weight_g: 500,
    expiry_date: '2026-12-31',
  };

  it('accepts a valid packaging payload', () => {
    expect(() => PackagingPayloadSchema.parse(valid)).not.toThrow();
  });

  it('rejects invalid expiry_date format', () => {
    expect(() =>
      PackagingPayloadSchema.parse({ ...valid, expiry_date: '31-12-2026' }),
    ).toThrow();
  });
});

describe('IngestEnvelopeSchema', () => {
  it('accepts a valid envelope', () => {
    const envelope = {
      payload: {
        stage: 'COLLECTION',
        batchId: 'b1',
        actorId: 'f1',
        timestamp: now,
        species: 'Ocimum tenuiflorum',
        mass_kg: 5,
        harvest_method: 'cultivated',
        geo: {
          lat: 19.0,
          lng: 72.8,
          accuracy_m: 10,
          captured_at: now,
          device_mock_location_flag: false,
        },
      },
      eventHash: fakeHash,
      signature: fakeBase64,
      signerPublicKey: fakeBase64,
    };
    expect(() => IngestEnvelopeSchema.parse(envelope)).not.toThrow();
  });
});

describe('RegisterUserSchema', () => {
  it('rejects a password shorter than 8 chars', () => {
    expect(() =>
      RegisterUserSchema.parse({
        username: 'alice',
        password: 'short',
        role: 'FARMER',
        publicKey: fakeBase64,
      }),
    ).toThrow();
  });

  it('rejects an invalid role', () => {
    expect(() =>
      RegisterUserSchema.parse({
        username: 'alice',
        password: 'password123',
        role: 'HACKER',
        publicKey: fakeBase64,
      }),
    ).toThrow();
  });
});

describe('LoginSchema', () => {
  it('requires username and password', () => {
    expect(() => LoginSchema.parse({ username: '' })).toThrow();
    expect(() => LoginSchema.parse({ username: 'alice', password: 'x' })).not.toThrow();
  });
});
