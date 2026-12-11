// Bilingual PPTX: English column (left, LTR) and Arabic column (right, RTL) on every slide.
import fs from 'node:fs';
import path from 'node:path';
import PptxGenJS from 'pptxgenjs';
import { THEME, UI, DEPT, LETTERS, LOGO_PATH, boldRuns, plain, className } from './common.js';

// ---- geometry (inches, 16:9 = 13.333 x 7.5) ----
const W = 13.333;
const H = 7.5;
const M = 0.55; // side margin
const GAP = 0.45; // gap between columns
const CW = (W - 2 * M - GAP) / 2; // column width
const X = { en: M, ar: M + CW + GAP };
const BODY_TOP = 1.42;
const BODY_BOTTOM = 6.78;
const CAP = BODY_BOTTOM - BODY_TOP; // usable body height
const BLOCK_GAP = 0.14;
const PAD = 0.13; // inner padding of boxed blocks

const FONT = { en: 'Arial', ar: 'Arial' };
const LANG = { en: 'en-US', ar: 'ar-SA' };
const SIZE = { body: 15, small: 12.5, h3: 17, table: 11.5, code: 12, caption: 11.5 };
const LINE = 1.28; // line height multiple used for estimation and for the slide text
// Average glyph advance as a fraction of the font size. Deliberately generous so text never overflows.
const ADV = { en: 0.48, ar: 0.46, mono: 0.62 };

// ---------- text measurement ----------
function wrapCount(text, widthIn, size, adv) {
  const maxChars = Math.max(4, Math.floor((widthIn * 72) / (size * adv)));
  let total = 0;
  for (const hard of String(text).split('\n')) {
    const words = hard.split(/\s+/).filter(Boolean);
    let lines = 1;
    let cur = 0;
    for (const w of words) {
      let wl = w.length;
      if (cur === 0) cur = wl;
      else if (cur + 1 + wl <= maxChars) cur += 1 + wl;
      else {
        lines++;
        cur = wl;
      }
      while (cur > maxChars) {
        lines++;
        cur -= maxChars;
      }
    }
    total += lines;
  }
  return total;
}

/** paragraph = { runs:[{text,bold,color,italic}], size, bullet, indent(in), after(pt), mono } */
function paraHeight(p, lang, widthIn) {
  const txt = p.runs.map((r) => r.text).join('');
  const adv = p.mono ? ADV.mono : ADV[lang] * (p.runs.some((r) => r.bold) ? 1.04 : 1);
  const lines = wrapCount(txt, widthIn - (p.indent || 0), p.size, adv);
  return (lines * p.size * LINE + (p.after ?? 6)) / 72;
}

function parasHeight(paras, lang, widthIn) {
  return paras.reduce((s, p) => s + paraHeight(p, lang, widthIn), 0);
}

// ---------- block -> slide items ----------
const T = (t, lang) => (t && typeof t === 'object' ? t[lang] ?? '' : String(t ?? ''));
const md = (s, extra = {}) => boldRuns(s).map((r) => ({ text: r.text, bold: r.bold, ...extra }));
const para = (runs, o = {}) => ({ runs, size: SIZE.body, after: 6, ...o });

const SENT = /(?<=[.!?؟;؛])\s+/;
function splitSentences(s) {
  const parts = String(s).split(SENT).filter(Boolean);
  return parts.length ? parts : [String(s)];
}
/** Split a string into [head, tail] at a sentence boundary near fraction r of its length. */
function splitAt(s, r) {
  const sents = splitSentences(s);
  if (sents.length < 2) return null;
  const total = s.length;
  let acc = 0;
  let k = 0;
  while (k < sents.length - 1 && acc + sents[k].length <= total * r) acc += sents[k++].length + 1;
  if (k === 0) return null;
  return [sents.slice(0, k).join(' '), sents.slice(k).join(' ')];
}

/**
 * A "col" item has per-language paragraph lists (rendered in both columns at the same y).
 * Other kinds: table, full (image/code/formula).
 */
function colItem(en, ar, o = {}) {
  const inner = o.box ? CW - 2 * PAD - (o.bar ? 0.06 : 0) : CW;
  const h = Math.max(parasHeight(en, 'en', inner), parasHeight(ar, 'ar', inner)) + (o.box ? 2 * PAD - 0.05 : 0);
  return { kind: 'col', en, ar, h, ...o };
}

