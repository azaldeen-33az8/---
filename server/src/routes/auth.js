import { Router } from 'express';
import { asyncHandler } from '../errors.js';
import { clearLogin, deviceToken, requireUser, sessionToken, setPass, setSession } from '../auth/http.js';
import { changePassword, login, requestDevice, sha } from '../auth/service.js';

const publicUser = (u) => ({ username: u.username, name: u.display_name || u.username, role: u.role, mustChange: u.must_change });
const input = (req, res) => ({
  username: req.body?.username, password: req.body?.password, reason: req.body?.reason,
  deviceToken: deviceToken(req, res), ip: req.ip || null, userAgent: String(req.headers['user-agent'] || '').slice(0, 400),
});

export default function authRouter(pool, secret) {
  const r = Router();
  r.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  r.post('/login', asyncHandler(async (req, res) => {
    const { user, session } = await login(pool, input(req, res));
    setSession(req, res, session);
    await setPass(req, res, user, secret);
    res.json(publicUser(user));
  }));

  r.post('/device-request', asyncHandler(async (req, res) => {
    await requestDevice(pool, input(req, res));
    res.json({ ok: true });
  }));

  const signedIn = requireUser(pool, { allowMustChange: true });

  // The app calls this on start and every few minutes; it also renews the pass.
  r.get('/me', signedIn, asyncHandler(async (req, res) => {
    await setPass(req, res, req.user, secret);
    res.json(publicUser(req.user));
  }));

  r.post('/password', signedIn, asyncHandler(async (req, res) => {
    await changePassword(pool, req.user, sessionToken(req), { current: req.body?.current, next: req.body?.next });
    const user = { ...req.user, must_change: false };
    await setPass(req, res, user, secret);
    res.json(publicUser(user));
  }));

  r.post('/logout', asyncHandler(async (req, res) => {
    const t = sessionToken(req);
    if (t) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [sha(t)]);
    clearLogin(req, res);
    res.json({ ok: true });
  }));
  return r;
}
