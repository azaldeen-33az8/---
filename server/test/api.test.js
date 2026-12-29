// Integration tests: real Postgres (dedicated alfarabi_test DB), real migrations (db/migrate.js),
// fixture content seeded via db/seed.js from a temp content dir.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import pg from 'pg';
import supertest from 'supertest';
import { migrate } from '../../db/migrate.js';
import { seed } from '../../db/seed.js';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import { ensureAdmin } from '../src/auth/admin.js';

const ADMIN_URL = process.env.DATABASE_URL || 'postgresql://alfarabi:alfarabi@localhost:5432/alfarabi';
const TEST_DB = 'alfarabi_test';
const TEST_URL = (() => { const u = new URL(ADMIN_URL); u.pathname = `/${TEST_DB}`; return u.toString(); })();
const quiet = () => {};
const ORIGIN = 'http://localhost:8081';
let cookies = [];
// Every request is made by a logged-in user; login itself is covered in auth.test.js.
const request = (a) => Object.fromEntries(['get', 'post', 'options', 'head'].map((m) => [m, (u) => supertest(a)[m](u).set('Cookie', cookies)]));

const T = (en, ar) => ({ en, ar });
const TF = [T('True', 'صح'), T('False', 'خطأ')];

function chapter(number, slug, extra = {}) {
  return {
    class: 'physics',
    number,
    slug,
    title: T(`Chapter ${number} ${slug}`, `الفصل ${number}`),
    summary: T(`Summary ${number}`, `ملخص ${number}`),
    blocks: [
      { type: 'heading', level: 2, text: T('Intro', 'مقدمة') },
      { type: 'paragraph', text: T('Hello **world**', 'مرحبا **بالعالم**') },
    ],
    quiz: [],
    ...extra,
  };
}

let tmp; let contentDir; let pool; let app;
let q1; let q2; // question ids

before(async () => {
  // fresh test DB
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${TEST_DB}`);
  await admin.end();
  await migrate({ connectionString: TEST_URL, log: quiet });

  // fixture content: physics ch 1 (with quiz + 2 files), ch 2, ch 3; other classes empty
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alfarabi-api-'));
  contentDir = path.join(tmp, 'content');
  const physics = path.join(contentDir, 'physics');
  fs.mkdirSync(path.join(physics, 'files'), { recursive: true });
  const ch1 = chapter(1, 'motion', {
    quiz: [
      {
        type: 'mcq',
        prompt: T('What is 2+2?', 'كم يساوي 2+2؟'),
        options: [T('3', '٣'), T('4', '٤'), T('5', '٥')],
        correct: 1,
        explanation: T('2+2 is 4.', '2+2 تساوي 4.'),
        optionExplanations: [T('3 is too small.', '3 أصغر.'), null, T('5 is too big.', '5 أكبر.')],
      },
      {
        type: 'truefalse',
        prompt: T('The sky is green.', 'السماء خضراء.'),
        options: TF,
        correct: 1,
        explanation: T('The sky is blue.', 'السماء زرقاء.'),
        optionExplanations: [T('It is not green.', 'ليست خضراء.'), null],
      },
    ],
  });
  fs.writeFileSync(path.join(physics, '01-motion.json'), JSON.stringify(ch1));
  fs.writeFileSync(path.join(physics, '02-forces.json'), JSON.stringify(chapter(2, 'forces')));
  fs.writeFileSync(path.join(physics, '03-energy.json'), JSON.stringify(chapter(3, 'energy')));
  fs.writeFileSync(path.join(physics, 'files', '01-motion.pptx'), 'PPTX-BYTES');
  fs.writeFileSync(path.join(physics, 'files', '01-motion-en.pdf'), '%PDF-1.4 fake');
  // a file outside any files/ dir that traversal attempts will target
  fs.writeFileSync(path.join(tmp, 'secret.txt'), 'TOP SECRET');
  fs.writeFileSync(path.join(physics, 'secret.json.bak'), 'NOT DOWNLOADABLE');
  // images for `image` blocks: src is relative to content/<class>/ (images/…, files/…, or plain)
  const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a5c80000000049454e44ae426082', 'hex');
  fs.mkdirSync(path.join(physics, 'images', 'sub'), { recursive: true });
  fs.writeFileSync(path.join(physics, 'images', 'd.png'), PNG);
  fs.writeFileSync(path.join(physics, 'images', 'sub', 'e.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  fs.writeFileSync(path.join(physics, 'files', 'f.png'), PNG);
  fs.writeFileSync(path.join(physics, 'top.jpg'), 'JPEG');

  // fixtures use 0–2 questions to test the API edge cases, so the 30-question authoring rule is relaxed
  await seed({ connectionString: TEST_URL, contentDir, log: quiet, quizRange: null });

  pool = createPool(TEST_URL);
  app = createApp(pool, { contentDir });
  await ensureAdmin(pool, { password: 'test-password-1', log: quiet });
  await pool.query('UPDATE users SET must_change = false');
  const login = await supertest(app).post('/api/auth/login').send({ username: 'AZ-Aldeen', password: 'test-password-1' });
  cookies = login.headers['set-cookie'].map((c) => c.split(';')[0]);
  const { rows } = await pool.query(
    `SELECT q.id FROM quiz_questions q JOIN chapters c ON c.id = q.chapter_id
      WHERE c.slug = 'motion' ORDER BY q.position`,
  );
  [q1, q2] = rows.map((r) => r.id);
});

after(async () => {
  await pool?.end();
  fs.rmSync(tmp, { recursive: true, force: true });
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`);
  await admin.end();
});

