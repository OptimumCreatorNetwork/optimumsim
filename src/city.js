// The city itself: map, simulation, building, disasters, saving. Nothing here knows about the screen, so it can be
// tested on its own (tests/engine.mjs).
import { Micro, EventEmitter } from './micro/Micro.js';
import { Tile, Tiles, ZoneUtils } from './micro/Tile.js';
import { Messages } from './micro/Messages.js';
import { MessageManager } from './micro/MessageManager.js';
import { TXT } from './micro/Text.js';
import { GameMap } from './micro/map/GameMap.js';
import { Simulation } from './micro/Simulation.js';
import { BuildingTool } from './micro/tool/BuildingTool.js';
import { BulldozerTool } from './micro/tool/BulldozerTool.js';
import { ParkTool } from './micro/tool/ParkTool.js';
import { RailTool } from './micro/tool/RailTool.js';
import { RoadTool } from './micro/tool/RoadTool.js';
import { WireTool } from './micro/tool/WireTool.js';
import { route, own } from './path.js';
import { EXTRAS, SIZED, FILL } from './extras.js';
import { lay, land, newMap, MAPS, FIRST, STEP, BIGGEST, LAND_PRICE } from './maps.js';
import { layers, MOTORWAY, TUNNEL, METRO } from './layers.js';
import { crews, CREWS, MOST } from './crews.js';
import { water, PIPE } from './water.js';
import { bridges, STYLES } from './bridges.js';
import { disasters, DISASTERS } from './disasters.js';
import { isWater, isWet, isBridge, canClear } from './tiles.js';

Micro.haveMapAnimation = false;
export { Tile, TXT, Messages, newMap, land, MAPS, BIGGEST, LAND_PRICE, CREWS, MOST, DISASTERS, isWater, isWet, isBridge, canClear };

/** everything that can be built: name, price, size in tiles, and the tile the simulation knows it by */
export const BUILD = {
  residential: { name: 'Homes', cost: 100, size: 3, tile: Tile.FREEZ, area: true, help: 'Where people live. Needs power, water and a road.' },
  commercial: { name: 'Shops', cost: 100, size: 3, tile: Tile.COMCLR, area: true, help: 'Shops and offices. Needs power, water and a road.' },
  industrial: { name: 'Factories', cost: 100, size: 3, tile: Tile.INDCLR, area: true, help: 'Jobs, and some pollution. Needs power, water and a road. Keep away from homes.' },
  road: { name: 'Road', cost: 10, line: true, help: 'Drag from where it starts to where it ends.' },
  wire: { name: 'Power line', cost: 5, line: true, help: 'Drag from a power station to where power is needed.' },
  rail: { name: 'Railway', cost: 20, line: true, help: 'Drag from start to end. Carries more people than a road.' },
  park: { name: 'Park', cost: 10, size: 1, area: true, help: 'Raises land value around it.' },
  coal: { name: 'Coal power station', cost: 3000, size: 4, tile: Tile.POWERPLANT, help: 'Powers a small city. Dirty.' },
  nuclear: { name: 'Nuclear power station', cost: 5000, size: 4, tile: Tile.NUCLEAR, help: 'Clean, and nearly three times the power of coal. Don\'t let it melt down.' },
  police: { name: 'Police station', cost: 500, size: 3, tile: Tile.POLICESTATION, help: 'Cuts crime nearby.' },
  fire: { name: 'Fire station', cost: 500, size: 3, tile: Tile.FIRESTATION, help: 'Puts fires out faster nearby.' },
  hospital: { name: 'Hospital', cost: 500, size: 3, tile: Tile.HOSPITAL, help: 'Healthier people.' },
  school: { name: 'School', cost: 500, size: 3, tile: Tile.CHURCH, help: 'Better educated people.' },
  stadium: { name: 'Stadium', cost: 5000, size: 4, tile: Tile.STADIUM, help: 'A growing city needs one to keep people moving in.' },
  port: { name: 'Sea port', cost: 3000, size: 4, tile: Tile.PORT, help: 'Lets factories keep growing.' },
  airport: { name: 'Airport', cost: 10000, size: 6, tile: Tile.AIRPORT, help: 'Lets shops and offices keep growing.' },
  ...EXTRAS,
  motorway: { name: 'Motorway', cost: MOTORWAY, line: true, help: 'Drag from one road to another. It climbs up, goes over houses, roads and water, and comes back down.' },
  stonebridge: { name: 'Stone bridge', cost: STYLES.stonebridge.cost, line: true, help: 'Drag from one bank to the other. Arches, for rivers up to 10 squares wide.' },
  steelbridge: { name: 'Steel bridge', cost: STYLES.steelbridge.cost, line: true, help: 'Drag from one bank to the other. Crosses up to 26 squares.' },
  suspension: { name: 'Suspension bridge', cost: STYLES.suspension.cost, line: true, help: 'Drag from one bank to the other. Tall towers and cables, high enough for ships to sail under. For water at least 10 squares wide.' },
  pipe: { name: 'Water pipe', cost: PIPE, line: true, help: 'Drag from a pump or water tower. It goes underground and serves buildings within two squares.' },
  roundabout: { name: 'Roundabout', cost: 400, size: 3, help: 'A planted island with traffic going round it. Put it over a crossroads, or join roads to it after. 3 by 3.' },
  miniround: { name: 'Mini roundabout', cost: 100, size: 1, help: 'Goes where three or four roads meet. Keeps traffic moving.' },
  metro: { name: 'Metro station', cost: METRO, size: 1, help: 'Goes on a road. Join stations up with a tunnel.' },
  metroline: { name: 'Metro tunnel', cost: TUNNEL, line: true, help: 'Drag from one place to the next. It goes under everything, and adds a station at each end.' },
  busstop: { name: 'Bus stop', cost: 50, size: 1, help: 'Goes on a road. Then make a bus route between your stops.' },
  busroute: { name: 'Bus route', cost: 0, size: 1, help: 'Click the stops in order, then finish the route.' },
  bulldozer: { name: 'Bulldozer', cost: 1, size: 1, area: true, help: 'Click a building, or drag over an area.' },
};
export const DIFFICULTY = [{ name: 'Easy', money: 20000 }, { name: 'Medium', money: 10000 }, { name: 'Hard', money: 5000 }];
export const MAX_FUNDS = 999999999;
const rnd = (n) => Math.floor(Math.random() * n), pick = (a) => a[rnd(a.length)];
export const BUS_COLOURS = [0xff2d95, 0x3a7bff, 0xffb020, 0x28c76f, 0xb04cff, 0x18c5d9, 0xff6a3d, 0xd6e04a], REACH = 3, BUS_COST = 40;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const POWER_PLANTS = [Tile.POWERPLANT, Tile.NUCLEAR];

