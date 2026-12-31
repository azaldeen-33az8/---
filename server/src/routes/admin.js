import { Router } from 'express';
import { asyncHandler, badRequest, HttpError, notFound, parsePositiveInt } from '../errors.js';
import { requireUser } from '../auth/http.js';
import { hashPassword, makePassword } from '../auth/password.js';
import { logEvent, MIN_PASSWORD, tx, USERNAME_RE } from '../auth/service.js';

const MAX_IMPORT = 50; // per request: hashing is slow on purpose; the app sends a class list in parts
const str = (v) => (v == null ? '' : String(v)).normalize('NFKC').trim();

async function addStudent(db, row) {
  const username = str(row?.username);
  const name = str(row?.name).slice(0, 120) || username;
  const given = str(row?.password);
  if (!USERNAME_RE.test(username)) return { username, name, error: 'BAD_USERNAME' };
  if (given && given.length < MIN_PASSWORD) return { username, name, error: 'PASSWORD_SHORT' };
  const password = given || makePassword();
  const { rows: [u] } = await db.query(
    `INSERT INTO users (username, display_name, password_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`,
    [username, name, await hashPassword(password)]);
  if (!u) return { username, name, error: 'EXISTS' };
  await logEvent(db, 'user_created', { userId: u.id, username });
  return { id: u.id, username, name, password }; // the only time a password is ever sent back
}

export default function adminRouter(pool) {
  const r = Router();
  r.use(requireUser(pool, { admin: true }));

  /** Loads the student and locks the row. Admin accounts are never changed here. */
  const onStudent = (fn) => asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'user id');
    const out = await tx(pool, async (c) => {
      const { rows: [u] } = await c.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [id]);
      if (!u) throw notFound('Student not found');
      if (u.role === 'admin') throw new HttpError(403, 'ADMIN_PROTECTED', 'Admin accounts cannot be changed here');
      return fn(c, u, req);
    });
    res.json(out || { ok: true });
  });

  r.get('/users', asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`
      SELECT u.id, u.username, u.display_name AS name, u.role, u.status, u.ban_reason AS "banReason", u.device_limit AS "deviceLimit",
             u.phone, u.study_group AS "group", u.profile_done AS "profileDone", u.must_change AS "mustChange", u.last_login_at AS "lastLogin",
             COALESCE((SELECT json_agg(json_build_object('id', d.id, 'label', d.label, 'status', d.status, 'ip', d.last_ip,
                         'firstSeen', d.first_seen, 'lastSeen', d.last_seen) ORDER BY d.first_seen) FROM devices d WHERE d.user_id = u.id), '[]') AS devices,
             COALESCE((SELECT json_agg(json_build_object('id', q.id, 'deviceId', q.device_id, 'reason', q.reason, 'at', q.created_at) ORDER BY q.created_at)
                         FROM device_requests q WHERE q.user_id = u.id AND q.status = 'pending'), '[]') AS requests
        FROM users u ORDER BY (u.role = 'admin') DESC, lower(u.display_name), u.id`);
    res.json(rows);
  }));

  r.get('/events', asyncHandler(async (req, res) => {
    const { rows } = await pool.query('SELECT id, username, kind, ip, device, at FROM auth_events ORDER BY id DESC LIMIT 200');
    res.json(rows);
  }));

  r.post('/users', asyncHandler(async (req, res) => {
    const out = await addStudent(pool, req.body);
    if (out.error) throw new HttpError(out.error === 'EXISTS' ? 409 : 400, out.error, 'The student could not be added');
    res.status(201).json(out);
  }));

  r.post('/users/import', asyncHandler(async (req, res) => {
    const rows = req.body?.rows;
    if (!Array.isArray(rows) || !rows.length || rows.length > MAX_IMPORT) throw badRequest(`Send 1 to ${MAX_IMPORT} rows`);
    const out = [];
    for (const row of rows) out.push(await addStudent(pool, row));
    res.json(out);
  }));

  r.post('/users/:id/password', onStudent(async (c, u) => {
    const password = makePassword();
    await c.query('UPDATE users SET password_hash = $2, must_change = true WHERE id = $1', [u.id, await hashPassword(password)]);
    await c.query('DELETE FROM sessions WHERE user_id = $1', [u.id]);
    await logEvent(c, 'password_reset', { userId: u.id, username: u.username });
    return { username: u.username, name: u.display_name, password };
  }));

  r.post('/users/:id/ban', onStudent(async (c, u) => {
    await c.query(`UPDATE users SET status = 'banned', ban_reason = 'admin' WHERE id = $1`, [u.id]);
    await c.query('DELETE FROM sessions WHERE user_id = $1', [u.id]);
    await logEvent(c, 'banned', { userId: u.id, username: u.username });
  }));

  // Unbanning also forgets blocked devices, so the student gets a fresh warning before any new ban.
  r.post('/users/:id/unban', onStudent(async (c, u) => {
    await c.query(`UPDATE users SET status = 'active', ban_reason = NULL WHERE id = $1`, [u.id]);
    await c.query(`DELETE FROM devices WHERE user_id = $1 AND status = 'blocked'`, [u.id]);
    await logEvent(c, 'unbanned', { userId: u.id, username: u.username });
  }));

  r.post('/users/:id/devices/:deviceId/remove', onStudent(async (c, u, req) => {
    const d = await c.query('DELETE FROM devices WHERE id = $1 AND user_id = $2 RETURNING label', [parsePositiveInt(req.params.deviceId, 'device id'), u.id]);
    if (!d.rowCount) throw notFound('Device not found');
    await logEvent(c, 'device_removed', { userId: u.id, username: u.username, device: d.rows[0].label });
  }));

  // { action: 'extra' } one more device | { action: 'swap', removeDeviceId } replace one | { action: 'refuse' }
  r.post('/users/:id/requests/:requestId', onStudent(async (c, u, req) => {
    const { rows: [q] } = await c.query(`SELECT * FROM device_requests WHERE id = $1 AND user_id = $2 AND status = 'pending'`,
      [parsePositiveInt(req.params.requestId, 'request id'), u.id]);
    if (!q) throw notFound('Request not found');
    const { action, removeDeviceId } = req.body || {};
    if (action === 'swap') {
      const d = await c.query(`DELETE FROM devices WHERE id = $1 AND user_id = $2 AND status = 'approved'`, [Number.isInteger(removeDeviceId) ? removeDeviceId : 0, u.id]);
      if (!d.rowCount) throw badRequest('Choose the device to replace');
    } else if (action === 'extra') {
      await c.query('UPDATE users SET device_limit = LEAST(device_limit + 1, 50) WHERE id = $1', [u.id]);
    } else if (action !== 'refuse') throw badRequest('Unknown action');
    const yes = action !== 'refuse';
    if (yes) await c.query(`UPDATE devices SET status = 'approved' WHERE id = $1`, [q.device_id]);
    await c.query(`UPDATE device_requests SET status = $2, decided_at = now() WHERE id = $1`, [q.id, yes ? 'approved' : 'refused']);
    await logEvent(c, yes ? 'device_approved' : 'device_refused', { userId: u.id, username: u.username });
  }));

  r.post('/users/:id/delete', onStudent(async (c, u) => {
    await c.query('DELETE FROM users WHERE id = $1', [u.id]);
    await logEvent(c, 'user_deleted', { username: u.username });
  }));
  return r;
}
