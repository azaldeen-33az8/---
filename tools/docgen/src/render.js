// Chromium (Playwright) based rendering: SVG -> PNG, image measuring, background pattern, HTML -> PDF.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadPlaywright, fontFaceCss, fileUrl, FONT_STACK } from './common.js';

export class Renderer {
  async start() {
    const { chromium } = loadPlaywright();
    this.browser = await chromium.launch();
    this.tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'docgen-'));
    return this;
  }

  async close() {
    if (this.browser) await this.browser.close();
    if (this.tmp) fs.rmSync(this.tmp, { recursive: true, force: true });
  }

  async newPage(opts = {}) {
    const ctx = await this.browser.newContext({ deviceScaleFactor: opts.scale || 1 });
    const page = await ctx.newPage();
    page._ctx = ctx;
    return page;
  }

  /** Write html to a temp file and open it (file:// pages may load file:// fonts). */
  async openHtml(page, html) {
    const f = path.join(this.tmp, `${crypto.randomUUID()}.html`);
    fs.writeFileSync(f, html);
    await page.goto(fileUrl(f), { waitUntil: 'load' });
    const ok = await page.evaluate(async () => {
      const specs = [["16px 'Noto Naskh Arabic'", 'مرحبا'], ["bold 16px 'Noto Naskh Arabic'", 'مرحبا'], ["16px 'Noto Sans'", 'Hello'], ["bold 16px 'Noto Sans'", 'Hello']];
      const loaded = await Promise.all(specs.map(([f, t]) => document.fonts.load(f, t)));
      await document.fonts.ready;
      return loaded.every((l) => l.length > 0) && specs.every(([f, t]) => document.fonts.check(f, t));
    });
    if (!ok) throw new Error('docgen: bundled fonts failed to load');
  }

  /**
   * Render an SVG string to a transparent PNG. Returns { path, width, height } (CSS px of the drawing).
   */
  async svgToPng(xml, outPath, { width = 1200, scale = 2 } = {}) {
    const page = await this.newPage({ scale });
    try {
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>${fontFaceCss()}
html,body{margin:0;padding:0;background:transparent}
#box{width:${width}px;font-family:${FONT_STACK.en}}
#box svg{display:block;width:100%;height:auto}
</style></head><body><div id="box">${xml}</div></body></html>`;
      await this.openHtml(page, html);
      const el = await page.$('#box svg');
      const box = await el.boundingBox();
      await el.screenshot({ path: outPath, omitBackground: true });
      return { path: outPath, width: box.width, height: box.height };
    } finally {
      await page._ctx.close();
    }
  }

  /** Natural size of an image; non PNG/JPEG/GIF images are rasterised to PNG. */
  async prepareImage(file, outPath) {
    const ext = path.extname(file).toLowerCase();
    const page = await this.newPage({ scale: 1 });
    try {
      const html = `<!doctype html><html><body style="margin:0;background:transparent"><img id="i" src="${fileUrl(file)}"></body></html>`;
      await this.openHtml(page, html.replace('<body', `<head><style>${fontFaceCss()}</style></head><body`));
      const size = await page.evaluate(() => {
        const i = document.getElementById('i');
        return { width: i.naturalWidth, height: i.naturalHeight };
      });
      if (!size.width) throw new Error(`docgen: cannot load image ${file}`);
      if (['.png', '.jpg', '.jpeg', '.gif'].includes(ext)) return { path: file, ...size };
      const el = await page.$('#i');
      await el.screenshot({ path: outPath, omitBackground: true });
      return { path: outPath, ...size };
    } finally {
      await page._ctx.close();
    }
  }

  /** Render the faint Islamic-geometric background used on the slides. */
  async patternPng(outPath, width = 1920, height = 1080) {
    const page = await this.newPage({ scale: 1 });
    try {
      await page.setViewportSize({ width, height });
      await page.setContent(
        `<!doctype html><html><body style="margin:0">${patternSvg(width, height)}</body></html>`,
      );
      await page.screenshot({ path: outPath, type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width, height } });
      return outPath;
    } finally {
      await page._ctx.close();
    }
  }

  async pdf(html, outPath, { footerTemplate, headerTemplate = '<span></span>' } = {}) {
    const page = await this.newPage({ scale: 1 });
    try {
      await this.openHtml(page, html);
      await page.emulateMedia({ media: 'print' });
      await page.pdf({
        path: outPath,
        format: 'A4',
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate,
        footerTemplate,
        margin: { top: '18mm', bottom: '20mm', left: '17mm', right: '17mm' },
        outline: true,
        tagged: true,
      });
    } finally {
      await page._ctx.close();
    }
  }
}

/**
 * SPEC background pattern: faint triangular grid (6 directions) + thicker three-armed
 * pinwheel polylines on a hexagonal lattice. Light gray at ~4–6% opacity over black.
 */
export function patternSvg(width, height, { s = 54, bg = '#0A0A0B', stroke = '#D6D9DE' } = {}) {
  const h = (s * Math.sqrt(3)) / 2;
  const lines = [];
  const pad = Math.max(width, height);
  // horizontal
  for (let y = 0; y <= height + h; y += h) lines.push(`M${-pad} ${y.toFixed(1)}H${width + pad}`);
  // +60 and -60 degree lines through lattice points on y=0
  const dx = height / Math.tan(Math.PI / 3);
  for (let x = -pad - dx; x <= width + pad; x += s) {
    lines.push(`M${x.toFixed(1)} 0L${(x + dx * 2).toFixed(1)} ${(height * 2).toFixed(1)}`);
    lines.push(`M${x.toFixed(1)} 0L${(x - dx * 2).toFixed(1)} ${(height * 2).toFixed(1)}`);
  }
  // pinwheels on the sqrt(3)-scaled sublattice
  const dir = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const wheels = [];
  const rows = Math.ceil(height / h) + 2;
  const cols = Math.ceil(width / s) + 3;
  for (let b = -1; b < rows; b++) {
    for (let a = -Math.ceil(rows / 2) - 2; a < cols; a++) {
      if ((((a - b) % 3) + 3) % 3 !== 0) continue;
      const cx = a * s + b * (s / 2);
      const cy = b * h;
      if (cx < -2 * s || cx > width + 2 * s) continue;
      for (const th of [0, 120, 240]) {
        const [x1, y1] = dir(th);
        const [x2, y2] = dir(th + 60);
        const p1 = [cx + s * x1, cy + s * y1];
        const p2 = [p1[0] + s * x2, p1[1] + s * y2];
        wheels.push(`M${cx.toFixed(1)} ${cy.toFixed(1)}L${p1[0].toFixed(1)} ${p1[1].toFixed(1)}L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="100%" height="100%" fill="${bg}"/>
<path d="${lines.join('')}" stroke="${stroke}" stroke-opacity="0.035" stroke-width="1" fill="none"/>
<path d="${wheels.join('')}" stroke="${stroke}" stroke-opacity="0.06" stroke-width="2.2" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`;
}
