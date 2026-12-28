import { createApp } from './app.js';
import { ensureAdmin } from './auth/admin.js';
import { AUTH_SECRET, CONTENT_DIR, PORT } from './config.js';
import { createPool } from './db.js';

if (AUTH_SECRET.length < 32) {
  console.error('api: set AUTH_SECRET to a random text of at least 32 characters');
  process.exit(1);
}
const pool = createPool();
await ensureAdmin(pool).catch((e) => console.error(`admin: ${e.message}`));
const app = createApp(pool, { contentDir: CONTENT_DIR });

const server = app.listen(PORT, () => {
  console.log(`api: listening on http://localhost:${PORT} (content: ${CONTENT_DIR})`);
});

server.on('error', async (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`api: port ${PORT} is already in use (another API instance?). Stop it, or start this one on a free port: PORT=4100 npm --workspace server start`);
  } else {
    console.error(`api: cannot listen on port ${PORT}: ${err.message}`);
  }
  await pool.end().catch(() => {});
  process.exit(1);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`api: ${signal} received, shutting down`);
  const force = setTimeout(() => {
    console.error('api: forced exit after 10s');
    process.exit(1);
  }, 10_000);
  force.unref();
  server.close(async (err) => {
    try {
      await pool.end();
      console.log('api: closed HTTP server and DB pool');
    } catch (e) {
      console.error(`api: error closing pool: ${e.message}`);
    }
    process.exit(err ? 1 : 0);
  });
  server.closeIdleConnections?.();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
