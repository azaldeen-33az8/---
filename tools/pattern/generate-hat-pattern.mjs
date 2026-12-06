// Generates the background pattern: the aperiodic "hat" monotile tiling
// (Smith, Myers, Kaplan & Goodman-Strauss, 2023) drawn over its kite grid
// (hexagons + centre-to-edge-midpoint spokes), as in the reference image.
// Substitution system ported from Craig S. Kaplan's hatviz (BSD-3-Clause),
// https://github.com/isohedral/hatviz — Copyright (c) 2023, Craig S. Kaplan.
//
// Usage: node tools/pattern/generate-hat-pattern.mjs [width] [height] [edgePx] [out.svg]
import { writeFileSync } from 'node:fs';

const W = +(process.argv[2] || 2400), H = +(process.argv[3] || 1600);
const EDGE = +(process.argv[4] || 20);           // px length of a short hat edge (= half hex edge)
const OUT = process.argv[5] || new URL('../../assets/pattern-hat.svg', import.meta.url).pathname;

const hr3 = Math.sqrt(3) / 2, PI = Math.PI;
const ident = [1, 0, 0, 0, 1, 0];
const pt = (x, y) => ({ x, y });
const hexPt = (x, y) => pt(x + 0.5 * y, hr3 * y);
const padd = (p, q) => pt(p.x + q.x, p.y + q.y);
const psub = (p, q) => pt(p.x - q.x, p.y - q.y);
const inv = (T) => { const d = T[0] * T[4] - T[1] * T[3];
  return [T[4] / d, -T[1] / d, (T[1] * T[5] - T[2] * T[4]) / d, -T[3] / d, T[0] / d, (T[2] * T[3] - T[0] * T[5]) / d]; };
const mul = (A, B) => [A[0] * B[0] + A[1] * B[3], A[0] * B[1] + A[1] * B[4], A[0] * B[2] + A[1] * B[5] + A[2],
  A[3] * B[0] + A[4] * B[3], A[3] * B[1] + A[4] * B[4], A[3] * B[2] + A[4] * B[5] + A[5]];
const trot = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0]; };
const ttrans = (x, y) => [1, 0, x, 0, 1, y];
const rotAbout = (p, a) => mul(ttrans(p.x, p.y), mul(trot(a), ttrans(-p.x, -p.y)));
const transPt = (M, P) => pt(M[0] * P.x + M[1] * P.y + M[2], M[3] * P.x + M[4] * P.y + M[5]);
const matchSeg = (p, q) => [q.x - p.x, p.y - q.y, p.x, q.y - p.y, q.x - p.x, p.y];
const matchTwo = (p1, q1, p2, q2) => mul(matchSeg(p2, q2), inv(matchSeg(p1, q1)));
function intersect(p1, q1, p2, q2) {
  const d = (q2.y - p2.y) * (q1.x - p1.x) - (q2.x - p2.x) * (q1.y - p1.y);
  const uA = ((q2.x - p2.x) * (p1.y - p2.y) - (q2.y - p2.y) * (p1.x - p2.x)) / d;
  return pt(p1.x + uA * (q1.x - p1.x), p1.y + uA * (q1.y - p1.y));
}

const hatOutline = [hexPt(0, 0), hexPt(-1, -1), hexPt(0, -2), hexPt(2, -2), hexPt(2, -1), hexPt(4, -2), hexPt(5, -1),
  hexPt(4, 0), hexPt(3, 0), hexPt(2, 2), hexPt(0, 3), hexPt(0, 2), hexPt(-1, 2)];

class HatTile { constructor(label) { this.label = label; } collect(S, out) { out.push({ S, label: this.label }); } }
class MetaTile {
  constructor(shape) { this.shape = shape; this.children = []; }
  addChild(T, geom) { this.children.push({ T, geom }); }
  evalChild(n, i) { return transPt(this.children[n].T, this.children[n].geom.shape[i]); }
  collect(S, out) { for (const c of this.children) c.geom.collect(mul(S, c.T), out); }
  recentre() {
    let cx = 0, cy = 0; for (const p of this.shape) { cx += p.x; cy += p.y; }
    cx /= this.shape.length; cy /= this.shape.length;
    const tr = pt(-cx, -cy); this.shape = this.shape.map((p) => padd(p, tr));
    const M = ttrans(-cx, -cy); for (const c of this.children) c.T = mul(M, c.T);
  }
}