function blockToItems(b, ctx) {
  switch (b.type) {
    case 'heading':
      return [{ kind: 'heading', level: b.level, text: b.text }];
    case 'paragraph':
      return [mkParagraph(b.text)];
    case 'list':
      return [mkList(b.ordered, b.items, 0)];
    case 'definition':
      return [mkDefinition(b.term, b.text)];
    case 'example':
      return [mkExample(b.title, b.text)];
    case 'callout':
      return [mkCallout(b.variant, b.text)];
    case 'table':
      return [mkTable(b.headers, b.rows)];
    case 'code':
      return [mkCode(b.code, b.language)];
    case 'formula': {
      const out = [{ kind: 'formula', text: b.text, h: 0.75 }];
      if (b.caption) out.push(mkCaption(b.caption));
      return out;
    }
    case 'svg':
    case 'image': {
      const img = ctx.images.get(b);
      if (!img) return [];
      const out = [{ kind: 'image', img, h: 0, keepWithNext: !!(b.caption || b.alt) }];
      const cap = b.caption || (b.type === 'image' ? b.alt : null);
      if (cap) out.push(mkCaption(cap));
      return out;
    }
    default:
      return [];
  }
}

function mkParagraph(t) {
  const it = colItem([para(md(T(t, 'en')))], [para(md(T(t, 'ar')))]);
  it.split = (r) => {
    const e = splitAt(T(t, 'en'), r);
    const a = splitAt(T(t, 'ar'), r);
    if (!e || !a) return null;
    return [mkParagraph({ en: e[0], ar: a[0] }), mkParagraph({ en: e[1], ar: a[1] })];
  };
  return it;
}

function mkList(ordered, items, start) {
  const mk = (lang) =>
    items.map((t, i) =>
      ordered
        ? para([{ text: `${start + i + 1}. ` }, ...md(T(t, lang))], { after: 4 })
        : para(md(T(t, lang)), { bullet: true, indent: 0.25, after: 4 }),
    );
  const it = colItem(mk('en'), mk('ar'));
  it.splitItems = (n) => (n > 0 && n < items.length ? [mkList(ordered, items.slice(0, n), start), mkList(ordered, items.slice(n), start + n)] : null);
  it.count = items.length;
  return it;
}

function mkDefinition(term, text) {
  const mk = (lang) => [para([{ text: T(term, lang), bold: true, color: THEME.cyan }, { text: ': ' }, ...md(T(text, lang))])];
  return colItem(mk('en'), mk('ar'), { box: true, bar: true });
}

function mkExample(title, text, cont = false) {
  const mk = (lang) => {
    const ps = [];
    if (!cont) ps.push(para([{ text: `${UI.example[lang]}: `, bold: true, color: THEME.cyan }, { text: plain(T(title, lang)), bold: true }], { after: 3 }));
    for (const line of T(text, lang).split('\n')) ps.push(para(md(line), { size: SIZE.body - 1, after: 3 }));
    return ps;
  };
  const it = colItem(mk('en'), mk('ar'), { box: true });
  it.split = (r) => {
    const e = splitAt(T(text, 'en'), r);
    const a = splitAt(T(text, 'ar'), r);
    if (!e || !a) return null;
    return [mkExample(title, { en: e[0], ar: a[0] }, cont), mkExample(title, { en: e[1], ar: a[1] }, true)];
  };
  return it;
}

function mkCallout(variant, text) {
  const label = UI[variant] || UI.note;
  const color = variant === 'warning' ? THEME.red : THEME.cyan;
  const mk = (lang) => [para([{ text: `${label[lang]}: `, bold: true, color }, ...md(T(text, lang))], { size: SIZE.body - 1 })];
  return colItem(mk('en'), mk('ar'), { box: true, bar: true, barColor: color });
}

function mkCaption(t) {
  const mk = (lang) => [para([{ text: plain(T(t, lang)), italic: true, color: THEME.muted }], { size: SIZE.caption, after: 2 })];
  return colItem(mk('en'), mk('ar'));
}

function tableHeight(headers, rows, lang) {
  const colW = CW / headers.length - 0.16;
  const rowH = (cells, size) =>
    Math.max(...cells.map((c) => wrapCount(plain(T(c, lang)), colW, size, ADV[lang] * 1.03))) * (size * 1.22) / 72 + 0.1;
  return [rowH(headers, SIZE.table), ...rows.map((r) => rowH(r, SIZE.table))];
}

