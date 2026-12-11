import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DB_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(DB_DIR, '..');

export const DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://alfarabi:alfarabi@localhost:5432/alfarabi';

// npm workspace scripts run with cwd=db/; INIT_CWD is where the user invoked npm.
export const USER_CWD = process.env.INIT_CWD || process.cwd();

export const CONTENT_DIR = process.env.CONTENT_DIR
  ? path.resolve(USER_CWD, process.env.CONTENT_DIR)
  : path.join(ROOT_DIR, 'content');

// The 7 first-year classes (SPEC.md "The 7 classes").
export const CLASSES = [
  { sort: 1, slug: 'logic', en: 'Logic', ar: 'المنطق', icon: 'logic' },
  { sort: 2, slug: 'computer-fundamentals', en: 'Computer Fundamentals', ar: 'أساسيات الحاسوب', icon: 'computer' },
  { sort: 3, slug: 'physics', en: 'Physics', ar: 'الفيزياء', icon: 'physics' },
  { sort: 4, slug: 'mathematics', en: 'Mathematics', ar: 'الرياضيات', icon: 'math' },
  { sort: 5, slug: 'arabic-language', en: 'Arabic Language', ar: 'اللغة العربية', icon: 'arabic' },
  { sort: 6, slug: 'human-rights', en: 'Human Rights', ar: 'حقوق الإنسان', icon: 'rights' },
  { sort: 7, slug: 'engineering-drawing', en: 'Engineering Drawing', ar: 'الرسم الهندسي', icon: 'drawing' },
];