const H1 = new HatTile('H1'), Hh = new HatTile('H'), Th = new HatTile('T'), Ph = new HatTile('P'), Fh = new HatTile('F');
function initH() {
  const o = [pt(0, 0), pt(4, 0), pt(4.5, hr3), pt(2.5, 5 * hr3), pt(1.5, 5 * hr3), pt(-0.5, hr3)];
  const m = new MetaTile(o);
  m.addChild(matchTwo(hatOutline[5], hatOutline[7], o[5], o[0]), Hh);
  m.addChild(matchTwo(hatOutline[9], hatOutline[11], o[1], o[2]), Hh);
  m.addChild(matchTwo(hatOutline[5], hatOutline[7], o[3], o[4]), Hh);
  m.addChild(mul(ttrans(2.5, hr3), mul([-0.5, -hr3, 0, hr3, -0.5, 0], [0.5, 0, 0, 0, -0.5, 0])), H1);
  return m;
}
function initT() { const m = new MetaTile([pt(0, 0), pt(3, 0), pt(1.5, 3 * hr3)]); m.addChild([0.5, 0, 0.5, 0, 0.5, hr3], Th); return m; }
function initP() {
  const m = new MetaTile([pt(0, 0), pt(4, 0), pt(3, 2 * hr3), pt(-1, 2 * hr3)]);
  m.addChild([0.5, 0, 1.5, 0, 0.5, hr3], Ph);
  m.addChild(mul(ttrans(0, 2 * hr3), mul([0.5, hr3, 0, -hr3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])), Ph);
  return m;
}
function initF() {
  const m = new MetaTile([pt(0, 0), pt(3, 0), pt(3.5, hr3), pt(3, 2 * hr3), pt(-1, 2 * hr3)]);
  m.addChild([0.5, 0, 1.5, 0, 0.5, hr3], Fh);
  m.addChild(mul(ttrans(0, 2 * hr3), mul([0.5, hr3, 0, -hr3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])), Fh);
  return m;
}

const rules = [['H'], [0, 0, 'P', 2], [1, 0, 'H', 2], [2, 0, 'P', 2], [3, 0, 'H', 2], [4, 4, 'P', 2], [0, 4, 'F', 3],
  [2, 4, 'F', 3], [4, 1, 3, 2, 'F', 0], [8, 3, 'H', 0], [9, 2, 'P', 0], [10, 2, 'H', 0], [11, 4, 'P', 2], [12, 0, 'H', 2],
  [13, 0, 'F', 3], [14, 2, 'F', 1], [15, 3, 'H', 4], [8, 2, 'F', 1], [17, 3, 'H', 0], [18, 2, 'P', 0], [19, 2, 'H', 2],
  [20, 4, 'F', 3], [20, 0, 'P', 2], [22, 0, 'H', 2], [23, 4, 'F', 3], [23, 0, 'F', 3], [16, 0, 'P', 2], [9, 4, 0, 2, 'T', 2],
  [4, 0, 'F', 3]];

function constructPatch(Hm, Tm, Pm, Fm) {
  const shapes = { H: Hm, T: Tm, P: Pm, F: Fm };
  const ret = new MetaTile([]);
  for (const r of rules) {
    if (r.length === 1) ret.addChild(ident, shapes[r[0]]);
    else if (r.length === 4) {
      const poly = ret.children[r[0]].geom.shape, T = ret.children[r[0]].T;
      const P = transPt(T, poly[(r[1] + 1) % poly.length]), Q = transPt(T, poly[r[1]]);
      const n = shapes[r[2]].shape;
      ret.addChild(matchTwo(n[r[3]], n[(r[3] + 1) % n.length], P, Q), shapes[r[2]]);
    } else {
      const cP = ret.children[r[0]], cQ = ret.children[r[2]];
      const P = transPt(cQ.T, cQ.geom.shape[r[3]]), Q = transPt(cP.T, cP.geom.shape[r[1]]);
      const n = shapes[r[4]].shape;
      ret.addChild(matchTwo(n[r[5]], n[(r[5] + 1) % n.length], P, Q), shapes[r[4]]);
    }
  }
  return ret;
}

