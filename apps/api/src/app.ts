/**
 * Express application factory.
 * Separated from index.ts so tests can import the app without starting the server.
 */
import './asyncErrors'; // must run before the routers below are built
import express from 'express';
import cors from 'cors';
import authRouter     from './routes/auth';
import ingestRouter   from './routes/ingest';
import batchesRouter  from './routes/batches';
import smsRouter      from './routes/sms';
import streamRouter   from './routes/stream';
import analyticsRouter from './routes/analytics';
import serialsRouter  from './routes/serials';
import imagesRouter   from './routes/images';

export function createApp() {
  const app = express();

  app.use(cors());
  // Before express.json: photos are raw bytes with their own, larger limit
  app.use('/api/v1/images',    imagesRouter);
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/health', (_req, res) => res.json({ ok: true, service: 'ayuverify-api' }));

  // Routes
  app.use('/api/v1/auth',      authRouter);
  app.use('/api/v1/ingest',    ingestRouter);
  app.use('/api/v1/batches',   batchesRouter);
  app.use('/api/v1/sms',       smsRouter);
  app.use('/api/v1/events',    streamRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/serials',   serialsRouter);
  // Consumer verify (public, no auth)
  app.use('/api/v1/verify',    serialsRouter);

  // 404
  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: 'Route not found' });
  });

  // Global error handler
  app.use((err: Error & { status?: number; expose?: boolean }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    // Body-parser errors (malformed JSON, body too large) are the client's fault, not a 500
    if (err.expose && err.status && err.status >= 400 && err.status < 500) {
      res.status(err.status).json({
        ok: false,
        error: err.status === 413 ? 'Upload is too large' : 'Malformed request body',
      });
      return;
    }
    console.error(err);
    res.status(500).json({ ok: false, error: 'Internal server error' });
  });

  return app;
}
