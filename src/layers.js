// What is above and below the streets: raised motorways and the underground metro. Neither is on the map the simulation
// knows; each is a list of squares, and which of the four ways (bits: 1 up, 2 right, 4 down, 8 left) each one joins on.
import { Tile, ZoneUtils } from './micro/Tile.js';
import { own, seek } from './path.js';
import { isWet, isWater, isOpen, isBridge } from './tiles.js';
export const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], DECK = 1.42, RAMP = 3, MOTORWAY = 60, OVER_WATER = 90, TUNNEL = 70, METRO = 400, METRO_COST = 40, DECK_COST = 2;
/** the eight squares round an island, in the order traffic goes: clockwise */
export const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const back = (d) => (d + 2) & 3, bit = (d) => 1 << d;
const ROAD = (v) => own.road(ZoneUtils.normalizeRoad(v));
/** how high the road is, p of the way (0 to 1) along ramp square r */
export const rampAt = (r, p) => { const t = Math.max(0, Math.min(1, (r - 1 + p) / RAMP)); return DECK * t * t * (3 - 2 * t); };
/** too tall to have a road over them */
const TALL = new Set(['pub', 'museum', 'library', 'retailpark', 'station', 'police', 'fire', 'hospital', 'school', 'tower', 'skyscraper', 'office', 'hotel', 'flats', 'wind', 'watertower', 'university', 'townhall', 'church', 'cinema', 'takeaway', 'themepark', 'stadium', 'coal', 'nuclear', 'port', 'airport', 'riverside', 'business', 'arena', 'bighospital', 'carfactory', 'intairport', 'botanical', 'multistorey', 'dock', 'cruise', 'palace', 'cathedral', 'castle', 'parliament', 'grandmuseum', 'observatory', 'monument', 'ruins']);

