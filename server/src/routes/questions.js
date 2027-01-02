// "Ask me": a student sees only their own conversations; the admin sees and answers all of them.
import { Router } from 'express';
import { requireUser } from '../auth/http.js';
import { tx } from '../auth/service.js';
import { asyncHandler, badRequest, HttpError, notFound, parsePositiveInt, parseSlug } from '../errors.js';

export const MAX_TEXT = 2000;
export const QUESTIONS_PER_DAY = 10;
export const REPLIES_PER_DAY = 50; // stops replies from being used to get around the question limit
const LIST_LIMIT = 200;
const TODAY = `(now() AT TIME ZONE 'Asia/Baghdad')::date`;
const onToday = (col) => `(${col} AT TIME ZONE 'Asia/Baghdad')::date = ${TODAY}`;

const isAdmin = (req) => req.user.role === 'admin';
const seenColumn = (req) => (isAdmin(req) ? 'admin_seen' : 'student_seen');
/** A message from the other side (or, for the student, a refusal) that this side has not opened yet. */
const unreadSql = (req) => `(EXISTS (SELECT 1 FROM question_messages n WHERE n.question_id = q.id AND n.from_admin = ${!isAdmin(req)} AND n.id > q.${seenColumn(req)})${isAdmin(req) ? '' : " OR (q.status = 'rejected' AND NOT q.reject_seen)"})`;

function text(req) {
  const v = typeof req.body?.text === 'string' ? req.body.text.replace(/\u0000/g, '').trim() : '';
  if (!v) throw badRequest('Write something first', 'EMPTY_TEXT');
  if (v.length > MAX_TEXT) throw badRequest(`At most ${MAX_TEXT} characters`, 'TEXT_LONG');
  return v;
}

function lecture(body) {
  if (body?.classSlug == null || body?.chapter == null) throw badRequest('Choose the lecture first', 'LECTURE_REQUIRED');
  return [parseSlug(body.classSlug, 'class'), parsePositiveInt(String(body.chapter), 'chapter')];
}

const countToday = async (c, userId) => (await c.query(`SELECT count(*)::int AS n FROM questions WHERE user_id = $1 AND ${onToday('created_at')}`, [userId])).rows[0].n;
const addMessage = async (c, id, fromAdmin, body) =>
  (await c.query('INSERT INTO question_messages (question_id, from_admin, body) VALUES ($1,$2,$3) RETURNING id', [id, fromAdmin, body])).rows[0].id;

