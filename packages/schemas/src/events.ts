/**
 * events.ts — Zod schemas for each supply-chain event payload.
 *
 * These are the objects that get canonicalised, hashed, and signed.
 * The API validates incoming envelopes against these schemas before
 * running signature verification.
 */
import { z } from 'zod';
import { isoDateTime, nonEmptyString, sha256Hash, base64String, StageSchema } from './common.js';

// ---------------------------------------------------------------------------
// Geo-location (included in COLLECTION events)
// ---------------------------------------------------------------------------
export const GeoLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy_m: z.number().nonnegative(),
  captured_at: isoDateTime,
  /** True if the device reported a mocked/simulated location. */
  device_mock_location_flag: z.boolean(),
});
export type GeoLocation = z.infer<typeof GeoLocationSchema>;

// ---------------------------------------------------------------------------
// IoT sensor readings [SIMULATED]
// ---------------------------------------------------------------------------
export const SensorReadingsSchema = z
  .object({
    temp_celsius: z.number().optional(),
    humidity_pct: z.number().min(0).max(100).optional(),
    /** Always "simulated" in the prototype */
    source: z.literal('simulated'),
  })
  .optional();
export type SensorReadings = z.infer<typeof SensorReadingsSchema>;

// ---------------------------------------------------------------------------
// COLLECTION event payload
// ---------------------------------------------------------------------------
export const CollectionPayloadSchema = z.object({
  stage: z.literal('COLLECTION'),
  batchId: nonEmptyString,
  actorId: nonEmptyString,
  timestamp: isoDateTime,
  eventId: z.string().optional(),
  species: nonEmptyString,
  /** Harvest mass in kilograms */
  mass_kg: z.number().positive(),
  /** e.g. "wild_collection" | "cultivated" | "organic_cultivated" */
  harvest_method: nonEmptyString,
  geo: GeoLocationSchema,
  sensor: SensorReadingsSchema,
  notes: z.string().optional(),
  // --- Mobile app fields (part of the signed payload) ---
  /** Harvest state: fresh / shade_dried / cleaned */
  harvest_state: z.string().optional(),
  /** SHA-256 commitment hash computed on-device at capture time */
  geo_commitment_hash: sha256Hash.optional(),
  /** SHA-256 of the harvest photo bytes; must match a passed /images/verify check */
  image_sha256: sha256Hash.optional(),
  /** Eco-practice checklist answers from the wizard */
  eco_practices: z.record(z.unknown()).optional(),
  /** Client-side provisional sustainability score (server recomputes) */
  sustainability_score_client: z.number().min(0).max(100).optional(),
}).passthrough();
export type CollectionPayload = z.infer<typeof CollectionPayloadSchema>;

// ---------------------------------------------------------------------------
// PROCESSING event payload
// ---------------------------------------------------------------------------
export const ProcessingPayloadSchema = z.object({
  stage: z.literal('PROCESSING'),
  batchId: nonEmptyString,
  actorId: nonEmptyString,
  timestamp: isoDateTime,
  eventId: z.string().optional(),
  /** Hash of the COLLECTION event this batch originated from */
  prevEventHash: sha256Hash,
  process_type: nonEmptyString, // e.g. "drying", "grinding", "extraction"
  input_mass_kg: z.number().positive(),
  output_mass_kg: z.number().positive(),
  moisture_pct: z.number().min(0).max(100),
  facility_id: nonEmptyString,
  notes: z.string().optional(),
}).passthrough();
export type ProcessingPayload = z.infer<typeof ProcessingPayloadSchema>;

// ---------------------------------------------------------------------------
// QC_TESTING event payload
// ---------------------------------------------------------------------------
export const QCTestingPayloadSchema = z.object({
  stage: z.literal('QC_TESTING'),
  batchId: nonEmptyString,
  actorId: nonEmptyString,
  timestamp: isoDateTime,
  eventId: z.string().optional(),
  prevEventHash: sha256Hash,
  lab_id: nonEmptyString,
  purity_pct: z.number().min(0).max(100),
  moisture_pct: z.number().min(0).max(100),
  heavy_metal_flag: z.boolean(),
  pesticide_flag: z.boolean(),
  microbial_flag: z.boolean(),
  certificate_ref: nonEmptyString,
  notes: z.string().optional(),
}).passthrough();
export type QCTestingPayload = z.infer<typeof QCTestingPayloadSchema>;

// ---------------------------------------------------------------------------
// PACKAGING event payload
// ---------------------------------------------------------------------------
export const PackagingPayloadSchema = z.object({
  stage: z.literal('PACKAGING'),
  batchId: nonEmptyString,
  actorId: nonEmptyString,
  timestamp: isoDateTime,
  eventId: z.string().optional(),
  prevEventHash: sha256Hash,
  product_name: nonEmptyString,
  unit_count: z.number().int().positive(),
  unit_weight_g: z.number().positive(),
  expiry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD'),
  notes: z.string().optional(),
}).passthrough();
export type PackagingPayload = z.infer<typeof PackagingPayloadSchema>;

// ---------------------------------------------------------------------------
// Union of all event payloads
// ---------------------------------------------------------------------------
export const EventPayloadSchema = z.discriminatedUnion('stage', [
  CollectionPayloadSchema,
  ProcessingPayloadSchema,
  QCTestingPayloadSchema,
  PackagingPayloadSchema,
]);
export type EventPayload = z.infer<typeof EventPayloadSchema>;

// ---------------------------------------------------------------------------
// Signed envelope submitted to the API
// ---------------------------------------------------------------------------
export const IngestEnvelopeSchema = z.object({
  payload: EventPayloadSchema,
  eventHash: sha256Hash,
  signature: base64String,
  signerPublicKey: base64String,
});
export type IngestEnvelope = z.infer<typeof IngestEnvelopeSchema>;

// Discriminated by stage
export const StageFromPayload = StageSchema;