export const layers = {
  startLayers(saved) {
    const N = this.size * this.size, ok = (i) => Number.isInteger(i) && i >= 0 && i < N, list = (a) => Array.isArray(a) ? a : [];
    this.deck = new Map(); this.tubes = new Map(); this.metros = new Set(); this.rounds = new Map(); this.pipes = new Map(); this.bridges = new Map(); this.turns = new Map(); this.thirsty = new Set(); this.waterInfo = { need: 0, give: 0, short: false, wet: new Set() }; this.layerVersion = 1; if (!saved) return;
    for (const m of list(saved.deck)) if (Array.isArray(m) && ok(m[0])) this.deck.set(m[0], { l: m[1] & 15, r: Math.max(0, Math.min(RAMP, m[2] | 0)), d: m[3] & 3 });
    for (const m of list(saved.tubes)) if (Array.isArray(m) && ok(m[0])) this.tubes.set(m[0], m[1] & 15);
    for (const m of list(saved.pipes)) if (Array.isArray(m) && ok(m[0])) this.pipes.set(m[0], m[1] & 15); for (const m of list(saved.turns)) if (Array.isArray(m) && ok(m[0])) this.turns.set(m[0], m[1] & 3);
    for (const m of list(saved.bridges)) if (Array.isArray(m) && ok(m[0]) && m[1] >= 1 && m[1] <= 3 && m[4] > 0 && m[4] <= 256 && m[3] >= 0 && m[3] < m[4]) this.bridges.set(m[0], { s: m[1] | 0, a: m[2] & 1, k: m[3] | 0, n: m[4] | 0 });
    for (const m of list(saved.rounds)) if (Array.isArray(m) && ok(m[0])) this.rounds.set(m[0], m[1] === 3 ? 3 : 1);
    for (const i of list(saved.metros)) if (ok(i)) this.metros.add(i);
  },
  saveLayers(d) { if (this.deck.size) d.deck = [...this.deck].map(([i, t]) => [i, t.l, t.r, t.d]); if (this.tubes.size) d.tubes = [...this.tubes]; if (this.metros.size) d.metros = [...this.metros]; if (this.rounds.size) d.rounds = [...this.rounds]; d.pipes = [...this.pipes]; if (this.turns.size) d.turns = [...this.turns]; if (this.bridges.size) d.bridges = [...this.bridges].map(([i, b]) => [i, b.s, b.a, b.k, b.n]); },
  layersCopy() { return { deck: new Map([...this.deck].map(([i, t]) => [i, { ...t }])), tubes: new Map(this.tubes), metros: new Set(this.metros), rounds: new Map(this.rounds), pipes: new Map(this.pipes), turns: new Map(this.turns), bridges: new Map(this.bridges), v: this.layerVersion }; },
  layersBack(c) { this.deck = new Map([...c.deck].map(([i, t]) => [i, { ...t }])); this.tubes = new Map(c.tubes); this.metros = new Set(c.metros); this.rounds = new Map(c.rounds); this.pipes = new Map(c.pipes); this.turns = new Map(c.turns); this.bridges = new Map(c.bridges); this.changed(); },
  changed() { this.layerVersion++; this.nets = null; },
  step(i, d) { const S = this.size, x = i % S + DX[d], y = ((i / S) | 0) + DY[d]; return x < 0 || y < 0 || x >= S || y >= S ? -1 : y * S + x; },
  /** the bottom of a ramp needs the ground to itself */
  rampLow(i) { const t = this.deck.get(i); return !!t && t.r > 0 && t.r < RAMP; },
  /** can a motorway pass over this square */
  under(i) {
    if (this.hill[i] || this.bridges.has(i) && this.bridges.get(i).s === 3) return false; const t = this.deck.get(i); if (t && t.r) return false; const v = this.map.data[i].getValue(); if (v < Tile.RESBASE) return true;
    const S = this.size, z = this.zoneAt(i % S, (i / S) | 0); if (!z) return true; const d = this.whatIs(z); return !TALL.has(d.kind) && !(d.level > 2 && d.kind !== 'industrial');
  },
  tooTall(id) { return TALL.has(id); },

  /* ---------- motorways ---------- */
  /** places a motorway could come down near this square: a road (or open ground) with three clear squares beside it */
  ramps(x, y) {
    const S = this.size, out = [], clear = (i) => i >= 0 && isOpen(this.map.data[i].getValue()) && !this.hill[i] && !this.deck.has(i), here = y * S + x;
    const t = this.deck.get(here); if (t && !t.r) return [{ i: here, d: -1, cost: 0 }];
    for (let r = 0; r <= 5; r++) for (let b = y - r; b <= y + r; b++) for (let a = x - r; a <= x + r; a++) {
      if (Math.max(Math.abs(a - x), Math.abs(b - y)) !== r || a < 0 || b < 0 || a >= S || b >= S) continue; const o = b * S + a, v = this.map.data[o].getValue(), road = ROAD(v) === 2; if (!road && !clear(o) || this.rampLow(o)) continue; if (this.deck.has(o)) continue;
      for (let d = 0; d < 4; d++) { const q = []; let i = o; for (let k = 0; k < RAMP; k++) { i = this.step(i, d); if (!clear(i)) break; q.push(i); } if (q.length === RAMP) out.push({ i: q[2], d, ramp: q, road: o, make: !road, cost: r * 0.9 + (road ? 0 : 5) }); }
    }
    return out;
  },
  planMotorway(ax, ay, bx, by) {
    const S = this.size, none = (why) => ({ tiles: [], cost: 0, reached: false, why }), a = this.ramps(ax, ay), b = this.ramps(bx, by);
    if (!a.length || !b.length) return none('Needs a road with three clear squares beside it'); if (Math.hypot(ax - bx, ay - by) < 5) return none('Drag further: it needs room to climb and come down');
    const N = S * S, pass = new Float32Array(N); for (let i = 0; i < N; i++) { const v = this.map.data[i].getValue(); pass[i] = !this.under(i) ? 0 : this.deck.has(i) ? 0.85 : v >= Tile.RESBASE ? 1.5 : isWater(v) ? 1.3 : 1; }
    const ban = new Set();
    for (let go = 0; go < 5; go++) {
      const A = a.filter(r => !r.ramp || !r.ramp.some(i => ban.has(i))), B = b.filter(r => !r.ramp || !r.ramp.some(i => ban.has(i))), goals = new Map(), seeds = [];
      for (const r of B) for (const d of r.d < 0 ? [0, 1, 2, 3] : [back(r.d)]) { const s = r.i * 4 + d, g = goals.get(s); if (!g || g.cost > r.cost) goals.set(s, r); } for (const r of A) for (const d of r.d < 0 ? [0, 1, 2, 3] : [r.d]) seeds.push({ s: r.i * 4 + d, cost: r.cost, r });
      const p = seek(S, seeds, goals, (i) => pass[i], bx, by, 1.1, 0.85, (i, e, d, first) => first && a.length && seeds[0].r.d >= 0 ? e === d : true); if (!p) return none('No way through: something too tall is in the way');
      const s = seeds.find(q => q.s === p[0]).r, e = goals.get(p[p.length - 1]), ids = p.map(q => q >> 2), up = s.ramp ? s.ramp.slice(0, -1) : [], down = e.ramp ? e.ramp.slice(0, -1).reverse() : [], all = [...up, ...ids, ...down];
      if (new Set(all).size !== all.length || ids.length < 2) { for (const i of [...up, ...down]) ban.add(i); continue; }
      const tiles = [], put = (i, o = {}) => tiles.push({ i, x: i % S, y: (i / S) | 0, ...o }); let cost = 0; if (s.make) { put(s.road, { road: true }); cost += this.map.data[s.road].getValue() ? 11 : 10; }
      all.forEach((i, n) => { const m = all.length - 1 - n, r = s.ramp && n < RAMP ? n + 1 : e.ramp && m < RAMP ? m + 1 : 0, d = s.ramp && n < RAMP ? s.d : e.ramp && m < RAMP ? e.d : 0, have = this.deck.has(i), water = isWater(this.map.data[i].getValue()); if (!have) cost += water ? OVER_WATER : MOTORWAY; put(i, { r, d, have, water, over: this.map.data[i].getValue() >= Tile.ROADBASE }); });
      if (e.make) { put(e.road, { road: true }); cost += this.map.data[e.road].getValue() ? 11 : 10; } return { tiles, cost, reached: true };
    }
    return none('Not enough room to come down there');
  },
  buildMotorway(tiles, free) {
    let cost = 0, built = 0, last = null; const S = this.size;
    for (const t of tiles) {
      if (t.road) { const r = this.build('road', t.x, t.y, free); cost += r.cost; last = null; continue; }
      const have = this.deck.get(t.i), D = have || { l: 0, r: t.r, d: t.d }; if (!have) { if (t.r && this.value(t.x, t.y) !== Tile.DIRT) this.map.setTile(t.x, t.y, Tile.DIRT, 0); const c = isWater(this.value(t.x, t.y)) ? OVER_WATER : MOTORWAY; if (!free) this.sim.budget.spend(c); cost += c; built++; }
      if (t.r) D.l |= bit(D.d); // the low end of a ramp joins the road, which isn't part of this list
      if (last !== null) { for (let d = 0; d < 4; d++) if (this.step(last, d) === t.i) { this.deck.get(last).l |= bit(d); D.l |= bit(back(d)); } } this.deck.set(t.i, D); last = t.i;
    }
    this.changed(); return { ok: true, cost, built, S };
  },
  dozeDeck(i) { const t = this.deck.get(i); if (!t) return null; this.deck.delete(i); for (let d = 0; d < 4; d++) if (t.l & bit(d)) { const o = this.deck.get(this.step(i, d)); if (o) o.l &= ~bit(back(d)); } this.changed(); return t; },
  /** a disaster took this piece: the road team can put it back */
  breakDeck(i) { const t = this.dozeDeck(i); if (t) this.hurt(i, { deck: t }); return !!t; },
  putDeck(i, t) { this.deck.set(i, { ...t, l: 0 }); for (let d = 0; d < 4; d++) { const j = this.step(i, d), o = this.deck.get(j); if (!(t.l & bit(d)) && !(o && o.l & bit(back(d)))) continue; // a neighbour lost at the same moment may be the only one that remembers the join
      if (o) { o.l |= bit(back(d)); this.deck.get(i).l |= bit(d); } else if (this.damage.has(j) && this.damage.get(j).deck) this.deck.get(i).l |= bit(d); } this.changed(); },

  /* ---------- the metro ---------- */
  checkMetro(x, y) { const i = y * this.size + x, v = this.value(x, y); if (this.metros.has(i)) return { ok: false, cost: 0, why: 'There\'s a station here already' }; if (v < 0 || ROAD(v) !== 2) return { ok: false, cost: METRO, why: isBridge(v) ? 'Not on a bridge' : 'The way in goes on a road' }; if (this.stops.has(i)) return { ok: false, cost: METRO, why: 'There\'s a bus stop here' }; if (this.roundAt(i) >= 0) return { ok: false, cost: METRO, why: 'Not on a roundabout' }; return this.funds < METRO ? { ok: false, cost: METRO, why: 'Not enough money' } : { ok: true, cost: METRO }; },
  addMetro(x, y, free) { const r = this.checkMetro(x, y); if (!r.ok && !(free && r.why === 'Not enough money')) return r; if (!free) this.sim.budget.spend(METRO); this.metros.add(y * this.size + x); this.changed(); return { ok: true, cost: METRO }; },
  /** where a tunnel should start or end: a station close by, or else a road that could have one, or else right here */
  metroEnd(x, y) { const S = this.size; let road = -1; for (let r = 0; r <= 3; r++) for (let b = y - r; b <= y + r; b++) for (let a = x - r; a <= x + r; a++) { if (Math.max(Math.abs(a - x), Math.abs(b - y)) !== r || !this.map.testBounds(a, b)) continue; const i = b * S + a; if (this.metros.has(i)) return { i, have: true }; if (road < 0 && ROAD(this.value(a, b)) === 2 && !this.stops.has(i)) road = i; } if (this.tubes.has(y * S + x)) return { i: y * S + x, have: true }; return road >= 0 ? { i: road, station: true } : { i: y * S + x }; },
  planMetro(ax, ay, bx, by) {
    const S = this.size; if (!this.map.testBounds(ax, ay) || !this.map.testBounds(bx, by)) return { tiles: [], cost: 0, reached: false }; const a = this.metroEnd(ax, ay), b = this.metroEnd(bx, by); if (a.i === b.i) return { tiles: [], cost: 0, reached: false, why: 'Drag to where the next station goes' };
    const p = seek(S, [0, 1, 2, 3].map(d => ({ s: a.i * 4 + d, cost: 0 })), new Map([0, 1, 2, 3].map(d => [b.i * 4 + d, 1])), (i) => this.tubes.has(i) ? 0.85 : 1, b.i % S, (b.i / S) | 0, 0.6, 0.85); let cost = 0;
    const tiles = p.map((q, n) => { const i = q >> 2, have = this.tubes.has(i), station = (n === 0 && a.station) || (n === p.length - 1 && b.station); if (!have) cost += TUNNEL; if (station) cost += METRO; return { i, x: i % S, y: (i / S) | 0, have: have && !station, tube: have, station }; }); return { tiles, cost, reached: true };
  },
  buildMetro(tiles, free) { let cost = 0, built = 0, last = -1; for (const t of tiles) { if (t.station && this.addMetro(t.x, t.y, free).ok) { cost += METRO; built++; } const l = this.tubes.get(t.i); if (l === undefined) { if (!free) this.sim.budget.spend(TUNNEL); cost += TUNNEL; built++; } this.tubes.set(t.i, l || 0); if (last >= 0) for (let d = 0; d < 4; d++) if (this.step(last, d) === t.i) { this.tubes.set(last, this.tubes.get(last) | bit(d)); this.tubes.set(t.i, this.tubes.get(t.i) | bit(back(d))); } last = t.i; } this.changed(); return { ok: true, cost, built }; },
  dozeTube(i) { const l = this.tubes.get(i); if (l === undefined) return false; this.tubes.delete(i); for (let d = 0; d < 4; d++) if (l & bit(d)) { const j = this.step(i, d), o = this.tubes.get(j); if (o !== undefined) this.tubes.set(j, o & ~bit(back(d))); } this.changed(); return true; },

  /* ---------- roundabouts ---------- */
  /** a mini one is painted on a junction. A full one is a ring of eight roads round an island; x,y is its top left square */
  checkRound(id, x, y) {
    const S = this.size, B = this.thing(id), no = (why) => ({ ok: false, cost: B.cost, why }), free = (i) => !this.stops.has(i) && !this.metros.has(i) && !this.joined().ring.has(i) && !this.rounds.has(i);
    if (id === 'miniround') { if (!this.map.testBounds(x, y)) return no('Off the map'); const i = y * S + x; if (this.rounds.has(i)) return no('There\'s one here already'); if (ROAD(this.value(x, y)) !== 2 || this.roadLinks(i).length < 3) return no('Goes where three or four roads meet'); if (!free(i)) return no('Something is in the way'); }
    else for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { if (!this.map.testBounds(x + k, y + j)) return no('Off the map'); const i = (y + j) * S + x + k, v = this.value(x + k, y + j); if (this.hill[i] > 0) return no('Too steep. Bulldoze the hill first'); if (this.rampLow(i) || !free(i) || !(isOpen(v) || ROAD(v) === 2)) return no(isWet(v) ? 'Can\'t build on water' : 'Something is in the way'); }
    return this.funds < B.cost ? no('Not enough money') : { ok: true, cost: B.cost };
  },
  addRound(id, x, y, free) {
    const r = this.checkRound(id, x, y); if (!r.ok && !(free && r.why === 'Not enough money')) return r; const S = this.size; if (!free) this.sim.budget.spend(r.cost); if (id === 'miniround') { this.rounds.set(y * S + x, 1); this.changed(); return { ok: true, cost: r.cost }; }
    this.map.setTile(x + 1, y + 1, Tile.DIRT, 0); this.mend(x + 1, y + 1); for (const [a, b] of RING) if (ROAD(this.value(x + 1 + a, y + 1 + b)) < 0) { this.map.setTile(x + 1 + a, y + 1 + b, Tile.DIRT, 0); this.build('road', x + 1 + a, y + 1 + b, true); } this.rounds.set((y + 1) * S + x + 1, 3); this.changed(); return { ok: true, cost: r.cost };
  },
  /** the roundabout this square is part of: its middle square, or -1 */
  roundAt(i) { if (this.rounds.has(i)) return i; const S = this.size; for (const [a, b] of RING) { const x = i % S + a, y = ((i / S) | 0) + b, j = y * S + x; if (x >= 0 && y >= 0 && x < S && y < S && this.rounds.get(j) === 3) return j; } return -1; },
  dozeRound(i) { const c = this.roundAt(i); if (c < 0) return false; const big = this.rounds.get(c) === 3, S = this.size; this.rounds.delete(c); if (big) { const x = c % S, y = (c / S) | 0; for (const [a, b] of RING) this.map.setTile(x + a, y + b, Tile.DIRT, 0); for (const [a, b] of RING) this.mend(x + a, y + b); } this.changed(); return true; },

  /* ---------- what joins up with what ---------- */
  joined() {
    if (this.nets) return this.nets; const jump = new Map(), roads = [], lines = [];
    const walk = (has, links, end) => { const seen = new Set(), out = []; for (const s of has.keys()) { if (seen.has(s)) continue; const q = [s], ends = []; seen.add(s); for (let h = 0; h < q.length; h++) { const i = q[h], e = end(i); if (e >= 0) ends.push(e); for (let d = 0; d < 4; d++) if (links(i) & bit(d)) { const j = this.step(i, d); if (has.has(j) && !seen.has(j)) { seen.add(j); q.push(j); } } } out.push({ tiles: q, ends }); } return out; };
    for (const n of walk(this.deck, i => this.deck.get(i).l, i => { const t = this.deck.get(i); if (t.r !== 1) return -1; const o = this.step(i, back(t.d)); return o >= 0 && ROAD(this.map.data[o].getValue()) >= 0 ? o : -1; })) { roads.push(n); if (n.ends.length > 1) for (const e of n.ends) jump.set(e, n.ends); }
    for (const n of walk(this.tubes, i => this.tubes.get(i), i => this.metros.has(i) ? i : -1)) { lines.push(n); if (n.ends.length > 1) for (const e of n.ends) jump.set(e, (jump.get(e) || []).concat(n.ends)); }
    const ring = new Map(), S = this.size, whole = []; for (const [c, k] of this.rounds) { if (k === 1) { if (ROAD(this.map.data[c].getValue()) >= 0) whole.push(c); continue; } const q = RING.map(([a, b]) => c + b * S + a); if (q.every(i => ROAD(this.map.data[i].getValue()) >= 0)) { whole.push(c); q.forEach((i, n) => ring.set(i, { c, next: q[(n + 1) % 8] })); } }
    return this.nets = { ring, whole, jump, roads, lines, on: new Set(lines.filter(l => l.ends.length > 1).flatMap(l => l.ends)) };
  },
  /** a driver or passenger at this road square: now and then, off to another exit or station */
  hop(x, y) { const n = this.joined().jump.get(y * this.size + x); if (!n || Math.random() > 0.4) return null; const i = n[Math.floor(Math.random() * n.length)]; return i === y * this.size + x ? null : { x: i % this.size, y: (i / this.size) | 0 }; },
  metroRiders(i) { const m = this.sim.blockMaps.populationDensityMap, x = i % this.size, y = (i / this.size) | 0; let n = 0; for (const [a, b] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) if (this.map.testBounds(x + a, y + b)) n = Math.max(n, m.worldGet(x + a, y + b)); return Math.round(Math.min(260, n * 1.2)); },
  layerCosts() { const on = this.joined().on; let fares = 0; for (const i of on) fares += this.metroRiders(i) * 0.7; return { roads: this.deck.size * DECK_COST, metro: on.size * METRO_COST, fares: Math.round(fares) }; },
  /** stations and exits whose road has gone */
  tidyLayers() {
    for (const [c, k] of this.rounds) { const v = this.map.data[c].getValue(), S = this.size; if (k === 1 ? ROAD(v) < 0 && !this.damage.has(c) : v >= Tile.ROADBASE || RING.filter(([a, b]) => ROAD(this.map.data[c + b * S + a].getValue()) >= 0).length < 2 && !this.damage.size) { this.rounds.delete(c); this.changed(); } } let n = 0; for (const i of this.metros) if (ROAD(this.map.data[i].getValue()) < 0) { this.metros.delete(i); n++; } if (n) { this.changed(); this.inbox.push({ text: n > 1 ? n + ' metro stations lost their road and closed' : 'A metro station lost its road and closed', cls: 'bad' }); } else this.nets = null; },
  tidyTurns() { for (const i of this.turns.keys()) if (!this.map.data[i].isZone() && !(this.damage.has(i) && this.damage.get(i).zone)) this.turns.delete(i); },
  relief(map) { const S = this.size, ease = (i, r, k) => { const x = i % S, y = (i / S) | 0; for (let b = Math.max(0, y - r); b <= Math.min(S - 1, y + r); b += 2) for (let a = Math.max(0, x - r); a <= Math.min(S - 1, x + r); a += 2) { const v = map.worldGet(a, b); if (v) map.worldSet(a, b, Math.max(0, Math.round(v * (1 - k)))); } }; for (const n of this.joined().roads) if (n.ends.length > 1) n.tiles.forEach((i, q) => { if (q % 2 === 0) ease(i, 3, 0.1); }); for (const i of this.joined().on) ease(i, 7, 0.35); for (const c of this.joined().whole) ease(c, this.rounds.get(c) === 3 ? 5 : 3, 0.25); },
  isWetAt(i) { return isWet(this.map.data[i].getValue()); },
};
