// Print HTML for the single-language PDFs (English LTR, Arabic RTL).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { UI, DEPT, LETTERS, EMBLEM_PATH, escapeHtml, inlineHtml, plain, fileUrl, fontFaceCss, FONT_STACK, className } from './common.js';

// SVG diagrams are drawn for the dark app; remap their palette for white paper.
const PRINT_COLORS = [
  [/#D6D9DE/gi, '#1D1F23'],
  [/#9AA0A8/gi, '#5B616A'],
  [/#0FE6DD/gi, '#0A9A94'],
  [/rgba\(\s*214\s*,\s*217\s*,\s*222\s*,\s*([\d.]+)\s*\)/gi, (_, a) => `rgba(20,22,26,${Math.min(1, Number(a) * 0.7).toFixed(3)})`],
  [/#FF6B6B/gi, '#D64545'],
  [/(fill|stroke)="(white|#fff|#ffffff)"/gi, '$1="#1D1F23"'],
];
export function printSvg(xml) {
  let s = String(xml);
  for (const [re, to] of PRINT_COLORS) s = s.replace(re, to);
  return s;
}

const CSS = (lang) => `
${fontFaceCss()}
@page { size: A4; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: #16171A; background: #fff; font-family: ${FONT_STACK[lang]};
  font-size: ${lang === 'ar' ? '12.4pt' : '10.6pt'}; line-height: ${lang === 'ar' ? 1.85 : 1.55};
  text-align: start; overflow-wrap: break-word; }
strong { font-weight: 700; }
.cover { min-height: 245mm; display: flex; flex-direction: column; break-after: page; }
.band { background: #0A0A0B; color: #D6D9DE; border-radius: 10px; padding: 16px 22px; display: flex; align-items: center; gap: 18px; }
.band img { height: 82px; width: 82px; object-fit: contain; }
.band .dept { font-size: 1.05em; font-weight: 700; }
.band .dept small { display: block; font-weight: 400; color: #9AA0A8; font-size: .85em; }
.band .accent { margin-inline-start: auto; width: 46px; height: 4px; background: #0FE6DD; border-radius: 2px; }
.kicker { margin-top: 48mm; color: #0A8A85; font-weight: 700; letter-spacing: ${lang === 'ar' ? 0 : '.08em'}; text-transform: ${lang === 'ar' ? 'none' : 'uppercase'}; font-size: .95em; }
h1 { font-size: ${lang === 'ar' ? '29pt' : '28pt'}; line-height: 1.25; margin: 6px 0 14px; }
.summary { font-size: 1.08em; color: #3C4047; max-width: 150mm; }
.toc { margin-top: auto; border-top: 2px solid #0FE6DD; padding-top: 10px; color: #3C4047; font-size: .92em; columns: 2; column-gap: 12mm; }
.toc div { break-inside: avoid; padding: 1px 0; }
h2 { font-size: 1.45em; line-height: 1.3; margin: 22px 0 8px; padding-inline-start: 10px; border-inline-start: 4px solid #0FE6DD; break-after: avoid; }
h3 { font-size: 1.15em; margin: 16px 0 6px; color: #0B6E6A; break-after: avoid; }
p { margin: 0 0 9px; }
ul, ol { margin: 0 0 10px; padding-inline-start: 22px; }
li { margin: 2px 0; }
.box { border-radius: 6px; padding: 8px 12px; margin: 0 0 11px; break-inside: avoid; }
.def { background: #F3F4F6; border-inline-start: 4px solid #0FE6DD; }
.def .term { font-weight: 700; color: #0B6E6A; }
.example { border: 1px solid #D5D8DD; }
.example .label, .callout .label { font-weight: 700; }
.example .label { color: #0B6E6A; }
.example p:last-child { margin-bottom: 0; }
.callout { background: #EEFBFA; border-inline-start: 4px solid #0FE6DD; }
.callout.warning { background: #FFF1F1; border-inline-start-color: #D64545; }
.callout.warning .label { color: #B03030; }
.callout.note { background: #F3F4F6; border-inline-start-color: #9AA0A8; }
table { width: 100%; border-collapse: collapse; margin: 0 0 12px; font-size: .93em; line-height: 1.45; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th, td { border: 1px solid #D5D8DD; padding: 5px 8px; vertical-align: top; text-align: start; }
th { background: #F1F2F4; font-weight: 700; }
pre { direction: ltr; text-align: left; background: #F6F7F9; border: 1px solid #E2E4E8; border-radius: 6px; padding: 9px 12px;
  font-family: ${FONT_STACK.mono}; font-size: 9pt; line-height: 1.45; white-space: pre-wrap; margin: 0 0 12px; break-inside: avoid; }
.lang-tag { font-family: ${FONT_STACK.en}; font-size: 7.5pt; color: #5B616A; text-transform: uppercase; letter-spacing: .06em; margin-bottom: 2px; }
.formula { direction: ltr; text-align: center; font-family: 'Cambria Math', 'DejaVu Serif', serif; font-size: 1.35em; margin: 6px 0 4px; break-inside: avoid; }
figure { margin: 4px 0 14px; break-inside: avoid; text-align: center; }
figure svg { width: 100%; height: auto; max-height: 120mm; }
figure img { max-width: 100%; max-height: 120mm; }
figcaption, .fcap { color: #5B616A; font-size: .88em; font-style: ${lang === 'ar' ? 'normal' : 'italic'}; margin-top: 4px; text-align: center; }
.quiz { break-before: page; }
.q { break-inside: avoid; margin: 0 0 12px; }
.q .prompt { font-weight: 700; }
.q .prompt .n { color: #0A8A85; }
.q ol.opts { list-style: none; padding-inline-start: 22px; margin: 4px 0 0; }
.q ol.opts li::before { content: attr(data-l) ")"; display: inline-block; min-width: 1.6em; color: #5B616A; font-weight: 700; }
.tf { font-size: .8em; color: #5B616A; font-weight: 400; }
.key { break-before: page; }
.ans { break-inside: avoid; border-bottom: 1px solid #E2E4E8; padding: 6px 0 8px; font-size: .94em; }
.ans .head { font-weight: 700; }
.ans .head .c { color: #0A8A85; }
.ans .why { margin: 3px 0 0; padding-inline-start: 18px; color: #3C4047; }
.ans .why li::marker { color: #9AA0A8; }
`;

const t = (v, lang) => (v && typeof v === 'object' ? v[lang] ?? '' : String(v ?? ''));

function blockHtml(b, lang, chapterDir) {
  switch (b.type) {
    case 'heading': {
      const tag = b.level <= 2 ? 'h2' : 'h3';
      return `<${tag}>${inlineHtml(t(b.text, lang))}</${tag}>`;
    }
    case 'paragraph':
      return `<p>${inlineHtml(t(b.text, lang))}</p>`;
    case 'list': {
      const tag = b.ordered ? 'ol' : 'ul';
      return `<${tag}>${b.items.map((i) => `<li>${inlineHtml(t(i, lang))}</li>`).join('')}</${tag}>`;
    }
    case 'definition':
      return `<div class="box def"><span class="term">${inlineHtml(t(b.term, lang))}:</span> ${inlineHtml(t(b.text, lang))}</div>`;
    case 'example': {
      const paras = t(b.text, lang).split('\n').map((l) => `<p>${inlineHtml(l)}</p>`).join('');
      return `<div class="box example"><p class="label">${UI.example[lang]}: ${inlineHtml(t(b.title, lang))}</p>${paras}</div>`;
    }
    case 'callout': {
      const v = ['tip', 'note', 'warning'].includes(b.variant) ? b.variant : 'note';
      return `<div class="box callout ${v}"><span class="label">${UI[v][lang]}:</span> ${inlineHtml(t(b.text, lang))}</div>`;
    }
    case 'table':
      return `<table><thead><tr>${b.headers.map((h) => `<th>${inlineHtml(t(h, lang))}</th>`).join('')}</tr></thead><tbody>${b.rows
        .map((r) => `<tr>${r.map((c) => `<td>${inlineHtml(t(c, lang))}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`;
    case 'code':
      return `<pre>${b.language ? `<div class="lang-tag">${escapeHtml(b.language)}</div>` : ''}${escapeHtml(String(b.code).replace(/\s+$/, ''))}</pre>`;
    case 'formula':
      return `<figure><div class="formula">${escapeHtml(b.text)}</div>${b.caption ? `<figcaption>${inlineHtml(t(b.caption, lang))}</figcaption>` : ''}</figure>`;
    case 'svg':
      return `<figure>${printSvg(b.xml)}${b.caption ? `<figcaption>${inlineHtml(t(b.caption, lang))}</figcaption>` : ''}</figure>`;
    case 'image': {
      const src = fileUrl(path.resolve(chapterDir, b.src));
      return `<figure><img src="${src}" alt="${escapeHtml(plain(t(b.alt, lang)))}"><figcaption>${inlineHtml(t(b.alt, lang))}</figcaption></figure>`;
    }
    default:
      return '';
  }
}

function quizHtml(quiz, lang) {
  if (!quiz?.length) return '';
  const qs = quiz
    .map((q, i) => {
      const opts = q.options.map((o, k) => `<li data-l="${LETTERS[lang][k]}">${inlineHtml(t(o, lang))}</li>`).join('');
      const tf = q.type === 'truefalse' ? ` <span class="tf">(${UI.trueFalse[lang]})</span>` : '';
      return `<div class="q"><div class="prompt"><span class="n">${i + 1}.</span> ${inlineHtml(t(q.prompt, lang))}${tf}</div><ol class="opts">${opts}</ol></div>`;
    })
    .join('');
  const key = quiz
    .map((q, i) => {
      const c = q.correct;
      const why = q.options
        .map((o, k) => {
          if (k === c) return '';
          const e = q.optionExplanations?.[k];
          if (!e) return '';
          return `<li><strong>${LETTERS[lang][k]})</strong> ${inlineHtml(t(e, lang))}</li>`;
        })
        .join('');
      return `<div class="ans"><div class="head">${i + 1}. <span class="c">${LETTERS[lang][c]})</span> ${inlineHtml(t(q.options[c], lang))}</div>
<div>${inlineHtml(t(q.explanation, lang))}</div>${why ? `<ul class="why">${why}</ul>` : ''}</div>`;
    })
    .join('');
  return `<section class="quiz"><h2>${UI.checkYourself[lang]}</h2>${qs}</section>
<section class="key"><h2>${UI.answerKey[lang]}</h2>${key}</section>`;
}

export function chapterHtml(ch, lang, chapterDir) {
  const cls = className(ch.class);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const toc = ch.blocks.filter((b) => b.type === 'heading' && b.level <= 2).map((b) => `<div>${inlineHtml(t(b.text, lang))}</div>`).join('');
  const deptName = lang === 'ar' ? 'قسم الذكاء الاصطناعي والروبوتات' : 'AI & Robotics Department';
  const uni = lang === 'ar' ? 'جامعة الفراهيدي' : 'Al-Farahidi University';
  return `<!doctype html>
<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">
<title>${escapeHtml(t(ch.title, lang))}</title>
<style>${CSS(lang)}</style></head>
<body>
<section class="cover">
  <div class="band"><img src="${fileUrl(EMBLEM_PATH)}" alt=""><div class="dept">${deptName}<small>${uni}</small></div><div class="accent"></div></div>
  <div class="kicker">${escapeHtml(cls[lang])} · ${UI.chapter[lang]} ${ch.number}</div>
  <h1>${inlineHtml(t(ch.title, lang))}</h1>
  ${ch.summary ? `<p class="summary">${inlineHtml(t(ch.summary, lang))}</p>` : ''}
  ${toc ? `<div class="toc">${toc}</div>` : ''}
</section>
<main>
${ch.blocks.map((b) => blockHtml(b, lang, chapterDir)).join('\n')}
</main>
${quizHtml(ch.quiz, lang)}
</body></html>`;
}

let footerFont = null;
function footerFontCss() {
  if (footerFont === null) {
    try {
      const require = createRequire(import.meta.url);
      const dir = path.join(path.dirname(require.resolve('@fontsource/noto-naskh-arabic/package.json')), 'files');
      const b64 = fs.readFileSync(path.join(dir, 'noto-naskh-arabic-arabic-400-normal.woff2')).toString('base64');
      footerFont = `@font-face{font-family:'FooterArabic';src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
    } catch {
      footerFont = '';
    }
  }
  return footerFont;
}

export function footerTemplate(ch, lang) {
  const cls = className(ch.class);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const left = `${escapeHtml(cls[lang])} · ${UI.chapter[lang]} ${ch.number}: ${escapeHtml(plain(t(ch.title, lang)))}`;
  return `<style>${footerFontCss()}</style>
<div dir="${dir}" style="width:100%;margin:0 17mm;display:flex;justify-content:space-between;align-items:center;
font-family:${lang === 'ar' ? "'FooterArabic','DejaVu Sans',sans-serif" : "'DejaVu Sans',sans-serif"};font-size:8px;color:#6B7078;
border-top:0.6px solid #D5D8DD;padding-top:4px;-webkit-print-color-adjust:exact;">
<span>${left}</span>
<span><span style="color:#0A8A85">${UI.page[lang]} <span class="pageNumber"></span></span> ${UI.of[lang]} <span class="totalPages"></span></span>
</div>`;
}

export { DEPT };
