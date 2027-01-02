// "Ask me": privacy between students, the daily limit, unread counts and closing. Real Postgres, own database.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import pg from 'pg';
import supertest from 'supertest';
import { migrate } from '../../db/migrate.js';
import { createApp } from '../src/app.js';
import { ensureAdmin } from '../src/auth/admin.js';
import { createPool } from '../src/db.js';

const ADMIN_URL = process.env.DATABASE_URL || 'postgresql://alfarabi:alfarabi@localhost:5432/alfarabi';
const DB = 'alfarabi_questions_test';
const URL_ = (() => { const u = new URL(ADMIN_URL); u.pathname = `/${DB}`; return u.toString(); })();
let pool; let app; let admin; let sara; let omar;

const code = (res, status, c) => { assert.equal(res.status, status, JSON.stringify(res.body)); assert.equal(res.body.error.code, c); };
const unread = async (b) => (await b.get('/api/questions/unread')).body.count;
const ask = (b, text, more = { classSlug: 'logic', chapter: 1 }) => b.post('/api/questions').send({ text, ...more });

async function enter(username, first, own) {
  const b = supertest.agent(app);
  await b.post('/api/auth/login').send({ username, password: first });
  assert.equal((await b.post('/api/auth/password').send({ current: first, next: own })).status, 200);
  return b;
}

before(async () => {
  const c = new pg.Client({ connectionString: ADMIN_URL });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await c.query(`CREATE DATABASE ${DB}`);
  await c.end();
  await migrate({ connectionString: URL_, log() {} });
  pool = createPool(URL_);
  app = createApp(pool, { secret: 'x'.repeat(40) });
});
after(() => pool.end());

beforeEach(async () => {
  await pool.query('TRUNCATE users, auth_events RESTART IDENTITY CASCADE');
  await ensureAdmin(pool, { username: 'AZ-Aldeen', password: 'first-password', log() {} });
  admin = await enter('AZ-Aldeen', 'first-password', 'admin-password-2');
  const add = async (username) => enter(username, (await admin.post('/api/admin/users').send({ username, name: username })).body.password, `${username}-password`);
  sara = await add('sara');
  omar = await add('omar');
});

test('closed without a login', async () => {
  for (const u of ['/api/questions', '/api/questions/unread', '/api/questions/1']) code(await supertest(app).get(u), 401, 'LOGIN_REQUIRED');
  code(await supertest(app).post('/api/questions').send({ text: 'x' }), 401, 'LOGIN_REQUIRED');
});

test('a conversation in both directions, with unread counts', async () => {
  const res = await ask(sara, '  ما معنى CPU؟ ', { classSlug: 'computer-fundamentals', chapter: 1 });
  assert.equal(res.status, 201);
  const { id } = res.body;
  assert.equal(await unread(admin), 1);
  assert.equal(await unread(sara), 0);
  const [item] = (await admin.get('/api/questions')).body.items;
  assert.equal(item.username, 'sara');
  assert.equal((await admin.get(`/api/questions/${id}`)).body.username, 'sara');
  assert.deepEqual([item.name, item.text, item.classSlug, item.chapter, item.answered, item.unread], ['sara', 'ما معنى CPU؟', 'computer-fundamentals', 1, false, true]);

  let q = (await admin.get(`/api/questions/${id}`)).body;
  await admin.post(`/api/questions/${id}/seen`).send({ upTo: q.messages.at(-1).id });
  assert.equal(await unread(admin), 0);

  assert.equal((await admin.post(`/api/questions/${id}/messages`).send({ text: 'المعالج' })).status, 201);
  assert.equal(await unread(sara), 1);
  assert.equal(await unread(omar), 0);
  assert.equal((await sara.get('/api/questions')).body.items[0].last, 'المعالج');
  q = (await sara.get(`/api/questions/${id}`)).body;
  assert.deepEqual(q.messages.map((m) => [m.fromAdmin, m.text]), [[false, 'ما معنى CPU؟'], [true, 'المعالج']]);
  await sara.post(`/api/questions/${id}/seen`).send({ upTo: q.messages.at(-1).id });
  assert.equal(await unread(sara), 0);

  assert.equal((await sara.post(`/api/questions/${id}/messages`).send({ text: 'شكراً' })).status, 201);
  assert.equal(await unread(admin), 1);
});

