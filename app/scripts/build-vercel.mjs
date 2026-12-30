// Builds the web app for Vercel (or any static host) with NO server and NO database.
// The data the app asks the API for is generated straight from content/<class>/NN-slug.json,
// in the same shapes the Express routes return (server/src/routes/*.js), and quiz answers are
// checked in the browser (client.js "Static mode").
//
// Login: the output is protected by middleware.js, and /api/auth + /api/admin run in api/server.js. When DATABASE_URL
// is set, this also creates or updates the login tables and the first admin (ADMIN_INITIAL_PASSWORD).
//
// Usage (from the repo root or app/):  node app/scripts/build-vercel.mjs     -> app/dist
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLASSES } from '../../db/config.js';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(APP, '..');
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(APP, 'dist');

// The live site must never replace the old one while nobody can log in: then the build fails and Vercel keeps the old site.
const cannotLogIn = (why) => {
  if (process.env.VERCEL_ENV !== 'production') return console.warn(`vercel build: ${why}, so nobody can log in to this build`);
  console.error(`vercel build: STOPPED, the live site was not changed: ${why}. See README "Login and accounts".`);
  return process.exit(1);
};
if (process.env.DATABASE_URL) {
  const { migrate } = await import('../../db/migrate.js');
  const { ensureAdmin } = await import('../../server/src/auth/admin.js');
  const { createPool } = await import('../../server/src/db.js');
  // Neon's DATABASE_URL goes through a pooler, which does not support the migration lock.
  await migrate({ connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL.replace(/-pooler(?=\.[^@/]*neon\.tech)/, '') });
  const pool = createPool();
  await ensureAdmin(pool);
  const { rows } = await pool.query(`SELECT 1 FROM users WHERE role = 'admin' LIMIT 1`);
  await pool.end();
  if (!rows.length) cannotLogIn('there is no admin account (ADMIN_INITIAL_PASSWORD is not set)');
  else console.log('vercel build: login is ready');
} else cannotLogIn('DATABASE_URL is not set');

// 1. web export in static mode
rmSync(OUT, { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir dist`, {
  cwd: APP, stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_STATIC_API: '1' },
});

const save = (rel, data) => {
  const f = path.join(OUT, rel);
  mkdirSync(path.dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(data));
};
const enc = encodeURIComponent;
const FILE_KINDS = [['pptx', (b) => `${b}.pptx`], ['pdfEn', (b) => `${b}-en.pdf`], ['pdfAr', (b) => `${b}-ar.pdf`]];

// 2. data
let qid = 0, nChapters = 0, nFiles = 0;
const classList = [];
for (const c of [...CLASSES].sort((a, b) => a.sort - b.sort)) {
  const dir = path.join(CONTENT, c.slug);
  const docs = existsSync(dir)
    ? readdirSync(dir).filter((f) => /^\d+-.+\.json$/.test(f)).map((f) => ({ base: f.replace(/\.json$/, ''), doc: JSON.parse(readFileSync(path.join(dir, f), 'utf8')) }))
    : [];
  docs.sort((a, b) => a.doc.number - b.doc.number);
  const name = { en: c.en, ar: c.ar };
  const chapters = docs.map(({ base, doc }) => {
    const files = { pptx: null, pdfEn: null, pdfAr: null };
    for (const [key, fn] of FILE_KINDS) {
      if (existsSync(path.join(dir, 'files', fn(base)))) files[key] = `/files/${enc(c.slug)}/${enc(fn(base))}`;
    }
    const quiz = (doc.quiz || []).map((q) => ({ ...q, id: ++qid }));
    // explainer video: content/<class>/video/NN.html (built by study-hub/build-videos.ps1) -> /video/<class>/NN.html
    const vName = `${String(doc.number).padStart(2, '0')}.html`;
    const video = existsSync(path.join(dir, 'video', vName)) ? `/video/${enc(c.slug)}/${vName}` : null;
    return { base, doc, files, quiz, video };
  });

  save(`api/classes/${c.slug}.json`, {
    slug: c.slug, name, icon: c.icon,
    chapters: chapters.map(({ doc, files, quiz }) => ({
      number: doc.number, slug: doc.slug, title: doc.title, summary: doc.summary || { en: '', ar: '' },
      questionCount: quiz.length, files,
    })),
  });
  chapters.forEach(({ doc, files, quiz, video }, i) => {
    const nav = (x) => (x ? { number: x.doc.number, title: x.doc.title } : null);
    const base = `api/classes/${c.slug}/chapters/${doc.number}`;
    save(`${base}.json`, {
      class: { slug: c.slug, name }, number: doc.number, slug: doc.slug, title: doc.title,
      summary: doc.summary || { en: '', ar: '' }, blocks: doc.blocks, files, video,
      prev: nav(chapters[i - 1]), next: nav(chapters[i + 1]),
    });
    save(`${base}/quiz.json`, quiz.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, options: q.options })));
    for (const q of quiz) {
      save(`api/answers/${q.id}.json`, {
        optionCount: q.options.length, correct: q.correct, explanation: q.explanation,
        optionExplanations: q.optionExplanations || [],
      });
    }
    nChapters++;
  });
  classList.push({ slug: c.slug, name, icon: c.icon, chapterCount: chapters.length });

  // 3. downloads (content/<class>/files/*) and images used by `image` blocks (content/<class>/**)
  if (existsSync(dir)) {
    const filesDir = path.join(dir, 'files');
    if (existsSync(filesDir)) {
      cpSync(filesDir, path.join(OUT, 'files', c.slug), { recursive: true });
      nFiles += readdirSync(filesDir).length;
    }
    const videoDir = path.join(dir, 'video');
    if (existsSync(videoDir)) cpSync(videoDir, path.join(OUT, 'video', c.slug), { recursive: true });
    for (const e of readdirSync(dir)) {
      const p = path.join(dir, e);
      if (e === 'files' || e === 'video' || e.startsWith('.') || !statSync(p).isDirectory()) continue;
      cpSync(p, path.join(OUT, 'files', c.slug, e), {
        recursive: true, filter: (src) => statSync(src).isDirectory() || /\.(png|jpe?g|gif|webp|svg)$/i.test(src),
      });
    }
  }
}
save('api/classes.json', classList);
save('api/health.json', { ok: true, db: false });

console.log(`vercel build: ${classList.length} classes, ${nChapters} chapters, ${qid} questions, ${nFiles} downloads -> ${OUT}`);
