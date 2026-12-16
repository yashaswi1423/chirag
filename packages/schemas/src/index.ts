/**
 * @ayuverify/schemas
 *
 * All shared Zod schemas for AyuVerify v2.
 * Import from this package in apps/api, apps/web, and apps/mobile.
 */

// Common primitives
export {
  isoDateTime,
  nonEmptyString,
  sha256Hash,
  base64String,
  StageSchema,
  RoleSchema,
  ROLE_STAGE_MAP,
} from './common.js';
export type { Stage, Role } from './common.js';

// Event payloads
export {
  GeoLocationSchema,
  SensorReadingsSchema,
  CollectionPayloadSchema,
  ProcessingPayloadSchema,
  QCTestingPayloadSchema,
  PackagingPayloadSchema,
  EventPayloadSchema,
  IngestEnvelopeSchema,
} from './events.js';
export type {
  GeoLocation,
  SensorReadings,
  CollectionPayload,
  ProcessingPayload,
  QCTestingPayload,
  PackagingPayload,
  EventPayload,
  IngestEnvelope,
} from './events.js';

// Auth
export {
  RegisterUserSchema,
  LoginSchema,
  JwtPayloadSchema,
  RevokeKeySchema,
} from './auth.js';
export type {
  RegisterUser,
  Login,
  JwtPayload,
  RevokeKey,
} from './auth.js';

// Sustainability & geo
export {
  SustainabilityScoreSchema,
  IncentiveLedgerEntrySchema,
  GeoCheckResultSchema,
} from './sustainability.js';
export type {
  SustainabilityScore,
  IncentiveLedgerEntry,
  GeoCheckResult,
} from './sustainability.js';

// API request/response
export {
  IngestResponseSchema,
  BatchSummarySchema,
  FhirEntrySchema,
  FhirBundleSchema,
  RecallBatchSchema,
  UnitSerialSchema,
  SmsInboundSchema,
  ApiErrorSchema,
} from './api.js';
export type {
  IngestResponse,
  BatchSummary,
  FhirEntry,
  FhirBundle,
  RecallBatch,
  UnitSerial,
  SmsInbound,
  ApiError,
} from './api.js';
