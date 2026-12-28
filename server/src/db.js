import pg from 'pg';
import { DATABASE_URL } from './config.js';

export function createPool(connectionString = DATABASE_URL) {
  const pool = new pg.Pool({ connectionString, max: process.env.VERCEL ? 3 : 10, idleTimeoutMillis: 30_000 });
  // An idle client erroring (e.g. Postgres restart) must not crash the process.
  pool.on('error', (err) => console.error(`db pool: ${err.message}`));
  return pool;
}
