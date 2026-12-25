// The land. Every map is worked out from its kind and a number, for any square however far away, so the scenery past the
// edge is exactly the land you get when you buy it. Squares are counted from the corner of the city's first map.
import { Tile } from './micro/Tile.js';
import { GameMap } from './micro/map/GameMap.js';
import { Micro } from './micro/Micro.js';

export const MAPS = {
  river: { name: 'River valley', help: 'A winding river with hills either side.' },
  coast: { name: 'Coast', help: 'Beaches and open sea along one side.' },
  harbour: { name: 'Harbour', help: 'A river that opens into a wide bay.' },
  lakes: { name: 'Lakes', help: 'Woods and water, with room between.' },
  plains: { name: 'Open plains', help: 'Flat and easy. The most room to build.' },
  twin: { name: 'Two rivers', help: 'Two rivers meet in the middle.' },
  mountains: { name: 'Mountains', help: 'Valleys between high peaks. Dig tunnels to get through.' },
  island: { name: 'Island', help: 'One big island in the sea.' },
  islands: { name: 'Islands', help: 'Several islands. Bridges and metros join them up.' },
};
const EASY = ['river', 'coast', 'harbour', 'lakes', 'plains', 'twin'];
export const FIRST = 128, STEP = 32, BIGGEST = 256, LAND_PRICE = { 128: 10000, 160: 25000, 192: 50000, 224: 100000 };

const hash = (x, y, k) => { let h = Math.imul(x + 1013, 374761393) ^ Math.imul(y + 3119, 668265263) ^ Math.imul(k + 7, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 1911520717); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const noise = (x, y, s, k) => { x /= s; y /= s; const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(a, b, k) * (1 - u) + hash(a + 1, b, k) * u) * (1 - v) + (hash(a, b + 1, k) * (1 - u) + hash(a + 1, b + 1, k) * u) * v; };
const rough = (x, y, s, k) => noise(x, y, s, k) * 0.58 + noise(x, y, s / 2.1, k + 1) * 0.28 + noise(x, y, s / 4.6, k + 2) * 0.14;

