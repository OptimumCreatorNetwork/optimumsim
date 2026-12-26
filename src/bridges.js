// Bridges you place: from one bank to the other in a straight line. Underneath, each square is an ordinary road bridge,
// so traffic and saving need nothing special; this only remembers which style it is and which part of it each square is.
import { Tile, ZoneUtils } from './micro/Tile.js';
import { isWater, isOpen, isBridge } from './tiles.js';
import { own } from './path.js';
export const STYLES = { stonebridge: { s: 1, cost: 60, least: 1, most: 10 }, steelbridge: { s: 2, cost: 90, least: 3, most: 26 }, suspension: { s: 3, cost: 160, least: 10, most: 70 } };
const PLAIN = { 1: 60, 2: 90, 3: 160 }, ease = (t) => t * t * (3 - 2 * t);
/** how high the road is, p squares along a bridge that is n long */
export function bridgeHeight(s, n, p) { const d = Math.max(0, Math.min(p, n - p)), [A, R] = s === 1 ? [0.06 * Math.min(6, n), n / 2] : s === 2 ? [0.3, Math.min(2, n / 2)] : [1.6 * Math.min(1, n / 9), Math.min(4.5, n / 2)]; return 0.02 + A * ease(Math.min(1, d / R)); }
export const bridges = {
  bridgeTiles(i) { const b = this.bridges.get(i); if (!b) return []; const st = b.a ? 1 : this.size, first = i - b.k * st; return Array.from({ length: b.n }, (_, k) => first + k * st); },
  /** tall enough here for a ship */
  clears(i) { const b = this.bridges.get(i); return !!b && b.s === 3 && bridgeHeight(3, b.n, b.k + 0.5) > 1.45; },
  planBridge(id, ax, ay, bx, by) {
    const S = this.size, B = STYLES[id], none = (why) => ({ tiles: [], cost: 0, reached: false, why }), V = (x, y) => x < 0 || y < 0 || x >= S || y >= S ? -1 : ZoneUtils.normalizeRoad(this.map.tilesData[y * S + x]); let why = 'Drag across water, from one bank to the other', best = null;
    const flat = Math.abs(bx - ax) >= Math.abs(by - ay);
    for (const a of flat ? [1, 0] : [0, 1]) {
      const [p, q, c0, c1] = a ? [ax, bx, ay, by] : [ay, by, ax, bx], lo = Math.min(p, q) - 2, hi = Math.max(p, q) + 2, at = (k, c) => a ? [k, c] : [c, k], ok = (v) => isWater(v) || (isBridge(v) && own.road(v) === a);
      for (const c of [...new Set([c0, Math.round((c0 + c1) / 2), c1])]) {
        for (let k = lo; k <= hi; k++) {
          if (!ok(V(...at(k, c)))) continue; let s = k, e = k; while (ok(V(...at(s - 1, c)))) s--; while (ok(V(...at(e + 1, c)))) e++; const n = e - s + 1, banks = [at(s - 1, c), at(e + 1, c)], bank = ([x, y]) => { const v = V(x, y), i = y * S + x; return v >= 0 && !this.blocked(i) && (own.road(v) === 2 || isOpen(v)); };
          if (!banks.every(bank)) { why = 'Each end needs clear land or a road'; k = e; continue; } if (n < B.least) { why = `Too short. This kind crosses at least ${B.least} squares of water`; k = e; continue; } if (n > B.most) { why = `Too wide for this kind. It crosses up to ${B.most} squares`; k = e; continue; }
          const tiles = []; let cost = 0; const end = ([x, y]) => { const v = V(x, y), have = own.road(v) === 2; if (!have) cost += v === Tile.DIRT ? 10 : 11; tiles.push({ x, y, i: y * S + x, bank: true, have }); }; end(banks[0]); for (let m = 0; m < n; m++) { const [x, y] = at(s + m, c), i = y * S + x, o = this.bridges.get(i), have = !!o && o.s === B.s && o.n === n; if (!have) cost += B.cost; tiles.push({ x, y, i, k: m, n, a, water: true, have }); } end(banks[1]);
          const from = Math.min(p, q), to = Math.max(p, q), over = Math.min(e, to) - Math.max(s, from) + 1; if (!best || over > best.over) best = { tiles, cost, reached: true, over }; k = e;
        }
        if (best) return best;
      }
    }
    return none(why);
  },
  buildBridge(id, tiles, free) {
    const B = STYLES[id]; let cost = 0, built = 0, why = ''; for (const t of tiles) if (t.bank && !t.have) { const r = this.build('road', t.x, t.y, free); if (!r.ok) { why = r.why; return { ok: false, cost, built, why }; } cost += r.cost; built++; }
    for (const t of tiles) if (!t.bank) { if (!t.have) { if (!free) this.sim.budget.spend(B.cost); cost += B.cost; built++; } this.map.setTile(t.x, t.y, t.a ? Tile.HBRIDGE : Tile.VBRIDGE, Tile.BULLBIT); this.bridges.set(t.i, { s: B.s, a: t.a, k: t.k, n: t.n }); }
    for (const t of tiles) if (t.bank) this.mend(t.x, t.y); this.changed(); return { ok: true, cost, built };
  },
  dozeBridge(i) { const l = this.bridgeTiles(i); if (!l.length) return false; const S = this.size, a = this.bridges.get(i).a; for (const j of l) { this.bridges.delete(j); this.damage.delete(j); this.map.setTile(j % S, (j / S) | 0, Tile.RIVER, 0); } const st = a ? 1 : S; for (const j of [l[0] - st, l[l.length - 1] + st]) this.mend(j % S, (j / S) | 0); this.changed(); return true; },
  tidyBridges() { for (const [i, b] of this.bridges) { const v = this.map.data[i].getValue(); if (isBridge(v) && own.road(ZoneUtils.normalizeRoad(v)) === b.a || this.damage.has(i)) continue; this.bridges.delete(i); this.layerVersion++; } },
};
export const bridgePrice = (s) => PLAIN[s];
