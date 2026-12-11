import { Router } from 'express';
import { asyncHandler, notFound, parsePositiveInt, parseSlug } from '../errors.js';
import { filesObject, t } from '../mappers.js';

// Aggregates a chapter's generated files as [{kind, path}] (empty array when none).
const FILES_AGG = `COALESCE((SELECT json_agg(json_build_object('kind', f.kind, 'path', f.path))
                    FROM chapter_files f WHERE f.chapter_id = ch.id), '[]'::json) AS files`;

async function findClass(pool, slug) {
  const { rows } = await pool.query('SELECT id, slug, name_en, name_ar, icon FROM classes WHERE slug = $1', [slug]);
  if (!rows.length) throw notFound(`Class "${slug}" not found`);
  return rows[0];
}

async function findChapter(pool, classId, slug, number) {
  const { rows } = await pool.query('SELECT * FROM chapters WHERE class_id = $1 AND number = $2', [classId, number]);
  if (!rows.length) throw notFound(`Chapter ${number} of class "${slug}" not found`);
  return rows[0];
}

export default function classesRouter(pool) {
  const r = Router();

  r.get('/classes', asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT c.slug, c.name_en, c.name_ar, c.icon,
              (SELECT count(*)::int FROM chapters ch WHERE ch.class_id = c.id) AS chapter_count
         FROM classes c ORDER BY c.sort_order, c.id`,
    );
    res.json(rows.map((c) => ({ slug: c.slug, name: t(c, 'name'), icon: c.icon, chapterCount: c.chapter_count })));
  }));

  r.get('/classes/:slug', asyncHandler(async (req, res) => {
    const slug = parseSlug(req.params.slug, 'class slug');
    const cls = await findClass(pool, slug);
    const { rows } = await pool.query(
      `SELECT ch.number, ch.slug, ch.title_en, ch.title_ar, ch.summary_en, ch.summary_ar,
              (SELECT count(*)::int FROM quiz_questions q WHERE q.chapter_id = ch.id) AS question_count,
              ${FILES_AGG}
         FROM chapters ch WHERE ch.class_id = $1 ORDER BY ch.number`,
      [cls.id],
    );
    res.json({
      slug: cls.slug,
      name: t(cls, 'name'),
      icon: cls.icon,
      chapters: rows.map((ch) => ({
        number: ch.number,
        slug: ch.slug,
        title: t(ch, 'title'),
        summary: t(ch, 'summary'),
        questionCount: ch.question_count,
        files: filesObject(ch.files),
      })),
    });
  }));

  r.get('/classes/:slug/chapters/:number', asyncHandler(async (req, res) => {
    const slug = parseSlug(req.params.slug, 'class slug');
    const number = parsePositiveInt(req.params.number, 'chapter number');
    const cls = await findClass(pool, slug);
    const ch = await findChapter(pool, cls.id, slug, number);
    const [files, prev, next] = await Promise.all([
      pool.query('SELECT kind, path FROM chapter_files WHERE chapter_id = $1', [ch.id]),
      pool.query('SELECT number, title_en, title_ar FROM chapters WHERE class_id = $1 AND number < $2 ORDER BY number DESC LIMIT 1', [cls.id, number]),
      pool.query('SELECT number, title_en, title_ar FROM chapters WHERE class_id = $1 AND number > $2 ORDER BY number ASC LIMIT 1', [cls.id, number]),
    ]);
    const nav = (q) => (q.rows.length ? { number: q.rows[0].number, title: t(q.rows[0], 'title') } : null);
    res.json({
      class: { slug: cls.slug, name: t(cls, 'name') },
      number: ch.number,
      slug: ch.slug,
      title: t(ch, 'title'),
      summary: t(ch, 'summary'),
      blocks: ch.blocks,
      files: filesObject(files.rows),
      prev: nav(prev),
      next: nav(next),
    });
  }));

  // Quiz questions WITHOUT answers or explanations.
  r.get('/classes/:slug/chapters/:number/quiz', asyncHandler(async (req, res) => {
    const slug = parseSlug(req.params.slug, 'class slug');
    const number = parsePositiveInt(req.params.number, 'chapter number');
    const cls = await findClass(pool, slug);
    const ch = await findChapter(pool, cls.id, slug, number);
    const { rows } = await pool.query(
      'SELECT id, type, prompt_en, prompt_ar, options FROM quiz_questions WHERE chapter_id = $1 ORDER BY position',
      [ch.id],
    );
    res.json(rows.map((q) => ({ id: q.id, type: q.type, prompt: t(q, 'prompt'), options: q.options })));
  }));

  return r;
}