const expectError = (res, status, code) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.error.code, code);
  assert.equal(typeof res.body.error.message, 'string');
};

describe('health + CORS', () => {
  test('GET /api/health', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:8081');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { ok: true, db: true });
    assert.equal(res.headers['access-control-allow-origin'], ORIGIN);
  });

  test('health reports db:false with 503 when the DB is unreachable', async () => {
    const bad = createPool('postgresql://alfarabi:alfarabi@localhost:1/none');
    const res = await request(createApp(bad, { contentDir })).get('/api/health');
    await bad.end();
    assert.equal(res.status, 503);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.db, false);
  });

  test('CORS preflight', async () => {
    const res = await request(app).options('/api/quiz/1/check')
      .set('Origin', 'http://localhost:8081')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
    assert.equal(res.status, 204);
    assert.equal(res.headers['access-control-allow-origin'], ORIGIN);
    assert.match(res.headers['access-control-allow-methods'], /POST/);
  });

  test('unknown route → 404 JSON error', async () => {
    expectError(await request(app).get('/api/nope'), 404, 'NOT_FOUND');
  });
});

describe('classes', () => {
  test('GET /api/classes: 7 classes in sort order with chapter counts', async () => {
    const res = await request(app).get('/api/classes');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((c) => c.slug), [
      'logic', 'computer-fundamentals', 'physics', 'mathematics', 'arabic-language', 'human-rights', 'engineering-drawing',
    ]);
    const physics = res.body.find((c) => c.slug === 'physics');
    assert.deepEqual(physics, { slug: 'physics', name: { en: 'Physics', ar: 'الفيزياء' }, icon: 'physics', chapterCount: 3 });
    assert.equal(res.body[0].chapterCount, 0);
  });

  test('GET /api/classes/:slug with chapters, question counts and files', async () => {
    const res = await request(app).get('/api/classes/physics');
    assert.equal(res.status, 200);
    assert.equal(res.body.slug, 'physics');
    assert.deepEqual(res.body.name, { en: 'Physics', ar: 'الفيزياء' });
    assert.equal(res.body.icon, 'physics');
    assert.deepEqual(res.body.chapters.map((c) => c.number), [1, 2, 3]);
    const [c1, c2] = res.body.chapters;
    assert.deepEqual(c1, {
      number: 1,
      slug: 'motion',
      title: { en: 'Chapter 1 motion', ar: 'الفصل 1' },
      summary: { en: 'Summary 1', ar: 'ملخص 1' },
      questionCount: 2,
      files: { pptx: '/files/physics/01-motion.pptx', pdfEn: '/files/physics/01-motion-en.pdf', pdfAr: null },
    });
    assert.equal(c2.questionCount, 0);
    assert.deepEqual(c2.files, { pptx: null, pdfEn: null, pdfAr: null });
  });

  test('GET /api/classes/:slug for an empty class', async () => {
    const res = await request(app).get('/api/classes/logic');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.chapters, []);
  });

  test('unknown class → 404, malformed slug → 400', async () => {
    expectError(await request(app).get('/api/classes/chemistry'), 404, 'NOT_FOUND');
    expectError(await request(app).get('/api/classes/Bad_Slug!'), 400, 'INVALID_PARAM');
  });
});

