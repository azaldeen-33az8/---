#!/usr/bin/env node
// Seeds the DB from content/: upserts the 7 classes, then every content/<class>/NN-slug.json
// (validated first — any invalid file aborts the seed before the DB is touched), replaces each
// chapter's quiz, records generated files in content/<class>/files/, and removes chapters whose
// JSON no longer exists. Runs in a single transaction. Idempotent.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { CLASSES, CONTENT_DIR, DATABASE_URL, USER_CWD } from './config.js';
import { report, validateContentDir } from './validate.js';

const FILE_KINDS = [
  ['pptx', (base) => `${base}.pptx`],
  ['pdf_en', (base) => `${base}-en.pdf`],
  ['pdf_ar', (base) => `${base}-ar.pdf`],
];

// quizRange: passed to the validator (default exactly 30 questions per chapter; tests pass null).
export async function seed({ connectionString = DATABASE_URL, contentDir = CONTENT_DIR, log = console.log, quizRange } = {}) {
  log(`seed: content dir ${contentDir}`);
  const validation = validateContentDir(contentDir, { quizRange });
  const nErr = report(validation, { log, base: USER_CWD });
  if (nErr > 0) throw new Error(`content validation failed with ${nErr} error(s); nothing was written to the database`);

  const chapters = validation.results.map((r) => ({ ...r.doc, _file: r.file }));
  const stats = { classes: 0, inserted: 0, updated: 0, unchanged: 0, removed: 0, questions: 0, files: 0 };
  const perClass = new Map(CLASSES.map((c) => [c.slug, { chapters: 0, questions: 0, files: 0 }]));

  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN');

    // 1. classes
    const classIds = new Map();
    for (const c of CLASSES) {
      const { rows } = await client.query(
        `INSERT INTO classes (slug, name_en, name_ar, icon, sort_order) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (slug) DO UPDATE SET name_en = EXCLUDED.name_en, name_ar = EXCLUDED.name_ar,
           icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order
         RETURNING id`,
        [c.slug, c.en, c.ar, c.icon, c.sort],
      );
      classIds.set(c.slug, rows[0].id);
      stats.classes++;
    }

    // 2. chapters
    const keep = new Map(CLASSES.map((c) => [c.slug, []]));
    for (const ch of chapters) {
      const classId = classIds.get(ch.class);
      const values = [classId, ch.number, ch.slug, ch.title.en, ch.title.ar, ch.summary.en, ch.summary.ar, JSON.stringify(ch.blocks)];
      const existing = await client.query('SELECT id FROM chapters WHERE class_id = $1 AND number = $2', [classId, ch.number]);
      let chapterId;
      let chapterChanged = false;
      if (existing.rows.length === 0) {
        const { rows } = await client.query(
          `INSERT INTO chapters (class_id, number, slug, title_en, title_ar, summary_en, summary_ar, blocks, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, now()) RETURNING id`,
          values,
        );
        chapterId = rows[0].id;
        stats.inserted++;
      } else {
        chapterId = existing.rows[0].id;
        // only bump updated_at when something actually changed
        const { rowCount } = await client.query(
          `UPDATE chapters SET slug = $3, title_en = $4, title_ar = $5, summary_en = $6, summary_ar = $7,
             blocks = $8::jsonb, updated_at = now()
           WHERE class_id = $1 AND number = $2
             AND (slug, title_en, title_ar, summary_en, summary_ar, blocks)
                 IS DISTINCT FROM ($3, $4, $5, $6, $7, $8::jsonb)`,
          values,
        );
        chapterChanged = rowCount > 0;
      }
      keep.get(ch.class).push(ch.number);

      // 3. quiz: replace (upsert by position, drop the rest — keeps question ids stable across reseeds)
      let quizChanged = false;
      for (const [i, q] of ch.quiz.entries()) {
        const { rowCount } = await client.query(
          `INSERT INTO quiz_questions (chapter_id, position, type, prompt_en, prompt_ar, options, correct_index,
             explanation_en, explanation_ar, option_explanations)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10::jsonb)
           ON CONFLICT (chapter_id, position) DO UPDATE SET type = EXCLUDED.type, prompt_en = EXCLUDED.prompt_en,
             prompt_ar = EXCLUDED.prompt_ar, options = EXCLUDED.options, correct_index = EXCLUDED.correct_index,
             explanation_en = EXCLUDED.explanation_en, explanation_ar = EXCLUDED.explanation_ar,
             option_explanations = EXCLUDED.option_explanations
           WHERE (quiz_questions.type, quiz_questions.prompt_en, quiz_questions.prompt_ar, quiz_questions.options,
                  quiz_questions.correct_index, quiz_questions.explanation_en, quiz_questions.explanation_ar,
                  quiz_questions.option_explanations)
             IS DISTINCT FROM (EXCLUDED.type, EXCLUDED.prompt_en, EXCLUDED.prompt_ar, EXCLUDED.options,
                  EXCLUDED.correct_index, EXCLUDED.explanation_en, EXCLUDED.explanation_ar, EXCLUDED.option_explanations)`,
          [chapterId, i + 1, q.type, q.prompt.en, q.prompt.ar, JSON.stringify(q.options), q.correct,
            q.explanation.en, q.explanation.ar, JSON.stringify(q.optionExplanations)],
        );
        if (rowCount) quizChanged = true;
      }
      const del = await client.query('DELETE FROM quiz_questions WHERE chapter_id = $1 AND position > $2', [chapterId, ch.quiz.length]);
      if (del.rowCount) quizChanged = true;
      stats.questions += ch.quiz.length;
      perClass.get(ch.class).questions += ch.quiz.length;
      perClass.get(ch.class).chapters++;

      // 4. generated files
      const base = path.basename(ch._file, '.json');
      const presentKinds = [];
      for (const [kind, name] of FILE_KINDS) {
        const abs = path.join(contentDir, ch.class, 'files', name(base));
        const st = fs.statSync(abs, { throwIfNoEntry: false });
        if (!st?.isFile()) continue;
        presentKinds.push(kind);
        await client.query(
          `INSERT INTO chapter_files (chapter_id, kind, path, bytes) VALUES ($1, $2, $3, $4)
           ON CONFLICT (chapter_id, kind) DO UPDATE SET path = EXCLUDED.path, bytes = EXCLUDED.bytes`,
          [chapterId, kind, `${ch.class}/files/${name(base)}`, st.size],
        );
        stats.files++;
        perClass.get(ch.class).files++;
      }
      await client.query('DELETE FROM chapter_files WHERE chapter_id = $1 AND NOT (kind = ANY($2::text[]))', [chapterId, presentKinds]);

      // a quiz-only change still counts as a chapter update
      if (existing.rows.length) {
        if (quizChanged && !chapterChanged) {
          await client.query('UPDATE chapters SET updated_at = now() WHERE id = $1', [chapterId]);
        }
        if (quizChanged || chapterChanged) stats.updated++;
        else stats.unchanged++;
      }
    }

    // 5. remove chapters whose JSON is gone (cascades to quiz + files)
    // (skipped when the content dir is missing entirely, so a wrong CONTENT_DIR can't wipe the DB)
    if (validation.missing) log('seed: content dir missing — skipping removal of stale chapters');
    else for (const [slug, numbers] of keep) {
      const { rows } = await client.query(
        'DELETE FROM chapters WHERE class_id = $1 AND NOT (number = ANY($2::int[])) RETURNING number, slug',
        [classIds.get(slug), numbers],
      );
      for (const r of rows) log(`seed: removed ${slug} chapter ${r.number} (${r.slug}) — its JSON no longer exists`);
      stats.removed += rows.length;
    }

    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    await client.end();
  }

  log('seed: summary');
  for (const c of CLASSES) {
    const p = perClass.get(c.slug);
    log(`  ${c.slug.padEnd(22)} ${String(p.chapters).padStart(3)} chapter(s) ${String(p.questions).padStart(4)} question(s) ${String(p.files).padStart(3)} file(s)`);
  }
  log(`seed: ${stats.classes} classes; chapters: ${stats.inserted} inserted, ${stats.updated} updated, ${stats.unchanged} unchanged, ${stats.removed} removed; ${stats.questions} questions; ${stats.files} files`);
  return stats;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seed().catch((err) => {
    console.error(`seed: ERROR ${err.message}`);
    process.exit(1);
  });
}
