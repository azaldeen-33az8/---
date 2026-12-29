#!/usr/bin/env node
// Dependency-free validator for chapter content JSON (SPEC.md "Content JSON format").
// Usage: node validate.js [file-or-dir ...]   (default: $CONTENT_DIR or ../content)
// Every problem is reported with a precise JSON path, e.g.
//   content/logic/01-intro.json: $.quiz[3].optionExplanations[1].ar: must be a non-empty string
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CLASSES, CONTENT_DIR, USER_CWD } from './config.js';

export const CLASS_SLUGS = CLASSES.map((c) => c.slug);
export const FILE_RE = /^(\d{2,})-([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TRUEFALSE_OPTIONS = [
  { en: 'True', ar: 'صح' },
  { en: 'False', ar: 'خطأ' },
];

// SPEC / README: every chapter has 30 quiz questions. Callers (tests) may relax this with
// { quizRange: null }.
export const QUIZ_RANGE = [30, 30];

const BLOCK_FIELDS = {
  heading: { required: ['text', 'level'], optional: [] },
  paragraph: { required: ['text'], optional: [] },
  list: { required: ['ordered', 'items'], optional: [] },
  callout: { required: ['variant', 'text'], optional: [] },
  definition: { required: ['term', 'text'], optional: [] },
  example: { required: ['title', 'text'], optional: [] },
  table: { required: ['headers', 'rows'], optional: [] },
  code: { required: ['language', 'code'], optional: [] },
  formula: { required: ['text'], optional: ['caption'] },
  svg: { required: ['xml'], optional: ['caption'] },
  image: { required: ['src', 'alt'], optional: [] },
};
export const BLOCK_TYPES = Object.keys(BLOCK_FIELDS);

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const isObj = (v) => typeOf(v) === 'object';

/**
 * Validate one parsed chapter object.
 * @param {any} doc parsed JSON
 * @param {{ fileName?: string, classSlug?: string, classDir?: string, quizRange?: [number, number] | null }} ctx
 *   fileName/classSlug: checked against doc.number/slug/class; classDir: used to check image src exists;
 *   quizRange: allowed number of quiz questions (default QUIZ_RANGE = exactly 30; null = no limit).
 * @returns {{ errors: {path:string,message:string}[], warnings: {path:string,message:string}[] }}
 */
export function validateChapter(doc, ctx = {}) {
  const errors = [];
  const warnings = [];
  const err = (p, message) => errors.push({ path: p, message });
  const warn = (p, message) => warnings.push({ path: p, message });

  const unknownKeys = (obj, p, allowed) => {
    for (const k of Object.keys(obj)) if (!allowed.includes(k)) warn(`${p}.${k}`, 'unknown field (ignored)');
  };
  const str = (v, p, { allowEmpty = false } = {}) => {
    if (typeof v !== 'string') return err(p, `must be a string, got ${typeOf(v)}`), false;
    if (!allowEmpty && v.trim() === '') return err(p, 'must be a non-empty string'), false;
    return true;
  };
  const T = (v, p) => {
    if (!isObj(v)) return err(p, `must be a bilingual object { "en": "...", "ar": "..." }, got ${typeOf(v)}`), false;
    let ok = true;
    for (const lang of ['en', 'ar']) {
      if (!(lang in v)) { err(`${p}.${lang}`, 'is required'); ok = false; continue; }
      if (typeof v[lang] !== 'string' || v[lang].trim() === '') {
        err(`${p}.${lang}`, `must be a non-empty string, got ${typeof v[lang] === 'string' ? 'empty string' : typeOf(v[lang])}`);
        ok = false;
      }
    }
    unknownKeys(v, p, ['en', 'ar']);
    return ok;
  };
  const arr = (v, p, { min = 0 } = {}) => {
    if (!Array.isArray(v)) return err(p, `must be an array, got ${typeOf(v)}`), false;
    if (v.length < min) return err(p, `must have at least ${min} item(s), has ${v.length}`), false;
    return true;
  };
  const int = (v, p, min) => {
    if (!Number.isInteger(v)) return err(p, `must be an integer, got ${typeOf(v)} ${JSON.stringify(v)}`), false;
    if (min !== undefined && v < min) return err(p, `must be >= ${min}, got ${v}`), false;
    return true;
  };

  if (!isObj(doc)) {
    err('$', `chapter must be a JSON object, got ${typeOf(doc)}`);
    return { errors, warnings };
  }
  unknownKeys(doc, '$', ['class', 'number', 'slug', 'title', 'summary', 'blocks', 'quiz']);

  // --- header ---
  if (str(doc.class, '$.class')) {
    if (!CLASS_SLUGS.includes(doc.class)) err('$.class', `unknown class "${doc.class}" (expected one of: ${CLASS_SLUGS.join(', ')})`);
    else if (ctx.classSlug && doc.class !== ctx.classSlug) err('$.class', `is "${doc.class}" but the file is in content/${ctx.classSlug}/`);
  }
  const numberOk = int(doc.number, '$.number', 1);
  const slugOk = str(doc.slug, '$.slug') && (SLUG_RE.test(doc.slug) || (err('$.slug', `"${doc.slug}" must be lowercase kebab-case (a-z, 0-9, -)`), false));
  if (ctx.fileName) {
    const m = FILE_RE.exec(ctx.fileName);
    if (!m) err('$', `file name "${ctx.fileName}" must look like NN-<chapter-slug>.json (e.g. 01-number-systems.json)`);
    else {
      if (numberOk && Number(m[1]) !== doc.number) err('$.number', `is ${doc.number} but the file name says ${m[1]}`);
      if (slugOk && m[2] !== doc.slug) err('$.slug', `is "${doc.slug}" but the file name says "${m[2]}"`);
    }
  }
  T(doc.title, '$.title');
  T(doc.summary, '$.summary');

  // --- blocks ---
  if (arr(doc.blocks, '$.blocks', { min: 1 })) {
    doc.blocks.forEach((b, i) => validateBlock(b, `$.blocks[${i}]`));
  }

  function validateBlock(b, p) {
    if (!isObj(b)) return err(p, `block must be an object, got ${typeOf(b)}`);
    if (typeof b.type !== 'string') return err(`${p}.type`, `is required and must be one of: ${BLOCK_TYPES.join(', ')}`);
    const spec = BLOCK_FIELDS[b.type];
    if (!spec) return err(`${p}.type`, `unknown block type "${b.type}" (expected one of: ${BLOCK_TYPES.join(', ')})`);
    for (const f of spec.required) if (!(f in b)) err(`${p}.${f}`, `is required for "${b.type}" blocks`);
    unknownKeys(b, p, ['type', ...spec.required, ...spec.optional]);
    switch (b.type) {
      case 'heading':
        if ('text' in b) T(b.text, `${p}.text`);
        if ('level' in b && b.level !== 2 && b.level !== 3) err(`${p}.level`, `must be 2 or 3, got ${JSON.stringify(b.level)}`);
        break;
      case 'paragraph':
        if ('text' in b) T(b.text, `${p}.text`);
        break;
      case 'list':
        if ('ordered' in b && typeof b.ordered !== 'boolean') err(`${p}.ordered`, `must be true or false, got ${typeOf(b.ordered)}`);
        if ('items' in b && arr(b.items, `${p}.items`, { min: 1 })) b.items.forEach((it, j) => T(it, `${p}.items[${j}]`));
        break;
      case 'callout':
        if ('variant' in b && !['tip', 'note', 'warning'].includes(b.variant)) err(`${p}.variant`, `must be "tip", "note" or "warning", got ${JSON.stringify(b.variant)}`);
        if ('text' in b) T(b.text, `${p}.text`);
        break;
      case 'definition':
        if ('term' in b) T(b.term, `${p}.term`);
        if ('text' in b) T(b.text, `${p}.text`);
        break;
      case 'example':
        if ('title' in b) T(b.title, `${p}.title`);
        if ('text' in b) T(b.text, `${p}.text`);
        break;
      case 'table': {
        let cols = null;
        if ('headers' in b && arr(b.headers, `${p}.headers`, { min: 1 })) {
          cols = b.headers.length;
          b.headers.forEach((h, j) => T(h, `${p}.headers[${j}]`));
        }
        if ('rows' in b && arr(b.rows, `${p}.rows`, { min: 1 })) {
          b.rows.forEach((row, r) => {
            if (!arr(row, `${p}.rows[${r}]`)) return;
            if (cols !== null && row.length !== cols) err(`${p}.rows[${r}]`, `has ${row.length} cell(s) but there are ${cols} header(s)`);
            row.forEach((cell, c) => T(cell, `${p}.rows[${r}][${c}]`));
          });
        }
        break;
      }
      case 'code':
        if ('language' in b) str(b.language, `${p}.language`);
        if ('code' in b) str(b.code, `${p}.code`);
        break;
      case 'formula':
        if ('text' in b) str(b.text, `${p}.text`);
        if ('caption' in b) T(b.caption, `${p}.caption`);
        break;
      case 'svg':
        if ('xml' in b && str(b.xml, `${p}.xml`)) {
          const x = b.xml.trim();
          if (!/^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(x) || !/<\/svg>\s*$/i.test(x)) err(`${p}.xml`, 'must be a single <svg ...>...</svg> element');
          if (/<script[\s>]/i.test(x) || /\son\w+\s*=/i.test(x)) err(`${p}.xml`, 'must not contain <script> or on* event handlers');
        }
        if ('caption' in b) T(b.caption, `${p}.caption`);
        break;
      case 'image':
        if ('src' in b && str(b.src, `${p}.src`)) {
          if (/^[a-z]+:/i.test(b.src) || b.src.startsWith('/') || b.src.split(/[\\/]/).includes('..')) {
            err(`${p}.src`, `"${b.src}" must be a relative path inside content/<class>/ (no "..", no leading "/", no URL)`);
          } else if (ctx.classDir && !fs.existsSync(path.join(ctx.classDir, b.src))) {
            err(`${p}.src`, `file "${b.src}" not found in ${ctx.classDir}`);
          }
        }
        if ('alt' in b) T(b.alt, `${p}.alt`);
        break;
    }
  }

  // --- quiz ---
  if (arr(doc.quiz, '$.quiz')) {
    const range = ctx.quizRange === undefined ? QUIZ_RANGE : ctx.quizRange;
    if (range) {
      const [lo, hi] = range;
      if (doc.quiz.length < lo || doc.quiz.length > hi) {
        err('$.quiz', `must have ${lo === hi ? lo : `${lo}–${hi}`} questions, has ${doc.quiz.length}`);
      }
    } else if (doc.quiz.length === 0) warn('$.quiz', 'chapter has no quiz questions');
    doc.quiz.forEach((q, i) => validateQuestion(q, `$.quiz[${i}]`));
  }

  function validateQuestion(q, p) {
    if (!isObj(q)) return err(p, `question must be an object, got ${typeOf(q)}`);
    unknownKeys(q, p, ['type', 'prompt', 'options', 'correct', 'explanation', 'optionExplanations']);
    for (const f of ['type', 'prompt', 'options', 'correct', 'explanation', 'optionExplanations']) {
      if (!(f in q)) err(`${p}.${f}`, 'is required');
    }
    const typeOk = 'type' in q && (['mcq', 'truefalse'].includes(q.type) || (err(`${p}.type`, `must be "mcq" or "truefalse", got ${JSON.stringify(q.type)}`), false));
    if ('prompt' in q) T(q.prompt, `${p}.prompt`);
    let n = null;
    if ('options' in q && arr(q.options, `${p}.options`, { min: 2 })) {
      n = q.options.length;
      q.options.forEach((o, j) => T(o, `${p}.options[${j}]`));
      if (typeOk && q.type === 'truefalse') {
        const ok = n === 2 && TRUEFALSE_OPTIONS.every((t, j) => isObj(q.options[j]) && q.options[j].en === t.en && q.options[j].ar === t.ar);
        if (!ok) err(`${p}.options`, `truefalse options must be exactly ${JSON.stringify(TRUEFALSE_OPTIONS)}`);
      }
    }
    if ('correct' in q && int(q.correct, `${p}.correct`, 0) && n !== null && q.correct >= n) {
      err(`${p}.correct`, `is ${q.correct} but there are only ${n} option(s) (valid: 0..${n - 1})`);
    }
    if ('explanation' in q) T(q.explanation, `${p}.explanation`);
    if ('optionExplanations' in q && arr(q.optionExplanations, `${p}.optionExplanations`)) {
      const oe = q.optionExplanations;
      if (n !== null && oe.length !== n) err(`${p}.optionExplanations`, `has ${oe.length} item(s) but there are ${n} option(s)`);
      oe.forEach((e, j) => {
        const ep = `${p}.optionExplanations[${j}]`;
        if (e === null) {
          if (j !== q.correct) err(ep, 'is null but this option is wrong: explain why it is wrong');
        } else {
          T(e, ep);
          if (j === q.correct) warn(ep, 'is the correct option; expected null');
        }
      });
    }
  }

  return { errors, warnings };
}

/** Read + parse + validate one file. Returns { file, doc, errors, warnings }. */
export function validateFile(file, { quizRange } = {}) {
  const abs = path.resolve(file);
  const classSlug = path.basename(path.dirname(abs));
  const res = { file: abs, doc: null, errors: [], warnings: [] };
  let text;
  try {
    text = fs.readFileSync(abs, 'utf8');
  } catch (e) {
    res.errors.push({ path: '$', message: `cannot read file: ${e.message}` });
    return res;
  }
  try {
    res.doc = JSON.parse(text);
  } catch (e) {
    res.errors.push({ path: '$', message: `invalid JSON: ${e.message}` });
    return res;
  }
  const { errors, warnings } = validateChapter(res.doc, {
    fileName: path.basename(abs),
    classSlug,
    classDir: path.dirname(abs),
    quizRange,
  });
  res.errors.push(...errors);
  res.warnings.push(...warnings);
  return res;
}

/**
 * Validate a whole content dir: content/<class>/*.json.
 * Also reports unknown class folders and duplicate chapter numbers within a class.
 * @returns {{ results: ReturnType<typeof validateFile>[], dirErrors: {file:string,path:string,message:string}[] }}
 */
export function validateContentDir(contentDir = CONTENT_DIR, { quizRange } = {}) {
  const results = [];
  const dirErrors = [];
  if (!fs.existsSync(contentDir) || !fs.statSync(contentDir).isDirectory()) {
    return { results, dirErrors, missing: true };
  }
  const entries = fs.readdirSync(contentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const classDir = path.join(contentDir, ent.name);
    if (!CLASS_SLUGS.includes(ent.name)) {
      dirErrors.push({ file: classDir, path: '', message: `unknown class folder "${ent.name}" (expected one of: ${CLASS_SLUGS.join(', ')})` });
      continue;
    }
    const files = fs.readdirSync(classDir).filter((f) => f.endsWith('.json')).sort();
    const seen = new Map();
    for (const f of files) {
      const r = validateFile(path.join(classDir, f), { quizRange });
      results.push(r);
      if (r.doc && Number.isInteger(r.doc.number)) {
        if (seen.has(r.doc.number)) {
          r.errors.push({ path: '$.number', message: `chapter number ${r.doc.number} is also used by ${seen.get(r.doc.number)}` });
        } else seen.set(r.doc.number, f);
      }
    }
  }
  return { results, dirErrors };
}

/** Pretty-print results; returns number of errors. */
export function report({ results, dirErrors, missing }, { log = console.log, base = USER_CWD } = {}) {
  if (missing) log('warn  content directory does not exist (treated as empty)');
  const rel = (f) => { const r = path.relative(base, f); return r && !r.startsWith('..') ? r : f; };
  let nErr = dirErrors.length;
  let nWarn = 0;
  for (const e of dirErrors) log(`ERROR ${rel(e.file)}: ${e.message}`);
  for (const r of results) {
    for (const e of r.errors) log(`ERROR ${rel(r.file)}: ${e.path}: ${e.message}`);
    for (const w of r.warnings) log(`warn  ${rel(r.file)}: ${w.path}: ${w.message}`);
    nErr += r.errors.length;
    nWarn += r.warnings.length;
  }
  const bad = results.filter((r) => r.errors.length).length;
  log(`validate: ${results.length} file(s), ${results.length - bad} valid, ${bad} invalid — ${nErr} error(s), ${nWarn} warning(s)`);
  return nErr;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2).map((a) => path.resolve(USER_CWD, a));
  let out;
  if (args.length === 0) out = validateContentDir(CONTENT_DIR);
  else {
    out = { results: [], dirErrors: [] };
    for (const a of args) {
      if (fs.statSync(a, { throwIfNoEntry: false })?.isDirectory()) {
        const sub = validateContentDir(a);
        out.results.push(...sub.results);
        out.dirErrors.push(...sub.dirErrors);
      } else out.results.push(validateFile(a));
    }
  }
  process.exit(report(out) > 0 ? 1 : 0);
}
