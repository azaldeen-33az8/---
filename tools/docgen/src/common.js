// Shared helpers for docgen: paths, classes, theme, text utilities, playwright loader.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DOCGEN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT_DIR = path.resolve(DOCGEN_DIR, '..', '..');
// npm workspace scripts run with cwd=tools/docgen; INIT_CWD is where the user invoked npm.
export const USER_CWD = process.env.INIT_CWD || process.cwd();
export const CONTENT_DIR = process.env.CONTENT_DIR
  ? path.resolve(USER_CWD, process.env.CONTENT_DIR)
  : path.join(ROOT_DIR, 'content');
export const LOGO_PATH = path.join(ROOT_DIR, 'assets', 'logo.png'); // full logo with caption (dark slides)
export const EMBLEM_PATH = path.join(ROOT_DIR, 'assets', 'logo-emblem.png'); // emblem only (PDF band next to the department name)

// SPEC.md "The 7 classes".
export const CLASSES = {
  logic: { en: 'Logic', ar: 'المنطق' },
  'computer-fundamentals': { en: 'Computer Fundamentals', ar: 'أساسيات الحاسوب' },
  physics: { en: 'Physics', ar: 'الفيزياء' },
  mathematics: { en: 'Mathematics', ar: 'الرياضيات' },
  'arabic-language': { en: 'Arabic Language', ar: 'اللغة العربية' },
  'human-rights': { en: 'Human Rights', ar: 'حقوق الإنسان' },
  'engineering-drawing': { en: 'Engineering Drawing', ar: 'الرسم الهندسي' },
};

export function className(slug) {
  return CLASSES[slug] || { en: slug, ar: slug };
}

export const DEPT = {
  en: 'AI & Robotics · Al-Farahidi University',
  ar: 'الذكاء الاصطناعي والروبوتات · جامعة الفراهيدي',
};

// Theme (SPEC: 60% black / 30% light gray / 10% cyan).
export const THEME = {
  bg: '0A0A0B',
  surface: '111113',
  card: '1A1B1E',
  text: 'D6D9DE',
  muted: '9AA0A8',
  cyan: '0FE6DD',
  red: 'FF6B6B',
};

export const UI = {
  chapter: { en: 'Chapter', ar: 'الفصل' },
  checkYourself: { en: 'Check yourself', ar: 'اختبر نفسك' },
  answerKey: { en: 'Answer key', ar: 'مفتاح الإجابات' },
  correctAnswer: { en: 'Correct answer', ar: 'الإجابة الصحيحة' },
  whyWrong: { en: 'Why the other options are wrong', ar: 'لماذا الخيارات الأخرى خاطئة' },
  tip: { en: 'Tip', ar: 'نصيحة' },
  note: { en: 'Note', ar: 'ملاحظة' },
  warning: { en: 'Warning', ar: 'تنبيه' },
  example: { en: 'Example', ar: 'مثال' },
  overview: { en: 'Overview', ar: 'نظرة عامة' },
  contd: { en: '(cont.)', ar: '(تابع)' },
  page: { en: 'Page', ar: 'صفحة' },
  of: { en: 'of', ar: 'من' },
  questions: { en: 'questions', ar: 'سؤالاً' },
  trueFalse: { en: 'True / False', ar: 'صح / خطأ' },
};

export const LETTERS = {
  en: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
  ar: ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'],
};

/** Strip inline **bold** markers. */
export function plain(s) {
  return String(s ?? '').replace(/\*\*/g, '');
}

/** Split a string with **bold** markers into [{text, bold}] runs. */
export function boldRuns(s) {
  const parts = String(s ?? '').split('**');
  const runs = [];
  parts.forEach((t, i) => {
    if (t) runs.push({ text: t, bold: i % 2 === 1 });
  });
  return runs;
}

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Escaped HTML with **bold** -> <strong>. */
export function inlineHtml(s) {
  return boldRuns(s)
    .map((r) => (r.bold ? `<strong>${escapeHtml(r.text)}</strong>` : escapeHtml(r.text)))
    .join('');
}

export function fileUrl(p) {
  return pathToFileURL(p).href;
}

/** Load Playwright: local dependency first, then global installs (it is preinstalled, never `playwright install`). */
export function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const candidates = ['playwright'];
  const globals = [
    ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
    '/opt/node22/lib/node_modules',
    '/usr/local/lib/node_modules',
    '/usr/lib/node_modules',
  ];
  for (const g of globals) candidates.push(path.join(g, 'playwright'));
  for (const c of candidates) {
    try {
      return require(c);
    } catch {
      /* try next */
    }
  }
  throw new Error('docgen: Playwright not found. It must be installed (globally or as a dependency) with Chromium available.');
}

const fontsDir = (pkg) => {
  const require = createRequire(import.meta.url);
  return path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'files');
};

/** @font-face CSS loading the bundled fonts from node_modules via file:// URLs. */
export function fontFaceCss() {
  const naskh = fontsDir('@fontsource/noto-naskh-arabic');
  const sans = fontsDir('@fontsource/noto-sans');
  const out = [];
  for (const w of [400, 700]) {
    out.push(`@font-face{font-family:'Noto Naskh Arabic';font-style:normal;font-weight:${w};font-display:block;
src:url('${fileUrl(path.join(naskh, `noto-naskh-arabic-arabic-${w}-normal.woff2`))}') format('woff2');
unicode-range:U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0898-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC,U+102E0-102FB,U+10E60-10E7E,U+10EFD-10EFF,U+1EE00-1EEFF;}`);
    for (const sub of ['latin', 'latin-ext']) {
      for (const st of ['normal', 'italic']) {
        out.push(`@font-face{font-family:'Noto Sans';font-style:${st};font-weight:${w};font-display:block;
src:url('${fileUrl(path.join(sans, `noto-sans-${sub}-${w}-${st}.woff2`))}') format('woff2');}`);
      }
    }
  }
  return out.join('\n');
}

export const FONT_STACK = {
  en: "'Noto Sans', 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif",
  ar: "'Noto Naskh Arabic', 'Noto Sans', 'DejaVu Sans', sans-serif",
  mono: "'DejaVu Sans Mono', 'Courier New', monospace",
};

export function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