describe('chapters', () => {
  test('GET chapter 2: full shape with prev/next', async () => {
    const res = await request(app).get('/api/classes/physics/chapters/2');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.class, { slug: 'physics', name: { en: 'Physics', ar: 'الفيزياء' } });
    assert.equal(res.body.number, 2);
    assert.equal(res.body.slug, 'forces');
    assert.deepEqual(res.body.title, { en: 'Chapter 2 forces', ar: 'الفصل 2' });
    assert.deepEqual(res.body.summary, { en: 'Summary 2', ar: 'ملخص 2' });
    assert.equal(res.body.blocks.length, 2);
    assert.deepEqual(res.body.blocks[0], { type: 'heading', level: 2, text: { en: 'Intro', ar: 'مقدمة' } });
    assert.deepEqual(res.body.files, { pptx: null, pdfEn: null, pdfAr: null });
    assert.deepEqual(res.body.prev, { number: 1, title: { en: 'Chapter 1 motion', ar: 'الفصل 1' } });
    assert.deepEqual(res.body.next, { number: 3, title: { en: 'Chapter 3 energy', ar: 'الفصل 3' } });
    assert.equal(res.body.quiz, undefined);
  });

  test('first chapter has prev null and files; last has next null', async () => {
    const first = await request(app).get('/api/classes/physics/chapters/1');
    assert.equal(first.body.prev, null);
    assert.equal(first.body.files.pptx, '/files/physics/01-motion.pptx');
    const last = await request(app).get('/api/classes/physics/chapters/3');
    assert.equal(last.body.next, null);
    assert.equal(last.body.prev.number, 2);
  });

  test('unknown chapter/class → 404; bad number → 400', async () => {
    expectError(await request(app).get('/api/classes/physics/chapters/9'), 404, 'NOT_FOUND');
    expectError(await request(app).get('/api/classes/chemistry/chapters/1'), 404, 'NOT_FOUND');
    for (const bad of ['abc', '0', '-1', '1.5', '01x', '99999999999']) {
      expectError(await request(app).get(`/api/classes/physics/chapters/${bad}`), 400, 'INVALID_PARAM');
    }
  });
});

describe('quiz', () => {
  test('GET quiz returns questions without answers', async () => {
    const res = await request(app).get('/api/classes/physics/chapters/1/quiz');
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 2);
    assert.deepEqual(res.body[0], {
      id: q1,
      type: 'mcq',
      prompt: { en: 'What is 2+2?', ar: 'كم يساوي 2+2؟' },
      options: [{ en: '3', ar: '٣' }, { en: '4', ar: '٤' }, { en: '5', ar: '٥' }],
    });
    assert.equal(res.body[1].type, 'truefalse');
    for (const q of res.body) assert.deepEqual(Object.keys(q).sort(), ['id', 'options', 'prompt', 'type']);
    const raw = JSON.stringify(res.body);
    for (const leak of ['correct', 'explanation', 'is 4', 'too small', 'blue']) assert.ok(!raw.includes(leak), `leaked "${leak}"`);
  });

  test('GET quiz of a chapter without questions → []; unknown chapter → 404', async () => {
    const res = await request(app).get('/api/classes/physics/chapters/2/quiz');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, []);
    expectError(await request(app).get('/api/classes/physics/chapters/9/quiz'), 404, 'NOT_FOUND');
  });

  test('check: correct answer', async () => {
    const res = await request(app).post(`/api/quiz/${q1}/check`).send({ choice: 1 });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      correct: true, correctIndex: 1, explanation: { en: '2+2 is 4.', ar: '2+2 تساوي 4.' }, chosenExplanation: null,
    });
  });

  test('check: incorrect answer returns why the chosen option is wrong', async () => {
    const res = await request(app).post(`/api/quiz/${q1}/check`).send({ choice: 2 });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      correct: false, correctIndex: 1, explanation: { en: '2+2 is 4.', ar: '2+2 تساوي 4.' },
      chosenExplanation: { en: '5 is too big.', ar: '5 أكبر.' },
    });
    const tf = await request(app).post(`/api/quiz/${q2}/check`).send({ choice: 0 });
    assert.equal(tf.body.correct, false);
    assert.deepEqual(tf.body.chosenExplanation, { en: 'It is not green.', ar: 'ليست خضراء.' });
  });

  test('check: invalid choice → 400', async () => {
    for (const body of [{}, { choice: 3 }, { choice: -1 }, { choice: 1.5 }, { choice: '1' }, { choice: null }, { pick: 1 }]) {
      expectError(await request(app).post(`/api/quiz/${q1}/check`).send(body), 400, 'INVALID_CHOICE');
    }
    expectError(await request(app).post(`/api/quiz/${q2}/check`).send({ choice: 2 }), 400, 'INVALID_CHOICE');
    const badJson = await request(app).post(`/api/quiz/${q1}/check`).set('Content-Type', 'application/json').send('{"choice":');
    expectError(badJson, 400, 'INVALID_JSON');
  });

  test('check: unknown question → 404; bad id → 400', async () => {
    expectError(await request(app).post('/api/quiz/999999/check').send({ choice: 0 }), 404, 'NOT_FOUND');
    expectError(await request(app).post('/api/quiz/abc/check').send({ choice: 0 }), 400, 'INVALID_PARAM');
  });
});

