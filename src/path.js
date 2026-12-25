// Smart lines: find the best way for a road, railway or power line from one place to another. It goes round buildings,
// uses what is already there, crosses roads and rails only at right angles, bridges water in a straight line, and
// prefers few bends.
import { Tile, ZoneUtils } from './micro/Tile.js';

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // up, right, down, left: even = up/down
const T = Tile;
// for each kind: tiles already carrying it (and which way it runs: 0 up/down, 1 across, 2 any), and the straight pieces
// of other lines it may cross
export const own = {
  road: (v) => v >= T.ROADS && v <= T.INTERSECTION ? 2 : v === T.HROADPOWER || v === T.VRAILROAD || v === T.HBRIDGE ? 1 : v === T.VROADPOWER || v === T.HRAILROAD || v === T.VBRIDGE ? 0 : -1,
  wire: (v) => v >= T.LHPOWER && v <= T.LVPOWER10 ? 2 : v === T.HROADPOWER || v === T.RAILHPOWERV || v === T.HPOWER ? 0 : v === T.VROADPOWER || v === T.RAILVPOWERH || v === T.VPOWER ? 1 : -1,
  rail: (v) => v >= T.LHRAIL && v <= T.LVRAIL10 ? 2 : v === T.HRAILROAD || v === T.RAILHPOWERV || v === T.HRAIL ? 1 : v === T.VRAILROAD || v === T.RAILVPOWERH || v === T.VRAIL ? 0 : -1,
};
const cross = { // the way the new line must run to cross this tile
  road: (v) => v === T.LHPOWER || v === T.LHRAIL ? 0 : v === T.LVPOWER || v === T.LVRAIL ? 1 : -1,
  wire: (v) => v === T.ROADS || v === T.LHRAIL ? 0 : v === T.ROADS2 || v === T.LVRAIL ? 1 : -1,
  rail: (v) => v === T.ROADS || v === T.LHPOWER ? 0 : v === T.ROADS2 || v === T.LVPOWER ? 1 : -1,
};
const PRICE = { road: 10, rail: 20, wire: 5 }, BRIDGE = { road: 50, rail: 100, wire: 25 };
const water = (v) => v >= T.WATER_LOW && v <= T.WATER_HIGH;
const SOURCE = new Set([T.POWERPLANT, T.NUCLEAR, 'wind', 'solar']);
const LAND = 1, HAVE = 2, CROSS = 3, WATER = 4;

