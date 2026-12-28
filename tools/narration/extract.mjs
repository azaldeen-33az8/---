// Reads the narration sentences out of every content/<class>/video/NN.html  ->  JSON on stdout.
import { createRequire } from 'node:module';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const CONTENT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../content');
const browser = await chromium.launch();
const out = [];
for (const cls of readdirSync(CONTENT).sort()) {
  const dir = path.join(CONTENT, cls, 'video');
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => /^\d+\.html$/.test(x)).sort()) {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.join(dir, f)).href);
    await page.waitForFunction('typeof P !== "undefined" && P.L');
    // split() is the player's own caption splitter, so cues line up with captions
    const r = await page.evaluate('({ key: P.S.id + "/" + P.L.id, en: P.L.scenes.map(s => split(s.n[0])), ar: P.L.scenes.map(s => split(s.n[1])) })');
    out.push({ cls, nn: f.slice(0, -5), ...r });
    await page.close();
  }
}
await browser.close();
process.stdout.write(JSON.stringify(out));
