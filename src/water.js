// Water. Pumps beside a river or the sea, and water towers anywhere, feed pipes laid underground. A pipe serves every
// building within two squares of it. Whatever needs power needs water too, apart from the power stations themselves.
// Buildings without it stop growing. Pipes are a list of squares and the ways each joins on, as in layers.js.
import { EXTRAS } from './extras.js';
import { Tile } from './micro/Tile.js';
import { seek } from './path.js';
export const PIPE = 5, PIPE_REACH = 2, PIPE_COST = 0.5;
const back = (d) => (d + 2) & 3, bit = (d) => 1 << d;
export const water = {
  needsWater(z) { return z.extra ? !(EXTRAS[z.extra].noPower || EXTRAS[z.extra].water || EXTRAS[z.extra].power) : z.value !== Tile.POWERPLANT && z.value !== Tile.NUCLEAR; },
  isDry(x, y) { const i = y * this.size + x; return this.thirsty.has(i); },
  /** work out which buildings have water. Each run of joined pipes shares what its own pumps and towers give, nearest first */
  waterNow(zs = this.zones()) {
    const S = this.size, owner = new Int32Array(S * S).fill(-1), by = new Map(), dry = new Set(), had = this.thirsty; let need = 0, give = 0, short = false;
    for (const z of zs) { z.i = z.cy * S + z.cx; by.set(z.i, z); for (let b = 0; b < z.size; b++) for (let a = 0; a < z.size; a++) if (z.x + a < S && z.y + b < S) owner[(z.y + b) * S + z.x + a] = z.i; if (this.needsWater(z)) { dry.add(z.i); need += z.size * z.size; } }
    const src = zs.filter(z => z.extra && EXTRAS[z.extra].water && (z.powered || EXTRAS[z.extra].noPower)), used = new Set(), seen = new Set();
    for (const s of src) {
      if (used.has(s.i)) continue; const q = [], line = [], got = new Set(); let has = 0;
      const near = (x0, y0, x1, y1, r) => { for (let b = Math.max(0, y0 - r); b <= Math.min(S - 1, y1 + r); b++) for (let a = Math.max(0, x0 - r); a <= Math.min(S - 1, x1 + r); a++) { const i = b * S + a, o = owner[i]; if (o < 0) continue; const z = by.get(o); if (z.extra && EXTRAS[z.extra].water) { if (src.includes(z)) open(z); } else if (dry.has(o) && !got.has(o)) { got.add(o); line.push(z); } } };
      const open = (z) => { if (used.has(z.i)) return; used.add(z.i); has += EXTRAS[z.extra].water; for (let b = Math.max(0, z.y - PIPE_REACH); b < Math.min(S, z.y + z.size + PIPE_REACH); b++) for (let a = Math.max(0, z.x - PIPE_REACH); a < Math.min(S, z.x + z.size + PIPE_REACH); a++) { const i = b * S + a; if (this.pipes.has(i) && !seen.has(i)) { seen.add(i); q.push(i); } } near(z.x, z.y, z.x + z.size - 1, z.y + z.size - 1, PIPE_REACH); };
      open(s); for (let h = 0; h < q.length; h++) { const i = q[h], l = this.pipes.get(i), x = i % S, y = (i / S) | 0; near(x, y, x, y, PIPE_REACH); for (let d = 0; d < 4; d++) if (l & bit(d)) { const j = this.step(i, d); if (this.pipes.has(j) && !seen.has(j)) { seen.add(j); q.push(j); } } }
      give += has; for (const z of line) { const n = z.size * z.size; if (has >= n) { has -= n; dry.delete(z.i); } else short = true; }
    }
    this.thirsty = dry; this.waterInfo = { need, give, short, wet: seen }; if (had && (had.size !== dry.size || [...dry].some(i => !had.has(i)))) this.waterVersion = (this.waterVersion || 0) + 1; return dry;
  },
  planPipe(ax, ay, bx, by) {
    const S = this.size; if (!this.map.testBounds(ax, ay) || !this.map.testBounds(bx, by)) return { tiles: [], cost: 0, reached: false }; if (ax === bx && ay === by) return { tiles: [], cost: 0, reached: false, why: 'Drag to where the pipe should end' };
    const a = ay * S + ax, b = by * S + bx, p = seek(S, [0, 1, 2, 3].map(d => ({ s: a * 4 + d, cost: 0 })), new Map([0, 1, 2, 3].map(d => [b * 4 + d, 1])), (i) => this.pipes.has(i) ? 0.8 : 1, bx, by, 0.6, 0.8); let cost = 0;
    return { tiles: p.map(q => { const i = q >> 2, have = this.pipes.has(i); if (!have) cost += PIPE; return { i, x: i % S, y: (i / S) | 0, have }; }), cost, reached: true };
  },
  buildPipe(tiles, free) { let cost = 0, built = 0, last = -1; for (const t of tiles) { const l = this.pipes.get(t.i); if (l === undefined) { if (!free) this.sim.budget.spend(PIPE); cost += PIPE; built++; } this.pipes.set(t.i, l || 0); if (last >= 0) for (let d = 0; d < 4; d++) if (this.step(last, d) === t.i) { this.pipes.set(last, this.pipes.get(last) | bit(d)); this.pipes.set(t.i, this.pipes.get(t.i) | bit(back(d))); } last = t.i; } this.changed(); this.waterNow(); return { ok: true, cost, built }; },
  dozePipe(i) { const l = this.pipes.get(i); if (l === undefined) return false; this.pipes.delete(i); for (let d = 0; d < 4; d++) if (l & bit(d)) { const j = this.step(i, d), o = this.pipes.get(j); if (o !== undefined) this.pipes.set(j, o & ~bit(back(d))); } this.changed(); return true; },
  /** a leak: the water team can mend it */
  breakPipe(i) { const l = this.pipes.get(i); if (l === undefined) return false; this.dozePipe(i); this.hurt(i, { pipe: l || 16 }); return true; },
  putPipe(i, l) { this.pipes.set(i, 0); for (let d = 0; d < 4; d++) { const j = this.step(i, d), o = this.pipes.get(j), lost = this.damage.get(j); if (o !== undefined && (l & bit(d) || o & bit(back(d)))) { this.pipes.set(j, o | bit(back(d))); this.pipes.set(i, this.pipes.get(i) | bit(d)); } else if (l & bit(d) && lost && lost.pipe) this.pipes.set(i, this.pipes.get(i) | bit(d)); } this.changed(); },
  burstPipe(n = 3) { const all = [...this.pipes.keys()]; if (!all.length) return null; let i = all[Math.floor(Math.random() * all.length)]; const at = { x: i % this.size, y: (i / this.size) | 0 }; for (let k = 0; k < n && i >= 0; k++) { const l = this.pipes.get(i); this.breakPipe(i); i = [0, 1, 2, 3].filter(d => l & bit(d)).map(d => this.step(i, d)).find(j => this.pipes.has(j)) ?? -1; } this.waterNow(); this.leak = { ...at, n: (this.leak ? this.leak.n : 0) + 1 }; return at; },
  /** buildings a pipe along these squares would serve that have no water yet */
  quenched(tiles) { const seen = new Map(), S = this.size; for (const t of tiles) for (let b = t.y - PIPE_REACH; b <= t.y + PIPE_REACH; b++) for (let a = t.x - PIPE_REACH; a <= t.x + PIPE_REACH; a++) { const z = this.value(a, b) >= Tile.RESBASE && this.zoneAt(a, b); if (z && this.thirsty.has(z.cy * S + z.cx)) seen.set(z.cy * S + z.cx, z); } return [...seen.values()]; },
};
