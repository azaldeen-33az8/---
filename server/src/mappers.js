import path from 'node:path';

// Build a bilingual T object from <prefix>_en / <prefix>_ar columns.
export const t = (row, prefix) => ({ en: row[`${prefix}_en`], ar: row[`${prefix}_ar`] });

const KIND_KEY = { pptx: 'pptx', pdf_en: 'pdfEn', pdf_ar: 'pdfAr' };

// chapter_files.path is relative to content/, e.g. "computer-fundamentals/files/01-x.pptx".
// Public URL is relative: /files/<class>/<file> (client prefixes the API base).
export function fileUrl(relPath) {
  const parts = relPath.split('/');
  const cls = parts[0];
  const name = path.posix.basename(relPath);
  return `/files/${encodeURIComponent(cls)}/${encodeURIComponent(name)}`;
}

// files: [{ kind, path }] → { pptx, pdfEn, pdfAr }
export function filesObject(files = []) {
  const out = { pptx: null, pdfEn: null, pdfAr: null };
  for (const f of files) {
    const key = KIND_KEY[f.kind];
    if (key && f.path) out[key] = fileUrl(f.path);
  }
  return out;
}
