// Cookies, CSRF check and the "who is this?" middleware.
import { asyncHandler, HttpError } from '../errors.js';
import { PASS_COOKIE, PASS_SECONDS, readCookie, signPass } from './pass.js';
import { SESSION_DAYS, needsProfile, newToken, userForSession } from './service.js';

export const SESSION_COOKIE = 'az_session';
export const DEVICE_COOKIE = 'az_device';
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const opts = (req, seconds) => ({ httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/', maxAge: seconds * 1000 });

export function sessionToken(req) {
  const t = readCookie(req.headers.cookie, SESSION_COOKIE);
  return TOKEN_RE.test(t) ? t : '';
}

/** The browser's permanent device id; created on the first login attempt. */
export function deviceToken(req, res) {
  let t = readCookie(req.headers.cookie, DEVICE_COOKIE);
  if (!TOKEN_RE.test(t)) t = newToken();
  res.cookie(DEVICE_COOKIE, t, opts(req, 400 * 86400));
  return t;
}

export const setSession = (req, res, token) => res.cookie(SESSION_COOKIE, token, opts(req, SESSION_DAYS * 86400));

/** Content opens only after the first password has been replaced and the details are filled in, so no pass before that. */
export async function setPass(req, res, user, secret) {
  if (user.must_change || needsProfile(user)) res.clearCookie(PASS_COOKIE, opts(req, 0));
  else res.cookie(PASS_COOKIE, await signPass(user, secret), opts(req, PASS_SECONDS));
}

export function clearLogin(req, res) {
  const { maxAge, ...o } = opts(req, 0);
  res.clearCookie(SESSION_COOKIE, o);
  res.clearCookie(PASS_COOKIE, o);
}

/** Requests that change something must come from our own pages. */
export const sameOrigin = (allowed) => (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.headers.origin;
  let ok = !origin || allowed.includes(origin);
  if (!ok) {
    try { ok = new URL(origin).host === req.headers.host; } catch { ok = false; }
  }
  return ok ? next() : next(new HttpError(403, 'BAD_ORIGIN', 'Request refused'));
};

export const requireUser = (pool, { admin = false, allowUnfinished = false } = {}) =>
  asyncHandler(async (req, res, next) => {
    const user = await userForSession(pool, sessionToken(req));
    if (!user) throw new HttpError(401, 'LOGIN_REQUIRED', 'Please log in');
    if (user.must_change && !allowUnfinished) throw new HttpError(403, 'CHANGE_PASSWORD', 'Choose a new password first');
    if (needsProfile(user) && !allowUnfinished) throw new HttpError(403, 'PROFILE_NEEDED', 'Fill in your details first');
    if (admin && user.role !== 'admin') throw new HttpError(403, 'ADMIN_ONLY', 'Only the admin can do this');
    req.user = user;
    res.set('Cache-Control', 'private, no-store');
    next();
  });