function mkTable(headers, rows) {
  const en = tableHeight(headers, rows, 'en');
  const ar = tableHeight(headers, rows, 'ar');
  const rowHs = en.map((h, i) => Math.max(h, ar[i]));
  const h = rowHs.reduce((a, b) => a + b, 0);
  return {
    kind: 'table',
    headers,
    rows,
    rowHs,
    h,
    count: rows.length,
    splitItems: (n) => (n > 0 && n < rows.length ? [mkTable(headers, rows.slice(0, n)), mkTable(headers, rows.slice(n))] : null),
  };
}

function mkCode(code, language) {
  const lines = String(code).replace(/\s+$/, '').split('\n');
  const width = W - 2 * M - 2 * PAD;
  const h = wrapCount(lines.join('\n'), width, SIZE.code, ADV.mono) * (SIZE.code * 1.2) / 72 + 2 * PAD;
  return {
    kind: 'code',
    code: lines.join('\n'),
    language,
    h,
    count: lines.length,
    splitItems: (n) => (n > 0 && n < lines.length ? [mkCode(lines.slice(0, n).join('\n'), language), mkCode(lines.slice(n).join('\n'), language)] : null),
  };
}

function mkQuestion(q, i) {
  const mk = (lang) => {
    const ps = [para([{ text: `${i + 1}. `, bold: true, color: THEME.cyan }, ...md(T(q.prompt, lang))], { after: 2 })];
    const opts = q.options.map((o, k) => `${LETTERS[lang][k]}) ${plain(T(o, lang))}`);
    ps.push(para([{ text: opts.join('     ' ), color: THEME.muted }], { size: SIZE.small, after: 8, indent: 0.25 }));
    return ps;
  };
  return colItem(mk('en'), mk('ar'));
}

// ---------- pagination ----------
function imageFit(img, maxH) {
  const maxW = W - 2 * M;
  let w = Math.min(maxW, (img.width / 96) * 1.15); // never upscale wildly
  w = Math.max(w, Math.min(maxW, 6));
  let h = (w * img.height) / img.width;
  if (h > maxH) {
    h = maxH;
    w = (h * img.width) / img.height;
  }
  return { w, h };
}

function paginate(items, firstTitle) {
  const slides = [];
  let cur = null;
  const newSlide = (title, cont = false) => {
    cur = { title, cont, items: [], used: 0 };
    slides.push(cur);
  };
  const remaining = () => CAP - cur.used - (cur.items.length ? BLOCK_GAP : 0);
  const place = (it) => {
    if (cur.items.length) cur.used += BLOCK_GAP;
    cur.items.push(it);
    cur.used += it.h;
  };
  newSlide(firstTitle);

  const queue = [...items];
  while (queue.length) {
    const it = queue.shift();
    if (it.kind === 'heading' && it.level <= 2) {
      if (cur.items.length || slides.length > 1 || cur.title !== firstTitle) newSlide(it.text);
      else cur.title = it.text;
      continue;
    }
    if (it.kind === 'heading') {
      const sub = colItem(
        [para([{ text: plain(T(it.text, 'en')), bold: true, color: THEME.cyan }], { size: SIZE.h3, after: 2 })],
        [para([{ text: plain(T(it.text, 'ar')), bold: true, color: THEME.cyan }], { size: SIZE.h3, after: 2 })],
      );
      const next = queue[0];
      const nextMin = next ? Math.min(next.kind === 'image' ? 2 : next.h ?? 1, 1.2) : 0;
      if (cur.items.length && sub.h + BLOCK_GAP + nextMin > remaining()) newSlide(cur.title, true);
      place(sub);
      continue;
    }
    if (it.kind === 'image') {
      const capH = it.keepWithNext && queue[0] ? queue[0].h + BLOCK_GAP : 0;
      let size = imageFit(it.img, Math.min(CAP - capH, 4.9));
      if (size.h > remaining() - capH) {
        // shrink a little to stay on this slide, otherwise move to a fresh one
        const shrunk = imageFit(it.img, remaining() - capH);
        if (cur.items.length && shrunk.h < Math.min(size.h * 0.8, 2.6)) {
          newSlide(cur.title, true);
        } else size = shrunk;
      }
      place({ ...it, ...size, h: size.h });
      if (capH) place(queue.shift());
      continue;
    }
    if (it.h <= remaining()) {
      place(it);
      continue;
    }
    // does not fit: try to split so that the head fits here
    const room = remaining();
    let parts = null;
    if (it.splitItems) {
      for (let n = it.count - 1; n >= 1; n--) {
        const p = it.splitItems(n);
        if (p && p[0].h <= room) {
          parts = p;
          break;
        }
      }
    } else if (it.split && room > 0.9) {
      for (let r = room / it.h; r > 0.15 && !parts; r -= 0.07) {
        const p = it.split(r);
        if (p && p[0].h <= room) parts = p;
      }
    }
    if (parts && (room > 0.9 || !cur.items.length)) {
      place(parts[0]);
      newSlide(cur.title, true);
      queue.unshift(parts[1]);
      continue;
    }
    if (cur.items.length) {
      newSlide(cur.title, true);
      queue.unshift(it);
      continue;
    }
    // empty slide and still too big: force split in halves (lists/tables/code) or accept (should not happen)
    if (it.splitItems && it.count > 1) {
      const p = it.splitItems(Math.ceil(it.count / 2));
      queue.unshift(...p);
      continue;
    }
    if (it.split) {
      const p = it.split(0.5);
      if (p) {
        queue.unshift(...p);
        continue;
      }
    }
    console.warn('docgen: block taller than a slide could not be split; it may overflow');
    place(it);
  }
  return slides.filter((s) => s.items.length);
}

