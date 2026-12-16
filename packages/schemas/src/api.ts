/**
 * api.ts — Zod schemas for API request/response shapes.
 */
import { z } from 'zod';
import { nonEmptyString, sha256Hash, base64String, isoDateTime, StageSchema } from './common.js';
import { SustainabilityScoreSchema, GeoCheckResultSchema } from './sustainability.js';

// ---------------------------------------------------------------------------
// Ingest response (returned after a successful event submission)
// ---------------------------------------------------------------------------
export const IngestResponseSchema = z.object({
  ok: z.literal(true),
  eventId: nonEmptyString,
  batchId: nonEmptyString,
  stage: StageSchema,
  eventHash: sha256Hash,
  /** Risk score from ML service (0–1). Shown SEPARATELY from authenticity. */
  risk_score: z.number().min(0).max(1).nullable(),
  risk_flagged: z.boolean(),
  risk_features: z.array(z.string()).optional(),
  geo: GeoCheckResultSchema.optional(),
  sustainability: SustainabilityScoreSchema.optional(),
  warnings: z.array(z.string()),
});
export type IngestResponse = z.infer<typeof IngestResponseSchema>;

// ---------------------------------------------------------------------------
// Batch summary
// ---------------------------------------------------------------------------
export const BatchSummarySchema = z.object({
  batchId: nonEmptyString,
  species: nonEmptyString,
  current_stage: StageSchema,
  status: z.enum(['ACTIVE', 'RECALLED', 'COMPLETE']),
  created_at: isoDateTime,
  sustainability_score: z.number().min(0).max(100).nullable(),
  risk_score: z.number().min(0).max(1).nullable(),
  risk_flagged: z.boolean(),
  recall_reason: z.string().nullable(),
  recalled_at: isoDateTime.nullable(),
});
export type BatchSummary = z.infer<typeof BatchSummarySchema>;

// ---------------------------------------------------------------------------
// FHIR-inspired Bundle entry
// ---------------------------------------------------------------------------
export const FhirEntrySchema = z.object({
  resourceType: z.string(),
  id: nonEmptyString,
  stage: StageSchema,
  timestamp: isoDateTime,
  actorId: nonEmptyString,
  eventHash: sha256Hash,
  signature: base64String,
  signerPublicKeyId: nonEmptyString,
  data: z.record(z.unknown()),
});
export type FhirEntry = z.infer<typeof FhirEntrySchema>;

export const FhirBundleSchema = z.object({
  resourceType: z.literal('Bundle'),
  /** FHIR-inspired, NOT full HL7 compliance */
  _disclaimer: z.literal('FHIR-inspired, not full HL7 FHIR compliance'),
  type: z.literal('collection'),
  batchId: nonEmptyString,
  generated_at: isoDateTime,
  entry: z.array(FhirEntrySchema),
});
export type FhirBundle = z.infer<typeof FhirBundleSchema>;

// ---------------------------------------------------------------------------
// Recall request
// ---------------------------------------------------------------------------
export const RecallBatchSchema = z.object({
  batchId: nonEmptyString,
  reason: nonEmptyString.max(512),
  recalled_at: isoDateTime.optional(),
});
export type RecallBatch = z.infer<typeof RecallBatchSchema>;

// ---------------------------------------------------------------------------
// Unit serial / QR
// ---------------------------------------------------------------------------
export const UnitSerialSchema = z.object({
  batchId: nonEmptyString,
  serial: nonEmptyString,
  qr_data: nonEmptyString,
  created_at: isoDateTime,
});
export type UnitSerial = z.infer<typeof UnitSerialSchema>;

// ---------------------------------------------------------------------------
// SMS inbound (simulated gateway)
// ---------------------------------------------------------------------------
export const SmsInboundSchema = z.object({
  segments: z.array(z.string().min(1)).min(1).max(5),
  /** Sender phone number — simulated */
  from: z.string().optional(),
});
export type SmsInbound = z.infer<typeof SmsInboundSchema>;

// ---------------------------------------------------------------------------
// Standard error response
// ---------------------------------------------------------------------------
export const ApiErrorSchema = z.object({
  ok: z.literal(false),
  error: nonEmptyString,
  code: z.string().optional(),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