export default function questionsRouter(pool) {
  const r = Router();
  r.use(requireUser(pool));

  /** The conversation, or 404. Somebody else's conversation looks the same as one that does not exist. */
  const find = async (c, req, lock = '') => {
    const id = parsePositiveInt(req.params.id, 'question id');
    const { rows: [q] } = await c.query(`SELECT * FROM questions WHERE id = $1 AND ($2 OR user_id = $3) ${lock}`, [id, isAdmin(req), req.user.id]);
    if (!q) throw notFound('Question not found');
    return q;
  };

  // Decides what is kept when there are more than LIST_LIMIT: new and open ones before finished ones. The app sorts by time.
  r.get('/', asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`
      SELECT q.id, q.class_slug AS "classSlug", q.chapter, q.status, u.display_name AS name, u.username,
             f.body AS text, l.body AS last, l.created_at AS "lastAt", l.from_admin AS answered, ${unreadSql(req)} AS unread
        FROM questions q
        JOIN users u ON u.id = q.user_id
        JOIN LATERAL (SELECT body FROM question_messages WHERE question_id = q.id ORDER BY id LIMIT 1) f ON true
        JOIN LATERAL (SELECT id, from_admin, body, created_at FROM question_messages WHERE question_id = q.id ORDER BY id DESC LIMIT 1) l ON true
       WHERE $1 OR q.user_id = $2
       ORDER BY unread DESC, q.status <> 'open', l.from_admin = $1, l.id DESC LIMIT ${LIST_LIMIT}`, [isAdmin(req), req.user.id]);
    res.json({ items: rows, leftToday: isAdmin(req) ? null : Math.max(0, QUESTIONS_PER_DAY - await countToday(pool, req.user.id)) });
  }));

  // The number in the red badge.
  r.get('/unread', asyncHandler(async (req, res) => {
    const { rows: [n] } = await pool.query(`SELECT count(*)::int AS count FROM questions q WHERE ($1 OR q.user_id = $2) AND ${unreadSql(req)}`, [isAdmin(req), req.user.id]);
    res.json(n);
  }));

  r.post('/', asyncHandler(async (req, res) => {
    if (isAdmin(req)) throw new HttpError(403, 'STUDENTS_ONLY', 'Only students ask questions');
    const body = text(req);
    const [slug, chapter] = lecture(req.body);
    const id = await tx(pool, async (c) => {
      await c.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]); // two requests at once cannot pass the limit
      if (await countToday(c, req.user.id) >= QUESTIONS_PER_DAY) throw new HttpError(429, 'QUESTION_LIMIT', `${QUESTIONS_PER_DAY} questions a day`);
      const { rows: [q] } = await c.query('INSERT INTO questions (user_id, class_slug, chapter) VALUES ($1,$2,$3) RETURNING id', [req.user.id, slug, chapter]);
      await addMessage(c, q.id, false, body);
      return q.id;
    });
    res.status(201).json({ id });
  }));

  r.get('/:id', asyncHandler(async (req, res) => {
    const q = await find(pool, req);
    const [{ rows: [u] }, { rows: messages }] = await Promise.all([
      pool.query('SELECT display_name AS name, username FROM users WHERE id = $1', [q.user_id]),
      pool.query('SELECT id, from_admin AS "fromAdmin", body AS text, created_at AS at FROM question_messages WHERE question_id = $1 ORDER BY id', [q.id]),
    ]);
    res.json({ id: q.id, classSlug: q.class_slug, chapter: q.chapter, status: q.status, ...u, messages });
  }));

  r.post('/:id/messages', asyncHandler(async (req, res) => {
    const body = text(req);
    const id = await tx(pool, async (c) => {
      if (!isAdmin(req)) await c.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
      const q = await find(c, req, 'FOR UPDATE');
      if (q.status !== 'open') throw new HttpError(409, 'QUESTION_CLOSED', 'This question is closed');
      if (!isAdmin(req)) {
        const { rows: [n] } = await c.query(`
          SELECT count(*)::int AS n FROM question_messages m JOIN questions q ON q.id = m.question_id
           WHERE q.user_id = $1 AND NOT m.from_admin AND ${onToday('m.created_at')}
             AND m.id > (SELECT min(id) FROM question_messages WHERE question_id = q.id)`, [req.user.id]);
        if (n.n >= REPLIES_PER_DAY) throw new HttpError(429, 'REPLY_LIMIT', `${REPLIES_PER_DAY} replies a day`);
      }
      return addMessage(c, q.id, isAdmin(req), body);
    });
    res.status(201).json({ id });
  }));

  // { upTo } is the last message shown on the screen, so one that arrives meanwhile stays unread.
  r.post('/:id/seen', asyncHandler(async (req, res) => {
    const q = await find(pool, req);
    const upTo = parsePositiveInt(String(req.body?.upTo), 'message id');
    const col = seenColumn(req);
    await pool.query(`UPDATE questions SET ${isAdmin(req) ? '' : "reject_seen = (status = 'rejected'), "}${col} = GREATEST(${col}, LEAST($2::int, (SELECT max(id) FROM question_messages WHERE question_id = $1))) WHERE id = $1`, [q.id, upTo]);
    res.json({ ok: true });
  }));

  // 'rejected' is for questions that are not about the lectures; 'open' takes either decision back.
  r.post('/:id/status', asyncHandler(async (req, res) => {
    if (!isAdmin(req)) throw new HttpError(403, 'ADMIN_ONLY', 'Only the admin can do this');
    if (!['open', 'closed', 'rejected'].includes(req.body?.status)) throw badRequest('Unknown status');
    const q = await find(pool, req);
    await pool.query('UPDATE questions SET status = $2, reject_seen = false WHERE id = $1', [q.id, req.body.status]);
    res.json({ ok: true });
  }));
  return r;
}
