// Creates the first admin account. Runs after migrations; does nothing once an admin exists.
//   ADMIN_INITIAL_PASSWORD=... npm run db:admin
import { pathToFileURL } from 'node:url';
import { createPool } from '../db.js';
import { hashPassword } from './password.js';

export async function ensureAdmin(pool, { username = process.env.ADMIN_USERNAME || 'AZ-Aldeen', password = process.env.ADMIN_INITIAL_PASSWORD, log = console.log } = {}) {
  const { rows } = await pool.query(`SELECT 1 FROM users WHERE role = 'admin' LIMIT 1`);
  if (rows.length) return false;
  if (!password) {
    log('admin: no admin account yet. Set ADMIN_INITIAL_PASSWORD and run this again.');
    return false;
  }
  await pool.query(
    `INSERT INTO users (username, display_name, role, password_hash, must_change) VALUES ($1, $1, 'admin', $2, true) ON CONFLICT DO NOTHING`,
    [username, await hashPassword(password)],
  );
  log(`admin: created "${username}" (must choose a new password at first login)`);
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createPool();
  ensureAdmin(pool).catch((e) => { console.error(`admin: ERROR ${e.message}`); process.exitCode = 1; }).finally(() => pool.end());
}
