// Trees. Each kind is a rounded crown of several clumps with small leafy cards round the outside, so the edge looks like
// leaves instead of a ball. Close to the camera they are drawn in full, further off in a simple form. The whole forest is
// a handful of shapes drawn many times, so there can be thousands.
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Frustum, InstancedMesh, Matrix4, Sphere, Vector3 } from 'three';
const rng = (s) => () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; let t = Math.imul(s ^ (s >>> 13), 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255], dim = (c, k) => c.map(v => Math.max(0, Math.min(255, v * k))), norm = (v) => { const l = Math.hypot(...v) || 1; return v.map(a => a / l); };
const LEAF = 9.5, KEEP = 30; // styles for the shader: turns in autumn, or never does

function shapeOf(kind, lod) {
  const o = { p: [], n: [], c: [], w: [] }, r = rng(kind * 77 + 5), near = lod !== 1;
  const v = (p, n, c, w) => { o.p.push(...p); o.n.push(...n); o.c.push(...c); o.w.push(...w); }, tri = (a, b, c) => { v(...a); v(...b); v(...c); };
  const limb = (a, b, ra, rb, col, N = near ? 6 : 4) => { const d = norm(b.map((q, i) => q - a[i])), s = norm(Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [d[2], 0, -d[0]]), u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]], P = (e, q, i) => { const t = i / N * 6.2832, n = s.map((k, j) => k * Math.cos(t) + u[j] * Math.sin(t)); return [e.map((k, j) => k + n[j] * q), n, col, [0, 0, KEEP, 0]]; }; for (let i = 0; i < N; i++) { const A = P(a, ra, i), B = P(a, ra, i + 1), C = P(b, rb, i + 1), D = P(b, rb, i); tri(A, C, B); tri(A, D, C); } };
  /** a clump of leaves: a lumpy ball, darker underneath */
  const clump = (x, y, z, R, H, col, z0, top) => {
    const N = near ? 7 : 5, M = near ? 4 : 3, a0 = r() * 6, P = (i, j) => { const t = (i % N) / N * 6.2832 + a0, f = j / M * Math.PI, k = 1 + (Math.sin((i % N) * 2.7 + j * 1.9 + a0) * 0.1), d = [Math.cos(t) * Math.sin(f), -Math.cos(f), Math.sin(t) * Math.sin(f)], q = [x + d[0] * R * k, y + d[1] * H * k, z + d[2] * R * k], n = norm([d[0] + x * 1.6, d[1] * 0.9 + 0.35, d[2] + z * 1.6]); return [q, n, dim(col, 0.62 + 0.5 * Math.max(0, Math.min(1, q[1] / top)) + 0.09 * d[1]), [0, 0, z0, 0]]; };
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), D = P(i, j + 1); if (j) tri(A, D, B); if (j < M - 1) tri(B, D, C); }
    if (lod) return; for (let k = 0; k < 15; k++) { const t = k * 2.4 + a0, f = Math.acos(0.92 - 1.62 * (k + 0.5) / 15), d = [Math.cos(t) * Math.sin(f), Math.cos(f), Math.sin(t) * Math.sin(f)]; card([x + d[0] * R * 0.98, y + d[1] * H * 0.98, z + d[2] * R * 0.98], d, R * 0.62, r() * 6.28, col, z0, top); }
  };
  const card = (at, d, s, roll, col, z0, top, long = 1) => { d = norm([d[0] + (r() - 0.5) * 0.9, d[1] + (r() - 0.5) * 0.7, d[2] + (r() - 0.5) * 0.9]); const a = norm(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [d[2], 0, -d[0]]), b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]], n = norm([d[0] + at[0] * 2, d[1] * 0.8 + 0.4, d[2] + at[2] * 2]), k = dim(col, (0.66 + 0.5 * Math.max(0, Math.min(1, at[1] / top))) * (0.9 + r() * 0.25)), P = (i, j) => { const q = (i * Math.cos(roll) - j * Math.sin(roll)) * s, e = (i * Math.sin(roll) + j * Math.cos(roll)) * s * long; return [at.map((g, m) => g + a[m] * q + b[m] * e + d[m] * s * 0.12), n, k, [1.5 + i / 2, 1.5 + j / 2, z0, 0]]; }, A = P(-1, -1), B = P(1, -1), C = P(1, 1), D = P(-1, 1); tri(A, B, C); tri(A, C, D); };
  const bark = rgb([0x6a4d38, 0xd9d5cb, 0x5c4536, 0x5a4030, 0x5f4634, 0x5a3f3a][kind]), col = rgb([0x4f8a3a, 0x86ad52, 0x5f9a42, 0x2f6b46, 0x44804a, 0xf2a9c6][kind]);
  if (kind === 3 || kind === 4) { // a spruce, wide at the bottom, or a slim fir
    const T = kind === 3 ? 6 : 7, top = kind === 3 ? 0.74 : 0.8, wide = kind === 3 ? 0.185 : 0.13, N = near ? 10 : 6; limb([0, 0, 0], [0, 0.2, 0], 0.02, 0.015, bark); const tiers = near ? T : 3;
    for (let t = 0; t < tiers; t++) { const f = t / tiers, y0 = 0.07 + f * (top - 0.12), y1 = Math.min(top, y0 + (near ? 0.2 : 0.36)), R = wide * (1 - f * 0.86), a0 = t * 1.7; for (let i = 0; i < N; i++) { const E = (q) => { const g = a0 + q / N * 6.2832, k = R * (q % 2 ? 0.72 : 1.08), c = [Math.cos(g), Math.sin(g)]; return [[c[0] * k, y0 - (q % 2 ? 0 : 0.018), c[1] * k], norm([c[0], 0.55, c[1]]), dim(col, 0.72 + f * 0.35), [0, 0, KEEP, 0]]; }, A = E(i), B = E(i + 1), C = [[0, y1, 0], norm([Math.cos(a0 + (i + 0.5) / N * 6.2832), 0.8, Math.sin(a0 + (i + 0.5) / N * 6.2832)]), dim(col, 1 + f * 0.25), [0, 0, KEEP, 0]]; tri(B, A, C); }
      if (!lod) for (let i = 0; i < 9 - t; i++) { const g = a0 + i / (9 - t) * 6.2832 + 0.3, c = [Math.cos(g), Math.sin(g)]; card([c[0] * R * 0.86, y0 + 0.028, c[1] * R * 0.86], [c[0], 0.9, c[1]], R * 0.42 + 0.012, 0, dim(col, 0.95 + f * 0.2), KEEP + 1, top * 1.3, 1.25); } }
    return o;
  }
  const plan = { 0: [[0, 0.4, 0, 0.15, 0.13], [0.115, 0.34, 0.03, 0.105, 0.09], [-0.1, 0.36, 0.06, 0.11, 0.09], [0.0, 0.33, -0.115, 0.105, 0.085], [-0.06, 0.47, -0.05, 0.095, 0.085], [0.06, 0.47, 0.05, 0.09, 0.08], [0.02, 0.3, 0.12, 0.085, 0.07]], 1: [[0, 0.3, 0, 0.082, 0.11], [0.025, 0.43, 0.015, 0.075, 0.105], [-0.02, 0.55, 0, 0.055, 0.085], [-0.05, 0.36, 0.03, 0.055, 0.075], [0.045, 0.3, -0.04, 0.055, 0.075]], 2: [[0, 0.36, 0, 0.17, 0.16], [0.09, 0.3, 0.07, 0.1, 0.09], [-0.1, 0.3, -0.02, 0.1, 0.095], [0.02, 0.3, -0.105, 0.1, 0.09], [0, 0.48, 0, 0.1, 0.085], [-0.04, 0.28, 0.1, 0.09, 0.075]], 5: [[0, 0.35, 0, 0.13, 0.1], [0.12, 0.32, 0.02, 0.095, 0.075], [-0.11, 0.33, 0.05, 0.095, 0.075], [0.01, 0.31, -0.11, 0.09, 0.07], [0.03, 0.42, 0.04, 0.09, 0.07]] }[kind], top = { 0: 0.55, 1: 0.63, 2: 0.56, 5: 0.49 }[kind], z0 = kind === 5 ? KEEP : LEAF, tw = kind === 1 ? 0.013 : 0.024;
  limb([0, 0, 0], [0, plan[0][1], 0], tw, tw * 0.55, bark); if (near) for (const [x, y, z] of plan.slice(1, 5)) limb([0, y * 0.5, 0], [x * 0.9, y, z * 0.9], tw * 0.5, tw * 0.25, bark, 4);
  for (const [x, y, z, R, H] of near ? plan : plan.slice(0, kind === 1 ? 3 : 5)) clump(x, y, z, R * (near ? 1 : 1.12), H * (near ? 1 : 1.1), col, z0, top); return o;
}
const made = new Map(), shape = (k, lod) => { const q = k * 4 + lod; if (!made.has(q)) made.set(q, shapeOf(k, lod)); return made.get(q); };
export const treeKind = (seed) => { const f = (seed * 61.7 + 0.13) % 1; return seed > 0.55 ? (f < 0.6 ? 3 : 4) : f < 0.4 ? 0 : f < 0.72 ? 2 : f < 0.94 ? 1 : 5; };
/** put one straight into a shape being built, for the pictures in the toolbar */
export function bakeTree(b, x, y, z, s, seed) { const t = shape(treeKind(seed), 2), c = Math.cos(seed * 40), d = Math.sin(seed * 40); for (let i = 0; i < t.p.length; i += 3) { b.p.push(x + (t.p[i] * c + t.p[i + 2] * d) * s, y + t.p[i + 1] * s, z + (t.p[i + 2] * c - t.p[i] * d) * s); b.n.push(t.n[i] * c + t.n[i + 2] * d, t.n[i + 1], t.n[i + 2] * c - t.n[i] * d); b.c.push(t.c[i], t.c[i + 1], t.c[i + 2]); } for (const w of t.w) b.w.push(w); }

