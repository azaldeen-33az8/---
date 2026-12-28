// Login, device limit, bans and sessions. All rules live here; routes only translate HTTP.
import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from '../errors.js';
import { checkPassword, hashPassword } from './password.js';

export const SESSION_DAYS = 30;
export const MIN_PASSWORD = 8;
const TRIES = 5; // wrong passwords for one name from one address per WINDOW
const TRIES_ALL = 50; // ... from all addresses together (ignored on a device the account already uses)
const WINDOW = '15 minutes';

export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

export async function tx(pool, fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export const logEvent = (db, kind, { userId = null, username = '', ip = null, device = null } = {}) =>
  db.query('INSERT INTO auth_events (user_id, username, kind, ip, device) VALUES ($1,$2,$3,$4,$5)', [userId, username.slice(0, 80), kind, ip, device]);

/** "Chrome on Android" from a User-Agent. */
export function deviceLabel(ua = '') {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Unknown device';
  const br = /Edg/.test(ua) ? 'Edge' : /OPR/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return br ? `${br} · ${os}` : os;
}

let dummy; // makes an unknown username take as long as a wrong password
async function verify(pool, { username, password, deviceToken, ip }) {
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password || username.length > 80 || password.length > 200) {
    throw new HttpError(400, 'BAD_LOGIN_FORM', 'Enter your username and password');
  }
  const name = username.trim();
  const { rows: [user] } = await pool.query('SELECT * FROM users WHERE lower(username) = lower($1)', [name]);
  const { rows: [n] } = await pool.query(
    `SELECT count(*) FILTER (WHERE ip IS NOT DISTINCT FROM $2)::int AS here, count(*)::int AS total
       FROM auth_events WHERE kind = 'login_failed' AND lower(username) = lower($1) AND at > now() - interval '${WINDOW}'`, [name, ip]);
  let tooMany = n.here >= TRIES;
  if (!tooMany && n.total >= TRIES_ALL) {
    const known = user && deviceToken && (await pool.query(`SELECT 1 FROM devices WHERE user_id = $1 AND token_hash = $2 AND status = 'approved'`, [user.id, sha(deviceToken)])).rowCount;
    tooMany = !known;
  }
  if (tooMany) throw new HttpError(429, 'TOO_MANY_TRIES', 'Too many wrong passwords. Wait 15 minutes and try again.');
  dummy ??= hashPassword(newToken());
  const ok = await checkPassword(password, user ? user.password_hash : await dummy);
  if (!user || !ok) {
    await logEvent(pool, 'login_failed', { userId: user?.id, username: name, ip });
    throw new HttpError(401, 'WRONG_LOGIN', 'Wrong username or password');
  }
  return user;
}

const banned = () => new HttpError(403, 'BANNED', 'This account is banned. Contact the admin.');

/**
 * Device rule for students: up to device_limit devices are saved automatically. The next one is blocked with a
 * warning (retrying on it changes nothing). Yet another new device bans the account. Admins have no limit.
 */
