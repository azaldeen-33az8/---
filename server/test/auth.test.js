// Login, the 2-device rule, bans, admin actions and the Vercel gate. Real Postgres, own database.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import pg from 'pg';
import supertest from 'supertest';
import { migrate } from '../../db/migrate.js';
import middleware, { cleanPath, isProtected } from '../../middleware.js';
import { createApp } from '../src/app.js';
import { ensureAdmin } from '../src/auth/admin.js';
import { passSecret, signPass, verifyPass } from '../src/auth/pass.js';
import { createPool } from '../src/db.js';

const ADMIN_URL = process.env.DATABASE_URL || 'postgresql://alfarabi:alfarabi@localhost:5432/alfarabi';
const DB = 'alfarabi_auth_test';
const URL_ = (() => { const u = new URL(ADMIN_URL); u.pathname = `/${DB}`; return u.toString(); })();
const SECRET = 'x'.repeat(40);
const FIRST = 'first-password'; const ADMIN_PW = 'admin-password-2';
let pool; let app; let admin; let sara;

const browser = () => supertest.agent(app); // one agent = one device (keeps its cookies)
const login = (b, username, password) => b.post('/api/auth/login').send({ username, password });
const code = (res, status, c) => { assert.equal(res.status, status, JSON.stringify(res.body)); assert.equal(res.body.error.code, c); };
const row = async (id) => (await admin.get('/api/admin/users')).body.find((u) => u.id === id);

before(async () => {
  const c = new pg.Client({ connectionString: ADMIN_URL });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await c.query(`CREATE DATABASE ${DB}`);
  await c.end();
  await migrate({ connectionString: URL_, log() {} });
  pool = createPool(URL_);
  app = createApp(pool, { secret: SECRET });
});
after(() => pool.end());

beforeEach(async () => {
  await pool.query('TRUNCATE users, auth_events RESTART IDENTITY CASCADE');
  await ensureAdmin(pool, { username: 'AZ-Aldeen', password: FIRST, log() {} });
  admin = browser();
  await login(admin, 'AZ-Aldeen', FIRST);
  await admin.post('/api/auth/password').send({ current: FIRST, next: ADMIN_PW });
  sara = (await admin.post('/api/admin/users').send({ username: 'sara', name: 'Sara' })).body;
});

describe('login', () => {
  test('content, admin pages and the student list are closed without a login', async () => {
    for (const u of ['/api/classes', '/api/classes/logic', '/files/logic/x.pdf', '/api/auth/me', '/api/admin/users']) code(await browser().get(u), 401, 'LOGIN_REQUIRED');
    code(await browser().post('/api/quiz/1/check').send({ choice: 0 }), 401, 'LOGIN_REQUIRED');
  });

  test('the first password must be replaced before anything opens', async () => {
    const b = browser();
    const res = await login(b, 'SARA', sara.password); // names ignore upper/lower case
    assert.deepEqual(res.body, { username: 'sara', name: 'Sara', role: 'student', mustChange: true });
    assert.ok(!res.headers['set-cookie'].some((c) => /^az_pass=[^;]/.test(c)));
    for (const c of res.headers['set-cookie']) assert.match(c, /HttpOnly; SameSite=Lax/);
    code(await b.get('/api/classes'), 403, 'CHANGE_PASSWORD');
    code(await b.post('/api/auth/password').send({ current: sara.password, next: 'short' }), 400, 'PASSWORD_SHORT');
    code(await b.post('/api/auth/password').send({ current: 'nope', next: 'long-enough' }), 403, 'WRONG_PASSWORD');
    assert.equal((await b.post('/api/auth/password').send({ current: sara.password, next: 'long-enough' })).status, 200);
    assert.equal((await b.get('/api/classes')).status, 200);
    code(await b.get('/api/admin/users'), 403, 'ADMIN_ONLY');
    await b.post('/api/auth/logout');
    code(await b.get('/api/auth/me'), 401, 'LOGIN_REQUIRED');
  });

  test('wrong name and wrong password look the same; guessing is stopped', async () => {
    const b = browser();
    const a = await login(b, 'nobody', 'x'); const w = await login(b, 'sara', 'x');
    code(w, 401, 'WRONG_LOGIN'); assert.deepEqual(a.body, w.body);
    for (let i = 0; i < 4; i++) await login(b, 'sara', 'x');
    code(await login(b, 'sara', sara.password), 429, 'TOO_MANY_TRIES');
  });

  test('requests from other websites are refused; passwords are not stored readable', async () => {
    code(await browser().post('/api/auth/login').set('Origin', 'https://evil.example').send({ username: 'sara', password: sara.password }), 403, 'BAD_ORIGIN');
    const { rows } = await pool.query('SELECT password_hash FROM users');
    for (const r of rows) assert.match(r.password_hash, /^scrypt\$/);
  });
});

