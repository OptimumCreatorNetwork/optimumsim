// The city itself: map, simulation, building, disasters, saving. Nothing here knows about the screen, so it can be
// tested on its own (tests/engine.mjs).
import { Micro, EventEmitter } from './micro/Micro.js';
import { Tile, Tiles, ZoneUtils } from './micro/Tile.js';
import { Messages } from './micro/Messages.js';
import { MessageManager } from './micro/MessageManager.js';
import { TXT } from './micro/Text.js';
import { MapGenerator } from './micro/map/MapGenerator.js';
import { GameMap } from './micro/map/GameMap.js';
import { Simulation } from './micro/Simulation.js';
import { BuildingTool } from './micro/tool/BuildingTool.js';
import { BulldozerTool } from './micro/tool/BulldozerTool.js';
import { ParkTool } from './micro/tool/ParkTool.js';
import { RailTool } from './micro/tool/RailTool.js';
import { RoadTool } from './micro/tool/RoadTool.js';
import { WireTool } from './micro/tool/WireTool.js';
import { route } from './path.js';

Micro.haveMapAnimation = false;
export { Tile, TXT, Messages };

/** everything that can be built: name, price, size in tiles, and the tile the simulation knows it by */
export const BUILD = {
  residential: { name: 'Homes', cost: 100, size: 3, tile: Tile.FREEZ, area: true, help: 'Where people live. Needs power and a road.' },
  commercial: { name: 'Shops', cost: 100, size: 3, tile: Tile.COMCLR, area: true, help: 'Shops and offices. Needs power and a road.' },
  industrial: { name: 'Factories', cost: 100, size: 3, tile: Tile.INDCLR, area: true, help: 'Jobs, and some pollution. Keep away from homes.' },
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
  bulldozer: { name: 'Bulldozer', cost: 1, size: 1, area: true, help: 'Click a building, or drag over an area.' },
};
export const DIFFICULTY = [{ name: 'Easy', money: 20000 }, { name: 'Medium', money: 10000 }, { name: 'Hard', money: 5000 }];
export const MAX_FUNDS = 999999999;
const rnd = (n) => Math.floor(Math.random() * n), pick = (a) => a[rnd(a.length)];
const POWER_PLANTS = [Tile.POWERPLANT, Tile.NUCLEAR];

export function newMap(size = 128) {
  // the generator now and then makes a map that is nearly all water: ask again
  for (let i = 0; ; i++) {
    const map = new MapGenerator().construct(size, size); let land = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!isWater(map.getTileValue(x, y))) land++;
    if (land > size * size * 0.55 || i > 12) { map.isIsland = false; return map; }
  }
}
export const isWater = (v) => v >= Tile.WATER_LOW && v <= Tile.WATER_HIGH;
/** water, or something standing over water */
export const isWet = (v) => isWater(v) || v === Tile.HPOWER || v === Tile.VPOWER || v === Tile.HRAIL || v === Tile.VRAIL || isBridge(v);
export const isBridge = (v) => { if (v < Tile.ROADBASE || v > Tile.LASTROAD) return false; const n = v >= 80 ? (v & 15) + 64 : v; return n === Tile.HBRIDGE || n === Tile.VBRIDGE; };

export class City {
  constructor(map, difficulty = 1, saved = null) {
    this.map = map; this.size = map.width; this.difficulty = difficulty; this.name = 'New city'; this.speed = 2; this.blackout = 0; this.age = 0;
    this.sim = new Simulation(map, difficulty, 2, true, saved);
    this.sim.budget.autoBudget = true; this.sim.budget.awaitingValues = false; this.sim.seasonManager.calm = true;
    if (!saved) { this.sim.budget.setFunds(DIFFICULTY[difficulty].money); this.sim.budget.setZoneTax(7, 7, 7); }
    this.tools = { park: new ParkTool(map), road: new RoadTool(map), rail: new RailTool(map), wire: new WireTool(map), bulldozer: new BulldozerTool(map) };
    for (const [id, b] of Object.entries(BUILD)) if (b.tile !== undefined) this.tools[id] = new BuildingTool(b.cost, b.tile, map, b.size, false);
    const pm = this.sim.powerManager, scan = pm.doPowerScan.bind(pm);
    pm.doPowerScan = (census) => { if (this.blackout > 0) { pm.powerGridMap.clear(); pm.clearPowerStack(); } else scan(census); };
    // the simulation sends only the newest messages; keep them all until they are read
    this.inbox = []; const send = this.sim.messageManager.sendMessage.bind(this.sim.messageManager);
    this.sim.messageManager.sendMessage = (m, d) => { send(m, d); if (this.inbox.length < 200) this.inbox.push({ message: m, data: d }); };
    if (saved && saved.difficulty !== undefined) this.sim.setDifficulty(this.difficulty = saved.difficulty);
    if (saved) this.sim.evaluation.cityPop = this.sim.cityPopLast = this.sim.evaluation.getPopulation(this.sim.census);
    if (saved) this.sim.evaluation.cityClass = this.sim.evaluation.getCityClass(this.sim.evaluation.cityPop);
    this.sim.updateTime(); this.sim.updateInfo();
  }
  get funds() { return this.sim.budget.totalFunds; }
  get info() { const i = this.sim.infos; return { date: i[0], cls: i[1], score: i[2], pop: i[3], res: i[5], com: i[6], ind: i[7], crime: i[10], pollution: i[11], traffic: i[12], approval: i[13], education: i[14], health: i[15], happiness: i[16] }; }

