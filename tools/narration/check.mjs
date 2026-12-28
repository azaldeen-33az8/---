// Plays every scene of every video in Chromium over http and checks sound, captions, and scene changes.
//   node check.mjs [class/NN ...]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const CONTENT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../content');
const only = process.argv.slice(2);
const vids = readdirSync(CONTENT).sort().flatMap((c) => {
  const d = path.join(CONTENT, c, 'video');
  return existsSync(d) ? readdirSync(d).filter((f) => /^\d+\.html$/.test(f)).map((f) => `${c}/${f.slice(0, -5)}`) : [];
}).filter((v) => !only.length || only.includes(v));

const server = createServer((q, r) => {
  const f = path.join(CONTENT, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if (!f.startsWith(CONTENT) || !existsSync(f)) { r.writeHead(404); return r.end(); }
  const b = readFileSync(f), type = f.endsWith('.mp3') ? 'audio/mpeg' : 'text/html; charset=utf-8';
  const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
  if (!m) { r.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': b.length }); return r.end(b); }
  const s = +m[1], e = m[2] ? +m[2] : b.length - 1;
  r.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${s}-${e}/${b.length}`, 'content-length': e - s + 1 });
  r.end(b.subarray(s, e + 1));
}).listen(0);
await new Promise((ok) => server.once('listening', ok));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });

// runs inside the page
const run = async () => {
  const bad = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms = 5000) => { const t = performance.now(); while (!f()) { if (performance.now() - t > ms) return false; await wait(25); } return true; };
  const A = AUDIO[P.S.id + '/' + P.L.id], n = P.L.scenes.length;
  if (A.dur[LANG].length !== n) bad.push(`has ${A.dur[LANG].length} clips for ${n} scenes`);
  play();
  for (let i = 0; i < n; i++) {
    if (!(await until(() => P.i === i && P.au && !P.au.paused && P.au.currentTime > 0 && P.au.src.endsWith(`${LANG}-${String(i + 1).padStart(2, '0')}.mp3`)))) { bad.push(`scene ${i + 1}: did not start`); go(i); continue; }
    const d = A.dur[LANG][i], c = A.cues[LANG][i];
    if (Math.abs(P.au.duration - d) > 0.2) bad.push(`scene ${i + 1}: file ${P.au.duration}s, expected ${d}s`);
    if (c.length !== P.sents.length) bad.push(`scene ${i + 1}: ${c.length} cues, ${P.sents.length} captions`);
    if (i === 0) {                                 // pause and resume must continue from the same place
      P.au.currentTime = 2; await wait(300); pause(); const t = P.t; await wait(200); play(); await wait(300);
      if (P.t < t || P.t > t + 1) bad.push(`resume jumped from ${t}s to ${P.t}s`);
    }
    const j = c.length >> 1;                       // jump to a middle sentence, its caption must show
    P.au.currentTime = c[j] + 0.1;
    if (!(await until(() => document.querySelector('.st-cap').textContent === P.sents[j].replace(/<[^>]+>/g, ''), 1500))) bad.push(`scene ${i + 1}: caption ${j + 1} not shown`);
    P.au.currentTime = Math.max(0, d - 0.2);       // near the end: must move on by itself
  }
  if (!(await until(() => P.ended))) bad.push('did not end');
  if (P.auBad) bad.push('fell back to browser voice');
  return { bad, n, total: A.dur[LANG].reduce((a, b) => a + b, 0) };
};

let failed = 0, scenes = 0, secs = 0;
const queue = vids.flatMap((v) => ['en', 'ar'].map((l) => [v, l]));
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let job; (job = queue.shift());) {
    const [v, l] = job, page = await browser.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push('page error: ' + e.message));
    page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && errs.push(`${r.status()} ${r.url()}`));
    await page.goto(`${base}/${v.replace('/', '/video/')}.html?lang=${l}`);
    await page.waitForFunction('typeof P !== "undefined" && P.L');
    const r = await page.evaluate(run);
    const bad = [...errs, ...r.bad]; scenes += r.n; secs += r.total; failed += bad.length ? 1 : 0;
    console.log(`${bad.length ? 'FAIL' : 'ok  '} ${v} ${l}: ${r.n} scenes, ${(r.total / 60).toFixed(1)} min${bad.length ? '\n     ' + bad.slice(0, 8).join('\n     ') : ''}`);
    await page.close();
  }
}));
console.log(`${scenes} scenes, ${(secs / 60).toFixed(0)} minutes, ${failed} videos failed`);
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
