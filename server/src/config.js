import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://alfarabi:alfarabi@localhost:5432/alfarabi';

export const PORT = Number(process.env.PORT) || 4000;

// SPEC: CONTENT_DIR defaults to ../content (relative to server/). A relative env value is
// resolved against server/ as well, so it means the same thing however the server is launched.
export const CONTENT_DIR = path.resolve(SERVER_DIR, process.env.CONTENT_DIR || '../content');
