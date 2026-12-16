/**
 * JWT authentication middleware.
 * Verifies Bearer token and attaches decoded payload to req.user.
 */
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JwtPayload } from '@ayuverify/schemas';
import { sqlite } from '../db/client';

export const JWT_SECRET = process.env['JWT_SECRET'] ?? 'ayuverify-dev-secret-change-in-prod';
export const JWT_EXPIRES_IN = '8h';

export interface AuthRequest extends Request {
  user?: JwtPayload;
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const auth = req.headers['authorization'];
  if (!auth?.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Missing or invalid Authorization header' });
    return;
  }

  const token = auth.slice(7);
  let payload: JwtPayload;
  try {
    payload = jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    res.status(401).json({ ok: false, error: 'Token invalid or expired' });
    return;
  }

  // A token stays cryptographically valid after its user is deleted (e.g. after a
  // database reset). Reject it here, or later writes referencing the user id fail.
  const exists = sqlite.prepare('SELECT 1 FROM users WHERE id = ?').get(payload.sub);
  if (!exists) {
    res.status(401).json({ ok: false, code: 'USER_NOT_FOUND', error: 'Your account no longer exists — please sign out and log in again' });
    return;
  }

  req.user = payload;
  next();
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ ok: false, error: 'Unauthenticated' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        ok: false,
        error: `Role ${req.user.role} is not allowed. Required: ${roles.join(' | ')}`,
      });
      return;
    }
    next();
  };
}