describe('files', () => {
  test('download pptx and pdf as attachments', async () => {
    const res = await request(app).get('/files/physics/01-motion.pptx').set('Origin', ORIGIN).buffer(true).parse((r, cb) => {
      const chunks = []; r.on('data', (c) => chunks.push(c)); r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    assert.equal(res.status, 200);
    assert.match(res.headers['content-disposition'], /^attachment; filename="01-motion\.pptx"/);
    assert.equal(res.headers['content-type'], 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    assert.equal(res.body.toString(), 'PPTX-BYTES');
    assert.equal(res.headers['access-control-allow-origin'], ORIGIN);
    assert.match(res.headers['access-control-expose-headers'], /Content-Disposition/);

    const pdf = await request(app).get('/files/physics/01-motion-en.pdf');
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers['content-type'], /^application\/pdf/);
    assert.match(pdf.headers['content-disposition'], /attachment; filename="01-motion-en\.pdf"/);
  });

  test('missing file → 404', async () => {
    expectError(await request(app).get('/files/physics/01-motion-ar.pdf'), 404, 'NOT_FOUND');
    expectError(await request(app).get('/files/chemistry/x.pdf'), 404, 'NOT_FOUND');
  });

  test('image block sources are served inline (images/x.png, files/x.png, x.png)', async () => {
    for (const [url, type] of [
      ['/files/physics/images/d.png', 'image/png'],
      ['/files/physics/images%2Fd.png', 'image/png'],
      ['/files/physics/images/sub/e.svg', 'image/svg+xml'],
      ['/files/physics/f.png', 'image/png'],
      ['/files/physics/top.jpg', 'image/jpeg'],
    ]) {
      const res = await request(app).get(url).set('Origin', ORIGIN);
      assert.equal(res.status, 200, url);
      assert.equal(res.headers['content-type'].split(';')[0], type, url);
      assert.match(res.headers['content-disposition'], /^inline/, url);
      assert.equal(res.headers['access-control-allow-origin'], ORIGIN);
    }
    const svg = await request(app).get('/files/physics/images/sub/e.svg');
    assert.match(svg.headers['content-security-policy'], /default-src 'none'/);
    expectError(await request(app).get('/files/physics/images/nope.png'), 404, 'NOT_FOUND');
    // only images fall back to content/<class>/: chapter JSON and other files are never served
    expectError(await request(app).get('/files/physics/01-motion.json'), 404, 'NOT_FOUND');
    expectError(await request(app).get('/files/physics/secret.json.bak'), 404, 'NOT_FOUND');
    // nested downloads inside files/ are not images and other classes are not reachable
    expectError(await request(app).get('/files/chemistry/images/d.png'), 404, 'NOT_FOUND');
  });

  test('path traversal attempts never leak files', async () => {
    const attempts = [
      '/files/physics/..%2F..%2Fsecret.txt',
      '/files/physics/%2E%2E%2Fsecret.json.bak',
      '/files/physics/..%5Csecret.json.bak',
      '/files/..%2F..%2F/secret.txt',
      '/files/physics/.%2E',
      '/files/physics/..',
      '/files/physics/../../secret.txt',
      '/files/physics/files/../01-motion.json',
      '/files/physics/%2Fetc%2Fpasswd',
      '/files/physics/01-motion.pptx%00.txt',
      '/files/physics/images/../../secret.txt',
      '/files/physics/images/..%2F..%2Fsecret.txt',
      '/files/physics/images/.hidden.png',
      '/files/physics//d.png',
    ];
    for (const url of attempts) {
      const res = await request(app).get(url);
      assert.ok([400, 404].includes(res.status), `${url} → ${res.status}`);
      assert.ok(res.body?.error?.code, `${url} → JSON error`);
      const text = res.text || '';
      assert.ok(!text.includes('TOP SECRET') && !text.includes('NOT DOWNLOADABLE') && !text.includes('root:'), `${url} leaked`);
    }
    // a symlink inside files/ pointing outside content/ is not followed
    fs.symlinkSync(path.join(tmp, 'secret.txt'), path.join(contentDir, 'physics', 'files', 'link.pdf'));
    const link = await request(app).get('/files/physics/link.pdf');
    assert.equal(link.status, 404);
    assert.ok(!link.text.includes('TOP SECRET'));
    // same for an image symlink outside files/
    fs.symlinkSync(path.join(tmp, 'secret.txt'), path.join(contentDir, 'physics', 'images', 'link.png'));
    const imgLink = await request(app).get('/files/physics/images/link.png');
    assert.equal(imgLink.status, 404);
    assert.ok(!(imgLink.text || '').includes('TOP SECRET'));
  });
});
