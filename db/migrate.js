#!/usr/bin/env node
// Applies pending db/migrations/NNN_name.sql files in order, each in its own transaction.
// Tracks applied files in schema_migrations. Safe to run repeatedly.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { DATABASE_URL, DB_DIR } from './config.js';

const MIGRATIONS_DIR = path.join(DB_DIR, 'migrations');
const LOCK_KEY = 4242001; // advisory lock so concurrent migrators (e.g. replicas) don't race

export async function migrate({ connectionString = DATABASE_URL, log = console.log } = {}) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const files = (await fs.readdir(MIGRATIONS_DIR)).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const done = new Set(rows.map((r) => r.name));
    const pending = files.filter((f) => !done.has(f));
    if (pending.length === 0) {
      log(`migrate: up to date (${files.length} migration(s) applied)`);
      return [];
    }
    for (const file of pending) {
      const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        log(`migrate: applied ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`migration ${file} failed: ${err.message}`);
      }
    }
    return pending;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  migrate().catch((err) => {
    console.error(`migrate: ERROR ${err.message}`);
    process.exit(1);
  });
}
