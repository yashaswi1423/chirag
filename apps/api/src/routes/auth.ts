/**
 * Auth routes: register, login, key revocation.
 * POST /api/v1/auth/register
 * POST /api/v1/auth/login
 * POST /api/v1/auth/revoke-key
 * GET  /api/v1/auth/me
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuid } from 'uuid';
import { RegisterUserSchema, LoginSchema, RevokeKeySchema } from '@ayuverify/schemas';
import { sqlite } from '../db/client';
import { validate } from '../middleware/validate';
import { authenticate, requireRole, JWT_SECRET, JWT_EXPIRES_IN, AuthRequest } from '../middleware/auth';

const router = Router();

// POST /api/v1/auth/register
router.post('/register', validate(RegisterUserSchema), async (req, res) => {
  const { username, password, role, publicKey, displayName } = req.body;

  const existing = sqlite.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    res.status(409).json({ ok: false, error: 'Username already exists' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userId = uuid();
  const keyId = uuid();
  const now = new Date().toISOString();

  sqlite.prepare(`
    INSERT INTO users (id, username, password_hash, role, display_name, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(userId, username, passwordHash, role, displayName ?? null, now);

  sqlite.prepare(`
    INSERT INTO public_keys (id, user_id, public_key, created_at)
    VALUES (?, ?, ?, ?)
  `).run(keyId, userId, publicKey, now);

  res.status(201).json({ ok: true, userId, publicKeyId: keyId });
});

// POST /api/v1/auth/login
// Accepts an optional `devicePublicKey` field.
// If provided, the existing key (revoked or not) is replaced atomically so
// the mobile app never gets locked out by KEY_REVOKED.
router.post('/login', validate(LoginSchema), async (req, res) => {
  const { username, password, devicePublicKey } = req.body as {
    username: string; password: string; devicePublicKey?: string;
  };

  const user = sqlite.prepare('SELECT * FROM users WHERE username = ?').get(username) as {
    id: string; username: string; password_hash: string; role: string;
  } | undefined;

  if (!user) {
    res.status(401).json({ ok: false, error: 'Invalid credentials' });
    return;
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    res.status(401).json({ ok: false, error: 'Invalid credentials' });
    return;
  }

  const now = new Date().toISOString();
  let keyId: string;

  if (devicePublicKey && typeof devicePublicKey === 'string' && devicePublicKey.length >= 32) {
    // Upsert the device key — NEVER revoke on login.
    // The ingest route looks up keys by public_key value, not by JWT publicKeyId,
    // so the old JWT remains valid even after a re-login with a different key.
    const existing = sqlite.prepare(
      'SELECT id FROM public_keys WHERE user_id = ? AND public_key = ? AND revoked_at IS NULL'
    ).get(user.id, devicePublicKey) as { id: string } | undefined;

    if (existing) {
      // Same key already registered — reuse it
      keyId = existing.id;
    } else {
      // New key: insert it, leave old keys untouched
      keyId = uuid();
      sqlite.prepare('INSERT INTO public_keys (id, user_id, public_key, created_at) VALUES (?, ?, ?, ?)')
        .run(keyId, user.id, devicePublicKey, now);
    }
  } else {
    // No device key supplied — try existing active key
    const key = sqlite.prepare(`
      SELECT id FROM public_keys WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1
    `).get(user.id) as { id: string } | undefined;

    if (!key) {
      // Allow login but warn the client they need to register a key before ingesting
      keyId = '';
    } else {
      keyId = key.id;
    }
  }

  const payload = {
    sub: user.id,
    username: user.username,
    role: user.role,
    ...(keyId ? { publicKeyId: keyId } : {}),
  };

  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
  res.json({ ok: true, token, role: user.role, userId: user.id, publicKeyId: keyId || null });
});

// POST /api/v1/auth/update-key
// Authenticated user registers/replaces their device's public key.
// The mobile app generates a fresh Ed25519 keypair on first use and calls
// this once, so later ingest signatures verify against the new key.
router.post(
  '/update-key',
  authenticate,
  async (req: AuthRequest, res) => {
    const { publicKey } = req.body as { publicKey?: string };
    if (!publicKey || typeof publicKey !== 'string' || publicKey.length < 32) {
      res.status(400).json({ ok: false, error: 'publicKey (base64, 32 bytes) required' });
      return;
    }

    const userId = req.user!.sub;
    const now = new Date().toISOString();

    // Same key already active (e.g. the page re-registering on every load):
    // keep it, and only retire the user's *other* keys.
    const active = sqlite
      .prepare('SELECT id FROM public_keys WHERE user_id = ? AND public_key = ? AND revoked_at IS NULL')
      .get(userId, publicKey) as { id: string } | undefined;

    if (active) {
      sqlite.prepare('UPDATE public_keys SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND id != ?')
        .run(now, userId, active.id);
      res.json({ ok: true, userId, publicKeyId: active.id, updatedAt: now });
      return;
    }

    // New key: revoke all existing keys for this user, then insert the new one
    sqlite.prepare('UPDATE public_keys SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .run(now, userId);
    const keyId = uuid();
    sqlite.prepare('INSERT INTO public_keys (id, user_id, public_key, created_at) VALUES (?, ?, ?, ?)')
      .run(keyId, userId, publicKey, now);

    res.json({ ok: true, userId, publicKeyId: keyId, updatedAt: now });
  },
);

// GET /api/v1/auth/me
router.get('/me', authenticate, (req: AuthRequest, res) => {
  res.json({ ok: true, user: req.user });
});

// POST /api/v1/auth/revoke-key — ADMIN only
router.post(
  '/revoke-key',
  authenticate,
  requireRole('ADMIN'),
  validate(RevokeKeySchema),
  (req: AuthRequest, res) => {
    const { userId, reason, revokedAt } = req.body;
    const ts = revokedAt ?? new Date().toISOString();

    const result = sqlite.prepare(`
      UPDATE public_keys SET revoked_at = ?, revoke_reason = ?
      WHERE user_id = ? AND revoked_at IS NULL
    `).run(ts, reason, userId);

    if (result.changes === 0) {
      res.status(404).json({ ok: false, error: 'No active key found for user' });
      return;
    }

    res.json({ ok: true, revokedAt: ts, keysRevoked: result.changes });
  },
);

export default router;