export class Forest {
  constructor(scene, mat) { this.scene = scene; this.mat = mat; this.groups = new Map(); this.mesh = []; this.f = new Frustum(); this.m = new Matrix4(); this.s = new Sphere(new Vector3(), 1); this.key = ''; this.v = 0; for (let k = 0; k < 6; k++) for (let l = 0; l < 2; l++) this.make(k * 2 + l, 256); }
  make(q, n) {
    const old = this.mesh[q]; let g = old && old.geometry; if (!g) { const t = shape(q >> 1, q & 1); g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(t.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(t.n), 3)); g.setAttribute('tint', new BufferAttribute(Uint8Array.from(t.c), 3, true)); g.setAttribute('win', new BufferAttribute(new Float32Array(t.w), 4)); }
    const m = new InstancedMesh(g, this.mat, n); m.instanceMatrix.setUsage(DynamicDrawUsage); m.setColorAt(0, new Color(1, 1, 1)); m.instanceColor.setUsage(DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.max = n; if (old) { this.scene.remove(old); old.dispose(); } this.scene.add(m); this.mesh[q] = m;
  }
  clear() { this.groups.clear(); this.v++; }
  /** the trees of one block of the map: a list of [x, y, z, size, seed] */
  set(id, list) {
    this.v++; if (!list || !list.length) return void this.groups.delete(id); const n = list.length, M = new Float32Array(n * 16), C = new Float32Array(n * 3), K = new Uint8Array(n); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    list.forEach(([x, y, z, s, seed], i) => { const a = seed * 40 + x * 3, c = Math.cos(a) * s, d = Math.sin(a) * s, h = (x * 12.9898 + z * 78.233) % 1, t = 0.88 + Math.abs(h) * 0.24; M.set([c, 0, -d, 0, 0, s * (0.92 + Math.abs(h) * 0.16), 0, 0, d, 0, c, 0, x, y, z, 1], i * 16); C.set([t * (0.96 + 0.1 * ((seed * 9) % 1)), t, t * 0.96], i * 3); K[i] = treeKind(seed); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
    this.groups.set(id, { n, M, C, K, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 + 5 });
  }
  frame(camera, dist, quality) {
    const p = camera.position, key = [this.v, quality, ...camera.matrixWorld.elements.map(v => Math.round(v * 200)), Math.round(camera.fov)].join(); if (key === this.key) return; this.key = key; this.f.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const R = quality > 1 ? 27 : quality ? 15 : 0, use = new Int32Array(12), go = []; for (const g of this.groups.values()) { this.s.center.set(g.x, 0.5, g.z); this.s.radius = g.r; if (!this.f.intersectsSphere(this.s)) continue; const d = Math.hypot(g.x - p.x, p.y, g.z - p.z); go.push([g, d - g.r > R ? 2 : d + g.r < R ? 1 : 0]); }
    const near = (g, i) => { const M = g.M, a = M[i * 16 + 12] - p.x, b = M[i * 16 + 13] - p.y, c = M[i * 16 + 14] - p.z; return a * a + b * b + c * c < R * R; };
    for (const [g, all] of go) for (let i = 0; i < g.n; i++) use[g.K[i] * 2 + (all === 2 ? 1 : all === 1 ? 0 : near(g, i) ? 0 : 1)]++;
    for (let q = 0; q < 12; q++) if (use[q] > this.mesh[q].max) this.make(q, Math.ceil(use[q] * 1.5)); const at = new Int32Array(12), A = this.mesh.map(m => m.instanceMatrix.array), B = this.mesh.map(m => m.instanceColor.array);
    for (const [g, all] of go) for (let i = 0; i < g.n; i++) { const q = g.K[i] * 2 + (all === 2 ? 1 : all === 1 ? 0 : near(g, i) ? 0 : 1), n = at[q]++, a = A[q], b = B[q], M = g.M, C = g.C; for (let k = 0; k < 16; k++) a[n * 16 + k] = M[i * 16 + k]; for (let k = 0; k < 3; k++) b[n * 3 + k] = C[i * 3 + k]; }
    this.mesh.forEach((m, q) => { m.count = at[q]; if (!at[q]) return; for (const [t, k] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { t.clearUpdateRanges(); t.addUpdateRange(0, at[q] * k); t.needsUpdate = true; } });
  }
}