// ---------- drawing ----------
function runsToText(paras, lang) {
  const out = [];
  paras.forEach((p, pi) => {
    p.runs.forEach((r, ri) => {
      const last = ri === p.runs.length - 1;
      const o = {
        fontFace: p.mono ? 'Consolas' : FONT[lang],
        fontSize: p.size,
        color: r.color || THEME.text,
        bold: !!r.bold,
        italic: !!r.italic,
        lang: LANG[lang],
        align: lang === 'ar' ? 'right' : 'left',
        lineSpacingMultiple: LINE / 1.2,
        paraSpaceAfter: p.after ?? 6,
      };
      if (lang === 'ar') o.rtlMode = true;
      if (p.bullet) o.bullet = { indent: Math.round((p.indent || 0.25) * 72) };
      else if (p.indent) o.indentLevel = 0;
      if (p.indent && !p.bullet) o.margin = 0;
      if (last && pi < paras.length - 1) o.breakLine = true;
      out.push({ text: r.text, options: o });
    });
  });
  return out;
}

function drawCol(slide, it, y) {
  for (const lang of ['en', 'ar']) {
    let x = X[lang];
    let w = CW;
    if (it.box) {
      slide.addShape('rect', { x, y, w, h: it.h, fill: { color: THEME.card }, line: { color: '2A2C31', width: 0.75 } });
      if (it.bar) {
        const bx = lang === 'ar' ? x + w - 0.06 : x;
        slide.addShape('rect', { x: bx, y, w: 0.06, h: it.h, fill: { color: it.barColor || THEME.cyan }, line: { type: 'none' } });
      }
      x += PAD + (it.bar && lang === 'en' ? 0.06 : 0);
      w -= 2 * PAD + (it.bar ? 0.06 : 0);
    }
    slide.addText(runsToText(it[lang], lang), {
      x,
      y: it.box ? y + PAD - 0.03 : y,
      w,
      h: it.box ? it.h - 2 * PAD + 0.06 : it.h,
      margin: 0,
      valign: 'top',
      fit: 'none',
      rtlMode: lang === 'ar',
    });
  }
}

