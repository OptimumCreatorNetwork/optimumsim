// Every building, tree and road is drawn here from simple shapes, so there are no pictures or models to download.
// win = [across, up, style.seed, glow]: windows are painted by the material (see view.js), not modelled.
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.w = []; this.ox = 0; this.oz = 0; this.oy = 0; this.r = 0; this.half = 0; this.smoke = []; }
  /** draw what follows at this corner, turned r quarter turns inside a square of this size */
  at(x, z, r = 0, size = 1, y = 0) { this.ox = x; this.oz = z; this.r = r & 3; this.half = size / 2; this.oy = y; return this; }
  xz(x, z) { const h = this.half; let a = x - h, b = z - h; for (let i = 0; i < this.r; i++) [a, b] = [-b, a]; return [a + h + this.ox, b + h + this.oz]; }
  tri3(a, b, c, col, win = [0, 0, 0, 0]) { this.poly([a, b, c], col, win); }
  poly(pts, col, uv, z = 0, glow = 0) {
    const q = pts.map(([x, y, zz]) => { const [a, b] = this.xz(x, zz); return [a, y + this.oy, b]; });
    const [a, b, c] = q, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const cols = Array.isArray(col) ? col.map(k => typeof k === 'number' ? hex(k) : k) : null, one = cols ? null : hex(col);
    for (let i = 1; i < q.length - 1; i++) for (const k of [0, i, i + 1]) { this.p.push(q[k][0], q[k][1], q[k][2]); this.n.push(nx, ny, nz); const cc = cols ? cols[k] : one; this.c.push(cc[0], cc[1], cc[2]); const t = Array.isArray(uv?.[0]) ? uv[k] : null; this.w.push(t ? t[0] : 0, t ? t[1] : 0, z, glow); }
  }
  quad(a, b, c, d, col, uv, z, g) { this.poly([a, b, c, d], col, uv, z, g); }
  /** flat rectangle on the ground */
  flat(x0, z0, x1, z1, y, col, z = 0, glow = 0) { this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], col, null, z, glow); }
  /** a block. o.win: window style, o.u / o.v: window spacing, o.top: roof colour, o.seed */
  box(x0, y0, z0, x1, y1, z1, col, o = {}) {
    const s = o.win ? o.win + Math.min(0.94, (o.seed || 0) % 1 * 0.9 + 0.02) : 0, u = o.u || 0.22, v = o.v || 0.22, h = Math.max(1, Math.round((y1 - y0) / v)), g = o.glow || 0;
    const wall = (a, b, len) => { const n = Math.max(1, Math.round(len / u)); this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col, s ? [[0, 0], [n, 0], [n, h], [0, h]] : null, s, g); };
    wall([x0, z1], [x1, z1], x1 - x0); wall([x1, z1], [x1, z0], z1 - z0); wall([x1, z0], [x0, z0], x1 - x0); wall([x0, z0], [x0, z1], z1 - z0);
    this.flat(x0, z0, x1, z1, y1, o.top ?? shade(col, 0.86), 0, g);
  }
  /** pitched roof over a rectangle; ridge runs along x or z */
  gable(x0, z0, x1, z1, y, h, col, along = x1 - x0 > z1 - z0, wall = 0xe9dcc6) {
    const e = 0.03; if (along) { const m = (z0 + z1) / 2; this.quad([x0 - e, y, z1 + e], [x1 + e, y, z1 + e], [x1 + e, y + h, m], [x0 - e, y + h, m], col); this.quad([x1 + e, y, z0 - e], [x0 - e, y, z0 - e], [x0 - e, y + h, m], [x1 + e, y + h, m], shade(col, 0.92)); this.poly([[x1, y, z1], [x1, y, z0], [x1, y + h, m]], wall); this.poly([[x0, y, z0], [x0, y, z1], [x0, y + h, m]], wall); }
    else { const m = (x0 + x1) / 2; this.quad([x1 + e, y, z1 + e], [x1 + e, y, z0 - e], [m, y + h, z0 - e], [m, y + h, z1 + e], col); this.quad([x0 - e, y, z0 - e], [x0 - e, y, z1 + e], [m, y + h, z1 + e], [m, y + h, z0 - e], shade(col, 0.92)); this.poly([[x0, y, z1], [x1, y, z1], [m, y + h, z1]], wall); this.poly([[x1, y, z0], [x0, y, z0], [m, y + h, z0]], wall); }
  }
  /** round shape made of rings: [[radius, height], ...] */
  lathe(cx, cz, rings, n, col, o = {}) {
    const P = (r, y, i) => { const a = i / n * Math.PI * 2 + (o.turn || 0); return [cx + Math.cos(a) * r * (o.sx || 1), y, cz - Math.sin(a) * r * (o.sz || 1)]; };
    for (let k = 0; k < rings.length - 1; k++) { const [r0, y0, c0] = rings[k], [r1, y1] = rings[k + 1], cc = c0 ?? col; for (let i = 0; i < n; i++) { const a = P(r0, y0, i), b = P(r0, y0, i + 1), c = P(r1, y1, i + 1), d = P(r1, y1, i); const s = o.win ? o.win + 0.3 : o.z || 0; const uv = o.win ? [[i * (o.un || 1), k], [(i + 1) * (o.un || 1), k], [(i + 1) * (o.un || 1), k + (o.vn || 1)], [i * (o.un || 1), k + (o.vn || 1)]] : null; if (r0 < 1e-4) this.poly([a, c, d], cc, uv, s, o.glow || 0); else if (r1 < 1e-4) this.poly([a, b, c], cc, uv, s, o.glow || 0); else this.quad(a, b, c, d, cc, uv, s, o.glow || 0); } }
    const [r, y] = rings[rings.length - 1]; if (r > 1e-4 && !o.open) this.poly(Array.from({ length: n }, (_, i) => P(r, y, i)), o.top ?? shade(col, 0.9));
  }
  /** a thin bar from a to b */
  bar(a, b, t, col, glow = 0) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; let s = Math.abs(d[1]) / l > 0.9 ? [1, 0, 0] : [-d[2] / l, 0, d[0] / l]; const m = Math.hypot(...s); s = s.map(v => v / m * t);
    const u = [(d[1] * s[2] - d[2] * s[1]) / l, (d[2] * s[0] - d[0] * s[2]) / l, (d[0] * s[1] - d[1] * s[0]) / l], A = (p, i, j) => [p[0] + s[0] * i + u[0] * j, p[1] + s[1] * i + u[1] * j, p[2] + s[2] * i + u[2] * j];
    for (const [i, j, k, m] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) this.quad(A(b, i, j), A(a, i, j), A(a, k, m), A(b, k, m), col, null, 0, glow);
  }
  puff(x, y, z, k = 1) { const [a, b] = this.xz(x, z); this.smoke.push({ x: a, y: y + this.oy, z: b, k }); }
  tree(x, z, s, seed) {
    const g = [0x4f9a4a, 0x5fa84f, 0x3f8a4c, 0x6db257][Math.floor(seed * 4) & 3], L = 9 + Math.min(0.94, seed * 0.9 + 0.02);
    if (seed > 0.55) { this.lathe(x, z, [[0.17 * s, 0.1 * s], [0.02 * s, 0.5 * s], [0, 0.52 * s]], 5, shade(g, 0.8), { turn: seed * 6 }); this.lathe(x, z, [[0.13 * s, 0.32 * s], [0, 0.72 * s]], 5, shade(g, 0.92), { turn: seed * 9 }); }
    else { this.bar([x, 0, z], [x, 0.24 * s, z], 0.02 * s, 0x6b4b34); this.lathe(x, z, [[0.09 * s, 0.17 * s], [0.19 * s, 0.32 * s], [0.13 * s, 0.5 * s], [0, 0.58 * s]], 6, g, { turn: seed * 7, z: L }); }
  }
}
export function shade(h, k) { const [r, g, b] = Array.isArray(h) ? h : hex(h); const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return (f(r) << 16) | (f(g) << 8) | f(b); }
export function rng(seed) { let s = (seed * 2654435761) >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length)];