function constructMetatiles(patch) {
  const bps1 = patch.evalChild(8, 2), bps2 = patch.evalChild(21, 2);
  const rbps = transPt(rotAbout(bps1, -2 * PI / 3), bps2);
  const p72 = patch.evalChild(7, 2), p252 = patch.evalChild(25, 2);
  const llc = intersect(bps1, rbps, patch.evalChild(6, 2), p72);
  let w = psub(patch.evalChild(6, 2), llc);
  const nH = [llc, bps1];
  w = transPt(trot(-PI / 3), w); nH.push(padd(nH[1], w));
  nH.push(patch.evalChild(14, 2));
  w = transPt(trot(-PI / 3), w); nH.push(psub(nH[3], w));
  nH.push(patch.evalChild(6, 2));
  const mk = (outline, kids) => { const m = new MetaTile(outline); for (const k of kids) m.addChild(patch.children[k].T, patch.children[k].geom); return m; };
  const newH = mk(nH, [0, 9, 16, 27, 26, 6, 1, 8, 10, 15]);
  const newP = mk([p72, padd(p72, psub(bps1, llc)), bps1, llc], [7, 2, 3, 4, 28]);
  const newF = mk([bps2, patch.evalChild(24, 2), patch.evalChild(25, 0), p252, padd(p252, psub(llc, bps1))], [21, 20, 22, 23, 24, 25]);
  const AAA = nH[2], BBB = padd(nH[1], psub(nH[4], nH[5])), CCC = transPt(rotAbout(BBB, -PI / 3), AAA);
  const newT = mk([BBB, CCC, AAA], [11]);
  for (const m of [newH, newP, newF, newT]) m.recentre();
  return [newH, newT, newP, newF];
}

// Build enough levels to cover the canvas.
let tiles = [initH(), initT(), initP(), initF()];
const LEVELS = 5;
for (let i = 0; i < LEVELS; i++) tiles = constructMetatiles(constructPatch(...tiles));
const hats = []; tiles[0].collect(ident, hats);

// Scale so the short hat edge = EDGE px; centre the patch on the canvas.
const L0 = hats[0].S; const unit = Math.hypot(L0[0], L0[3]);      // linear scale of hats
const k = EDGE / unit;
const centre = transPt(hats[0].S, pt(0, 0));
let mx = 0, my = 0; for (const h of hats) { const c = transPt(h.S, pt(2, 0)); mx += c.x; my += c.y; }
mx /= hats.length; my /= hats.length;
const toPx = (p) => pt((p.x - mx) * k + W / 2, (p.y - my) * k + H / 2);
const f = (n) => Math.round(n);
const inView = (pts, m = 4 * EDGE) => pts.some((p) => p.x > -m && p.x < W + m && p.y > -m && p.y < H + m);

let thick = '', count = 0;
for (const h of hats) {
  const ps = hatOutline.map((p) => toPx(transPt(h.S, p)));
  if (!inView(ps)) continue;
  count++;
  thick += 'M' + ps.map((p) => `${f(p.x)} ${f(p.y)}`).join('L') + 'Z';
}

// Kite grid: hexagons (circumradius 2 units) + spokes to edge midpoints, centred on the hex-centre lattice.
const lin = (v) => pt(L0[0] * v.x + L0[1] * v.y, L0[3] * v.x + L0[4] * v.y);
const a = lin(pt(3, 2 * hr3)), b = lin(transPt(trot(PI / 3), pt(3, 2 * hr3)));
// anchor the grid on the hex centre of the hat nearest the canvas middle
let c0 = toPx(centre), best = Infinity;
for (const h of hats) { const c = toPx(transPt(h.S, pt(0, 0))); const d = Math.hypot(c.x - W / 2, c.y - H / 2); if (d < best) { best = d; c0 = c; } } const A = pt(a.x * k, a.y * k), B = pt(b.x * k, b.y * k);
const verts = [...Array(6)].map((_, i) => { const v = lin(transPt(trot(i * PI / 3), pt(2, 0))); return pt(v.x * k, v.y * k); });
const mids = [...Array(6)].map((_, i) => { const v = lin(transPt(trot(PI / 6 + i * PI / 3), pt(Math.sqrt(3), 0))); return pt(v.x * k, v.y * k); });
let thin = ''; const R = Math.ceil(Math.hypot(W, H) / Math.hypot(A.x, A.y)) + 2;
for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
  const c = pt(c0.x + i * A.x + j * B.x, c0.y + i * A.y + j * B.y);
  if (c.x < -60 || c.x > W + 60 || c.y < -60 || c.y > H + 60) continue;
  thin += 'M' + verts.map((v) => `${f(c.x + v.x)} ${f(c.y + v.y)}`).join('L') + 'Z';
  for (const m of mids) thin += `M${f(c.x)} ${f(c.y)}L${f(c.x + m.x)} ${f(c.y + m.y)}`;
}

// Lines are pure white at fixed relative strengths; each theme sets the layer opacity
// (dark theme ~0.08, light theme ~0.25) so the pattern stays barely visible.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
  `<path d="${thin}" fill="none" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="1"/>` +
  `<path d="${thick}" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/></svg>`;
writeFileSync(OUT, svg);
console.log(`hats total ${hats.length}, drawn ${count}, svg ${(svg.length / 1024).toFixed(0)} KB -> ${OUT}`);