export async function login(pool, input) {
  const { deviceToken, ip, userAgent } = input;
  const checked = await verify(pool, input);
  const outcome = await tx(pool, async (c) => {
    // The row lock makes simultaneous logins wait, so two devices cannot both take the last place.
    const { rows: [user] } = await c.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [checked.id]);
    if (!user || user.password_hash !== checked.password_hash) return { error: new HttpError(401, 'WRONG_LOGIN', 'Wrong username or password') };
    if (user.status === 'banned') return { error: banned() };
    const label = deviceLabel(userAgent);
    const who = { userId: user.id, username: user.username, ip, device: label };
    const hash = sha(deviceToken);
    let { rows: [device] } = await c.query('SELECT * FROM devices WHERE user_id = $1 AND token_hash = $2', [user.id, hash]);
    if (!device) {
      const { rows: [n] } = await c.query(
        `SELECT count(*) FILTER (WHERE status = 'approved')::int AS ok, count(*) FILTER (WHERE status = 'blocked')::int AS blocked FROM devices WHERE user_id = $1`, [user.id]);
      const free = user.role === 'admin' || n.ok < user.device_limit;
      if (!free && n.blocked > 0) {
        await c.query(`UPDATE users SET status = 'banned', ban_reason = 'devices' WHERE id = $1`, [user.id]);
        await c.query('DELETE FROM sessions WHERE user_id = $1', [user.id]);
        await logEvent(c, 'banned', who);
        return { error: banned() };
      }
      ({ rows: [device] } = await c.query(
        'INSERT INTO devices (user_id, token_hash, label, status, last_ip) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [user.id, hash, label, free ? 'approved' : 'blocked', ip]));
      await logEvent(c, free ? 'device_added' : 'device_blocked', who);
    } else {
      // A blocked device gets in by itself if a place has become free since (the admin removed a device).
      if (device.status === 'blocked') {
        const { rows: [n] } = await c.query(`SELECT count(*)::int AS ok FROM devices WHERE user_id = $1 AND status = 'approved'`, [user.id]);
        if (user.role === 'admin' || n.ok < user.device_limit) {
          device.status = 'approved';
          await c.query(`UPDATE device_requests SET status = 'approved', decided_at = now() WHERE device_id = $1 AND status = 'pending'`, [device.id]);
        }
      }
      await c.query('UPDATE devices SET status = $2, last_seen = now(), last_ip = $3, label = $4 WHERE id = $1', [device.id, device.status, ip, label]);
    }
    if (device.status === 'blocked') {
      return { error: new HttpError(403, 'DEVICE_BLOCKED', 'You already use all your devices. Ask the admin to allow this one. Trying yet another device will ban the account.') };
    }
    const session = newToken();
    await c.query(`INSERT INTO sessions (token_hash, user_id, device_id, expires_at) VALUES ($1,$2,$3, now() + interval '${SESSION_DAYS} days')`, [sha(session), user.id, device.id]);
    await c.query('DELETE FROM sessions WHERE user_id = $1 AND expires_at < now()', [user.id]);
    await c.query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
    await logEvent(c, 'login', who);
    return { user, session };
  });
  // Thrown after COMMIT: a block or a ban must be saved.
  if (outcome.error) throw outcome.error;
  return outcome;
}

export async function requestDevice(pool, input) {
  const user = await verify(pool, input);
  if (user.status === 'banned') throw banned();
  const { rows: [device] } = await pool.query(`SELECT * FROM devices WHERE user_id = $1 AND token_hash = $2 AND status = 'blocked'`, [user.id, sha(input.deviceToken)]);
  if (!device) throw new HttpError(409, 'NOT_BLOCKED', 'This device is not waiting for approval. Log in again.');
  const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 300) : '';
  await pool.query(
    `INSERT INTO device_requests (user_id, device_id, reason) VALUES ($1,$2,$3)
     ON CONFLICT (device_id) WHERE status = 'pending' DO UPDATE SET reason = EXCLUDED.reason`, [user.id, device.id, reason]);
  await logEvent(pool, 'device_requested', { userId: user.id, username: user.username, ip: input.ip, device: device.label });
}

export async function userForSession(pool, token) {
  if (!token) return null;
  const { rows: [u] } = await pool.query(
    `SELECT u.*, s.device_id FROM sessions s JOIN users u ON u.id = s.user_id JOIN devices d ON d.id = s.device_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND u.status = 'active' AND d.status = 'approved'`, [sha(token)]);
  return u || null;
}

export async function changePassword(pool, user, sessionToken, { current, next }) {
  if (typeof current !== 'string' || typeof next !== 'string' || next.length > 200) throw new HttpError(400, 'BAD_REQUEST', 'Enter both passwords');
  if (next.length < MIN_PASSWORD) throw new HttpError(400, 'PASSWORD_SHORT', `Use at least ${MIN_PASSWORD} characters`);
  if (next === current) throw new HttpError(400, 'PASSWORD_SAME', 'Choose a different password');
  if (next.toLowerCase() === user.username.toLowerCase()) throw new HttpError(400, 'PASSWORD_NAME', 'The password cannot be your username');
  if (!(await checkPassword(current, user.password_hash))) throw new HttpError(403, 'WRONG_PASSWORD', 'The current password is wrong');
  const hash = await hashPassword(next);
  await tx(pool, async (c) => {
    await c.query('UPDATE users SET password_hash = $2, must_change = false WHERE id = $1', [user.id, hash]);
    await c.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [user.id, sha(sessionToken)]);
    await logEvent(c, 'password_changed', { userId: user.id, username: user.username });
  });
}
