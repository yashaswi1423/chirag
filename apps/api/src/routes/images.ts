/**
 * POST /api/v1/images/verify — FARMER only.
 *
 * Body: the raw photo bytes (not JSON). Optional ?batchId= so that re-checking a
 * photo already attached to that same batch is not reported as a duplicate.
 * Replies 200 with the verdict for any readable photo, plant or not.
 */
import express, { Router } from 'express';
import { authenticate, requireRole, type AuthRequest } from '../middleware/auth';
import { checkPhoto } from '../services/photoCheck';

const router = Router();

router.post(
  '/verify',
  authenticate,
  requireRole('FARMER'),
  express.raw({ type: () => true, limit: '10mb' }),
  async (req: AuthRequest, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ ok: false, error: 'No photo received', code: 'NO_PHOTO' });
      return;
    }
    const batchId = typeof req.query['batchId'] === 'string' ? req.query['batchId'] : undefined;
    const outcome = await checkPhoto(req.body, req.user!.sub, batchId);
    if (!outcome.ok) {
      res.status(outcome.reason === 'UNREADABLE' ? 422 : 503)
        .json({ ok: false, error: outcome.error, code: `PHOTO_${outcome.reason}` });
      return;
    }
    res.json({ ok: true, ...outcome.verdict });
  },
);

export default router;