  /** move the city on. `steps` small steps (16 make a quarter of a month). Returns what happened */
  tick(steps = 1) {
    for (let i = 0; i < steps; i++) {
      this.sim.prevTime = -1; const s = this.sim.speed; if (s < 1) this.sim.speed = 1;
      if (this.sim.simTick()) this.sim.spriteManager.moveObjects(this.sim);
      this.sim.speed = s;
      if (++this.age % 64 === 0) this.tidy();
      if (this.blackout > 0 && --this.blackout === 0) this.sim.powerManager.clearPowerStack();
    }
    const out = this.inbox; this.inbox = []; return out;
  }

  /* ---------- building ---------- */
  value(x, y) { return this.map.testBounds(x, y) ? this.map.getTileValue(x, y) : -1; }
  /** the building standing on this tile: its centre tile, corner and size */
  zoneAt(x, y) {
    if (!this.map.testBounds(x, y)) return null; const v = this.map.getTileValue(x, y); if (v < Tile.RESBASE) return null;
    for (let cy = y - 4; cy <= y + 1; cy++) for (let cx = x - 4; cx <= x + 1; cx++) {
      if (!this.map.testBounds(cx, cy)) continue; const t = this.map.getTile(cx, cy); if (!t.isZone()) continue;
      const size = zoneSize(t.getValue()); if (x <= cx - 2 + size && y <= cy - 2 + size) return { cx, cy, x: cx - 1, y: cy - 1, size, value: t.getValue(), powered: t.isPowered() };
    }
    return null;
  }
  /** what is left of a building whose middle has gone turns to rubble, so the land can be used again */
  tidy() { for (let i = 0; i < this.map.fsize; i++) { const t = this.map.data[i], v = t.getValue(); if (v >= Tile.RESBASE && v !== Tile.FOUNTAIN && !t.isZone()) { const x = i % this.size, y = (i / this.size) | 0; if (!this.zoneAt(x, y)) this.map.setTo(x, y, ZoneUtils.randomRubble()); } } }
  zones() { const out = []; for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) if (this.map.getTile(x, y).isZone()) out.push({ cx: x, cy: y, value: this.map.getTileValue(x, y), size: zoneSize(this.map.getTileValue(x, y)), powered: this.map.getTile(x, y).isPowered() }); return out; }
  /** put one thing down. x,y is the top left tile. free: costs nothing */
  build(id, x, y, free = false) {
    const tool = this.tools[id], b = BUILD[id], off = b.tile !== undefined ? 1 : 0;
    if (!this.map.testBounds(x, y)) return { ok: false, why: 'Off the map', cost: 0 };
    tool.clear(); tool.doTool(x + off, y + off, this.sim.blockMaps, this.sim.messageManager);
    const r = tool.result, cost = tool._applicationCost;
    if (r !== 0) { tool.clear(); return { ok: false, why: r === 3 ? 'Something is in the way' : 'Can\'t build there', cost }; }
    if (!free && cost > this.funds) { tool.clear(); return { ok: false, why: 'Not enough money', cost }; }
    tool._worldEffects.apply(); if (!free) this.sim.budget.spend(cost); tool.clear();
    return { ok: true, cost: free ? 0 : cost };
  }
  /** can this go here, and for how much, without building it */
  check(id, x, y) {
    const b = BUILD[id];
    if (id === 'bulldozer') { const v = this.value(x, y); return { ok: v > Tile.WATER_HIGH && v !== Tile.RADTILE, cost: 1 }; }
    let cost = b.cost;
    for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) {
      const v = this.value(x + i, y + j); if (v === Tile.DIRT) continue;
      if (v < 0 || !(id === 'park' ? canClear(v) : ZoneUtils.canBulldoze(v))) return { ok: false, cost, why: v < 0 ? 'Off the map' : isWet(v) ? 'Can\'t build on water' : 'Something is in the way' };
      cost++;
    }
    return cost > this.funds ? { ok: false, cost, why: 'Not enough money' } : { ok: true, cost };
  }
  place(id, x, y, free = false) {
    if (id === 'bulldozer') return this.doze(x, y);
    if (id === 'park' && canClear(this.value(x, y))) { if (!free && this.funds < 11) return { ok: false, why: 'Not enough money', cost: 11 }; if (!free) this.sim.budget.spend(1); this.map.setTile(x, y, Tile.DIRT, 0); }
    return this.build(id, x, y, free);
  }
  /** knock down whatever is here */
  doze(x, y, free = false) {
    const v = this.value(x, y), z = this.zoneAt(x, y); if (v <= Tile.WATER_HIGH || v === Tile.RADTILE) return { ok: false, cost: 0 };
    if (!free && this.funds < 1) return { ok: false, why: 'Not enough money', cost: 1 };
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
  plan(id, ax, ay, bx, by) { return route(this, id, ax, ay, bx, by); }
  /** build a planned line, tile by tile */
  line(id, tiles, free = false) {
    let cost = 0, built = 0, why = '';
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i], q = tiles[i - 1] || tiles[i + 1]; if (t.have) continue;
      this.tools[id].way = q ? +(q.y === t.y) : undefined; const r = this.build(id, t.x, t.y, free); this.tools[id].way = undefined; if (r.ok) { cost += r.cost; built++; } else { why = r.why; break; }
    }
    return { ok: !why, cost, built, why };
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
  startFire() {
    const z = this.somewhere(), spots = z ? [] : this.tilesWhere(v => v >= Tile.TREEBASE && v < Tile.RUBBLE); if (!z && !spots.length) return null;
    const at = z ? { x: z.cx, y: z.cy } : pick(spots);
    for (const [dx, dy] of z ? [[1, 0], [0, 1], [-1, -1], [1, 1]] : [[0, 0]]) if (this.map.testBounds(at.x + dx, at.y + dy)) this.map.setTo(at.x + dx, at.y + dy, ZoneUtils.randomFire());
    this.say(Messages.FIRE_REPORTED, at); return at;
  }
  tornado() {
    const z = this.somewhere(), sm = this.sim.spriteManager; if (!z) return null;
    const x = clamp(z.cx + rnd(13) - 6, 2, this.size - 3), y = clamp(z.cy + rnd(13) - 6, 2, this.size - 3);
    sm.makeSprite(Micro.SPRITE_TORNADO, x * 16, y * 16); this.say(Messages.TORNADO_SIGHTED, { x, y }); return { x, y };
  }
  monster() {
    const z = this.somewhere(), sm = this.sim.spriteManager; if (!z) return null;
    // comes from the nearest water if there is some not too far off, and heads through the city
    const w = this.tilesWhere((v, x, y) => isWater(v) && x > 3 && y > 3 && x < this.size - 4 && y < this.size - 4 && Math.hypot(x - z.cx, y - z.cy) < 34 && Math.hypot(x - z.cx, y - z.cy) > 6);
    const from = w.length ? pick(w) : { x: clamp(z.cx + pick([-14, 14]), 3, this.size - 4), y: clamp(z.cy + pick([-14, 14]), 3, this.size - 4) };
    sm.makeSprite(Micro.SPRITE_MONSTER, from.x * 16, from.y * 16); const s = sm.spriteList[sm.spriteList.length - 1]; s.destX = z.cx * 16; s.destY = z.cy * 16;
    this.say(Messages.MONSTER_SIGHTED, from); return from;
  }
  earthquake() {
    const zs = this.zones(); if (!zs.length) return null; const c = pick(zs); let hit = 0;
    const list = this.tilesWhere((v, x, y) => v >= Tile.TREEBASE && v <= Tile.LASTZONE && !isWet(v) && v !== Tile.RADTILE && Math.hypot(x - c.cx, y - c.cy) < 26);
    for (const t of list) { const b = this.map.getTileValue(t.x, t.y) >= Tile.ROADBASE; if (Math.random() < (b ? 0.06 : 0.03) && !this.map.getTile(t.x, t.y).isZone()) { this.map.setTo(t.x, t.y, Math.random() < 0.18 ? ZoneUtils.randomFire() : ZoneUtils.randomRubble()); hit++; } }
    for (const z of zs) if (Math.hypot(z.cx - c.cx, z.cy - c.cy) < 26 && Math.random() < 0.09) this.collapse(z);
    this.say(Messages.EARTHQUAKE, { x: c.cx, y: c.cy }); return { x: c.cx, y: c.cy, shake: 1 };
  }
  flood() {
    const zs = this.zones(); const shore = this.tilesWhere((v, x, y) => (v === Tile.DIRT || (v >= Tile.TREEBASE && v < Tile.FLOOD) || (v >= Tile.RESBASE && !this.map.getTile(x, y).isZone())) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isWater(this.value(x + a, y + b))));
    if (!shore.length) return null;
    const c = zs.length ? pick(zs) : null, near = c ? shore.sort((a, b) => Math.hypot(a.x - c.cx, a.y - c.cy) - Math.hypot(b.x - c.cx, b.y - c.cy)).slice(0, 4) : [pick(shore)];
    for (const t of near) this.map.setTile(t.x, t.y, Tile.FLOOD, 0);
    this.sim.disasterManager._floodCount = 34; this.say(Messages.FLOODING_REPORTED, near[0]); return near[0];
  }
  collapse(z) { for (let j = -1; j < z.size - 1; j++) for (let i = -1; i < z.size - 1; i++) if (this.map.testBounds(z.cx + i, z.cy + j)) this.map.setTo(z.cx + i, z.cy + j, ZoneUtils.randomRubble()); }
  /** something falls out of the sky */
  crash(radius = 1.6, msg = Messages.PLANE_CRASHED) {
    const z = this.somewhere(); if (!z) return null; const at = { x: z.cx, y: z.cy }; this.blast(at.x, at.y, radius); if (msg) this.say(msg, at); return at;
  }
  blast(cx, cy, r) {
    const seen = new Set();
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (!this.map.testBounds(x, y) || Math.hypot(x - cx, y - cy) > r) continue; const v = this.map.getTileValue(x, y); if (isWet(v) || v === Tile.RADTILE) continue;
      const z = this.zoneAt(x, y); if (z && !seen.has(z.cx + z.cy * 999)) { seen.add(z.cx + z.cy * 999); this.collapse(z); }
      if (v !== Tile.DIRT) this.map.setTo(x, y, Math.random() < 0.3 ? ZoneUtils.randomFire() : ZoneUtils.randomRubble());
    }
    this.boom(cx, cy);
  }
  meltdown() { const z = this.somewhere(z => z.value === Tile.NUCLEAR); if (!z) return null; this.sim.disasterManager.doMeltdown(z.cx, z.cy); return { x: z.cx, y: z.cy, shake: 0.6 }; }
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
    if (!l.length && !bad.length && !this.blackout) return null;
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
      for (let j = 0; j < b.size && ok; j++) for (let i = 0; i < b.size && ok; i++) { const v = this.map.getTileValue(x + i, y + j); ok = v === Tile.DIRT || (v !== Tile.RADTILE && ZoneUtils.canBulldoze(v)); }
      if (!ok) continue;
      for (let k = -1; k <= b.size; k++) for (const [a, c] of [[x + k, y - 1], [x + k, y + b.size], [x - 1, y + k], [x + b.size, y + k]]) { const v = this.value(a, c); if (v >= Tile.ROADBASE && v <= Tile.LASTROAD) near = Math.min(near, 0); else if (v >= Tile.RESBASE) near = Math.min(near, 2); }
      spots.push({ x, y, s: d + near * 3 });
    }
    spots.sort((a, b) => a.s - b.s);
    for (const s of spots.slice(0, 5)) if (this.build(id, s.x, s.y, true).ok) return { x: s.x + b.size / 2 - 0.5, y: s.y + b.size / 2 - 0.5 };
    return null;
  }
  /** homes, shops and factories that have power grow a step */
  grow(n = 6) {
    const zs = this.zones().filter(z => (z.value < Tile.PORTBASE) && z.value !== Tile.HOSPITAL && !(z.value >= Tile.CHURCH && z.value < Tile.COMBASE)).sort(() => Math.random() - 0.5); let at = null, done = 0;
    for (const z of zs) { if (done >= n) break; const v = nextStage(z.value); if (!v) continue; ZoneUtils.putZone(this.map, z.cx, z.cy, v, this.map.getTile(z.cx, z.cy).isPowered()); done++; at = at || { x: z.cx, y: z.cy }; }
    return at;
  }
  say(message, data) { this.inbox.push({ message, data }); }

  /* ---------- saving ---------- */
  save() {
    const d = {}; this.sim.save(d); delete d.tileValue; d.map = pack(d.map);
    // the counts of what is on the map are worked out again after loading; the graphs keep their last ten years
    d.v = 1; d.name = this.name; d.difficulty = this.difficulty; d.size = this.size; return d;
  }
  static load(d) {
    if (!d || d.v !== 1 || !d.map) throw new Error('Not an Optimum Sim city'); d = JSON.parse(JSON.stringify(d));
    const map = new GameMap(d.size, d.size); Micro.MAP_WIDTH = Micro.MAP_HEIGHT = d.size; const raw = unpack(d.map); if (raw.length !== d.size * d.size) throw new Error('This city is damaged');
    d.map = raw; d.tileValue = raw.map(v => v & Tile.BIT_MASK); map.load(d); map.isIsland = false;
    const c = new City(map, d.difficulty, d); map.load(d); // starting up lets the city grow a step: put it back exactly as it was
    c.name = d.name || 'My city'; return c;
  }
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const canClear = (v) => (v >= Tile.TREEBASE && v <= Tile.LASTRUBBLE) && !(v >= 40 && v <= 43);
export const isEmptyZone = (v) => v === Tile.FREEZ || v === Tile.COMCLR || v === Tile.INDCLR;
export function zoneSize(v) { return v === Tile.AIRPORT ? 6 : v === Tile.PORT || v === Tile.POWERPLANT || v === Tile.NUCLEAR || (v >= Tile.STADIUMBASE && v < Tile.INDBASE2 && v < Tile.NUCLEARBASE) ? 4 : 3; }
/** what kind of building a centre tile is, how big it has grown (0 empty) and how smart the area is (0-3) */
export function describe(v) {
  if (v === Tile.FREEZ) return { kind: 'residential', level: 0, rich: 0 };
  if (v === Tile.HOSPITAL) return { kind: 'hospital' }; if ((v >= Tile.CHURCH - 4 && v < Tile.COMBASE) || (v >= Tile.CHURCH1BASE && v <= Tile.CHURCH7LAST)) return { kind: 'school' };
  if (v >= Tile.RZB && v < Tile.HOSPITAL - 4) { const n = Math.floor((v - Tile.RZB) / 9); return { kind: 'residential', level: n % 4 + 1, rich: Math.floor(n / 4) }; }
  if (v === Tile.COMCLR) return { kind: 'commercial', level: 0, rich: 0 };
  if (v >= Tile.CZB && v < Tile.INDBASE) { const n = Math.floor((v - Tile.CZB) / 9); return { kind: 'commercial', level: n % 5 + 1, rich: Math.floor(n / 5) }; }
  if (v === Tile.INDCLR) return { kind: 'industrial', level: 0, rich: 0 };
  if (v >= Tile.IZB && v < Tile.PORTBASE) { const n = Math.floor((v - Tile.IZB) / 9); return { kind: 'industrial', level: n % 4 + 1, rich: Math.floor(n / 4) }; }
  for (const [k, b] of Object.entries(BUILD)) if (b.tile === v) return { kind: k };
  if (v >= Tile.STADIUMBASE && v < Tile.NUCLEARBASE) return { kind: 'stadium' };
  return { kind: 'residential', level: 1, rich: 0 };
}
function nextStage(v) { const d = describe(v); if (d.kind === 'residential' && d.level < 4) return Tile.RZB + (d.rich * 4 + d.level) * 9; if (d.kind === 'commercial' && d.level < 5) return Tile.CZB + (d.rich * 5 + d.level) * 9; if (d.kind === 'industrial' && d.level < 4) return Tile.IZB + (d.rich * 4 + d.level) * 9; return 0; }
// the map as text: runs of the same tile are written once
function pack(a) { const out = []; for (let i = 0; i < a.length;) { let n = 1; while (a[i + n] === a[i]) n++; out.push(n > 1 ? a[i].toString(36) + '*' + n.toString(36) : a[i].toString(36)); i += n; } return out.join(','); }
function unpack(s) { const out = []; for (const p of String(s).split(',')) { const [v, n] = p.split('*'); const c = n ? parseInt(n, 36) : 1, t = parseInt(v, 36); if (!(c > 0 && c <= 65536) || !(t >= 0)) throw new Error('This city is damaged'); for (let i = 0; i < c; i++) out.push(t); } return out; }
