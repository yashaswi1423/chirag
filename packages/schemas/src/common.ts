/**
 * common.ts — reusable Zod primitives shared across all schemas
 */
import { z } from 'zod';

/** ISO 8601 datetime string */
export const isoDateTime = z.string().datetime({ offset: true });

/** Non-empty trimmed string */
export const nonEmptyString = z.string().trim().min(1);

/** SHA-256 hex hash — exactly 64 lowercase hex chars */
export const sha256Hash = z
  .string()
  .length(64)
  .regex(/^[0-9a-f]{64}$/, 'Must be 64 lowercase hex chars');

/** Base64 string (standard, may include padding) */
export const base64String = z
  .string()
  .regex(/^[A-Za-z0-9+/]+=*$/, 'Must be valid base64');

/** Supply-chain stage values */
export const StageSchema = z.enum([
  'COLLECTION',
  'PROCESSING',
  'QC_TESTING',
  'PACKAGING',
]);
export type Stage = z.infer<typeof StageSchema>;

/** Actor roles — maps 1-to-1 with allowed stages */
export const RoleSchema = z.enum([
  'FARMER',
  'PROCESSOR',
  'QC_LAB',
  'MANUFACTURER',
  'ADMIN',
  'REGULATOR',
  'CONSUMER',
]);
export type Role = z.infer<typeof RoleSchema>;

/** Map role → allowed stage */
export const ROLE_STAGE_MAP: Record<string, Stage> = {
  FARMER: 'COLLECTION',
  PROCESSOR: 'PROCESSING',
  QC_LAB: 'QC_TESTING',
  MANUFACTURER: 'PACKAGING',
};