describe('device rule', () => {
  test('2 devices work, the 3rd is blocked without a ban, the 4th bans until the admin unbans', async () => {
    const [d1, d2, d3, d4] = [browser(), browser(), browser(), browser()];
    assert.equal((await login(d1, 'sara', sara.password)).status, 200);
    assert.equal((await login(d2, 'sara', sara.password)).status, 200);
    for (let i = 0; i < 3; i++) code(await login(d3, 'sara', sara.password), 403, 'DEVICE_BLOCKED'); // retrying never bans
    assert.equal((await d1.get('/api/auth/me')).status, 200);
    code(await login(d4, 'sara', sara.password), 403, 'BANNED');
    code(await d1.get('/api/auth/me'), 401, 'LOGIN_REQUIRED');
    code(await login(d1, 'sara', sara.password), 403, 'BANNED');
    assert.equal((await row(sara.id)).banReason, 'devices');
    await admin.post(`/api/admin/users/${sara.id}/unban`);
    assert.equal((await login(d1, 'sara', sara.password)).status, 200);
    code(await login(d3, 'sara', sara.password), 403, 'DEVICE_BLOCKED'); // a fresh warning
  });

  test('a wrong password on new devices never blocks or bans', async () => {
    for (let i = 0; i < 4; i++) code(await login(browser(), 'sara', 'x'), 401, 'WRONG_LOGIN');
    assert.equal((await row(sara.id)).devices.length, 0);
  });

  test('devices logging in at the same moment cannot pass the limit', async () => {
    await Promise.all(Array.from({ length: 3 }, () => login(browser(), 'sara', sara.password)));
    assert.equal((await row(sara.id)).devices.filter((d) => d.status === 'approved').length, 2);
  });

  test('the admin has no device limit and cannot be banned', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await login(browser(), 'az-aldeen', ADMIN_PW)).status, 200);
    const me = (await admin.get('/api/admin/users')).body.find((u) => u.role === 'admin');
    for (const a of ['ban', 'delete', 'password']) code(await admin.post(`/api/admin/users/${me.id}/${a}`), 403, 'ADMIN_PROTECTED');
    await assert.rejects(pool.query(`UPDATE users SET status = 'banned' WHERE role = 'admin'`));
  });

  test('requests: extra, swap, refuse', async () => {
    const [d1, d2, d3, d4] = [browser(), browser(), browser(), browser()];
    await login(d1, 'sara', sara.password); await login(d2, 'sara', sara.password); await login(d3, 'sara', sara.password);
    const ask = (d) => d.post('/api/auth/device-request').send({ username: 'sara', password: sara.password, reason: 'new phone' });
    assert.equal((await ask(d3)).status, 200); await ask(d3);
    let u = await row(sara.id);
    assert.equal(u.requests.length, 1); assert.equal(u.requests[0].reason, 'new phone');
    await admin.post(`/api/admin/users/${sara.id}/requests/${u.requests[0].id}`).send({ action: 'extra' });
    assert.equal((await login(d3, 'sara', sara.password)).status, 200);

    code(await login(d4, 'sara', sara.password), 403, 'DEVICE_BLOCKED'); await ask(d4);
    u = await row(sara.id);
    const url = `/api/admin/users/${sara.id}/requests/${u.requests[0].id}`;
    code(await admin.post(url).send({ action: 'swap' }), 400, 'BAD_REQUEST');
    await admin.post(url).send({ action: 'swap', removeDeviceId: u.devices[0].id });
    assert.equal((await login(d4, 'sara', sara.password)).status, 200);
    code(await d1.get('/api/auth/me'), 401, 'LOGIN_REQUIRED'); // the replaced device is logged out
    u = await row(sara.id);
    assert.equal(u.devices.length, 3); assert.equal(u.deviceLimit, 3);

    code(await login(d1, 'sara', sara.password), 403, 'DEVICE_BLOCKED'); await ask(d1);
    u = await row(sara.id);
    await admin.post(`/api/admin/users/${sara.id}/requests/${u.requests[0].id}`).send({ action: 'refuse' });
    code(await login(d1, 'sara', sara.password), 403, 'DEVICE_BLOCKED');
    await admin.post(`/api/admin/users/${sara.id}/devices/${u.devices.find((d) => d.status === 'approved').id}/remove`);
    assert.equal((await login(d1, 'sara', sara.password)).status, 200); // a place became free
  });
});