export class City {
  constructor(map, difficulty = 1, saved = null) {
    this.map = map; this.size = map.width; this.difficulty = difficulty; this.name = 'New city'; this.speed = 2; this.blackout = 0; this.age = 0;
    // extras: centre tile -> { t: which of EXTRAS, o: how full it is, 0 to 1 }. stops: road tiles. routes: { id, name, colour, stops, path }
    this.world = saved ? saved.world : map.world; const N = this.size * this.size; this.flat = new Set(saved && Array.isArray(saved.flat) ? saved.flat.filter(i => Number.isInteger(i) && i >= 0 && i < N) : []);
    if (!this.world || !MAPS[this.world.kind] && !this.world.edge) this.world = this.oldWorld(); this.world.off = this.world.off | 0; this.hill = map.hill || this.hills(); for (const i of this.flat) this.hill[i] = 0; this.storm = null;
    this.extras = new Map(); this.stops = new Set(); this.routes = []; this.lastExtra = { upkeep: 0, buses: 0, fares: 0 };
    this.startLayers(saved); this.startCrews(saved); if (saved) this.loadExtras(saved);
    this.sim = new Simulation(map, difficulty, 2, true, saved);
    this.sim.budget.autoBudget = true; this.sim.budget.awaitingValues = false; this.sim.seasonManager.calm = true;
    if (!saved) { this.sim.budget.setFunds(DIFFICULTY[difficulty].money); this.sim.budget.setZoneTax(7, 7, 7); }
    this.tools = { park: new ParkTool(map), road: new RoadTool(map), rail: new RailTool(map), wire: new WireTool(map), bulldozer: new BulldozerTool(map) };
    for (const [id, b] of Object.entries(BUILD)) if (b.tile !== undefined) { this.tools[id] = new BuildingTool(b.cost, b.tile, map, b.size, false); if (b.tile === SIZED[b.size]) this.tools[id].putBuilding = function (x, y) { for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) this._worldEffects.setTile(x + i, y + j, i === 1 && j === 1 ? b.tile : FILL, Tile.BNCNBIT | (i === 1 && j === 1 ? Tile.ZONEBIT : 0)); }; }
    this.sim.powerManager.doPowerScan = (census) => this.spreadPower(census); this.hookExtras();
    // the simulation sends only the newest messages; keep them all until they are read
    this.inbox = []; const send = this.sim.messageManager.sendMessage.bind(this.sim.messageManager);
    this.sim.messageManager.sendMessage = (m, d) => { send(m, d); if (this.inbox.length < 200) this.inbox.push({ message: m, data: d }); };
    if (saved && saved.difficulty !== undefined) this.sim.setDifficulty(this.difficulty = saved.difficulty);
    if (saved) this.sim.evaluation.cityPop = this.sim.cityPopLast = this.sim.evaluation.getPopulation(this.sim.census);
    if (saved) this.sim.evaluation.cityClass = this.sim.evaluation.getCityClass(this.sim.evaluation.cityPop);
    this.sim.isDry = (x, y) => this.isDry(x, y); this.sim.traffic.hop = (x, y) => this.hop(x, y); this.sim.traffic.roadBeside = (x, y) => { const e = this.extra(x, y); if (!e || EXTRAS[e.t].size === 3) return undefined; const i = this.roadAt({ x: x - 1, y: y - 1, size: EXTRAS[e.t].size }); return i < 0 ? null : { x: i % this.size, y: (i / this.size) | 0 }; };
    this.sim.updateTime(); this.sim.updateInfo(); this.watch(true);
  }
  get funds() { return this.sim.budget.totalFunds; }
  get info() { const i = this.sim.infos; return { date: i[0], cls: i[1], score: i[2], pop: i[3], res: i[5], com: i[6], ind: i[7], crime: i[10], pollution: i[11], traffic: i[12], approval: i[13], education: i[14], health: i[15], happiness: i[16] }; }

  /* ---------- the land ---------- */
  /** a city from before maps had names: remember what its edges look like, so the land beyond can match */
  oldWorld() { const S = this.size, w = (x, y) => isWet(this.map.getTileValue(x, y)) ? '1' : '0'; let e = ''; for (const f of [i => w(i, 0), i => w(i, S - 1), i => w(0, i), i => w(S - 1, i)]) for (let i = 0; i < FIRST; i++) e += f(Math.min(S - 1, i)); return { kind: 'old', seed: 1 + rnd(999999), edge: e, off: 0 }; }
  hills() { const S = this.size, o = this.world.off, h = new Float32Array(S * S), old = this.world.kind === 'old'; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = x - o, b = y - o; if (old && a >= 0 && b >= 0 && a < FIRST && b < FIRST) continue; h[y * S + x] = land(this.world, a, b).h; } return h; }
  /** no building here: a hill, or the foot of a motorway */
  blocked(i) { return this.hill[i] > 0 || this.rampLow(i) || this.rounds.get(i) === 3; }
  landPrice() { return LAND_PRICE[this.size] || 0; }
  /** buy the land all the way round. Gives back the bigger city, which takes this one's place */
  expand() {
    const cost = this.landPrice(); if (!cost) return { ok: false, why: 'This is as big as a city can get' }; if (this.funds < cost) return { ok: false, why: 'Not enough money' };
    const d = this.save(), S = this.size, n = S + STEP, o = STEP / 2, raw = unpack(d.map), out = lay(this.world, n, this.world.off + o).data.map(t => t.getRawValue()), move = (i) => (((i / S) | 0) + o) * n + i % S + o;
    for (let i = 0; i < raw.length; i++) out[move(i)] = raw[i]; d.map = pack(out); d.size = n; if (d.width) d.width = d.height = n; d.world = { ...this.world, off: this.world.off + o }; d.totalFunds = this.funds - cost;
    for (const k of ['extras', 'deck', 'tubes', 'damage', 'rounds', 'pipes', 'turns', 'bridges']) if (d[k]) for (const m of d[k]) m[0] = move(m[0]); for (const k of ['stops', 'metros', 'flat']) if (d[k]) d[k] = d[k].map(move); if (d.routes) for (const r of d.routes) r.stops = r.stops.map(move); if (d.crews) for (const c of d.crews) { c[1] += o; c[2] += o; }
    const c = City.load(d); c.speed = this.speed; c.sim.budget.setFunds(this.funds - cost); return { ok: true, city: c, cost, moved: o };
  }
  isThing(id) { return Object.hasOwn(BUILD, id) && BUILD[id].tile !== undefined; }
  thing(id) { return BUILD[id]; }
  whatIs(z) { return describe(z.value, z.extra); }
  nameOf(i, v) { const e = this.extras.get(i); return e ? e.t : describe(v).kind; }

  /** move the city on. `steps` small steps (16 make a quarter of a month). Returns what happened */
  tick(steps = 1) {
    for (let i = 0; i < steps; i++) {
      this.sim.prevTime = -1; const s = this.sim.speed; if (s < 1) this.sim.speed = 1;
      if (this.sim.simTick()) this.sim.spriteManager.moveObjects(this.sim);
      this.sim.speed = s;
      this.age++; if (this.hurtAt && this.age > this.hurtAt + 400) { this.hurtAt = 0; const a = this.info.pop > 0 && this.sim.achievements.trigger('survive_disaster'); if (a) this.inbox.push({ message: Messages.ACHIEVEMENT_UNLOCKED, data: a }); } if (this.storm) this.stormStep(); this.crewStep(); if (this.age % 16 === 0) this.watch(); if (this.age % 32 === 0) { this.waterNow(); if (this.waterInfo.short && this.age % 2048 === 0) this.inbox.push({ text: 'There isn\'t enough water. Build another pump or water tower', cls: 'bad' }); } if (this.age % 64 === 0) this.tidy();
      if (this.blackout > 0 && --this.blackout === 0) this.sim.powerManager.clearPowerStack();
    }
    const out = this.inbox; this.inbox = []; return out;
  }

  /* ---------- building ---------- */
  value(x, y) { return this.map.testBounds(x, y) ? this.map.getTileValue(x, y) : -1; }
  /* ---------- power ---------- */
  /** Power runs along lines and between buildings that touch, and jumps from a line to any building up to two squares
      away from it (and from a building to a line), so homes need no line of their own. Nearest first, until it runs out */
  spreadPower(census) {
    const pm = this.sim.powerManager, S = this.size, grid = pm.powerGridMap.data, data = this.map.data; grid.fill(0); const from = pm._powerStack; pm._powerStack = [];
    if (this.blackout > 0) return; let left = census.coalPowerPop * Micro.COAL_POWER_STRENGTH + census.nuclearPowerPop * Micro.NUCLEAR_POWER_STRENGTH + (census.extraPower || 0);
    const q = []; for (const p of from) { const i = p.y * S + p.x; if (!grid[i]) { grid[i] = 1; q.push(i); } }
    const kind = (i) => { const t = data[i]; if (!t.isConductive()) return 0; return t.getValue() >= Tile.RESBASE ? 2 : 1; }; // 1 a line, 2 a building
    for (let h = 0; h < q.length; h++) {
      if (--left < 0) { for (; h < q.length; h++) grid[q[h]] = 0; this.sim.messageManager.sendMessage(Messages.NOT_ENOUGH_POWER); return; }
      const i = q[h], x = i % S, y = (i / S) | 0, me = kind(i);
      for (let d = 0; d < 4; d++) { const a = x + DX[d], b = y + DY[d]; if (a < 0 || b < 0 || a >= S || b >= S) continue; const j = b * S + a; if (!grid[j] && kind(j)) { grid[j] = 1; q.push(j); } }
      for (let b = Math.max(0, y - REACH); b <= Math.min(S - 1, y + REACH); b++) for (let a = Math.max(0, x - REACH); a <= Math.min(S - 1, x + REACH); a++) { const j = b * S + a; if (!grid[j] && kind(j) === 3 - me) { grid[j] = 1; q.push(j); } }
    }
  }
  /** work the power out straight away, rather than at the next turn */
  powerNow() {
    const c = { coalPowerPop: 0, nuclearPowerPop: 0, extraPower: 0 }, pm = this.sim.powerManager, keep = pm._powerStack, st = [];
    for (const z of this.zones()) { const p = z.extra ? EXTRAS[z.extra].power || 0 : 0; if (z.value === Tile.POWERPLANT) c.coalPowerPop++; else if (z.value === Tile.NUCLEAR) c.nuclearPowerPop++; else if (p) c.extraPower += p; else continue; st.push({ x: z.cx, y: z.cy }); }
    pm._powerStack = st; const mm = this.sim.messageManager, send = mm.sendMessage; mm.sendMessage = () => {}; this.spreadPower(c); mm.sendMessage = send; pm._powerStack = keep;
    for (let i = 0; i < this.map.data.length; i++) if (this.map.data[i].isConductive()) pm.setTilePower(i % this.size, (i / this.size) | 0);
    this.waterNow();
  }
  /** buildings a power line along these tiles would reach that have no power yet */
  reached(tiles) { const seen = new Map(); for (const t of tiles) for (let b = t.y - REACH; b <= t.y + REACH; b++) for (let a = t.x - REACH; a <= t.x + REACH; a++) { if (this.value(a, b) < Tile.RESBASE) continue; const z = this.zoneAt(a, b); if (z && !z.powered) seen.set(z.cx + z.cy * this.size, z); } return [...seen.values()]; }

  /* ---------- the added buildings ---------- */
  extra(x, y) { return this.extras.get(y * this.size + x); }
  wetBeyond(x, y) { return land(this.world, x, y).w; }
  /** a road square beside this building, or -1 */
  roadAt(z) { for (let k = 0; k < z.size; k++) for (const [a, b] of [[z.x + k, z.y + z.size], [z.x + k, z.y - 1], [z.x - 1, z.y + k], [z.x + z.size, z.y + k]]) if (own.road(ZoneUtils.normalizeRoad(this.value(a, b))) >= 0) return b * this.size + a; return -1; }
  byRoad(z) { for (let k = 0; k < z.size; k++) for (const [a, b] of [[z.x + k, z.y - 1], [z.x + k, z.y + z.size], [z.x - 1, z.y + k], [z.x + z.size, z.y + k]]) if (own.road(ZoneUtils.normalizeRoad(this.value(a, b))) >= 0) return true; return false; }
  eachExtra(f) { for (const [i, m] of this.extras) { const t = this.map.data[i]; if (t.isZone() && t.getValue() === EXTRAS[m.t].tile) f(EXTRAS[m.t], m, i % this.size, (i / this.size) | 0, t.isPowered() || EXTRAS[m.t].noPower); } }
  hookExtras() {
    const s = this.sim, bm = s.blockMaps, B = s.budget;
    const area = (x, y, r, map, add, lo, hi) => { const k = map.blockSize; for (let b = Math.max(0, y - r); b <= Math.min(this.size - 1, y + r); b += k) for (let a = Math.max(0, x - r); a <= Math.min(this.size - 1, x + r); a += k) { const d = Math.hypot(a - x, b - y); if (d > r) continue; const v = map.worldGet(a, b); if (lo && !v) continue; map.worldSet(a, b, Math.max(lo, Math.min(hi, v + Math.round(add * (1 - 0.6 * d / r))))); } };
    const all = (key, map, lo, hi) => this.eachExtra((e, m, x, y, on) => { if (on && e.fx && e.fx[key]) area(x, y, e.fx.r, map, e.fx[key], lo, hi); });
    s.extraFound = (x, y) => {
      const m = this.extra(x, y); if (!m) return false; const e = EXTRAS[m.t], t = this.map.getTile(x, y); if (t.getValue() !== e.tile) { this.extras.delete(y * this.size + x); return false; }
      const c = s.census, on = (t.isPowered() || e.noPower) && (e.noRoad || this.byRoad({ x: x - 1, y: y - 1, size: e.size })), want = { homes: s.valves.resValve, shops: s.valves.comValve, work: s.valves.indValve }[e.sim];
      if (e.airport) c.airportPop++; if (e.seaport) c.seaportPop++; if (m.t === 'arena') c.stadiumPop++; if (m.t === 'bighospital') c.hospitalPop++; if (m.t === 'academy') c.churchPop++; if (e.fx && e.fx.land && !e.sim) c.parkCount = (c.parkCount || 0) + e.size * e.size; if (e.power) { c.extraPower += e.power; s.powerManager._powerStack.push({ x, y }); }
      m.o = Math.max(0, Math.min(1, m.o + (!on ? -0.08 : this.isDry(x, y) ? 0 : want === undefined || want > -700 ? 0.05 : m.o > 0.5 ? -0.01 : 0.01)));
      if (e.sim === 'homes') { c.resZonePop++; c.resPop += Math.round(e.people * m.o); if (Math.random() < 0.5 * m.o) s.traffic.makeTraffic(x, y, bm, ZoneUtils.isCommercial); }
      else if (e.sim === 'shops') { c.comZonePop++; c.comPop += Math.round(e.jobs * m.o); if (Math.random() < 0.5 * m.o) s.traffic.makeTraffic(x, y, bm, ZoneUtils.isResidential); }
      else if (e.sim === 'work') { c.indZonePop++; c.indPop += Math.round(e.jobs * m.o); if (Math.random() < 0.5 * m.o) s.traffic.makeTraffic(x, y, bm, ZoneUtils.isResidential); }
      return true;
    };
    s.afterLand = () => { all('land', bm.landValueMap, 1, 250); all('pollution', bm.pollutionDensityMap, 0, 255); };
    s.afterCrime = () => all('crime', bm.crimeRateMap, 0, 250);
    s.afterTraffic = () => { all('traffic', bm.trafficDensityMap, 0, 240); this.relief(bm.trafficDensityMap); for (const r of this.routes) if (r.path) { const k = Math.min(1, this.passengers(r) / 150) * 22; for (let i = 0; i < r.path.length; i += 2) { const p = r.path[i], v = bm.trafficDensityMap.worldGet(p.x, p.y); if (v) bm.trafficDensityMap.worldSet(p.x, p.y, Math.max(0, Math.round(v - k))); } } };
    s.extraEffects = () => { const o = { edu: 0, health: 0, happy: 0 }; this.eachExtra((e, m, x, y, on) => { if (!on) return; o.edu += e.edu || 0; o.health += e.health || 0; o.happy += (e.happy || 0); }); o.happy = Math.min(25, o.happy) + Math.min(8, this.routes.filter(r => r.path).length * 2); return o; };
    s.otherCosts = () => { const y = this.lastExtra = this.yearCosts(); return y.upkeep + y.buses - y.fares + y.wages + y.pipes + y.motorways + y.metro - y.metroFares - y.parking; };
  }
  yearCosts() { let upkeep = 0, buses = 0, fares = 0, parking = 0; this.eachExtra((e, m, x, y, on) => { upkeep += e.upkeep || 0; if (e.parking && on) { const t = this.sim.blockMaps.populationDensityMap.worldGet(x, y); parking += Math.round(e.parking * Math.min(1, t / 60 + 0.1) * 1.4); } }); for (const r of this.routes) if (r.path) { buses += BUS_COST * this.busCount(r); fares += Math.round(this.passengers(r) * 0.6); } const l = this.layerCosts(); return { upkeep, buses, fares, parking, wages: this.wages(), pipes: Math.round(this.pipes.size * 0.5), motorways: l.roads, metro: l.metro, metroFares: l.fares }; }

  /* ---------- buses ---------- */
  checkStop(x, y) { const v = this.value(x, y); if (this.stops.has(y * this.size + x)) return { ok: false, cost: 0, why: 'There\'s a stop here already' }; if (this.metros.has(y * this.size + x)) return { ok: false, cost: 50, why: 'There\'s a metro station here' }; if (v >= 0 && this.roundAt(y * this.size + x) >= 0) return { ok: false, cost: 50, why: 'Not on a roundabout' }; if (own.road(ZoneUtils.normalizeRoad(v)) !== 2) return { ok: false, cost: 50, why: isBridge(v) ? 'Not on a bridge' : 'Bus stops go on a road' }; return this.funds < 50 ? { ok: false, cost: 50, why: 'Not enough money' } : { ok: true, cost: 50 }; }
  addStop(x, y) { const r = this.checkStop(x, y); if (!r.ok) return r; this.sim.budget.spend(50); this.stops.add(y * this.size + x); return r; }
  roadLinks(i) { const ring = this.joined().ring.get(i), S = this.size, x = i % S, y = (i / S) | 0, me = own.road(ZoneUtils.normalizeRoad(this.value(x, y))), out = []; if (me < 0) return out; for (let d = 0; d < 4; d++) if (me === 2 || me === (d & 1)) { const o = own.road(ZoneUtils.normalizeRoad(this.value(x + DX[d], y + DY[d]))); if (o === 2 || (o >= 0 && o === (d & 1))) { const j = (y + DY[d]) * S + x + DX[d], q = ring && this.joined().ring.get(j); if (!q || q.c !== ring.c || ring.next === j) out.push(j); } } return out; }
  /** the shortest way by road; one search from a, as a list of tiles */
  drive(a, b) { const prev = new Map([[a, -1]]), q = [a]; for (let h = 0; h < q.length; h++) { if (q[h] === b) { const p = []; for (let i = b; i >= 0; i = prev.get(i)) p.push(i); return p.reverse(); } for (const j of this.roadLinks(q[h])) if (!prev.has(j)) { prev.set(j, q[h]); q.push(j); } } return null; }
  /** the loop a route's buses drive: every stop in order, then back to the first */
  loop(stops) { const out = []; for (let k = 0; k < stops.length; k++) { const leg = this.drive(stops[k], stops[(k + 1) % stops.length]); if (!leg) return null; for (let i = 0; i < leg.length - 1; i++) out.push({ x: leg[i] % this.size, y: (leg[i] / this.size) | 0, stop: i === 0 }); } return out.length > 1 ? out : null; }
  addRoute(stops) {
    stops = stops.filter((s, i) => this.stops.has(s) && s !== stops[i - 1]); if (stops.length > 1 && stops[0] === stops[stops.length - 1]) stops = stops.slice(0, -1); if (new Set(stops).size < 2) return { ok: false, why: 'A route needs at least two stops' };
    const path = this.loop(stops); if (!path) return { ok: false, why: 'There\'s no road joining all those stops' }; const used = new Set(this.routes.map(r => r.colour)); let n = 1; while (this.routes.some(r => r.id === n)) n++;
    const r = { id: n, name: 'Route ' + n, colour: BUS_COLOURS.findIndex((_, i) => !used.has(i)), stops, path }; if (r.colour < 0) r.colour = n % BUS_COLOURS.length; this.routes.push(r); this.routeVersion = (this.routeVersion || 0) + 1; return { ok: true, route: r };
  }
  removeRoute(id) { this.routes = this.routes.filter(r => r.id !== id); this.routeVersion = (this.routeVersion || 0) + 1; }
  busCount(r) { let d = 0; this.eachExtra((e, m, x, y, on) => { if (on) d += m.t === 'busdepot' ? 1 : m.t === 'busstation' ? 2 : 0; }); return r.path ? Math.max(1, Math.min(2 + d, 10, Math.ceil(r.path.length / 5))) : 0; }
  /** people a month: those living and working near the stops, as many as the buses can carry */
  passengers(r) { if (!r.path) return 0; let n = 0; for (const s of new Set(r.stops)) n += Math.min(150, this.sim.blockMaps.populationDensityMap.worldGet(s % this.size, (s / this.size) | 0)); return Math.round(Math.min(n, this.busCount(r) * 260)); }
  checkRoutes() {
    for (const s of [...this.stops]) if (own.road(ZoneUtils.normalizeRoad(this.map.data[s].getValue())) < 0) this.stops.delete(s);
    for (const r of [...this.routes]) {
      const n = r.stops.length; r.stops = r.stops.filter(s => this.stops.has(s)); if (new Set(r.stops).size < 2) { this.removeRoute(r.id); this.inbox.push({ text: `${r.name} has closed: it lost its stops`, cls: 'bad' }); continue; }
      const had = !!r.path; r.path = this.loop(r.stops); if (had !== !!r.path || n !== r.stops.length) { this.routeVersion = (this.routeVersion || 0) + 1; if (had && !r.path) this.inbox.push({ text: `${r.name} has stopped: the road is broken`, cls: 'bad' }); else if (!had && r.path) this.inbox.push({ text: `${r.name} is running again`, cls: 'good' }); }
    }
  }
  loadExtras(d) {
    const N = this.size * this.size, ok = (i) => Number.isInteger(i) && i >= 0 && i < N;
    for (const m of Array.isArray(d.extras) ? d.extras : []) if (Array.isArray(m) && ok(m[0]) && Object.hasOwn(EXTRAS, m[1])) this.extras.set(m[0], { t: m[1], o: Math.max(0, Math.min(1, +m[2] || 0)) });
    for (const s of Array.isArray(d.stops) ? d.stops : []) if (ok(s)) this.stops.add(s);
    for (const r of Array.isArray(d.routes) ? d.routes : []) if (r && Array.isArray(r.stops) && Number.isInteger(r.id)) this.routes.push({ id: r.id, name: String(r.name || 'Route ' + r.id).slice(0, 30), colour: Math.abs(r.colour | 0) % BUS_COLOURS.length, stops: r.stops.filter(ok), path: null });
  }

  /** the building standing on this tile: its centre tile, corner and size */
  zoneAt(x, y) {
    if (!this.map.testBounds(x, y)) return null; const v = this.map.getTileValue(x, y); if (v < Tile.RESBASE) return null;
    for (let cy = y + 1; cy >= y - 8; cy--) for (let cx = x + 1; cx >= x - 8; cx--) {
      if (!this.map.testBounds(cx, cy)) continue; const t = this.map.getTile(cx, cy); if (!t.isZone()) continue;
      const size = zoneSize(t.getValue()); if (x <= cx - 2 + size && y <= cy - 2 + size) return { cx, cy, x: cx - 1, y: cy - 1, size, value: t.getValue(), powered: t.isPowered(), extra: this.extra(cx, cy)?.t };
    }
    return null;
  }
  /** what is left of a building whose middle has gone turns to rubble, so the land can be used again */
  tidy() {
    for (const i of this.extras.keys()) if (!this.map.data[i].isZone() || this.map.data[i].getValue() !== EXTRAS[this.extras.get(i).t].tile) this.extras.delete(i); this.checkRoutes(); this.tidyLayers(); this.tidyBridges(); this.tidyTurns();
    const S = this.size, held = new Uint8Array(S * S); for (const z of this.zones()) for (let j = 0; j < z.size; j++) for (let i = 0; i < z.size; i++) if (z.cx - 1 + i < S && z.cy - 1 + j < S) held[(z.cy - 1 + j) * S + z.cx - 1 + i] = 1;
    for (let i = 0; i < this.map.fsize; i++) { const t = this.map.data[i], v = t.getValue(); if (v >= Tile.RESBASE && v !== Tile.FOUNTAIN && !held[i] && !t.isZone()) this.map.setTo(i % S, (i / S) | 0, ZoneUtils.randomRubble()); }
  }
  zones() { const out = []; for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) if (this.map.getTile(x, y).isZone()) out.push({ cx: x, cy: y, x: x - 1, y: y - 1, value: this.map.getTileValue(x, y), size: zoneSize(this.map.getTileValue(x, y)), powered: this.map.getTile(x, y).isPowered(), extra: this.extra(x, y)?.t }); return out; }
  /** put one thing down. x,y is the top left tile. free: costs nothing */
  build(id, x, y, free = false, turn) {
    if (id === 'busstop') return this.addStop(x, y); if (id === 'metro') return this.addMetro(x, y, free); if (/^(roundabout|miniround)$/.test(id)) return this.addRound(id, x, y, free);
    const tool = this.tools[id], b = BUILD[id], off = b.tile !== undefined ? 1 : 0;
    if (!this.map.testBounds(x, y)) return { ok: false, why: 'Off the map', cost: 0 }; const no = this.cant(id, x, y); if (no) return { ok: false, why: no, cost: b.cost };
    tool.clear(); tool.doTool(x + off, y + off, this.sim.blockMaps, this.sim.messageManager);
    const r = tool.result, cost = tool._applicationCost;
    if (r !== 0) { tool.clear(); return { ok: false, why: r === 3 ? 'Something is in the way' : 'Can\'t build there', cost }; }
    if (!free && cost > this.funds) { tool.clear(); return { ok: false, why: 'Not enough money', cost }; }
    tool._worldEffects.apply(); if (off) { const c = (y + 1) * this.size + x + 1; this.extras.delete(c); if (this.turns.delete(c) || turn >= 0) this.layerVersion++; if (turn >= 0) this.turns.set(c, turn & 3); if (b.extra) this.extras.set(c, { t: id, o: 0.3 }); } if (!free) this.sim.budget.spend(cost); tool.clear();
    return { ok: true, cost: free ? 0 : cost };
  }
  /** which way a port turns so its quay is on the water: 0 water above, 1 right, 2 below, 3 left; -1 if it isn't beside enough */
  /** which side of a pump has the water */
  waterTurn(x, y, s) { let best = 0, most = -1; for (const [r, f] of [[0, (k) => [x + k, y - 1]], [1, (k) => [x + s, y + k]], [2, (k) => [x + k, y + s]], [3, (k) => [x - 1, y + k]]]) { let n = 0; for (let k = 0; k < s; k++) if (isWater(this.value(...f(k)))) n++; if (n > most) { most = n; best = r; } } return best; }
  dockTurn(x, y, s) { const need = Math.ceil(s * 0.75), W = (a, b) => isWater(this.value(a, b)) ? 1 : 0; let best = -1, most = 0; for (const [r, f] of [[0, (k, d) => W(x + k, y - d)], [1, (k, d) => W(x + s - 1 + d, y + k)], [2, (k, d) => W(x + k, y + s - 1 + d)], [3, (k, d) => W(x - d, y + k)]]) { let a = 0, b = 0; for (let k = 0; k < s; k++) { a += f(k, 1); b += f(k, 2); } if (a >= need && b >= need && a + b > most) { most = a + b; best = r; } } return best; }
  /** why hills or a motorway stop this going here, if they do */
  cant(id, x, y) { const n = BUILD[id].size || 1; if (BUILD[id].nearWater) { let w = false; for (let k = 0; k < n && !w; k++) w = [[x + k, y - 1], [x + k, y + n], [x - 1, y + k], [x + n, y + k]].some(([a, b]) => isWater(this.value(a, b))); if (!w) return 'Goes right beside the water'; } if (BUILD[id].shore && this.dockTurn(x, y, n) < 0) return 'Goes right beside the water'; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (!this.map.testBounds(x + i, y + j)) continue; const q = (y + j) * this.size + x + i; if (this.hill[q] > 0) return 'Too steep. Bulldoze the hill first'; if (this.rampLow(q)) return 'A motorway comes down here'; if (this.rounds.get(q) === 3) return 'There\'s a roundabout here'; if (this.deck.has(q) && this.tooTall(id)) return 'Too tall to go under the motorway'; } return ''; }
  /** can this go here, and for how much, without building it */
  check(id, x, y) {
    const b = BUILD[id];
    if (id === 'bulldozer') { const v = this.value(x, y), i = y * this.size + x; if (v < 0) return { ok: false, cost: 0 }; if (this.deck.has(i) || this.rounds.get(i) === 3) return { ok: true, cost: 1 }; return this.hill[i] > 0 ? { ok: this.funds >= FLATTEN, cost: FLATTEN, why: 'Not enough money', hill: true } : { ok: v > Tile.WATER_HIGH && v !== Tile.RADTILE, cost: 1 }; }
    if (id === 'busstop') return this.checkStop(x, y); if (id === 'metro') return this.checkMetro(x, y); if (/^(roundabout|miniround)$/.test(id)) return this.checkRound(id, x, y);
    let cost = b.cost; const no = this.cant(id, x, y); if (no) return { ok: false, cost, why: no };
    for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) {
      const v = this.value(x + i, y + j); if (v === Tile.DIRT) continue;
      if (v < 0 || !(id === 'park' ? canClear(v) : ZoneUtils.canBulldoze(v))) return { ok: false, cost, why: v < 0 ? 'Off the map' : isWet(v) ? 'Can\'t build on water' : 'Something is in the way' };
      cost++;
    }
    return cost > this.funds ? { ok: false, cost, why: 'Not enough money' } : { ok: true, cost };
  }
  place(id, x, y, free = false, turn) {
    if (id === 'busroute') return { ok: false, cost: 0 };
    if (id === 'bulldozer') return this.doze(x, y);
    if (id === 'metro') return this.addMetro(x, y, free); if (/^(roundabout|miniround)$/.test(id)) return this.addRound(id, x, y, free); if (id === 'park' && canClear(this.value(x, y)) && !this.cant(id, x, y)) { if (!free && this.funds < 11) return { ok: false, why: 'Not enough money', cost: 11 }; if (!free) this.sim.budget.spend(1); this.map.setTile(x, y, Tile.DIRT, 0); }
    return this.build(id, x, y, free, turn);
  }
  /** knock down whatever is here */
  doze(x, y, free = false) {
    const v = this.value(x, y), z = this.zoneAt(x, y), q = y * this.size + x; if (v < 0) return { ok: false, cost: 0 };
    if (this.dozeDeck(q)) { if (!free) this.sim.budget.spend(1); return { ok: true, cost: 1 }; } // the motorway first, then what is under it
    if (this.dozeBridge(q)) { if (!free) this.sim.budget.spend(1); return { ok: true, cost: 1 }; }
    if (this.dozeRound(q)) { if (!free) this.sim.budget.spend(1); return { ok: true, cost: 1 }; }
    if (this.hill[q] > 0) { if (!free && this.funds < FLATTEN) return { ok: false, why: 'Not enough money', cost: FLATTEN }; this.hill[q] = 0; this.flat.add(q); this.landVersion = (this.landVersion || 0) + 1; this.map.setTile(x, y, Tile.DIRT, 0); if (!free) this.sim.budget.spend(FLATTEN); return { ok: true, cost: FLATTEN }; }
    if (v <= Tile.WATER_HIGH || v === Tile.RADTILE) return { ok: false, cost: 0 };
    if (!free && this.funds < 1) return { ok: false, why: 'Not enough money', cost: 1 };
    if (this.stops.delete(y * this.size + x)) { if (!free) this.sim.budget.spend(1); this.checkRoutes(); return { ok: true, cost: 1 }; } // the stop first, then the road
    if (this.metros.delete(q)) { this.changed(); if (!free) this.sim.budget.spend(1); return { ok: true, cost: 1 }; }
    if (z) { for (let j = 0; j < z.size; j++) for (let i = 0; i < z.size; i++) if (this.map.testBounds(z.x + i, z.y + j)) this.map.setTo(z.x + i, z.y + j, ZoneUtils.randomRubble()); }
    else if (isWet(v)) this.map.setTile(x, y, Tile.RIVER, 0);
    else this.map.setTile(x, y, Tile.DIRT, 0);
    if (!z) this.mend(x, y);
    if (!free) this.sim.budget.spend(1);
    return { ok: true, cost: 1, zone: z };
  }
  /** after something went, let the roads, rails and lines beside it join up again */
  mend(x, y) { for (const id of ['road']) { const t = this.tools[id]; t.clear(); t.checkZoneConnections(x, y); t._worldEffects.apply(); t.clear(); } }

  /** where a road, railway or power line from a to b would go */
  plan(id, ax, ay, bx, by) { if (id === 'motorway') return this.planMotorway(ax, ay, bx, by); if (id === 'metroline') return this.planMetro(ax, ay, bx, by); if (id === 'pipe') return this.planPipe(ax, ay, bx, by); if (STYLES[id]) return this.planBridge(id, ax, ay, bx, by); return route(this, id, ax, ay, bx, by); }
  /** build a planned line, tile by tile */
  line(id, tiles, free = false) {
    if (id === 'motorway') return this.buildMotorway(tiles, free); if (id === 'metroline') return this.buildMetro(tiles, free); if (id === 'pipe') return this.buildPipe(tiles, free); if (STYLES[id]) return this.buildBridge(id, tiles, free);
    let cost = 0, built = 0, why = '';
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i], q = tiles[i - 1] || tiles[i + 1]; if (t.have) continue;
      this.tools[id].way = q ? +(q.y === t.y) : undefined; const r = this.build(id, t.x, t.y, free); this.tools[id].way = undefined; if (r.ok) { cost += r.cost; built++; } else { why = r.why; break; }
    }
    return { ok: !why, cost, built, why };
  }

  /* ---------- undo ---------- */
  /** do something that can be undone */
  undoable(name, f) {
    this.watch(); const lay0 = this.layersCopy(), hills = [...this.flat];
    const d = this.map.data, before = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) before[i] = d[i].getRawValue();
    const ex = new Map([...this.extras].map(([i, m]) => [i, { ...m }])), st = new Set(this.stops), ro = [...this.routes], legs = ro.map(r => [...r.stops]), money = this.funds, out = f(), tiles = []; this.watch(true);
    const layer = this.layerVersion !== lay0.v ? lay0 : null, dug = [...this.flat].filter(i => !hills.includes(i));
    for (let i = 0; i < d.length; i++) if (d[i].getRawValue() !== before[i]) tiles.push([i, before[i], ex.get(i)]);
    const stops = { gone: [...st].filter(s => !this.stops.has(s)), more: [...this.stops].filter(s => !st.has(s)) }, trimmed = ro.map((r, k) => [r, legs[k]]).filter(([r, l]) => r.stops.length !== l.length), routes = { gone: ro.filter(r => !this.routes.includes(r)), more: this.routes.filter(r => !ro.includes(r)) };
    if (tiles.length || stops.gone.length || stops.more.length || routes.gone.length || routes.more.length || layer || dug.length) { this.past = this.past || []; this.past.push({ name, tiles, stops, routes, trimmed, layer, dug, cost: money - this.funds }); if (this.past.length > 40) this.past.shift(); }
    return out;
  }
  /** take back the last thing built or knocked down, and give the money back */
  undo() {
    const u = this.past && this.past.pop(); if (!u) return null; this.watch(); if (u.layer) this.layersBack(u.layer); if (u.dug.length) { for (const i of u.dug) this.flat.delete(i); const h = this.hills(); for (const i of u.dug) this.hill[i] = h[i]; this.landVersion++; } const hurt = (v) => v >= Tile.RUBBLE && v < Tile.ROADBASE;
    for (const [i, raw, m] of u.tiles) {
      const now = this.map.data[i].getValue(), was = raw & Tile.BIT_MASK, dozed = u.name === 'bulldozer'; if (hurt(now) && !dozed && now !== was) continue; // a disaster got there first
      this.map.setTo(i % this.size, (i / this.size) | 0, new Tiles(was, raw & ~Tile.BIT_MASK)); this.extras.delete(i); if (m) this.extras.set(i, m);
    }
    for (const s of u.stops.more) this.stops.delete(s); for (const s of u.stops.gone) this.stops.add(s); for (const [r, l] of u.trimmed) r.stops = l;
    this.routes = this.routes.filter(r => !u.routes.more.some(q => q.id === r.id)).concat(u.routes.gone.filter(r => !this.routes.some(q => q.id === r.id)));
    this.addFunds(u.cost); this.routeVersion = (this.routeVersion || 0) + 1; const quiet = this.inbox.length; this.tidy(); this.inbox.length = Math.min(this.inbox.length, quiet); this.watch(true); return u;
  }

  /* ---------- things gifts and disasters do. Each returns where it happened, or null if there was nothing to do ---------- */
  /** a tile in the built-up part of town */
  somewhere(test) {
    const zs = this.zones().filter(z => !test || test(z)); return zs.length ? pick(zs) : null;
  }
  tilesWhere(test) { const out = []; for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) if (test(this.map.getTileValue(x, y), x, y)) out.push({ x, y }); return out; }
  addFunds(n) { this.sim.budget.setFunds(Math.min(MAX_FUNDS, this.funds + Math.round(n))); return true; }
  takeFunds(n) { if (this.funds <= 0) return null; this.sim.budget.setFunds(Math.max(0, this.funds - Math.round(n))); return true; }
  boom(x, y) { this.sim.spriteManager.makeExplosion(x, y); }
  startFire(to) {
    const z = to ? this.zoneAt(to.x, to.y) : this.somewhere(); if (to && !z) { const v = this.value(to.x, to.y); if (v < 0 || isWet(v) || v === Tile.RADTILE) return null; this.map.setTo(to.x, to.y, ZoneUtils.randomFire()); this.say(Messages.FIRE_REPORTED, to); return to; }
    const spots = z ? [] : this.tilesWhere(v => v >= Tile.TREEBASE && v < Tile.RUBBLE); if (!z && !spots.length) return null;
    const at = z ? { x: z.cx, y: z.cy } : pick(spots);
    for (const [dx, dy] of z ? [[1, 0], [0, 1], [-1, -1], [1, 1]] : [[0, 0]]) if (this.map.testBounds(at.x + dx, at.y + dy)) this.map.setTo(at.x + dx, at.y + dy, ZoneUtils.randomFire());
    this.say(Messages.FIRE_REPORTED, at); return at;
  }
  tornado(to) {
    const z = to ? { cx: to.x, cy: to.y } : this.somewhere(), sm = this.sim.spriteManager; if (!z) return null;
    const f = to ? 0 : 6, x = clamp(z.cx + rnd(2 * f + 1) - f, 2, this.size - 3), y = clamp(z.cy + rnd(2 * f + 1) - f, 2, this.size - 3);
    sm.makeSprite(Micro.SPRITE_TORNADO, x * 16, y * 16); this.say(Messages.TORNADO_SIGHTED, { x, y }); return { x, y };
  }
  monster(to) {
    const z = to ? { cx: to.x, cy: to.y } : this.somewhere(), sm = this.sim.spriteManager; if (!z) return null;
    // comes from the nearest water if there is some not too far off, and heads through the city
    const w = this.tilesWhere((v, x, y) => isWater(v) && x > 3 && y > 3 && x < this.size - 4 && y < this.size - 4 && Math.hypot(x - z.cx, y - z.cy) < 34 && Math.hypot(x - z.cx, y - z.cy) > 6);
    const from = w.length ? pick(w) : { x: clamp(z.cx + pick([-14, 14]), 3, this.size - 4), y: clamp(z.cy + pick([-14, 14]), 3, this.size - 4) };
    sm.makeSprite(Micro.SPRITE_MONSTER, from.x * 16, from.y * 16); const s = sm.spriteList[sm.spriteList.length - 1]; s.destX = z.cx * 16; s.destY = z.cy * 16;
    this.say(Messages.MONSTER_SIGHTED, from); return from;
  }
  earthquake(to, k = 2) {
    const zs = this.zones(); if (!zs.length && !to) return null; const c = to ? { cx: to.x, cy: to.y } : pick(zs), R = 14 + k * 6, M = k / 2; let hit = 0; for (const i of [...this.deck.keys()]) if (Math.hypot(i % this.size - c.cx, ((i / this.size) | 0) - c.cy) < R && Math.random() < 0.05 * M) this.breakDeck(i); for (const i of [...this.pipes.keys()]) if (Math.hypot(i % this.size - c.cx, ((i / this.size) | 0) - c.cy) < R && Math.random() < 0.03 * M) this.breakPipe(i);
    const list = this.tilesWhere((v, x, y) => v >= Tile.TREEBASE && v <= Tile.LASTZONE && !isWet(v) && v !== Tile.RADTILE && Math.hypot(x - c.cx, y - c.cy) < R);
    for (const t of list) { const b = this.map.getTileValue(t.x, t.y) >= Tile.ROADBASE; if (Math.random() < (b ? 0.06 : 0.03) * M && !this.map.getTile(t.x, t.y).isZone()) { this.map.setTo(t.x, t.y, Math.random() < 0.18 ? ZoneUtils.randomFire() : ZoneUtils.randomRubble()); hit++; } }
    for (const z of zs) if (Math.hypot(z.cx - c.cx, z.cy - c.cy) < R && Math.random() < 0.09 * M) this.collapse(z);
    this.say(Messages.EARTHQUAKE, { x: c.cx, y: c.cy }); return { x: c.cx, y: c.cy, shake: 0.5 + k * 0.35 };
  }
  flood(to, k = 2) {
    const zs = this.zones(); const shore = this.tilesWhere((v, x, y) => !this.hill[y * this.size + x] && (v === Tile.DIRT || (v >= Tile.TREEBASE && v < Tile.FLOOD) || (v >= Tile.RESBASE && !this.map.getTile(x, y).isZone())) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isWater(this.value(x + a, y + b))));
    if (!shore.length) return null;
    const c = to ? { cx: to.x, cy: to.y } : zs.length ? pick(zs) : null, near = c ? shore.sort((a, b) => Math.hypot(a.x - c.cx, a.y - c.cy) - Math.hypot(b.x - c.cx, b.y - c.cy)).slice(0, 1 + k * 2) : [pick(shore)];
    for (const t of near) this.map.setTile(t.x, t.y, Tile.FLOOD, 0);
    this.sim.disasterManager._floodCount = 14 + k * 10; this.say(Messages.FLOODING_REPORTED, near[0]); return near[0];
  }
  collapse(z) { for (let j = -1; j < z.size - 1; j++) for (let i = -1; i < z.size - 1; i++) if (this.map.testBounds(z.cx + i, z.cy + j)) this.map.setTo(z.cx + i, z.cy + j, ZoneUtils.randomRubble()); }
  /** something falls out of the sky */
  crash(radius = 1.6, msg = Messages.PLANE_CRASHED, to = null) {
    const z = to || this.somewhere(); if (!z) return null; const at = to || { x: z.cx, y: z.cy }; this.blast(at.x, at.y, radius); if (msg) this.say(msg, at); return at;
  }
  blast(cx, cy, r) {
    const seen = new Set();
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (!this.map.testBounds(x, y) || Math.hypot(x - cx, y - cy) > r) continue; this.breakDeck(y * this.size + x); const v = this.map.getTileValue(x, y); if (isWet(v) || v === Tile.RADTILE) continue;
      const z = this.zoneAt(x, y); if (z && !seen.has(z.cx + z.cy * 999)) { seen.add(z.cx + z.cy * 999); this.collapse(z); }
      if (v !== Tile.DIRT) this.map.setTo(x, y, Math.random() < 0.3 ? ZoneUtils.randomFire() : ZoneUtils.randomRubble());
    }
    this.boom(cx, cy);
  }
  meltdown(to) { let z = this.somewhere(z => z.value === Tile.NUCLEAR); if (to) z = this.zones().filter(q => q.value === Tile.NUCLEAR).sort((a, b) => Math.hypot(a.cx - to.x, a.cy - to.y) - Math.hypot(b.cx - to.x, b.cy - to.y))[0]; if (!z) return null; this.sim.disasterManager.doMeltdown(z.cx, z.cy); return { x: z.cx, y: z.cy, shake: 0.6 }; }
  demolish() { const z = this.somewhere(z => !POWER_PLANTS.includes(z.value) && !isEmptyZone(z.value)) || this.somewhere(); if (!z) return null; this.collapse(z); this.boom(z.cx, z.cy); return { x: z.cx, y: z.cy, shake: 0.35 }; }
  /** break a few tiles in a row of roads, rails or power lines */
  breakLine(kind, n = 3) {
    const on = kind === 'road' ? (v) => v >= Tile.ROADBASE && v <= Tile.LASTROAD : kind === 'rail' ? (v) => v >= Tile.RAILBASE && v <= Tile.LASTRAIL : (v) => v >= Tile.POWERBASE && v <= Tile.LASTPOWER;
    const all = this.tilesWhere(on); if (!all.length) return null; let at = pick(all); const first = at;
    for (let i = 0; i < n && at; i++) { const v = this.map.getTileValue(at.x, at.y); this.map.setTo(at.x, at.y, isWet(v) ? new Tiles(Tile.RIVER, 0) : ZoneUtils.randomRubble()); this.mend(at.x, at.y); at = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => ({ x: at.x + a, y: at.y + b })).find(t => on(this.value(t.x, t.y))); }
    this.boom(first.x, first.y); return { ...first, shake: 0.2 };
  }
  powerCut(steps = 640) { if (!this.sim.census.coalPowerPop && !this.sim.census.nuclearPowerPop && !this.somewhere(z => POWER_PLANTS.includes(z.value))) return null; this.blackout = Math.max(this.blackout, 0) + steps; this.sim.powerManager.powerGridMap.clear(); return true; }
  /** put out every fire, dry every flood, clear radiation */
  rescue() {
    const l = this.tilesWhere(v => (v >= Tile.FIRE && v <= Tile.LASTFIRE) || (v >= Tile.FLOOD && v <= Tile.LASTFLOOD) || v === Tile.RADTILE); const sm = this.sim.spriteManager, bad = sm.spriteList.filter(s => s.type === Micro.SPRITE_MONSTER || s.type === Micro.SPRITE_TORNADO);
    if (!l.length && !bad.length && !this.blackout && !this.storm) return null; this.storm = null;
    for (const t of l) this.map.setTile(t.x, t.y, Tile.DIRT, 0); for (const s of bad) s.frame = 0; sm.pruneDeadSprites(); this.sim.disasterManager._floodCount = 0; if (this.blackout) this.blackout = 1; return l[0] || true;
  }
  /** rebuild: clear rubble */
  cleanUp() { const l = this.tilesWhere(v => v >= Tile.RUBBLE && v <= Tile.LASTRUBBLE); if (!l.length) return null; for (const t of l) this.map.setTile(t.x, t.y, Tile.DIRT, 0); return l[0]; }
  /** a free building in the first good spot near the middle of town */
  gift(id) {
    const b = BUILD[id], zs = this.zones(); if (!zs.length) return null;
    const cx = zs.reduce((a, z) => a + z.cx, 0) / zs.length, cy = zs.reduce((a, z) => a + z.cy, 0) / zs.length;
    const spots = []; for (let y = 1; y < this.size - b.size; y++) for (let x = 1; x < this.size - b.size; x++) {
      const d = Math.hypot(x - cx, y - cy); if (d > 40) continue; let ok = true, near = 9;
      for (let j = 0; j < b.size && ok; j++) for (let i = 0; i < b.size && ok; i++) { const v = this.map.getTileValue(x + i, y + j); ok = !this.blocked((y + j) * this.size + x + i) && (v === Tile.DIRT || (v !== Tile.RADTILE && ZoneUtils.canBulldoze(v))); }
      if (!ok || (b.shore || b.nearWater) && this.cant(id, x, y)) continue;
      for (let k = -1; k <= b.size; k++) for (const [a, c] of [[x + k, y - 1], [x + k, y + b.size], [x - 1, y + k], [x + b.size, y + k]]) { const v = this.value(a, c); if (v >= Tile.ROADBASE && v <= Tile.LASTROAD) near = Math.min(near, 0); else if (v >= Tile.RESBASE) near = Math.min(near, 2); }
      spots.push({ x, y, s: d + near * 3 });
    }
    spots.sort((a, b) => a.s - b.s);
    for (const s of spots.slice(0, 5)) if (this.build(id, s.x, s.y, true).ok) return { x: s.x + b.size / 2 - 0.5, y: s.y + b.size / 2 - 0.5 };
    return null;
  }
  /** homes, shops and factories that have power grow a step */
  grow(n = 6) {
    const zs = this.zones().filter(z => !z.extra && (z.value < Tile.PORTBASE) && z.value !== Tile.HOSPITAL && !(z.value >= Tile.CHURCH && z.value < Tile.COMBASE)).sort(() => Math.random() - 0.5); let at = null, done = 0;
    for (const z of zs) { if (done >= n) break; const v = nextStage(z.value); if (!v) continue; ZoneUtils.putZone(this.map, z.cx, z.cy, v, this.map.getTile(z.cx, z.cy).isPowered()); done++; at = at || { x: z.cx, y: z.cy }; }
    return at;
  }
  say(message, data) { this.hurtAt = this.age; this.inbox.push({ message, data }); }

  /* ---------- saving ---------- */
  save() {
    const d = {}; this.sim.save(d); delete d.tileValue; d.map = pack(d.map);
    // the counts of what is on the map are worked out again after loading; the graphs keep their last ten years
    d.v = 1; if (this.read && this.read.size) d.read = [...this.read]; d.name = this.name; d.difficulty = this.difficulty; d.size = this.size;
    d.extras = [...this.extras].map(([i, m]) => [i, m.t, Math.round(m.o * 100) / 100]); d.stops = [...this.stops]; d.routes = this.routes.map(({ id, name, colour, stops }) => ({ id, name, colour, stops })); d.world = this.world; if (this.flat.size) d.flat = [...this.flat]; this.saveLayers(d); this.saveCrews(d); return d;
  }
  static load(d) {
    if (!d || d.v !== 1 || !d.map) throw new Error('Not an Optimum Sim city'); d = JSON.parse(JSON.stringify(d)); if (!Number.isInteger(d.size) || d.size < 64 || d.size > BIGGEST || d.size % 8) throw new Error('This city is damaged');
    const map = new GameMap(d.size, d.size); Micro.MAP_WIDTH = Micro.MAP_HEIGHT = d.size; const raw = unpack(d.map); if (raw.length !== d.size * d.size) throw new Error('This city is damaged');
    d.map = raw; d.tileValue = raw.map(v => v & Tile.BIT_MASK); map.load(d); map.isIsland = false;
    const c = new City(map, d.difficulty, d); c.newToWater = !Array.isArray(d.pipes); c.read = new Set((Array.isArray(d.read) ? d.read : []).filter(k => typeof k === 'string').slice(0, 40)); map.load(d); // starting up lets the city grow a step: put it back exactly as it was
    c.name = d.name || 'My city'; c.checkRoutes(); c.powerNow(); c.nets = null; c.watch(true); c.inbox = []; return c;
  }
}
Object.assign(City.prototype, layers, crews, disasters, water, bridges);
const FLATTEN = 25, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const isEmptyZone = (v) => v === Tile.FREEZ || v === Tile.COMCLR || v === Tile.INDCLR;
const SIZES = Object.fromEntries(Object.entries(SIZED).map(([n, v]) => [v, +n]));
export function zoneSize(v) { return SIZES[v] || (v === Tile.AIRPORT ? 6 : v === Tile.PORT || v === Tile.POWERPLANT || v === Tile.NUCLEAR || (v >= Tile.STADIUMBASE && v < Tile.INDBASE2 && v < Tile.NUCLEARBASE) ? 4 : 3); }
/** what kind of building a centre tile is, how big it has grown (0 empty) and how smart the area is (0-3) */
export function describe(v, extra) {
  if (extra) return { kind: extra, extra: true };
  if (v === Tile.FREEZ) return { kind: 'residential', level: 0, rich: 0 };
  if (v === Tile.HOSPITAL) return { kind: 'hospital' }; if ((v >= Tile.CHURCH - 4 && v < Tile.COMBASE) || (v >= Tile.CHURCH1BASE && v <= Tile.CHURCH7LAST)) return { kind: 'school' };
  if (v >= Tile.RZB && v < Tile.HOSPITAL - 4) { const n = Math.floor((v - Tile.RZB) / 9); return { kind: 'residential', level: n % 4 + 1, rich: Math.floor(n / 4) }; }
  if (v === Tile.COMCLR) return { kind: 'commercial', level: 0, rich: 0 };
  if (v >= Tile.CZB && v < Tile.INDBASE) { const n = Math.floor((v - Tile.CZB) / 9); return { kind: 'commercial', level: n % 5 + 1, rich: Math.floor(n / 5) }; }
  if (v === Tile.INDCLR) return { kind: 'industrial', level: 0, rich: 0 };
  if (v >= Tile.IZB && v < Tile.PORTBASE) { const n = Math.floor((v - Tile.IZB) / 9); return { kind: 'industrial', level: n % 4 + 1, rich: Math.floor(n / 4) }; }
  for (const [k, b] of Object.entries(BUILD)) if (b.tile === v && !b.extra) return { kind: k };
  if (v >= Tile.STADIUMBASE && v < Tile.NUCLEARBASE) return { kind: 'stadium' };
  return { kind: 'residential', level: 1, rich: 0 };
}
function nextStage(v) { const d = describe(v); if (d.kind === 'residential' && d.level < 4) return Tile.RZB + (d.rich * 4 + d.level) * 9; if (d.kind === 'commercial' && d.level < 5) return Tile.CZB + (d.rich * 5 + d.level) * 9; if (d.kind === 'industrial' && d.level < 4) return Tile.IZB + (d.rich * 4 + d.level) * 9; return 0; }
// the map as text: runs of the same tile are written once
function pack(a) { const out = []; for (let i = 0; i < a.length;) { let n = 1; while (a[i + n] === a[i]) n++; out.push(n > 1 ? a[i].toString(36) + '*' + n.toString(36) : a[i].toString(36)); i += n; } return out.join(','); }
function unpack(s) { const out = []; for (const p of String(s).split(',')) { const [v, n] = p.split('*'); const c = n ? parseInt(n, 36) : 1, t = parseInt(v, 36); if (!(c > 0 && c <= 65536) || !(t >= 0)) throw new Error('This city is damaged'); for (let i = 0; i < c; i++) out.push(t); } return out; }