export function route(city, id, ax, ay, bx, by) {
  const map = city.map, W = map.width, H = map.height, N = W * H; const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  // what each tile is to this kind of line. axis: 0 only up/down, 1 only across, 2 any
  const kind = new Uint8Array(N), axis = new Uint8Array(N), extra = new Float32Array(N), price = new Uint8Array(N);
  const wires = id === 'wire';
  for (let i = 0; i < N; i++) {
    if (city.blocked && city.blocked(i)) continue; const raw = map.tilesData[i], v = ZoneUtils.normalizeRoad(raw); let k = 0, a = 2, c = 0, p = 0;
    const o = own[id](v), cr = cross[id](v);
    if (o >= 0) { k = HAVE; a = o; c = 0.9; }
    else if (cr >= 0) { k = CROSS; a = cr; c = 1.6; p = PRICE[id]; }
    else if (v === T.DIRT) { k = LAND; c = 1; p = PRICE[id]; }
    else if (v >= T.TREEBASE && v <= T.LASTRUBBLE && !(v >= 40 && v <= 43)) { k = LAND; c = 1.15; p = PRICE[id] + 1; }
    else if (water(v)) { k = WATER; c = id === 'wire' ? 3 : 4; p = BRIDGE[id]; }
    kind[i] = k; axis[i] = a; extra[i] = c; price[i] = p;
  }
  const at = (x, y) => y * W + x;
  // a start or end on a building means "from its edge": any free tile around it will do
  // A power line may also start or end on the road between two buildings, if it runs straight away from the building.
  const ends = (x, y) => {
    const z = city.zoneAt(x, y), out = [], ok = (a, b, ax) => { if (!inb(a, b)) return false; const k = kind[at(a, b)]; return k === LAND || k === HAVE || (wires && k === CROSS && axis[at(a, b)] === ax); };
    // a power line that starts or ends at a building only has to come within two squares of it, except at a power station
    if (z && wires && !SOURCE.has(z.extra || z.value)) { for (let b = z.y - 2; b < z.y + z.size + 2; b++) for (let a = z.x - 2; a < z.x + z.size + 2; a++) if (inb(a, b) && (kind[at(a, b)] === LAND || kind[at(a, b)] === HAVE)) out.push(at(a, b)); if (out.length) return out; }
    if (z) { for (let k = 0; k < z.size; k++) for (const [a, b, ax] of [[z.x + k, z.y - 1, 0], [z.x + k, z.y + z.size, 0], [z.x - 1, z.y + k, 1], [z.x + z.size, z.y + k, 1]]) if (ok(a, b, ax)) out.push(at(a, b)); }
    else if (inb(x, y)) { const i = at(x, y); if (kind[i] === LAND || kind[i] === HAVE) out.push(i); else for (let r = 1; r < 6 && !out.length; r++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) if (Math.max(Math.abs(j), Math.abs(k)) === r && inb(x + k, y + j)) { const t = kind[at(x + k, y + j)]; if (t === LAND || t === HAVE) out.push(at(x + k, y + j)); } }
    return out;
  };
  const from = ends(ax, ay), to = ends(bx, by); if (!from.length || !to.length) return { tiles: [], cost: 0, reached: false };
  if (wires) for (let i = 0; i < N; i++) if (kind[i] === LAND) { // keep power lines a step off buildings and out of the way of roads where there is room
    const x = i % W, y = (i / W) | 0; let n = 0; for (let d = 0; d < 4; d++) { const a = x + DX[d], b = y + DY[d]; if (inb(a, b)) { const v = map.tilesData[at(a, b)]; if (v >= T.RESBASE) n += 0.35; else if (v >= T.ROADBASE && v <= T.LASTROAD) n += 0.12; } } extra[i] += Math.min(n, 0.6);
  }
  const goal = new Uint8Array(N); for (const i of to) goal[i] = 1;
  const gx = to.reduce((a, i) => a + i % W, 0) / to.length, gy = to.reduce((a, i) => a + ((i / W) | 0), 0) / to.length;
  // what is already there is a little cheaper than new, but not so much that a line takes a detour to re-use it
  let any = false; for (let i = 0; i < N && !any; i++) any = kind[i] === HAVE; const hs = any ? 0.9 : 1, spread = zoneSpread(to, W, gx, gy);
  const h = (i) => Math.max(0, Math.abs(i % W - gx) + Math.abs(((i / W) | 0) - gy) - spread) * hs;
  // each place is looked at once for each way of arriving
  const best = new Float32Array(N * 4).fill(Infinity), prev = new Int32Array(N * 4).fill(-1), done = new Uint8Array(N * 4), heap = new Heap();
  for (const i of from) for (let d = 0; d < 4; d++) { const s = i * 4 + d; best[s] = extra[i] + 0.0001 * d; heap.push(s, best[s] + h(i)); }
  let end = -1, near = -1, nearD = Infinity;
  while (heap.n) {
    const s = heap.pop(); if (done[s]) continue; done[s] = 1; const i = s >> 2, d = s & 3, x = i % W, y = (i / W) | 0, k = kind[i];
    const canStop = k === LAND || k === HAVE;
    if (goal[i] && (canStop || k === CROSS)) { end = s; break; }
    if (canStop) { const m = Math.hypot(x - gx, y - gy); if (m < nearD - 1e-6) { nearD = m; near = s; } }
    for (let e = 0; e < 4; e++) {
      if (prev[s] >= 0 && (e ^ d) === 2) continue;                                       // no turning back
      const straight = axis[i] !== 2 || k === WATER || k === CROSS; const first = prev[s] < 0;
      if (straight && (first ? axis[i] !== 2 && axis[i] !== (e & 1) : e !== d)) continue; // over water and crossings: straight on
      const a = x + DX[e], b = y + DY[e]; if (!inb(a, b)) continue; const j = at(a, b), kj = kind[j]; if (!kj) continue;
      if (axis[j] !== 2 && axis[j] !== (e & 1)) continue;
      const turn = first || e === d ? 0 : (k === HAVE ? 0.5 : 0.9);
      const g = best[s] + extra[j] + turn, t = j * 4 + e; if (g < best[t] - 1e-6) { best[t] = g; prev[t] = s; heap.push(t, g + h(j)); }
    }
  }
  const reached = end >= 0; if (!reached) end = near; if (end < 0) return { tiles: [], cost: 0, reached: false };
  const tiles = []; let cost = 0;
  for (let s = end; s >= 0; s = prev[s]) { const i = s >> 2, have = kind[i] === HAVE; if (!have) cost += price[i]; tiles.push({ x: i % W, y: (i / W) | 0, have, water: kind[i] === WATER, cross: kind[i] === CROSS }); }
  return { tiles: tiles.reverse(), cost, reached };
}
/** The cheapest way over open squares, for things that don't run on the ground. seeds: [{ s: square * 4 + way, cost }], goals: a Map
    with the same kind of key. cost(i): what a square costs, or 0 for no way through. Returns the keys, first to last */
