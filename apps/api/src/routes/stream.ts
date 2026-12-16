/**
 * Server-Sent Events stream endpoint.
 * GET /api/v1/events/stream
 *
 * Clients connect here to receive real-time push events:
 *   event: event_ingested   — new supply-chain event accepted
 *   event: incentive_credited — incentive ledger entry created
 *   event: batch_recalled    — batch marked RECALLED
 */
import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { authenticate, AuthRequest } from '../middleware/auth';
import { sseBroker } from '../services/sse';

const router = Router();

router.get('/stream', authenticate, (req: AuthRequest, res) => {
  const clientId = uuid();
  sseBroker.addClient(clientId, res, req.user?.sub);
});

export default router;
