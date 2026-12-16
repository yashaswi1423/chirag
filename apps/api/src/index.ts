/**
 * AyuVerify API server entry point.
 * Runs migrations, then starts Express on PORT (default 3001).
 */
import { runMigrations } from './db/migrate';
import { createApp } from './app';

const PORT = Number(process.env['PORT'] ?? 3001);

runMigrations();
console.log('✓ Database migrations complete');

const app = createApp();

app.listen(PORT, () => {
  console.log(`AyuVerify API listening on http://localhost:${PORT}`);
  console.log('  POST /api/v1/auth/register');
  console.log('  POST /api/v1/auth/login');
  console.log('  POST /api/v1/ingest');
  console.log('  GET  /api/v1/batches/:id/bundle');
  console.log('  GET  /api/v1/events/stream  (SSE)');
});
