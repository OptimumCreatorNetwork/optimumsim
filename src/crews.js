// Workmen. The city remembers what disasters and wear break; hired teams drive out and put it right.
// To add a kind of team: an entry in CREWS, what counts as a job in jobs(), and how it is done in finish().
import { Tile, Tiles, ZoneUtils } from './micro/Tile.js';
import { own } from './path.js';
import { isOpen, isWater } from './tiles.js';
export const CREWS = {
  road: { name: 'Road repair', icon: '🚧', hire: 150, wage: 10, work: 20, colour: 0xffa51f, help: 'Mends broken roads, railways and motorways.' },
  power: { name: 'Power engineers', icon: '⚡', hire: 150, wage: 10, work: 16, colour: 0x3a8bff, help: 'Puts broken power lines back up.' },
  water: { name: 'Water engineers', icon: '💧', hire: 150, wage: 10, work: 18, colour: 0x18b5d9, help: 'Mends burst water pipes.' },
  clean: { name: 'Clean-up team', icon: '🧹', hire: 120, wage: 8, work: 9, colour: 0x3fae5a, help: 'Clears rubble, flood water and radiation.' },
  fire: { name: 'Fire engine', icon: '🚒', hire: 200, wage: 12, work: 10, colour: 0xd8262c, help: 'Drives to fires and puts them out.' },
  build: { name: 'Builders', icon: '🏗️', hire: 250, wage: 15, work: 60, colour: 0xf2d23a, help: 'Rebuilds lost buildings for half the price.' },
};
export const MOST = 6; const SPEED = 0.17;
const T = Tile, LINE = new Uint8Array(1024); for (let v = 0; v < 1024; v++) { const n = ZoneUtils.normalizeRoad(v); LINE[v] = (own.road(n) >= 0 ? 1 : 0) | (own.rail(n) >= 0 ? 2 : 0) | (own.wire(n) >= 0 ? 4 : 0); }

