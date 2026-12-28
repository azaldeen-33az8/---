// NOTE: predates the login. It copies lessons to a page WITHOUT any login, and the API now refuses it (401).
// Kept for reference only; do not publish its output.
// Builds a server-free copy of the web app in app/dist-static, for hosting as a test build
// (for example as a Claude artifact) where there is no API, no database and the page lives under a sub-path.
//
// Needs the API running (default http://localhost:4000) and the database it reads.
// Usage (from the repo root):  node app/scripts/build-static.mjs
//
// What it does:
//  1. exports the web app with EXPO_PUBLIC_STATIC_API=1 (see src/api/client.js "Static mode");
//  2. saves every API response the app uses as JSON under dist-static/api/, plus per-question answer
//     files so quiz answers are checked in the browser;
//  3. copies the generated downloads to dist-static/files/<class>/;
//  4. rewrites absolute "/_expo/..." and "/assets/..." paths so the build works from any folder.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(APP, '..');
const OUT = path.join(APP, 'dist-static');
const API = (process.env.API_URL || 'http://localhost:4000').replace(/\/+$/, '');
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://alfarabi:alfarabi@localhost:5432/alfarabi';

const get = async (p) => {
  const r = await fetch(API + p);
  if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
  return r.json();
};
// HOSTED_TYPES: the artifact host serves PDFs but not .pptx, so slides are left out of the static build
// (their download button then shows as unavailable).
const SKIP_EXT = (process.env.STATIC_SKIP_EXT || '.pptx').split(',').filter(Boolean);
const keep = (f) => !SKIP_EXT.some((e) => f.toLowerCase().endsWith(e));
const stripFiles = (o) => {
  if (o && typeof o === 'object') {
    if (o.files && typeof o.files === 'object') for (const k of Object.keys(o.files)) if (o.files[k] && !keep(o.files[k])) o.files[k] = null;
    for (const v of Object.values(o)) if (v && typeof v === 'object') stripFiles(v);
  }
  return o;
};
const save = (rel, data) => {
  data = stripFiles(data);
  const f = path.join(OUT, rel);
  mkdirSync(path.dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(data));
};

// 1. export
rmSync(OUT, { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir ${JSON.stringify(OUT)}`, {
  cwd: APP, stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_STATIC_API: '1' },
});

// 2. data
const classes = await get('/api/classes');
save('api/classes.json', classes);
let chapters = 0, questions = 0;
for (const c of classes) {
  const cls = await get(`/api/classes/${encodeURIComponent(c.slug)}`);
  save(`api/classes/${c.slug}.json`, cls);
  for (const ch of cls.chapters) {
    const base = `/api/classes/${encodeURIComponent(c.slug)}/chapters/${ch.number}`;
    save(`api/classes/${c.slug}/chapters/${ch.number}.json`, await get(base));
    const quiz = await get(`${base}/quiz`);
    save(`api/classes/${c.slug}/chapters/${ch.number}/quiz.json`, quiz);
    chapters++; questions += quiz.length;
  }
}
const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
const { rows } = await db.query(
  'SELECT id, options, correct_index, explanation_en, explanation_ar, option_explanations FROM quiz_questions');
await db.end();
for (const q of rows) {
  save(`api/answers/${q.id}.json`, {
    optionCount: q.options.length,
    correct: q.correct_index,
    explanation: { en: q.explanation_en, ar: q.explanation_ar },
    optionExplanations: q.option_explanations,
  });
}

// 3. downloads
let files = 0;
for (const c of classes) {
  const dir = path.join(ROOT, 'content', c.slug, 'files');
  if (!existsSync(dir)) continue;
  cpSync(dir, path.join(OUT, 'files', c.slug), { recursive: true, filter: (src) => keep(src) });
  files += readdirSync(dir).filter(keep).length;
}

// 4. relative paths. index.html: the bundle's own tags become relative, and an inline script (run after the
//    tags are parsed, before the deferred bundle runs) remembers the page's folder in window.__AB and moves the
//    address to "/" so the router starts on the home screen.
const htmlFile = path.join(OUT, 'index.html');
let html = readFileSync(htmlFile, 'utf8')
  .replace(/(src|href)="\/(_expo|assets|favicon)/g, '$1="./$2');
const boot = '<script>window.__AB=new URL(".",location.href).href;' +
  'try{history.replaceState(null,"","/"+location.hash)}catch(e){}</script>';
html = html.replace('</body>', boot + '</body>');
const meta = '<meta name="claude:search" content="A bilingual English and Arabic study app for the AI and Robotics department at Al-Farahidi University. ' +
  'Students read a simple explanation of AI and robotics, open each class and chapter, read the lesson, download slides and PDFs, ' +
  'and test themselves with chapter quizzes that explain wrong answers. Dark and light themes with a glassy side panel.">';
html = html.replace(/<title>[^<]*<\/title>/, '<title>AI &amp; Robotics — Al-Farahidi University</title>' + meta);
writeFileSync(htmlFile, html);
const jsDir = path.join(OUT, '_expo', 'static', 'js', 'web');
let rewrites = 0;
for (const f of readdirSync(jsDir)) {
  const file = path.join(jsDir, f);
  const src = readFileSync(file, 'utf8');
  const out = src.replace(/"\/(assets|_expo)\//g, (_, d) => { rewrites++; return `(self.__AB||"/")+"${d}/`; });
  writeFileSync(file, out);
}
// 5. the host reserves names starting with "_": rename _expo/ and _-prefixed files, and every reference to them
const renames = new Map();
for (const f of readdirSync(jsDir)) if (f.startsWith('_')) renames.set(f, 'u' + f);
for (const [from, to] of renames) renameSync(path.join(jsDir, from), path.join(jsDir, to));
const fixRefs = (text) => {
  let t = text.replace(/(["/.])_expo\//g, '$1expo/');
  for (const [from, to] of renames) t = t.split('/' + from).join('/' + to);
  return t;
};
for (const f of readdirSync(jsDir)) {
  const file = path.join(jsDir, f);
  writeFileSync(file, fixRefs(readFileSync(file, 'utf8')));
}
writeFileSync(htmlFile, fixRefs(readFileSync(htmlFile, 'utf8')));
renameSync(path.join(OUT, '_expo'), path.join(OUT, 'expo'));
const reserved = [];
const walk = (d, rel = '') => { for (const e of readdirSync(d, { withFileTypes: true })) {
  const r = rel ? rel + '/' + e.name : e.name;
  if (e.name.startsWith('_')) reserved.push(r);
  if (e.isDirectory()) walk(path.join(d, e.name), r);
} };
walk(OUT);
if (reserved.length) throw new Error('names starting with "_" remain: ' + reserved.join(', '));

console.log(`static build: ${classes.length} classes, ${chapters} chapters, ${questions} questions, ` +
  `${rows.length} answer files, ${files} downloads, ${rewrites} paths rewritten -> ${OUT}`);
