// Vercel gate: runs before every request and refuses lesson data, downloads and videos without a valid login pass.
import { PASS_COOKIE, passSecret, readCookie, verifyPass } from './server/src/auth/pass.js';

export const config = { matcher: '/(.*)' };

const refuse = (status, code, message) =>
  new Response(JSON.stringify({ error: { code, message } }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Fully decoded path, so /api/%63lasses or //files cannot slip past. null = refuse. */
export function cleanPath(pathname) {
  let p = pathname;
  try {
    for (let i = 0; i < 5; i++) {
      const next = decodeURIComponent(p);
      if (next === p) return new URL('http://x/' + p.replace(/\\/g, '/').replace(/^\/+/, '').replace(/[?#]/g, '_')).pathname.replace(/\/{2,}/g, '/').toLowerCase();
      p = next;
    }
  } catch { /* malformed escape */ }
  return null;
}

export const isProtected = (path) =>
  path === null || /^\/(files|video)(\/|$)/.test(path) || (/^\/api(\/|$)/.test(path) && !/^\/api\/(auth|admin|questions|server|health)([/.]|$)/.test(path));

export default async function middleware(request) {
  if (!isProtected(cleanPath(new URL(request.url).pathname))) return undefined;
  const secret = passSecret({ AUTH_SECRET: process.env.AUTH_SECRET, DATABASE_URL: process.env.DATABASE_URL });
  if (secret.length < 32) return refuse(503, 'LOGIN_NOT_SET_UP', 'Login is not set up on this site yet');
  const pass = await verifyPass(readCookie(request.headers.get('cookie'), PASS_COOKIE), secret);
  return pass ? undefined : refuse(401, 'LOGIN_REQUIRED', 'Please log in');
}
