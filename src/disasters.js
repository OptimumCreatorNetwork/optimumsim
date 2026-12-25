// The disasters you can choose, and how to start each one. at: the square it should hit, or nothing to let it pick.
// k: how big, 1 to 3. To add one: an entry here (it shows up in the Disasters tab) and, for gifts, one in gifts.js.
import { Micro } from './micro/Micro.js';
import { Tile, ZoneUtils } from './micro/Tile.js';
import { Messages } from './micro/Messages.js';
import { isWet, isWater } from './tiles.js';
const rnd = (n) => Math.floor(Math.random() * n), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const DISASTERS = {
  dfire: { name: 'Fire', icon: '🔥', help: 'Starts a fire where you click. It can spread.', run: (c, at, k) => { let r = null; for (let i = 0; i < k; i++) r = c.startFire(at) || r; return r; } },
  dquake: { name: 'Earthquake', icon: '🏚️', help: 'Shakes buildings and roads apart around where you click.', run: (c, at, k) => c.earthquake(at, k) },
  dtyphoon: { name: 'Typhoon', icon: '🌀', help: 'Wind and rain cross the city, flooding shores and tearing down power lines.', run: (c, at, k) => c.typhoon(at, k) },
  dtornado: { name: 'Tornado', icon: '🌪️', help: 'Touches down where you click, then wanders.', run: (c, at, k) => { let r = null; for (let i = 0; i < k; i++) r = c.tornado(at) || r; return r; } },
  dlightning: { name: 'Lightning storm', icon: '⛈️', help: 'Lightning strikes near where you click, and starts fires.', run: (c, at, k) => c.thunder(at, k) },
  dflood: { name: 'Flood', icon: '🌊', help: 'Water rises from the nearest shore.', run: (c, at, k) => c.flood(at, k) },
  dmonster: { name: 'Monster', icon: '👾', help: 'A giant jelly heads for where you click.', run: (c, at, k) => { let r = null; for (let i = 0; i < k; i++) r = c.monster(at) || r; return r; } },
  dcrash: { name: 'Plane crash', icon: '✈️', help: 'A plane comes down where you click.', run: (c, at, k) => { const r = c.crash(0.9 + k * 0.7, Messages.PLANE_CRASHED, at); return r && { ...r, shake: 0.6 }; } },
  dmeteor: { name: 'Meteor', icon: '☄️', help: 'Flattens everything around where you click.', run: (c, at, k) => { const r = c.crash(1.8 + k * 1.6, null, at); return r && { ...r, shake: 1.2 }; } },
  dmeltdown: { name: 'Meltdown', icon: '☢️', help: 'Blows up a nuclear power station. Click one, or the nearest goes.', run: (c, at) => c.meltdown(at) },
};
for (const d of Object.values(DISASTERS)) Object.assign(d, { aim: true, size: 1, cost: 0 });

/** added to City */
export const disasters = {
  /** start one. Returns where it happened, or null if there was nothing for it to do */
  strike(id, at = null, k = 2) { this.hurtAt = this.age; return DISASTERS[id].run(this, at, clamp(Math.round(k) || 2, 1, 3)); },
  typhoon(at, k = 2) {
    const z = at || this.middle(); if (!z) return null; const a = Math.random() * 6.283, far = 20, v = 0.045; this.storm = { kind: 'typhoon', x: z.x - Math.cos(a) * far, y: z.y - Math.sin(a) * far, vx: Math.cos(a) * v, vy: Math.sin(a) * v, left: 620 + k * 180, k, r: 7 + k * 2.5 };
    this.inbox.push({ text: 'A typhoon is coming!', cls: 'bad', at: { x: Math.round(z.x), y: Math.round(z.y) } }); return { x: Math.round(z.x), y: Math.round(z.y), shake: 0.3 };
  },
  thunder(at, k = 2) { const z = at || this.middle(); if (!z) return null; this.storm = { kind: 'thunder', x: z.x, y: z.y, vx: 0, vy: 0, left: 160 + k * 160, k, r: 6 + k * 2 }; this.inbox.push({ text: 'A lightning storm has started', cls: 'bad', at: { x: Math.round(z.x), y: Math.round(z.y) } }); return { x: Math.round(z.x), y: Math.round(z.y) }; },
  middle() { const zs = this.zones(); if (!zs.length) return null; const z = zs[rnd(zs.length)]; return { x: z.cx, y: z.cy }; },
  stormStep() {
    const s = this.storm; if (!s) return; s.x += s.vx; s.y += s.vy; if (--s.left <= 0) { this.storm = null; return; }
    const spot = () => { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * s.r; return [Math.round(s.x + Math.cos(a) * d), Math.round(s.y + Math.sin(a) * d)]; };
    if (s.kind === 'thunder') { if (s.left % 34 === 0) { const [x, y] = spot(); if (this.map.testBounds(x, y)) { const v = this.value(x, y); this.bolt = { x, y, n: (this.bolt ? this.bolt.n : 0) + 1 }; if (v >= Tile.TREEBASE && !isWet(v) && v !== Tile.RADTILE && !this.map.getTile(x, y).isZone() && !(v >= Tile.ROADBASE && v <= Tile.LASTROAD)) this.map.setTo(x, y, ZoneUtils.randomFire()); } } return; }
    if (s.left % 4) return;
    for (let i = 0; i < 2 + s.k * 2; i++) {
      const [x, y] = spot(); if (!this.map.testBounds(x, y)) continue; const v = this.value(x, y), p = Math.random(), i2 = y * this.size + x;
      if (v >= Tile.TREEBASE && v < Tile.RUBBLE) { if (p < 0.5) this.map.setTile(x, y, Tile.DIRT, 0); }
      else if (v >= Tile.POWERBASE && v <= Tile.LASTPOWER && !isWet(v)) { if (p < 0.4) this.map.setTo(x, y, ZoneUtils.randomRubble()); }
      else if (v >= Tile.ROADBASE && v <= Tile.LASTROAD && !isWet(v)) { if (p < 0.03) this.map.setTo(x, y, ZoneUtils.randomRubble()); }
      else if (v >= Tile.RESBASE) { if (p < 0.012 * s.k) { const z = this.zoneAt(x, y); if (z) this.collapse(z); } }
      else if (v === Tile.DIRT && !this.hill[i2] && p < 0.25 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isWater(this.value(x + a, y + b)))) { this.map.setTile(x, y, Tile.FLOOD, 0); this.sim.disasterManager._floodCount = Math.max(this.sim.disasterManager._floodCount, 12); }
      if (this.deck.has(i2) && p < 0.004 * s.k) this.breakDeck(i2);
    }
  },
};
