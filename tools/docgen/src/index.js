#!/usr/bin/env node
// docgen: generate content/<class>/files/NN-slug.pptx, NN-slug-en.pdf, NN-slug-ar.pdf
// Usage: node src/index.js                 -> every content/**/*.json
//        node src/index.js path/to/ch.json  -> only the given file(s)
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_DIR, USER_CWD, readJson } from './common.js';
import { Renderer } from './render.js';
import { buildPptx } from './pptx.js';
import { chapterHtml, footerTemplate } from './html.js';

function findChapters(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'files' || e.name.startsWith('.') || e.name === 'node_modules') continue;
      out.push(...findChapters(p));
    } else if (/^\d+-.+\.json$/.test(e.name)) out.push(p);
  }
  return out.sort();
}

const kb = (p) => `${(fs.statSync(p).size / 1024).toFixed(0)} KB`;

async function buildChapter(file, r, patternPath) {
  const ch = readJson(file);
  if (!ch || !Array.isArray(ch.blocks) || !ch.title) throw new Error('not a chapter JSON (missing title/blocks)');
  const chapterDir = path.dirname(file);
  const base = path.basename(file, '.json');
  const outDir = path.join(chapterDir, 'files');
  fs.mkdirSync(outDir, { recursive: true });

  // Rasterise svg/image blocks for the slides.
  const images = new Map();
  let n = 0;
  for (const b of ch.blocks) {
    if (b.type === 'svg' && b.xml) {
      images.set(b, await r.svgToPng(b.xml, path.join(r.tmp, `${base}-svg${n++}.png`)));
    } else if (b.type === 'image' && b.src) {
      const src = path.resolve(chapterDir, b.src);
      if (!fs.existsSync(src)) {
        console.warn(`  ! image not found: ${b.src}`);
        continue;
      }
      images.set(b, await r.prepareImage(src, path.join(r.tmp, `${base}-img${n++}.png`)));
    }
  }

  const pptxPath = path.join(outDir, `${base}.pptx`);
  const { slides } = await buildPptx(ch, pptxPath, { images, patternPath });

  const pdfs = [];
  for (const lang of ['en', 'ar']) {
    const out = path.join(outDir, `${base}-${lang}.pdf`);
    await r.pdf(chapterHtml(ch, lang, chapterDir), out, { footerTemplate: footerTemplate(ch, lang) });
    pdfs.push(out);
  }
  const rel = (p) => path.relative(USER_CWD, p);
  console.log(`  ${rel(pptxPath)} (${slides} slides, ${kb(pptxPath)})`);
  for (const p of pdfs) console.log(`  ${rel(p)} (${kb(p)})`);
}

async function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const files = args.length ? args.map((a) => path.resolve(USER_CWD, a)) : findChapters(CONTENT_DIR);
  if (!files.length) {
    console.log(`docgen: no chapter files found in ${CONTENT_DIR}`);
    return;
  }
  const r = await new Renderer().start();
  let failed = 0;
  try {
    const patternPath = await r.patternPng(path.join(r.tmp, 'pattern.jpg'));
    for (const f of files) {
      console.log(`docgen: ${path.relative(USER_CWD, f)}`);
      try {
        await buildChapter(f, r, patternPath);
      } catch (e) {
        failed++;
        console.error(`  ERROR: ${e.stack || e.message}`);
      }
    }
  } finally {
    await r.close();
  }
  console.log(`docgen: ${files.length - failed}/${files.length} chapter(s) built`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