/** what is at this square: { w: water, h: how high the hill is (0 flat), t: trees } */
export function land(world, x, y) {
  const k = (world.seed | 0) % 1e6 * 13, u = (x - 64) / 64, v = (y - 64) / 64; let w = false, hill = 0; const m = rough(x, y, 34, k + 40);
  const bend = (at, amp, s, j) => at + (noise(0, y, s, k + j) - 0.5) * amp * 2 + (noise(0, y, s / 3, k + j + 1) - 0.5) * amp * 0.35;
  switch (world.kind) {
    case 'river': { const c = bend(64, 26, 46, 1), d = Math.abs(x - c); w = d < 3.2 + noise(0, y, 17, k + 5) * 4.5; hill = d > 16 ? (m - 0.60) * 11 * Math.min(1, (d - 16) / 14) : 0; break; }
    case 'coast': { const c = 92 + (noise(x, 0, 30, k + 1) - 0.5) * 34 + (noise(x, 0, 9, k + 2) - 0.5) * 8; w = y > c || (y > c - 21 && Math.abs(x - 64 - (noise(y, 3, 12, k + 9) - 0.5) * 20 - (hash(1, 1, k) - 0.5) * 80) < (y - c + 34) * 0.09); hill = y < c - 26 ? (m - 0.62) * 11 : 0; break; }
    case 'harbour': { const c = bend(64, 16, 40, 1), g = Math.max(0, y - 52); w = Math.abs(x - c) < 3.4 + g * g * 0.012 + noise(x, y, 11, k + 6) * 3; hill = Math.abs(x - c) > 30 && y < 86 ? (m - 0.61) * 11 : 0; break; }
    case 'lakes': w = rough(x, y, 25, k + 1) < 0.355; hill = !w && rough(x, y, 25, k + 1) > 0.5 ? (m - 0.66) * 11 : 0; break;
    case 'plains': w = rough(x, y, 20, k + 1) < 0.215; hill = (m - 0.76) * 9; break;
    case 'twin': { const a = bend(64, 12, 40, 1), s = Math.max(0, 70 - y) * 0.62, n = noise(y, 0, 15, k + 5) * 3; w = Math.min(Math.abs(x - a - s), Math.abs(x - a + s)) < 2.8 + n + (y > 70 ? 2.2 : 0); hill = Math.abs(Math.abs(x - a) - s) > 13 ? (m - 0.62) * 11 : 0; break; }
    case 'mountains': { const c = bend(64, 30, 50, 1); w = Math.abs(x - c) < 2.4 + noise(0, y, 12, k + 5) * 2; const p = rough(x, y, 24, k + 60); hill = Math.abs(x - c) > 9 ? (p - 0.53) * 21 : 0; break; }
    case 'island': { const r = Math.hypot(u, v) + (rough(x, y, 26, k + 1) - 0.5) * 0.85; w = r > 0.9 && !(r > 1.35 && rough(x, y, 30, k + 9) > 0.62); hill = r < 0.62 ? (m - 0.64) * 12 : 0; break; }
    case 'islands': w = rough(x, y, 32, k + 1) < 0.475; hill = !w && rough(x, y, 32, k + 1) > 0.56 ? (m - 0.62) * 11 : 0; break;
    default: { // a city from before maps had names: carry on whatever is at its edge, and let it fade into woods and lakes
      const e = world.edge || '', a = Math.max(0, Math.min(127, x)), b = Math.max(0, Math.min(127, y)), d = Math.hypot(x - a, y - b), wide = Math.round(d * 0.35); let n = 0, c = 0; const side = x < 0 ? 2 : x > 127 ? 3 : y < 0 ? 0 : 1, p = side < 2 ? a : b;
      for (let i = -wide; i <= wide; i += Math.max(1, wide >> 1)) { c++; n += e[side * 128 + Math.max(0, Math.min(127, p + i))] === '1' ? 1 : -1; } const f = Math.exp(-d / 20); w = (n / Math.max(1, c)) * f + (0.37 - rough(x, y, 27, k + 1)) * 5 * (1 - f) > 0; hill = d > 6 ? (m - 0.62) * 10 : 0; }
  }
  if (w) return { w: true, h: 0, t: false };
  hill = hill > 0.12 ? Math.min(6, hill - 0.04 + noise(x, y, 4, k + 80) * 0.5 * Math.min(1, hill)) : 0;
  const wood = rough(x, y, 15, k + 20), t = hash(x, y, k + 90) < (world.kind === 'plains' ? 0.4 : 0.85) * Math.max(0, Math.min(1, (wood - 0.5) * 9)) * (hill > 2.6 ? 0.25 : 1) + (hill && hill < 2.4 ? 0.25 : 0.012);
  return { w: false, h: hill, t };
}
/** fill a map of this size. off: how far the first map's corner is from this one's */
export function lay(world, size, off = 0) {
  Micro.MAP_WIDTH = Micro.MAP_HEIGHT = size; const map = new GameMap(size, size), hill = new Float32Array(size * size); let dry = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const l = land(world, x - off, y - off); if (l.w) map.setTile(x, y, Tile.RIVER, 0); else { dry++; hill[y * size + x] = l.h; if (l.t) map.setTile(x, y, Tile.WOODS, Tile.BLBNBIT); } }
  map.isIsland = false; map.world = { ...world, off }; map.hill = hill; map.dry = dry / size / size; return map;
}
export function newMap(kind) {
  for (let i = 0; ; i++) { const k = MAPS[kind] ? kind : EASY[Math.floor(Math.random() * EASY.length)], m = lay({ kind: k, seed: 1 + Math.floor(Math.random() * 999999) }, FIRST); if (i > 25 || m.dry > (k === 'islands' ? 0.4 : k === 'island' ? 0.42 : 0.6) && m.dry < (k === 'plains' ? 1 : 0.95)) return m; }
}