describe('admin', () => {
  test('import a class list; duplicates and bad rows are reported', async () => {
    const res = await admin.post('/api/admin/users/import').send({ rows: [
      { name: 'علي حسن', username: 'علي.حسن' }, { name: 'Omar', username: 'omar', password: 'given-password' }, { name: 'Again', username: 'OMAR' }, { name: 'x', username: '' }] });
    assert.deepEqual(res.body.map((r) => r.error || 'ok'), ['ok', 'ok', 'EXISTS', 'BAD_USERNAME']);
    assert.equal((await login(browser(), 'علي.حسن', res.body[0].password)).status, 200);
    assert.equal((await login(browser(), 'omar', 'given-password')).status, 200);
    assert.ok(!JSON.stringify((await admin.get('/api/admin/users')).body).includes('scrypt'));
  });

  test('reset password logs the student out; delete removes the account', async () => {
    const b = browser(); await login(b, 'sara', sara.password);
    const { password } = (await admin.post(`/api/admin/users/${sara.id}/password`)).body;
    code(await b.get('/api/auth/me'), 401, 'LOGIN_REQUIRED');
    assert.equal((await login(b, 'sara', password)).status, 200);
    await admin.post(`/api/admin/users/${sara.id}/delete`);
    code(await login(b, 'sara', password), 401, 'WRONG_LOGIN');
    assert.ok((await admin.get('/api/admin/events')).body.some((e) => e.kind === 'user_deleted'));
  });
});

describe('Vercel gate', () => {
  const go = (path, cookie) => middleware(new Request(`https://site.test${path}`, { headers: cookie ? { cookie } : {} }));
  before(() => { process.env.AUTH_SECRET = SECRET; });

  test('lesson data, files and videos need a valid pass; pages stay open', async () => {
    const pass = await signPass({ id: 1, role: 'student' }, SECRET);
    for (const p of ['/api/classes.json', '/api/answers/3.json', '/files/logic/a.pdf', '/video/logic/02.html', '/video/logic/audio/02/en-01.mp3',
      '/api/%63lasses.json', '//files/logic/a.pdf', '/%2Ffiles/logic/a.pdf', '/x/..%2ffiles/a.pdf', '/FILES/a.pdf', '/api/auth/..%2f..%2ffiles/a.pdf', '/%25%36%36iles/a.pdf', '/files%5ca.pdf', '/%zz']) {
      assert.equal((await go(p)).status, 401, p);
      assert.equal(await go(p, `az_pass=${pass}`), undefined, p);
    }
    for (const p of ['/', '/login', '/class/logic', '/_expo/static/a.js', '/api/auth/login', '/api/admin/users']) assert.equal(await go(p), undefined, p);
  });

  test('forged, changed and expired passes fail; a missing secret closes the site', async () => {
    const pass = await signPass({ id: 1, role: 'student' }, SECRET);
    const [b, s] = pass.split('.');
    const other = await signPass({ id: 1, role: 'admin' }, 'y'.repeat(40));
    for (const bad of ['', 'a.b', b, `${b}.`, `${other.split('.')[0]}.${s}`, other]) assert.equal(await verifyPass(bad, SECRET), null);
    assert.equal(await verifyPass(pass, SECRET, Date.now() + 11 * 60_000), null);
    delete process.env.AUTH_SECRET;
    const db = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://u:long-random-password@host/db'; // Vercel without AUTH_SECRET: the key comes from the database address
    const fromDb = await signPass({ id: 1, role: 'student' }, passSecret(process.env));
    assert.equal(await go('/files/a.pdf', `az_pass=${fromDb}`), undefined);
    assert.equal((await go('/files/a.pdf', `az_pass=${pass}`)).status, 401);
    delete process.env.DATABASE_URL;
    assert.equal((await go('/files/a.pdf', `az_pass=${pass}`)).status, 503);
    process.env.AUTH_SECRET = SECRET;
    if (db) process.env.DATABASE_URL = db;
    assert.equal(isProtected(cleanPath('/apix')), false);
    assert.equal(isProtected(cleanPath('/api/questions/1')), false); // checked by the server itself
    assert.equal(isProtected(cleanPath('/api/questionsx')), true);
  });
});
