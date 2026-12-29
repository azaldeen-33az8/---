import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { passSecret } from './auth/pass.js';

export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://alfarabi:alfarabi@localhost:5432/alfarabi';

export const PORT = Number(process.env.PORT) || 4000;

// SPEC: CONTENT_DIR defaults to ../content (relative to server/). A relative env value is
// resolved against server/ as well, so it means the same thing however the server is launched.
export const CONTENT_DIR = path.resolve(SERVER_DIR, process.env.CONTENT_DIR || '../content');

const production = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

// Signs the login pass. Must be set (32+ characters) in production, except on Vercel (see passSecret).
export const AUTH_SECRET = (process.env.VERCEL ? passSecret(process.env) : process.env.AUTH_SECRET) || (production ? '' : 'local-development-secret-not-for-production');

// Web origins that may call the API from another address, comma separated.
export const CORS_ORIGINS = (process.env.CORS_ORIGINS || 'http://localhost:8080,http://localhost:8081').split(',').map((s) => s.trim()).filter(Boolean);

// Set to 1 behind a proxy that sets X-Forwarded-For (always on at Vercel), so IP addresses and https are read correctly.
export const TRUST_PROXY = process.env.VERCEL || process.env.TRUST_PROXY === '1' ? 1 : false;