export const crews = {
  startCrews(saved) {
    this.crews = []; this.damage = new Map(); this.lines = null; this.built = new Map(); this.mess = { rubble: [], fire: [], wet: [] }; const N = this.size * this.size;
    if (saved) {
      for (const c of Array.isArray(saved.crews) ? saved.crews : []) if (Array.isArray(c) && Object.hasOwn(CREWS, c[0]) && this.crews.length < 40) this.crews.push(this.newCrew(c[0], +c[1] || 0, +c[2] || 0));
      for (const m of Array.isArray(saved.damage) ? saved.damage : []) if (Array.isArray(m) && Number.isInteger(m[0]) && m[0] >= 0 && m[0] < N) { if (typeof m[1] === 'number') this.hurt(m[0], { line: m[1] & 7 }); else if (Array.isArray(m[1]) && m[1].length === 1) this.hurt(m[0], { pipe: m[1][0] & 31 }); else if (Array.isArray(m[1])) this.hurt(m[0], { deck: { l: m[1][0] & 15, r: Math.max(0, Math.min(3, m[1][1] | 0)), d: m[1][2] & 3 } }); else if (typeof m[1] === 'string' && this.isThing(m[1])) this.hurt(m[0], { zone: m[1] }); }
    }
  },
  saveCrews(d) { if (this.crews.length) d.crews = this.crews.map(c => [c.t, Math.round(c.x), Math.round(c.y)]); if (this.damage.size) d.damage = [...this.damage].flatMap(([i, m]) => [m.line && [i, m.line], m.deck && [i, [m.deck.l, m.deck.r, m.deck.d]], m.zone && [i, m.zone], m.pipe && [i, [m.pipe]]].filter(Boolean)); },
  /** remember something lost here: a road or line, a piece of motorway, a building, or more than one of them */
  hurt(i, part) { this.damage.set(i, { ...this.damage.get(i), ...part }); },
  healed(i, part) { const m = this.damage.get(i); if (!m) return; delete m[part]; if (!m.line && !m.deck && !m.zone && !m.pipe) this.damage.delete(i); },
  newCrew(t, x, y) { return { t, x, y, a: 0, way: null, job: -1, left: 0, rest: 0 }; },
  crewCount(t) { let n = 0; for (const c of this.crews) if (c.t === t) n++; return n; },
  hire(t) {
    const C = CREWS[t]; if (this.crewCount(t) >= MOST) return { ok: false, why: `${MOST} teams is the most` }; if (this.funds < C.hire) return { ok: false, why: 'Not enough money' };
    const zs = this.zones(), home = zs.find(z => t === 'fire' ? z.value === T.FIRESTATION : z.extra === 'townhall') || zs[Math.floor(zs.length / 2)], i = this.nearRoad(home ? home.cx : this.size >> 1, home ? home.cy : this.size >> 1, 20), S = this.size;
    this.sim.budget.spend(C.hire); this.crews.push(this.newCrew(t, i < 0 ? S / 2 : i % S, i < 0 ? S / 2 : (i / S) | 0)); this.watch(); return { ok: true };
  },
  layOff(t) { const i = this.crews.map(c => c.t).lastIndexOf(t); if (i < 0) return false; this.crews.splice(i, 1); return true; },
  wages() { let n = 0; for (const c of this.crews) n += CREWS[c.t].wage * 12; return n; },
  /** look for what has gone since last time. quiet: the player did it, so it isn't damage */
  watch(quiet = false) {
    const d = this.map.data, N = d.length, was = this.lines, now = this.lines2 && this.lines2.length === N ? this.lines2 : new Uint8Array(N), m = { rubble: [], fire: [], wet: [] }, built = new Map();
    for (let i = 0; i < N; i++) {
      const t = d[i], v = t.getValue(), k = now[i] = LINE[v]; if (was && !quiet) { const gone = was[i] & ~k; if (gone && (v < T.ROADBASE)) { const old = this.damage.get(i); this.hurt(i, { line: gone | (old && old.line || 0) }); } }
      if (v < T.ROADBASE) { if (v >= T.RUBBLE && v <= T.LASTRUBBLE) m.rubble.push(i); else if (v >= T.FIRE) m.fire.push(i); else if (v === T.RADTILE || (v >= T.FLOOD && v <= T.LASTFLOOD)) m.wet.push(i); } else if (v >= T.RESBASE && t.isZone()) built.set(i, this.nameOf(i, v));
    }
    if (!quiet) for (const [i, id] of this.built) if (!built.has(i)) this.hurt(i, { zone: id });
    for (const [i, q] of this.damage) { const v = d[i].getValue(); if (q.line && ((now[i] & q.line) === q.line || v >= T.RESBASE)) this.healed(i, 'line'); if (q.zone && v >= T.ROADBASE) this.healed(i, 'zone'); if (q.deck && this.deck.has(i)) this.healed(i, 'deck'); if (q.pipe && this.pipes.has(i)) this.healed(i, 'pipe'); }
    this.lines2 = was; this.lines = now; this.built = built; this.mess = m;
  },
  /** squares that need this kind of team */
  jobs(t) {
    if (t === 'clean') return this.mess.rubble.concat(this.mess.wet).filter(i => !this.damage.has(i) || !(this.damage.get(i).zone || this.damage.get(i).line || this.damage.get(i).deck) || !this.crewCount(this.damage.get(i).zone ? 'build' : this.damage.get(i).line === 4 ? 'power' : 'road')); if (t === 'fire') return this.mess.fire;
    const out = []; for (const [i, m] of this.damage) if (t === 'build' ? m.zone : t === 'water' ? m.pipe : t === 'power' ? m.line === 4 : m.deck || m.line & 3) out.push(i); return out;
  },
  nearRoad(x, y, far = 9) { x = Math.round(x); y = Math.round(y); for (let r = 0; r <= far; r++) { let best = -1, bd = 1e9; for (let b = y - r; b <= y + r; b++) for (let a = x - r; a <= x + r; a++) if (Math.max(Math.abs(a - x), Math.abs(b - y)) === r && this.map.testBounds(a, b) && LINE[this.value(a, b)] & 1) { const d = Math.hypot(a - x, b - y); if (d < bd) { bd = d; best = b * this.size + a; } } if (best >= 0) return best; } return -1; },
  crewStep() {
    if (!this.crews.length) return; const S = this.size;
    for (const c of this.crews) {
      if (c.rest > 0) { c.rest--; continue; }
      if (c.job < 0) {
        const taken = new Set(this.crews.map(o => o.job)); let best = -1, bd = 1e9; for (const i of this.jobs(c.t)) { if (taken.has(i) || c.skip && c.skip.has(i)) continue; const d = Math.hypot(i % S - c.x, ((i / S) | 0) - c.y); if (d < bd) { bd = d; best = i; } }
        if (best < 0) { c.rest = 14; if (c.skip && Math.random() < 0.1) c.skip = null; continue; }
        c.job = best; c.left = CREWS[c.t].work; const x = best % S, y = (best / S) | 0, a = this.nearRoad(c.x, c.y), b = this.nearRoad(x, y), p = a >= 0 && b >= 0 && bd > 3 ? this.drive(a, b) : null; c.way = p ? p.map(i => [i % S, (i / S) | 0]) : []; if (!p || Math.hypot(b % S - x, ((b / S) | 0) - y) > 1.6) c.way.push([x, y]);
      }
      if (c.way.length) { const [x, y] = c.way[0], d = Math.hypot(x - c.x, y - c.y); if (d > 0.01) c.a = Math.atan2(c.x - x, c.y - y); if (d <= SPEED) { c.x = x; c.y = y; c.way.shift(); } else { c.x += (x - c.x) / d * SPEED; c.y += (y - c.y) / d * SPEED; } c.busy = false; continue; }
      c.busy = true; if (--c.left > 0) continue; c.busy = false; const i = c.job; c.job = -1; const r = this.finish(c.t, i); if (r === 'money') c.rest = 120; else if (r === 'later') { (c.skip = c.skip || new Set()).add(i); c.rest = 4; } else { this.repaired = (this.repaired || 0) + 1; this.fixed = { x: i % S, y: (i / S) | 0, t: c.t, n: this.repaired }; }
    }
  },
  /** everything broken goes back at once, for free. For gifts */
  repairAll() { this.watch(); const money = this.funds; let at = null, n = 0; this.sim.budget.setFunds(1e8); for (let go = 0; go < 3; go++) for (const [i, m] of [...this.damage]) { for (const t of [m.zone && 'build', m.line && 'power', m.deck && 'road', m.pipe && 'water'].filter(Boolean)) if (this.finish(t, i) === 'done') { n++; at = at || { x: i % this.size, y: (i / this.size) | 0 }; } } this.sim.budget.setFunds(money); this.watch(true); this.powerNow(); return at && { ...at, n }; },
  finish(t, i) {
    const S = this.size, x = i % S, y = (i / S) | 0, v = this.map.data[i].getValue(), m = this.damage.get(i);
    if (t === 'fire') { if (v >= T.FIRE && v <= T.LASTFIRE) this.map.setTo(x, y, ZoneUtils.randomRubble()); return 'done'; }
    if (t === 'clean') { if (v >= T.RUBBLE && v <= T.RADTILE) this.map.setTile(x, y, T.DIRT, 0); this.mess.rubble = this.mess.rubble.filter(q => q !== i); this.mess.wet = this.mess.wet.filter(q => q !== i); return 'done'; }
    if (!m) return 'done';
    if (t === 'water') { if (!m.pipe) return 'done'; if (this.funds < 5) return 'money'; this.sim.budget.spend(5); const l = m.pipe; this.healed(i, 'pipe'); this.putPipe(i, l); this.waterNow(); return 'done'; }
    if (m.deck && t === 'road') { if (m.deck.r && !isOpen(v)) { if (v >= T.ROADBASE) this.healed(i, 'deck'); return 'later'; } if (this.funds < 60) return 'money'; this.sim.budget.spend(60); if (m.deck.r) this.map.setTile(x, y, T.DIRT, 0); const k = m.deck; this.healed(i, 'deck'); this.putDeck(i, k); return 'done'; }
    if (m.zone && t === 'build') {
      const b = this.thing(m.zone), cost = Math.round(b.cost / 2), x0 = x - 1, y0 = y - 1; if (this.funds < cost) return 'money'; for (let k = 0; k < b.size; k++) for (let j = 0; j < b.size; j++) if (!isOpen(this.value(x0 + j, y0 + k))) return 'later';
      const r = this.build(m.zone, x0, y0, true, this.turns.get(i)); if (!r.ok) return 'later'; this.sim.budget.spend(cost); this.built.set(i, m.zone); this.healed(i, 'zone'); this.powerNow(); return 'done';
    }
    if (!m.line) return 'done'; if (!isOpen(v) && !isWater(v)) return v >= T.ROADBASE ? (this.healed(i, 'line'), 'done') : 'later'; if (isOpen(v) && v !== T.DIRT) this.map.setTile(x, y, T.DIRT, 0);
    const run = (d) => LINE[this.value(x + d, y)] & m.line ? 1 : 0, way = run(1) + run(-1) > 0 ? 1 : 0; let ok = false;
    for (const [b, id] of [[1, 'road'], [2, 'rail'], [4, 'wire']]) if (m.line & b) { if (this.funds < 10) return 'money'; this.tools[id].way = way; const r = this.build(id, x, y); this.tools[id].way = undefined; if (r.why === 'Not enough money') return 'money'; ok = r.ok || ok; }
    if (!ok) return 'later'; const wires = m.line & 4; this.healed(i, 'line'); if (wires) this.powerNow(); if (this.lines) this.lines[i] = LINE[this.map.data[i].getValue()]; return 'done';
  },
};
export { Tiles };
