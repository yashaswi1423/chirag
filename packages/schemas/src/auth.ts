/**
 * auth.ts — Zod schemas for authentication and key registration
 */
import { z } from 'zod';
import { nonEmptyString, base64String, RoleSchema, isoDateTime } from './common.js';

// ---------------------------------------------------------------------------
// User registration
// ---------------------------------------------------------------------------
export const RegisterUserSchema = z.object({
  username: nonEmptyString.max(64),
  password: z.string().min(8).max(128),
  role: RoleSchema,
  /** Ed25519 public key (base64, 32 bytes) */
  publicKey: base64String,
  /** Human-readable display name */
  displayName: nonEmptyString.max(128).optional(),
});
export type RegisterUser = z.infer<typeof RegisterUserSchema>;

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------
export const LoginSchema = z.object({
  username: nonEmptyString,
  password: z.string().min(1),
  /** Optional device Ed25519 public key (base64) — sent by mobile to atomically register key on login */
  devicePublicKey: z.string().min(32).optional(),
});
export type Login = z.infer<typeof LoginSchema>;

// ---------------------------------------------------------------------------
// JWT payload (what we embed in the token)
// ---------------------------------------------------------------------------
export const JwtPayloadSchema = z.object({
  sub: nonEmptyString,   // userId
  username: nonEmptyString,
  role: RoleSchema,
  publicKeyId: nonEmptyString,
  iat: z.number(),
  exp: z.number(),
});
export type JwtPayload = z.infer<typeof JwtPayloadSchema>;

// ---------------------------------------------------------------------------
// Key revocation request (admin only)
// ---------------------------------------------------------------------------
export const RevokeKeySchema = z.object({
  userId: nonEmptyString,
  reason: nonEmptyString.max(256),
  revokedAt: isoDateTime.optional(), // defaults to now on server
});
export type RevokeKey = z.infer<typeof RevokeKeySchema>;
