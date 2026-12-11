import { themes } from '../theme/tokens';

// Content diagrams (SPEC block `svg`) are authored with the DARK theme palette
// (accent, text, muted, danger and their rgba() tints). To keep them readable in the light theme
// (cyan background, black accents) we re-map those source colours to the active theme's tokens.

function toRgb(color) {
  if (!color) return null;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(color);
  if (rgb) return [rgb[1], rgb[2], rgb[3]].map(Number);
  return null;
}

const SOURCE_KEYS = ['accent', 'heading', 'text', 'muted', 'danger'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Returns the SVG markup with dark-palette colours replaced by `colors` (no-op for the dark theme). */
export function themeSvg(xml, colors) {
  const src = themes.dark.colors;
  let out = String(xml || '');
  for (const key of SOURCE_KEYS) {
    const from = src[key];
    const to = colors[key];
    if (!from || !to || from.toLowerCase() === to.toLowerCase()) continue;
    // solid hex (any case)
    out = out.replace(new RegExp(esc(from), 'gi'), to);
    // rgba() tints of the same colour keep their alpha
    const f = toRgb(from);
    const t = toRgb(to);
    if (f && t) {
      out = out.replace(new RegExp(`rgba\\(\\s*${f[0]}\\s*,\\s*${f[1]}\\s*,\\s*${f[2]}\\s*,`, 'g'), `rgba(${t[0]},${t[1]},${t[2]},`);
    }
  }
  return out;
}

/** Parse "0 0 W H" from the root <svg viewBox>; falls back to width/height attributes, then 16:9. */
export function svgAspect(xml) {
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(xml || '');
  if (vb) return { w: Number(vb[1]), h: Number(vb[2]) };
  const w = /<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i.exec(xml || '');
  const h = /<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i.exec(xml || '');
  if (w && h) return { w: Number(w[1]), h: Number(h[1]) };
  return { w: 16, h: 9 };
}