test('a student can never reach another student\'s conversation', async () => {
  const { id } = (await ask(sara, 'private')).body;
  assert.deepEqual((await omar.get('/api/questions')).body.items, []);
  code(await omar.get(`/api/questions/${id}`), 404, 'NOT_FOUND');
  code(await omar.post(`/api/questions/${id}/messages`).send({ text: 'x' }), 404, 'NOT_FOUND');
  code(await omar.post(`/api/questions/${id}/seen`).send({ upTo: 1 }), 404, 'NOT_FOUND');
  code(await omar.post(`/api/questions/${id}/status`).send({ status: 'closed' }), 403, 'ADMIN_ONLY');
  code(await sara.post(`/api/questions/${id}/status`).send({ status: 'open' }), 403, 'ADMIN_ONLY');
});

test('10 new questions a day for each student, also when sent at the same time', async () => {
  const all = await Promise.all(Array.from({ length: 13 }, (_, i) => ask(sara, `q${i}`)));
  assert.equal(all.filter((r) => r.status === 201).length, 10);
  code(all.find((r) => r.status !== 201), 429, 'QUESTION_LIMIT');
  assert.equal((await sara.get('/api/questions')).body.leftToday, 0);
  assert.equal((await omar.get('/api/questions')).body.leftToday, 10);
  const { id } = all.find((r) => r.status === 201).body;
  assert.equal((await sara.post(`/api/questions/${id}/messages`).send({ text: 'replies still work' })).status, 201);
  await pool.query(`UPDATE questions SET created_at = created_at - interval '1 day'`);
  assert.equal((await ask(sara, 'tomorrow')).status, 201);
});

test('closing stops replies until the admin opens it again', async () => {
  const { id } = (await ask(sara, 'x')).body;
  assert.equal((await admin.post(`/api/questions/${id}/status`).send({ status: 'closed' })).status, 200);
  code(await sara.post(`/api/questions/${id}/messages`).send({ text: 'x' }), 409, 'QUESTION_CLOSED');
  await admin.post(`/api/questions/${id}/status`).send({ status: 'open' });
  assert.equal((await sara.post(`/api/questions/${id}/messages`).send({ text: 'x' })).status, 201);
});

test('a rejected question tells the student, takes no replies and still counts toward the day', async () => {
  const { id } = (await ask(sara, 'who won the match?')).body;
  assert.equal((await admin.post(`/api/questions/${id}/status`).send({ status: 'rejected' })).status, 200);
  assert.equal(await unread(sara), 1);
  const list = (await sara.get('/api/questions')).body;
  assert.deepEqual([list.items[0].status, list.items[0].unread, list.leftToday], ['rejected', true, 9]);
  code(await sara.post(`/api/questions/${id}/messages`).send({ text: 'x' }), 409, 'QUESTION_CLOSED');
  const q = (await sara.get(`/api/questions/${id}`)).body;
  await sara.post(`/api/questions/${id}/seen`).send({ upTo: q.messages.at(-1).id });
  assert.equal(await unread(sara), 0);
  await admin.post(`/api/questions/${id}/status`).send({ status: 'open' });
  assert.equal(await unread(sara), 0);
  assert.equal((await sara.post(`/api/questions/${id}/messages`).send({ text: 'x' })).status, 201);
});

test('bad input is refused', async () => {
  code(await ask(sara, 'x', {}), 400, 'LECTURE_REQUIRED');
  code(await admin.post(`/api/questions/${(await ask(sara, 'x')).body.id}/status`).send({ status: 'gone' }), 400, 'BAD_REQUEST');
  code(await ask(sara, '   '), 400, 'EMPTY_TEXT');
  code(await ask(sara, { a: 1 }), 400, 'EMPTY_TEXT');
  code(await ask(sara, 'x'.repeat(2001)), 400, 'TEXT_LONG');
  code(await ask(sara, 'x', { classSlug: 'Bad Slug', chapter: 1 }), 400, 'INVALID_PARAM');
  code(await ask(sara, 'x', { classSlug: 'logic' }), 400, 'LECTURE_REQUIRED');
  code(await ask(admin, 'x'), 403, 'STUDENTS_ONLY');
});