function drawTable(slide, it, y) {
  for (const lang of ['en', 'ar']) {
    const order = it.headers.map((_, i) => i);
    if (lang === 'ar') order.reverse(); // first column on the right in Arabic
    const cell = (t, header) => ({
      text: boldRuns(T(t, lang)).map((r) => ({
        text: r.text,
        options: { bold: header || r.bold, lang: LANG[lang], ...(lang === 'ar' ? { rtlMode: true } : {}) },
      })),
      options: {
        bold: header,
        color: header ? THEME.cyan : THEME.text,
        fill: { color: header ? '16181B' : THEME.surface },
        align: lang === 'ar' ? 'right' : 'left',
        valign: 'middle',
        ...(lang === 'ar' ? { rtlMode: true } : {}),
      },
    });
    const rows = [order.map((i) => cell(it.headers[i], true)), ...it.rows.map((r) => order.map((i) => cell(r[i], false)))];
    slide.addTable(rows, {
      x: X[lang],
      y,
      w: CW,
      colW: order.map(() => CW / order.length),
      rowH: it.rowHs,
      fontFace: FONT[lang],
      fontSize: SIZE.table,
      margin: [0.04, 0.08, 0.04, 0.08],
      border: { type: 'solid', pt: 0.75, color: '33363C' },
      autoPage: false,
    });
  }
}

function drawFull(slide, it, y) {
  if (it.kind === 'image') {
    slide.addImage({ path: it.img.path, x: (W - it.w) / 2, y, w: it.w, h: it.h });
  } else if (it.kind === 'code') {
    slide.addShape('rect', { x: M, y, w: W - 2 * M, h: it.h, fill: { color: '060607' }, line: { color: '2A2C31', width: 0.75 } });
    slide.addText(it.code, {
      x: M + PAD,
      y: y + PAD - 0.03,
      w: W - 2 * M - 2 * PAD,
      h: it.h - 2 * PAD + 0.06,
      margin: 0,
      valign: 'top',
      fontFace: 'Consolas',
      fontSize: SIZE.code,
      color: THEME.text,
      lineSpacingMultiple: 1,
    });
  } else if (it.kind === 'formula') {
    slide.addText(it.text, {
      x: M,
      y,
      w: W - 2 * M,
      h: it.h,
      align: 'center',
      valign: 'middle',
      fontFace: 'Cambria Math',
      fontSize: 24,
      color: THEME.cyan,
      margin: 0,
    });
  }
}

function addTitle(slide, title, cont) {
  for (const lang of ['en', 'ar']) {
    const t = plain(T(title, lang)) + (cont ? ` ${UI.contd[lang]}` : '');
    // one line when possible; shrink down to 16pt, then allow two lines
    const size = Math.max(16, Math.min(26, Math.floor((CW * 72) / (t.length * (lang === "ar" ? 0.62 : 0.56)))));
    slide.addText(t, {
      x: X[lang],
      y: 0.3,
      w: CW,
      h: 0.9,
      margin: 0,
      valign: 'bottom',
      align: lang === 'ar' ? 'right' : 'left',
      fontFace: FONT[lang],
      fontSize: size,
      bold: true,
      color: THEME.text,
      lang: LANG[lang],
      rtlMode: lang === 'ar',
      fit: 'shrink',
    });
  }
  slide.addShape('line', { x: X.en, y: 1.3, w: 1.1, h: 0, line: { color: THEME.cyan, width: 2.5 } });
  slide.addShape('line', { x: X.ar + CW - 1.1, y: 1.3, w: 1.1, h: 0, line: { color: THEME.cyan, width: 2.5 } });
}

function drawSlide(pptx, s) {
  const slide = pptx.addSlide({ masterName: 'CONTENT' });
  addTitle(slide, s.title, s.cont);
  // divider between columns
  const hasCols = s.items.some((i) => i.kind === 'col' || i.kind === 'table');
  if (hasCols) slide.addShape('line', { x: W / 2, y: BODY_TOP, w: 0, h: s.used, line: { color: '2A2C31', width: 0.75 } });
  let y = BODY_TOP;
  for (const it of s.items) {
    if (it.kind === 'col') drawCol(slide, it, y);
    else if (it.kind === 'table') drawTable(slide, it, y);
    else drawFull(slide, it, y);
    y += it.h + BLOCK_GAP;
  }
  return slide;
}

