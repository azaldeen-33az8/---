// Pre-renders assets/pattern-hat.svg to a PNG for native (white strokes on transparent).
// Usage (needs Playwright + Chromium): node app/scripts/render-pattern.cjs assets/pattern-hat.svg app/assets/pattern-hat.png 1600 1000
// (If playwright is installed globally: NODE_PATH=$(npm root -g) node …)
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [src, out, w, h] = process.argv.slice(2);
  const svg = fs.readFileSync(src, 'utf8');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  await p.setContent(`<html><body style="margin:0;background:transparent"><img style="width:${w}px;height:${h}px;object-fit:cover;display:block" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body></html>`);
  await p.waitForTimeout(500);
  await p.screenshot({ path: out, omitBackground: true });
  await b.close();
})();