const WALL = [[0xb98a6b, 0xa8795f, 0xc2a07e, 0x9c8573], [0xd9b38c, 0xc98f6b, 0xe0c9a4, 0xb7a48f], [0xf0ddc0, 0xe8c9a0, 0xdfe3da, 0xd8a98c], [0xfbf4e8, 0xf4e6d4, 0xe6eef0, 0xf2d9cf]];
const ROOF = [[0x6d4c41, 0x5d5750, 0x7b5a4a], [0xa8503c, 0x7d4b3e, 0x5c6470], [0xc4573f, 0x4e6478, 0x9a4a3c], [0x3f5a78, 0xb84a3e, 0x46546a]];
const LAWN = 0x8cc46a, PAVE = 0xc9c6bf, CONC = 0xaeaca6;

function house(b, r, x, z, rich, s = 1) {
  const w = (0.4 + r() * 0.14) * s, d = (0.34 + r() * 0.12) * s, h = (rich > 1 ? 0.3 : 0.22) * s + r() * 0.06, x0 = x - w / 2, z0 = z - d / 2, wall = pick(r, WALL[rich]), roof = pick(r, ROOF[rich]);
  b.box(x0, 0, z0, x0 + w, h, z0 + d, wall, { win: 3, u: 0.2, v: 0.24, seed: r() }); b.gable(x0, z0, x0 + w, z0 + d, h, 0.17 * s, roof, r() < 0.7, wall);
  if (rich > 1 && r() < 0.6) b.box(x0 + w * 0.7, h, z0 + d * 0.2, x0 + w * 0.82, h + 0.22 * s, z0 + d * 0.35, shade(roof, 0.8));
}
function roofBits(b, r, x0, z0, x1, z1, y, n = 2) { for (let i = 0; i < n; i++) { const w = 0.12 + r() * 0.14, x = x0 + 0.06 + r() * Math.max(0, x1 - x0 - w - 0.12), z = z0 + 0.06 + r() * Math.max(0, z1 - z0 - w - 0.12); b.box(x, y, z, x + w, y + 0.07 + r() * 0.08, z + w, 0xb9bcc0); } }
function tower(b, r, x0, z0, x1, z1, floors, col, win, o = {}) {
  const v = 0.2, h = floors * v, top = o.top ?? 0x8f959c; b.box(x0, 0.0, z0, x1, h, z1, col, { win, v, u: o.u || 0.2, seed: r(), top });
  const p = 0.025; b.box(x0 - p, h, z0 - p, x1 + p, h + 0.05, z1 + p, shade(col, o.cap || 0.9), { top }); roofBits(b, r, x0, z0, x1, z1, h + 0.05, o.bits ?? 2); return h + 0.05;
}
export function residential(b, level, rich, r) {
  b.flat(0.03, 0.03, 2.97, 2.97, 0.012, level > 2 ? 0xb9c69a : LAWN);
  if (level === 1) { for (const [x, z] of [[0.55, 0.6], [1.5, 0.55], [2.45, 0.6], [0.55, 2.4], [1.5, 2.45], [2.45, 2.4]]) house(b, r, x, z, rich, 1.25); b.flat(0.2, 1.32, 2.8, 1.62, 0.02, 0xcfc8b8); b.tree(0.35, 1.2, 0.8, r()); b.tree(2.6, 1.8, 0.9, r()); b.tree(1.5, 1.15, 0.7, r()); }
  else if (level === 2) { for (const z of [0.2, 1.85]) for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.655, h = 0.62 + (r() < 0.4 ? 0.2 : 0), wall = pick(r, WALL[rich]); b.box(x, 0, z, x + 0.64, h, z + 0.95, wall, { win: 3, u: 0.22, v: 0.21, seed: r() }); b.gable(x, z, x + 0.64, z + 0.95, h, 0.22, pick(r, ROOF[rich]), false, wall); } b.flat(0.15, 1.3, 2.85, 1.7, 0.02, 0xcfc8b8); for (const x of [0.5, 1.5, 2.5]) b.tree(x, 1.5, 0.75, r()); }
  else if (level === 3) { const f = 5 + Math.floor(r() * 3), c = pick(r, WALL[rich]); tower(b, r, 0.25, 0.25, 2.75, 1.05, f, c, 1); tower(b, r, 0.25, 1.05, 1.05, 2.7, f - 1, c, 1); tower(b, r, 1.75, 1.75, 2.75, 2.7, f - 2, pick(r, WALL[rich]), 1); b.tree(1.4, 1.5, 1, r()); b.tree(1.45, 2.4, 0.9, r()); b.tree(2.3, 1.4, 0.8, r()); }
  else { const c = pick(r, WALL[rich]), f = 10 + Math.floor(r() * 5) + rich; b.box(0.2, 0, 0.2, 2.8, 0.34, 2.8, 0xd8d2c6, { win: 2, u: 0.3, v: 0.34, seed: r(), top: 0x9dbb7c }); tower(b, r, 0.4, 0.4, 1.4, 1.5, f, c, 4, { u: 0.25 }); tower(b, r, 1.6, 1.45, 2.6, 2.6, f - 3, shade(c, 0.95), 4, { u: 0.25 }); if (rich > 1) { b.flat(0.5, 1.9, 1.3, 2.5, 0.352, 0x48b4d8); } b.oy = 0.34; b.tree(2.1, 0.7, 0.7, r()); b.tree(1.8, 1.05, 0.6, r()); b.oy = 0; }
}
export function commercial(b, level, rich, r) {
  b.flat(0.03, 0.03, 2.97, 2.97, 0.012, PAVE); const accent = pick(r, [0xff2d95, 0x3a7bff, 0xf2b632, 0x2bb89a, 0xb02cf0, 0xf0643c]);
  if (level <= 2) {
    const h = level === 1 ? 0.36 : 0.62; for (const [x0, z0, x1, z1] of [[0.2, 0.2, 1.45, 1.25], [1.55, 0.2, 2.8, 1.25], [0.2, 1.75, 1.75, 2.8]]) { const c = pick(r, WALL[Math.max(1, rich)]), hh = h + r() * 0.12, a = pick(r, [0xff2d95, 0x3a7bff, 0xf2b632, 0x2bb89a, 0xf0643c]); b.box(x0, 0, z0, x1, hh, z1, c, { win: 2, u: 0.3, v: 0.31, seed: r(), top: 0x8f9298 }); b.quad([x0, 0.24, z1 + 0.14], [x1, 0.24, z1 + 0.14], [x1, 0.31, z1], [x0, 0.31, z1], a); b.box(x0 + 0.15, hh, z1 - 0.06, x1 - 0.3, hh + 0.13, z1 - 0.02, a, { glow: 0.9 }); roofBits(b, r, x0, z0, x1, z1 - 0.1, hh, 1); }
    b.flat(1.95, 1.75, 2.85, 2.8, 0.018, 0x74777c); for (let i = 0; i < 4; i++) b.flat(2.05 + i * 0.2, 1.85, 2.065 + i * 0.2, 2.2, 0.022, 0xe8e8e8); b.box(2.08, 0.03, 2.35, 2.2, 0.13, 2.6, pick(r, [0xd8433c, 0x3b6fc4, 0xf0f0f0, 0x333a44]));
  } else if (level === 3) { tower(b, r, 0.25, 0.25, 1.6, 1.7, 5 + Math.floor(r() * 2), pick(r, WALL[2]), 1); tower(b, r, 1.7, 0.4, 2.75, 2.7, 4, 0x9fb4c4, 2); b.box(0.3, 0, 1.85, 1.55, 0.42, 2.7, 0xe6dccb, { win: 2, u: 0.3, v: 0.4, seed: r() }); b.box(0.45, 0.42, 2.6, 1.4, 0.58, 2.66, accent, { glow: 1 }); }
  else { const f = level === 4 ? 9 + Math.floor(r() * 3) : 14 + Math.floor(r() * 5) + rich, glass = pick(r, [0x6f93b5, 0x5b8fa8, 0x7a86b8, 0x8fa8b8, 0x4f7f9f]);
    b.box(0.2, 0, 0.2, 2.8, 0.42, 2.8, 0xd5d2cc, { win: 2, u: 0.32, v: 0.4, seed: r(), top: 0xa9adb2 });
    if (r() < 0.5) { const h = tower(b, r, 0.5, 0.5, 2.3, 2.1, Math.round(f * 0.62), glass, 5, { cap: 1.1, bits: 0 }); b.box(0.75, h, 0.7, 2.05, h + f * 0.38 * 0.2, 1.85, shade(glass, 1.08), { win: 5, v: 0.2, u: 0.2, seed: r() }); const t = h + f * 0.38 * 0.2; b.bar([1.4, t, 1.3], [1.4, t + 0.7, 1.3], 0.02, 0xd0d4d8); b.box(1.37, t + 0.66, 1.27, 1.43, t + 0.72, 1.33, 0xff3040, { glow: 1.5 }); b.box(0.9, t - 0.3, 1.85, 1.9, t - 0.08, 1.88, accent, { glow: 1.2 }); }
    else { const h = f * 0.2; b.lathe(1.45, 1.4, Array.from({ length: f + 1 }, (_, i) => [0.92 - 0.12 * (i / f), i * 0.2]), 12, glass, { win: 5, un: 2 }); b.lathe(1.45, 1.4, [[0.6, h], [0.6, h + 0.2]], 12, 0xc8ccd2); b.lathe(1.45, 1.4, [[0.82, h], [0.84, h + 0.05]], 12, accent, { glow: 1.2 }); }
    b.box(0.3, 0.42, 2.7, 1.3, 0.62, 2.76, accent, { glow: 1.1 }); }
}
export function industrial(b, level, rich, r) {
  b.flat(0.03, 0.03, 2.97, 2.97, 0.012, CONC); const c = rich ? pick(r, [0xc5ccd2, 0xb7c4cc, 0xd6d3cb]) : pick(r, [0xa98c78, 0x9b7f6a, 0xb59a7f, 0x8f8a84]), h = 0.45 + level * 0.12;
  b.box(0.2, 0, 0.25, 2.0, h, 1.6, c, { win: 6, u: 0.3, v: h, seed: r(), top: 0x777a7e });
  for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.45; b.quad([x + 0.45, h, 1.6], [x + 0.45, h, 0.25], [x, h + 0.22, 0.25], [x, h + 0.22, 1.6], 0x858a90); b.quad([x, h, 0.25], [x, h, 1.6], [x, h + 0.22, 1.6], [x, h + 0.22, 0.25], 0x9fc4d6, null, 0, 0.5); b.poly([[x, h, 1.6], [x + 0.45, h, 1.6], [x, h + 0.22, 1.6]], c); b.poly([[x + 0.45, h, 0.25], [x, h, 0.25], [x, h + 0.22, 0.25]], c); }
  const chim = (x, z, y, k) => { b.lathe(x, z, [[0.1 * k, 0], [0.075 * k, y * 0.8, 0xd9d4cc], [0.072 * k, y * 0.9, 0xc84a3a], [0.07 * k, y, 0xd9d4cc]], 8, 0xb0675a, { top: 0x2c2c2c }); b.puff(x, y, z, k); };
  chim(2.35, 0.5, 1.2 + level * 0.18, 1); if (level > 2) chim(2.7, 0.75, 1.0 + level * 0.18, 0.9);
  if (level > 1) { b.lathe(2.4, 1.5, [[0.3, 0], [0.3, 0.5], [0, 0.6]], 10, rich ? 0xe8ecef : 0xc9b9a0); if (level > 2) b.lathe(2.4, 2.2, [[0.3, 0], [0.3, 0.42], [0, 0.52]], 10, 0xd9dde0); }
  b.box(0.25, 0, 1.95, 1.3 + level * 0.12, 0.38 + level * 0.06, 2.75, shade(c, 0.9), { win: 3, u: 0.3, v: 0.3, seed: r(), top: 0x85888c });
  for (let i = 0; i < level + 1; i++) b.box(1.9 + (i % 2) * 0.0, 0.14 * (i % 2), 2.62 - (i >> 1) * 0.25 - 0.08, 1.9 + 0.36, 0.13 + 0.14 * (i % 2), 2.62 - (i >> 1) * 0.25 + 0.1, pick(r, [0xd8703c, 0x3f7fb8, 0x5a9a5a, 0xc8b04a]));
}
export function emptyLot(b, kind) {
  const [g, e] = { residential: [0x97c579, 0x5cb865], commercial: [0x9db8d6, 0x3f86e8], industrial: [0xd2c48e, 0xe0a92e] }[kind]; b.flat(0.05, 0.05, 2.95, 2.95, 0.012, g);
  const t = 0.07; b.flat(0.05, 0.05, 2.95, 0.05 + t, 0.02, e, 0, 0.12); b.flat(0.05, 2.95 - t, 2.95, 2.95, 0.02, e, 0, 0.12); b.flat(0.05, 0.12, 0.05 + t, 2.88, 0.02, e, 0, 0.12); b.flat(2.95 - t, 0.12, 2.95, 2.88, 0.02, e, 0, 0.12);
}
export function lotSign(b, kind) { // a little picture of what the land is for, until something is built
  const y = 0.022, e = { residential: 0x3aa648, commercial: 0x2f6fd0, industrial: 0xc48a18 }[kind];
  // turned a little, to face the way the view usually looks
  const xz = b.xz, s = Math.sin(0.7), c = Math.cos(0.7); b.xz = (x, z) => xz.call(b, 1.5 + (x - 1.5) * c + (z - 1.5) * s, 1.5 - (x - 1.5) * s + (z - 1.5) * c);
  if (kind === 'residential') { b.poly([[1.5, y, 0.95], [1.0, y, 1.42], [2.0, y, 1.42]], e); b.flat(1.75, 0.98, 1.88, 1.3, y, e); b.flat(1.1, 1.42, 1.42, 1.95, y, e); b.flat(1.58, 1.42, 1.9, 1.95, y, e); b.flat(1.42, 1.42, 1.58, 1.6, y, e); }
  else if (kind === 'commercial') { b.flat(1.12, 1.25, 1.88, 1.9, y, e); b.flat(1.3, 1.05, 1.36, 1.25, y, e); b.flat(1.64, 1.05, 1.7, 1.25, y, e); b.flat(1.3, 1.02, 1.7, 1.08, y, e); }
  else { b.flat(1.05, 1.45, 1.95, 1.9, y, e); b.poly([[1.05, y, 1.2], [1.05, y, 1.45], [1.4, y, 1.45]], e); b.poly([[1.4, y, 1.2], [1.4, y, 1.45], [1.75, y, 1.45]], e); b.flat(1.78, 0.98, 1.93, 1.45, y, e); }
  b.xz = xz;
}
const special = {
  coal(b, r) { b.flat(0.03, 0.03, 3.97, 3.97, 0.012, 0x8f8b84); b.box(0.3, 0, 0.4, 2.3, 1.05, 1.9, 0x9a8f86, { win: 6, u: 0.35, v: 0.5, seed: 0.3, top: 0x6b6e73 }); b.box(0.5, 1.05, 0.6, 1.4, 1.5, 1.7, 0x87807a, { top: 0x5f6267 }); for (const [x, z] of [[2.9, 0.65], [2.9, 1.65]]) { b.lathe(x, z, [[0.24, 0], [0.17, 1.9, 0xe8e2da], [0.165, 2.15, 0xd0443a], [0.16, 2.4, 0xe8e2da], [0.155, 2.65]], 12, 0xb9aea4, { top: 0x222222 }); b.puff(x, 2.7, z, 1.9); } b.lathe(3.1, 3.1, [[0.62, 0], [0.35, 0.28], [0, 0.46]], 9, 0x2f2e31); b.lathe(1.95, 3.25, [[0.45, 0], [0.2, 0.25], [0, 0.33]], 8, 0x353338); b.bar([2.9, 0.3, 2.9], [1.9, 1.2, 1.6], 0.06, 0xc89a3a); b.box(0.35, 0, 2.3, 1.2, 0.4, 3.6, 0xb0a89e, { win: 3, u: 0.3, v: 0.36, seed: 0.6 }); },
  nuclear(b, r) { b.flat(0.03, 0.03, 3.97, 3.97, 0.012, 0xb3b9b4); for (const [x, z] of [[1.0, 1.0], [2.9, 1.0]]) { b.lathe(x, z, [[0.8, 0], [0.66, 0.5], [0.55, 1.0], [0.52, 1.35], [0.56, 1.75]], 16, 0xe4e6e4, { top: 0x6e7577 }); b.puff(x, 1.8, z, -1.6); } b.lathe(1.1, 2.9, [[0.6, 0], [0.6, 0.55], [0.5, 0.86], [0.3, 1.06], [0, 1.13]], 14, 0xd9dee0); b.box(2.0, 0, 2.3, 3.6, 0.7, 3.5, 0xc3ccd2, { win: 2, u: 0.35, v: 0.35, seed: 0.4 }); b.box(2.0, 0.7, 2.3, 3.6, 0.78, 2.4, 0x7ed957, { glow: 1.2 }); },
  police(b, r) { b.flat(0.03, 0.03, 2.97, 2.97, 0.012, PAVE); b.box(0.3, 0, 0.3, 2.7, 0.75, 1.7, 0xe5e9ef, { win: 2, u: 0.3, v: 0.375, seed: 0.2, top: 0x9298a0 }); b.box(0.3, 0.75, 0.3, 1.5, 1.35, 1.5, 0x3d62b8, { win: 1, v: 0.3, seed: 0.4, top: 0x6a7078 }); b.lathe(2.1, 1.0, [[0.42, 0.76], [0.42, 0.79]], 14, 0x55606c, { top: 0x55606c }); b.flat(1.93, 0.96, 2.27, 1.04, 0.8, 0xffffff); b.flat(1.9, 0.82, 1.97, 1.18, 0.8, 0xffffff); b.flat(2.23, 0.82, 2.3, 1.18, 0.8, 0xffffff); b.box(0.32, 0.55, 1.7, 2.68, 0.72, 1.74, 0x2d56c4, { glow: 0.9 }); for (const x of [0.5, 1.1, 1.7]) { b.box(x, 0.04, 2.1, x + 0.24, 0.15, 2.65, 0xffffff); b.box(x + 0.02, 0.15, 2.28, x + 0.22, 0.22, 2.5, 0x20304a); b.box(x + 0.04, 0.22, 2.36, x + 0.2, 0.25, 2.4, 0x3a7bff, { glow: 1.4 }); } },
  fire(b, r) { b.flat(0.03, 0.03, 2.97, 2.97, 0.012, PAVE); b.box(0.3, 0, 0.3, 2.2, 0.72, 1.8, 0xc23b30, { top: 0x8d8f93 }); for (const x of [0.42, 1.02, 1.62]) b.quad([x, 0.02, 1.805], [x + 0.48, 0.02, 1.805], [x + 0.48, 0.5, 1.805], [x, 0.5, 1.805], 0xf2f2ee); b.box(2.25, 0, 0.35, 2.75, 1.9, 0.85, 0xa83228, { win: 3, v: 0.4, u: 0.25, seed: 0.5 }); b.gable(2.25, 0.35, 2.75, 0.85, 1.9, 0.25, 0x5c5f66, true, 0xa83228); b.box(0.32, 0.55, 1.8, 2.18, 0.68, 1.84, 0xf8c33a, { glow: 0.8 }); b.box(0.7, 0.05, 2.05, 1.02, 0.28, 2.75, 0xd8382c); b.box(0.72, 0.28, 2.1, 1.0, 0.34, 2.5, 0xd9dde0); b.box(1.5, 0, 0.4, 1.9, 0.95, 0.8, 0xb3b7bb); },
  hospital(b, r) { b.flat(0.03, 0.03, 2.97, 2.97, 0.012, 0xb7d59a); b.box(0.35, 0, 0.35, 1.35, 1.6, 2.0, 0xf6f8fa, { win: 1, seed: 0.3, top: 0xa9b2b8 }); b.box(1.35, 0, 0.35, 2.65, 1.0, 1.3, 0xe9eef2, { win: 1, seed: 0.6, top: 0xa9b2b8 }); b.box(1.35, 0, 1.3, 2.3, 0.4, 2.0, 0xdfe9ee, { win: 2, v: 0.4, seed: 0.5 }); const y = 1.12; b.quad([0.62, y, 2.01], [0.72, y, 2.01], [0.72, y + 0.4, 2.01], [0.62, y + 0.4, 2.01], 0x19a7b8, null, 0, 1.3); b.quad([0.98, y, 2.01], [1.08, y, 2.01], [1.08, y + 0.4, 2.01], [0.98, y + 0.4, 2.01], 0x19a7b8, null, 0, 1.3); b.quad([0.7, y + 0.15, 2.01], [1.0, y + 0.15, 2.01], [1.0, y + 0.25, 2.01], [0.7, y + 0.25, 2.01], 0x19a7b8, null, 0, 1.3); b.flat(0.3, 2.3, 2.7, 2.65, 0.02, 0xbdbab3); b.box(1.7, 0.05, 2.35, 1.95, 0.25, 2.8, 0xffffff); b.tree(2.5, 1.75, 0.9, 0.3); b.tree(0.3, 2.75, 0.8, 0.2); },
  school(b, r) { b.flat(0.03, 0.03, 2.97, 2.97, 0.012, LAWN); b.box(0.3, 0, 0.35, 2.7, 0.62, 1.25, 0xc9704f, { win: 3, u: 0.26, v: 0.31, seed: 0.3 }); b.gable(0.3, 0.35, 2.7, 1.25, 0.62, 0.32, 0x4e5a66, true, 0xc9704f); b.box(1.28, 0, 1.1, 1.72, 1.15, 1.45, 0xe9d9bd, { win: 3, u: 0.3, v: 0.5, seed: 0.1 }); b.lathe(1.5, 1.28, [[0.33, 1.15], [0, 1.6]], 4, 0x4e5a66, { turn: Math.PI / 4 }); b.flat(0.3, 1.75, 1.7, 2.75, 0.02, 0xc9744a); b.flat(0.36, 2.23, 1.64, 2.26, 0.025, 0xffffff); b.flat(0.99, 1.8, 1.01, 2.7, 0.025, 0xffffff); b.tree(2.2, 2.0, 1, 0.3); b.tree(2.6, 2.6, 0.9, 0.7); b.box(2.05, 0, 2.45, 2.4, 0.12, 2.5, 0xffc83a); },
  stadium(b, r) { b.flat(0.03, 0.03, 3.97, 3.97, 0.012, PAVE); const n = 28, cx = 2, cz = 2; const ring = (r0, y0, r1, y1, col, g = 0) => b.lathe(cx, cz, [[r0, y0], [r1, y1]], n, col, { sz: 0.82, open: true, glow: g }); ring(1.82, 0, 1.92, 0.85, 0xe8ebef); b.lathe(cx, cz, [[1.92, 0.85], [1.45, 0.8]], n, 0xdfe5ec, { sz: 0.82, open: true }); for (let i = 0; i < 5; i++) b.lathe(cx, cz, [[1.6 - i * 0.12, 0.66 - i * 0.11], [1.48 - i * 0.12, 0.66 - i * 0.11]], n, [0xff2d95, 0x8a3ff0, 0x3a7bff, 0x8a3ff0, 0xff2d95][i], { sz: 0.82, open: true }); for (let i = 0; i < 5; i++) b.lathe(cx, cz, [[1.48 - i * 0.12, 0.55 - i * 0.11], [1.48 - i * 0.12, 0.66 - i * 0.11]].reverse(), n, 0x9aa2ac, { sz: 0.82, open: true }); b.lathe(cx, cz, [[1.0, 0.03], [1.0, 0.04]], n, 0x57b04a, { sz: 0.82, top: 0x57b04a }); b.flat(1.25, 1.55, 2.75, 2.45, 0.05, 0x6cc45a); b.flat(1.98, 1.55, 2.02, 2.45, 0.055, 0xffffff); b.flat(1.25, 1.55, 2.75, 1.58, 0.055, 0xffffff); b.flat(1.25, 2.42, 2.75, 2.45, 0.055, 0xffffff); b.flat(1.25, 1.55, 1.28, 2.45, 0.055, 0xffffff); b.flat(2.72, 1.55, 2.75, 2.45, 0.055, 0xffffff); for (const [x, z] of [[0.35, 0.45], [3.65, 0.45], [0.35, 3.55], [3.65, 3.55]]) { b.bar([x, 0, z], [x, 1.7, z], 0.03, 0xc8ccd2); b.box(x - 0.16, 1.6, z - 0.05, x + 0.16, 1.82, z + 0.05, 0xfff6d8, { glow: 1.6 }); } },
  port(b, r) { b.flat(0.03, 0.03, 3.97, 3.97, 0.012, 0xa7a59f); b.box(0.2, 0, 0.25, 2.0, 0.75, 1.3, 0x5f8aa8, { win: 6, u: 0.4, v: 0.75, seed: 0.4 }); b.gable(0.2, 0.25, 2.0, 1.3, 0.75, 0.25, 0x7c8790, true, 0x5f8aa8); const cc = [0xd8433c, 0x3b7fc4, 0xf0a030, 0x4fa35a, 0xe8e8e8, 0x8a3ff0]; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 1 + Math.floor(r() * 3); k++) b.box(0.25 + i * 0.52, k * 0.2, 1.65 + j * 0.28, 0.25 + i * 0.52 + 0.48, k * 0.2 + 0.19, 1.65 + j * 0.28 + 0.24, cc[Math.floor(r() * 6)]); for (const x of [0.8, 2.4]) { for (const dz of [0, 0.5]) for (const dx of [0, 0.5]) b.bar([x + dx, 0, 2.9 + dz], [x + dx, 1.5, 2.9 + dz], 0.03, 0xf0b030); b.box(x - 0.05, 1.45, 2.85, x + 0.55, 1.58, 3.45, 0xf0b030); b.bar([x + 0.25, 1.62, 2.3], [x + 0.25, 1.62, 3.95], 0.05, 0xe09a20); b.bar([x + 0.25, 2.0, 3.1], [x + 0.25, 1.62, 3.9], 0.015, 0x555555); b.bar([x + 0.25, 1.5, 3.1], [x + 0.25, 2.0, 3.1], 0.03, 0xe09a20); } b.box(2.6, 0, 0.3, 3.7, 0.5, 1.1, 0xd9d3c6, { win: 2, u: 0.3, v: 0.5, seed: 0.2 }); },
  airport(b, r) { b.flat(0.03, 0.03, 5.97, 5.97, 0.012, 0x9cba7c); b.flat(0.2, 4.4, 5.8, 5.5, 0.018, 0x55585e); for (let i = 0; i < 9; i++) b.flat(0.7 + i * 0.55, 4.92, 1.0 + i * 0.55, 4.98, 0.024, 0xffffff, 0, 0.5); for (let i = 0; i < 5; i++) { b.flat(0.28, 4.5 + i * 0.2, 0.55, 4.6 + i * 0.2, 0.024, 0xffffff); b.flat(5.45, 4.5 + i * 0.2, 5.72, 4.6 + i * 0.2, 0.024, 0xffffff); } b.flat(0.3, 2.2, 5.7, 4.4, 0.016, 0x8d9096); b.box(0.5, 0, 0.6, 4.3, 0.62, 1.7, 0xe3e8ed, { win: 5, u: 0.3, v: 0.31, seed: 0.2, top: 0xb4bcc4 }); b.box(1.4, 0.62, 0.8, 3.2, 0.95, 1.5, 0xc7d6e2, { win: 5, u: 0.3, v: 0.33, seed: 0.6 }); b.lathe(5.1, 1.1, [[0.16, 0], [0.13, 1.7], [0.3, 1.85], [0.34, 2.15], [0.3, 2.2]], 10, 0xe8ebee, { top: 0x4a5058 }); b.lathe(5.1, 1.1, [[0.305, 1.87], [0.345, 2.12]], 10, 0x2f5f80, { open: true, glow: 0.9 }); b.box(5.08, 2.2, 1.08, 5.12, 2.5, 1.12, 0xff3040, { glow: 1.4 }); for (const x of [1.1, 2.5, 3.9]) { plane(b, x, 2.75, 0.55, pick(r, [0xff2d95, 0x3a7bff, 0xf2a030])); b.box(x - 0.07, 0.2, 1.7, x + 0.07, 0.36, 2.2, 0xb9c2ca); } b.box(4.7, 0, 2.3, 5.7, 0.55, 3.3, 0x9fb0bd, { top: 0x7e8a94 }); },
};
export function plane(b, x, z, s, col) { const y = 0.2; b.bar([x, y, z - 0.6 * s], [x, y, z + 0.8 * s], 0.1 * s, 0xf5f7fa); b.poly([[x, y, z - 0.85 * s], [x - 0.1 * s, y, z - 0.6 * s], [x + 0.1 * s, y, z - 0.6 * s]], 0xe8ecf0); b.flat(x - 0.95 * s, z - 0.02 * s, x + 0.95 * s, z + 0.24 * s, y, 0xdfe5ea); b.flat(x - 0.35 * s, z + 0.62 * s, x + 0.35 * s, z + 0.78 * s, y + 0.03, 0xdfe5ea); b.box(x - 0.02 * s, y, z + 0.55 * s, x + 0.02 * s, y + 0.38 * s, z + 0.8 * s, col); }
/** draw a whole building; d comes from describe() in city.js */
export function building(b, d, seed) {
  const r = rng(seed); if (special[d.kind]) return special[d.kind](b, r);
  if (!d.level) { emptyLot(b, d.kind); return; }
  ({ residential, commercial, industrial })[d.kind](b, d.level, d.rich, r);
}
export function houseTile(b, rich, seed) { const r = rng(seed); house(b, r, 0.5, 0.5, rich, 1.3); if (r() < 0.6) b.tree(0.14 + r() * 0.1, 0.86, 0.55, r()); }
export const TURN = { residential: 1, commercial: 1, industrial: 1 }; // these may face any way