function titleSlide(pptx, ch, cls) {
  const slide = pptx.addSlide({ masterName: 'TITLE' });
  slide.addImage({ path: LOGO_PATH, x: 0.75, y: 1.95, w: 3.4, h: 3.4 });
  slide.addShape('line', { x: 4.6, y: 1.2, w: 0, h: 5.1, line: { color: '2A2C31', width: 1 } });
  const x = 4.95;
  const w = W - x - M;
  const num = ch.number;
  const blocks = [
    { lang: 'en', kicker: `${cls.en.toUpperCase()}  ·  ${UI.chapter.en.toUpperCase()} ${num}`, title: ch.title.en, summary: plain(ch.summary?.en) },
    { lang: 'ar', kicker: `${cls.ar}  ·  ${UI.chapter.ar} ${num}`, title: ch.title.ar, summary: plain(ch.summary?.ar) },
  ];
  let y = 0.95;
  for (const b of blocks) {
    const opts = { x, w, margin: 0, fontFace: FONT[b.lang], lang: LANG[b.lang], align: b.lang === 'ar' ? 'right' : 'left', rtlMode: b.lang === 'ar' };
    slide.addText(b.kicker, { ...opts, y, h: 0.4, fontSize: 14, bold: true, color: THEME.cyan, charSpacing: b.lang === 'en' ? 2 : 0 });
    y += 0.45;
    const tSize = b.title.length > 40 ? 30 : 38;
    const tLines = wrapCount(b.title, w, tSize, ADV[b.lang] * 1.05);
    const th = (tLines * tSize * 1.2) / 72 + 0.05;
    slide.addText(b.title, { ...opts, y, h: th, fontSize: tSize, bold: true, color: THEME.text, valign: 'top' });
    y += th + 0.1;
    if (b.summary) {
      const sSize = 13.5;
      const sh = (wrapCount(b.summary, w, sSize, ADV[b.lang]) * sSize * 1.3) / 72 + 0.05;
      slide.addText(b.summary, { ...opts, y, h: sh, fontSize: sSize, color: THEME.muted, valign: 'top', lineSpacingMultiple: 1.08 });
      y += sh;
    }
    if (b.lang === 'en') {
      y += 0.2;
      slide.addShape('line', { x, y, w, h: 0, line: { color: THEME.cyan, width: 1.25, transparency: 40 } });
      y += 0.25;
    }
  }
  return slide;
}

/**
 * Build the PPTX for one chapter.
 * ctx = { images: Map<block, {path,width,height}>, patternPath }
 */
export async function buildPptx(ch, outPath, ctx) {
  const cls = className(ch.class);
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'AI & Robotics Department, Al-Farahidi University';
  pptx.company = 'Al-Farahidi University';
  pptx.title = `${ch.title.en} — ${ch.title.ar}`;
  pptx.subject = `${cls.en} · ${UI.chapter.en} ${ch.number}`;
  pptx.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' };

  const background = ctx.patternPath ? { path: ctx.patternPath } : { color: THEME.bg };
  pptx.defineSlideMaster({ title: 'TITLE', background });
  pptx.defineSlideMaster({
    title: 'CONTENT',
    background,
    objects: [
      { line: { x: M, y: 6.98, w: W - 2 * M, h: 0, line: { color: '1E2024', width: 0.75 } } },
      {
        text: {
          text: `${cls.en} · ${UI.chapter.en} ${ch.number}: ${ch.title.en}`,
          options: { x: M, y: 7.02, w: 5.6, h: 0.32, fontFace: 'Arial', fontSize: 9.5, color: THEME.muted, margin: 0, valign: 'middle' },
        },
      },
      {
        text: {
          text: `${cls.ar} · ${UI.chapter.ar} ${ch.number}: ${ch.title.ar}`,
          options: { x: W - M - 5.6, y: 7.02, w: 5.6, h: 0.32, fontFace: 'Arial', fontSize: 9.5, color: THEME.muted, margin: 0, valign: 'middle', align: 'right', rtlMode: true, lang: 'ar-SA' },
        },
      },
    ],
    slideNumber: { x: W / 2 - 0.4, y: 7.02, w: 0.8, h: 0.32, fontFace: 'Arial', fontSize: 9.5, color: THEME.cyan, align: 'center', margin: 0 },
  });

  titleSlide(pptx, ch, cls);

  const items = ch.blocks.flatMap((b) => blockToItems(b, ctx));
  const slides = paginate(items, UI.overview);
  for (const s of slides) drawSlide(pptx, s);

  let quizSlides = 0;
  if (ch.quiz?.length) {
    const qItems = ch.quiz.map((q, i) => mkQuestion(q, i));
    const qs = paginate(qItems, UI.checkYourself);
    for (const s of qs) drawSlide(pptx, s);
    quizSlides = qs.length;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await pptx.writeFile({ fileName: outPath, compression: true });
  return { slides: 1 + slides.length + quizSlides };
}