export function seek(W, seeds, goals, cost, gx, gy, turn = 0.9, least = 0.85, may = null) {
  const N = W * W, best = new Float32Array(N * 4).fill(Infinity), prev = new Int32Array(N * 4).fill(-1), done = new Uint8Array(N * 4), heap = new Heap(), h = (i) => Math.max(0, Math.abs(i % W - gx) + Math.abs(((i / W) | 0) - gy) - 12) * least;
  for (const q of seeds) if (q.cost < best[q.s]) { best[q.s] = q.cost; heap.push(q.s, q.cost + h(q.s >> 2)); } let end = -1, top = Infinity;
  while (heap.n) {
    const s = heap.pop(); if (done[s]) continue; done[s] = 1; if (best[s] >= top) break; const g = goals.get(s); if (g && (prev[s] >= 0)) { const c = best[s] + (g.cost || 0); if (c < top) { top = c; end = s; } if (!g.cost) break; }
    const i = s >> 2, d = s & 3, x = i % W, y = (i / W) | 0, first = prev[s] < 0;
    for (let e = 0; e < 4; e++) { if ((e ^ d) === 2 || (may && !may(i, e, d, first))) continue; const a = x + DX[e], b = y + DY[e]; if (a < 0 || b < 0 || a >= W || b >= W) continue; const j = b * W + a, k = cost(j); if (!k) continue; const t = j * 4 + e, c = best[s] + k + (e === d ? 0 : turn); if (c < best[t] - 1e-6) { best[t] = c; prev[t] = s; heap.push(t, c + h(j)); } }
  }
  if (end < 0) return null; const out = []; for (let s = end; s >= 0; s = prev[s]) out.push(s); return out.reverse();
}
const zoneSpread = (to, W, gx, gy) => Math.max(0, ...to.map(i => Math.abs(i % W - gx) + Math.abs(((i / W) | 0) - gy)));

class Heap {
  constructor() { this.v = []; this.k = []; this.n = 0; }
  push(v, k) { let i = this.n++; const V = this.v, K = this.k; while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; V[i] = V[p]; K[i] = K[p]; i = p; } V[i] = v; K[i] = k; }
  pop() { const V = this.v, K = this.k, out = V[0], n = --this.n; if (n > 0) { const v = V[n], k = K[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; V[i] = V[c]; K[i] = K[c]; i = c; } V[i] = v; K[i] = k; } V.length = n; K.length = n; return out; }
}
