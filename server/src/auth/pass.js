// The "pass": a short-lived signed cookie that proves "this browser is logged in right now".
// The Vercel gate (middleware.js) checks it without a database call. Only Web Crypto is used,
// so the same file runs in Node and at the edge.
export const PASS_COOKIE = 'az_pass';
export const PASS_SECONDS = 10 * 60; // a ban reaches the static files within this time

/**
 * The signing key. Vercel: when AUTH_SECRET is not set, the database address (which holds a long random password) is
 * used, so connecting the database is enough. Whoever knows that address controls the accounts anyway.
 */
export const passSecret = (env) => env.AUTH_SECRET || (env.DATABASE_URL ? `az-pass-v1:${env.DATABASE_URL}` : '');

const enc = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function key(secret) {
  if (!secret || secret.length < 32) throw new Error('AUTH_SECRET must be set to at least 32 characters');
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signPass(user, secret, now = Date.now()) {
  const body = b64(enc.encode(JSON.stringify({ u: user.id, r: user.role, e: Math.floor(now / 1000) + PASS_SECONDS })));
  const sig = await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body));
  return `${body}.${b64(new Uint8Array(sig))}`;
}

/** Returns the payload, or null when the pass is missing, forged or expired. */
export async function verifyPass(token, secret, now = Date.now()) {
  const k = await key(secret);
  try {
    const [body, sig, extra] = String(token || '').split('.');
    if (!body || !sig || extra !== undefined) return null;
    if (!(await crypto.subtle.verify('HMAC', k, unb64(sig), enc.encode(body)))) return null;
    const p = JSON.parse(new TextDecoder().decode(unb64(body)));
    return p.e * 1000 > now ? p : null;
  } catch {
    return null;
  }
}

export function readCookie(header, name) {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}
