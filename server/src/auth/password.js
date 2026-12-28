import { randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const OPTS = { N: 16384, r: 8, p: 5, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, 32, OPTS);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function checkPassword(password, stored) {
  const [, salt, key] = stored.split('$');
  const want = Buffer.from(key, 'base64');
  const got = await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64'), want.length, OPTS);
  return timingSafeEqual(got, want);
}

// No 0/O, 1/l/I: these get read out and typed on phones.
const CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const makePassword = (n = 10) => Array.from({ length: n }, () => CHARS[randomInt(CHARS.length)]).join('');
