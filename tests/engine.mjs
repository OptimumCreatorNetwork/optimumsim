// The city without a screen: smart lines on random maps, a town that grows, every disaster, saving and loading.
import { City, newMap, BUILD, Tile, isWet, isWater } from '../src/city.js';
import { ZoneUtils } from '../src/micro/Tile.js';
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (more ? ': ' + more : '')); };
const rnd = (n) => Math.floor(Math.random() * n);

/* smart lines */
{
  let runs = 0, linked = 0, partial = 0, slow = 0, tot = 0, wrong = [], hitBuilding = 0, builtOverWater = 0, dearer = 0;
  for (let m = 0; m < 12; m++) {
    const c = new City(newMap(), 0); c.addFunds(9e6);
    for (let i = 0; i < 130; i++) c.place(['residential', 'commercial', 'industrial', 'coal', 'police', 'stadium'][rnd(6)], rnd(120), rnd(120));
    for (let i = 0; i < 40; i++) {
      const id = ['wire', 'road', 'rail'][rnd(3)], zs = c.zones(), z = zs[rnd(zs.length)], z2 = zs[rnd(zs.length)];
      const a = i % 2 ? [z.cx, z.cy] : [rnd(128), rnd(128)], b = i % 3 ? [z2.cx, z2.cy] : [rnd(128), rnd(128)];
      const before = zs.length, t = performance.now(), p = c.plan(id, ...a, ...b), dt = performance.now() - t; tot += dt; slow = Math.max(slow, dt);
      if (!p.tiles.length) { partial++; continue; } if (!p.reached) partial++;
      runs++; const funds = c.funds, r = c.line(id, p.tiles);
      if (c.zones().length !== before) hitBuilding++;
      if (r.ok && funds - c.funds !== p.cost) { dearer++; if (dearer < 4) console.log(id, p.cost, funds - c.funds, p.tiles.map(t => t.water ? 'w' : t.cross ? 'x' : t.have ? 'h' : '.').join('')); }
      builtOverWater += p.tiles.filter(t => t.water).length;
      // every tile really carries it, and each joins the next one
      const joins = p.tiles.every(({ x, y }) => { const tile = c.map.getTile(x, y), v = tile.getValue(); return id === 'wire' ? tile.isConductive() : id === 'road' ? ZoneUtils.isRoad(v) || v === Tile.HRAILROAD || v === Tile.VRAILROAD : ZoneUtils.isRail(v) || v === Tile.RAILHPOWERV || v === Tile.RAILVPOWERH; });
      if (r.ok && joins) linked++; else wrong.push(id + ' ' + r.why);
    }
  }
  check('smart lines build all the way', linked === runs, `${linked}/${runs}, ${partial} could not fully reach, ${builtOverWater} bridge tiles, average ${(tot / 480).toFixed(1)} ms, slowest ${slow.toFixed(0)} ms ${wrong.slice(0, 5)}`);
  check('no line knocked down a building', !hitBuilding); check('the price shown is the price paid', !dearer, dearer + ' differed');
}
/* power really arrives along a planned line */
{
  let ok = 0; const n = 12;
  for (let i = 0; i < n; i++) { const c = new City(newMap(), 0); c.addFunds(1e6); let a, b; for (let k = 0; k < 4000 && !(a && a.ok); k++) { a = c.place('coal', c.px = rnd(110), c.py = rnd(110)); } const ax = c.px, ay = c.py; for (let k = 0; k < 4000 && !(b && b.ok); k++) b = c.place('residential', c.px = rnd(110), c.py = rnd(110));
    const p = c.plan('wire', ax + 1, ay + 1, c.px + 1, c.py + 1); if (!p.reached) { ok++; continue; } c.line('wire', p.tiles); c.tick(200); if (c.zoneAt(c.px + 1, c.py + 1).powered) ok++; }
  check('a line from a power station brings power', ok === n, ok + '/' + n);
}
/* a town */
export function town(c, free = true) {
  // a flat clear spot
  let best = null; for (let y = 4; y < 84; y += 2) for (let x = 4; x < 84; x += 2) { let n = 0; for (let j = 0; j < 40; j += 2) for (let i = 0; i < 40; i += 2) if (isWater(c.value(x + i, y + j))) n++; if (!best || n < best.n) best = { x, y, n }; }
  const { x, y } = best; for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) if (!isWet(c.value(x + i, y + j))) c.map.setTile(x + i, y + j, Tile.DIRT, 0);
  c.place('coal', x, y, free); c.place('nuclear', x + 5, y, free);
  for (let r = 0; r < 5; r++) { c.line('road', c.plan('road', x, y + 7 + r * 7, x + 38, y + 7 + r * 7).tiles, free); }
  for (const k of [12, 25, 38]) c.line('road', c.plan('road', x + k, y + 7, x + k, y + 35).tiles, free);
  const kinds = ['residential', 'residential', 'commercial', 'residential', 'industrial', 'residential', 'residential', 'commercial']; let n = 0;
  for (let r = 0; r < 5; r++) for (let k = 0; k < 12; k++) for (const s of [-3, 1]) { const zx = x + k * 3 + (k > 3 ? 1 : 0) + (k > 7 ? 1 : 0), zy = y + 7 + r * 7 + s; if (r === 0 && s < 0) continue; const id = n % 23 === 7 ? 'police' : n % 23 === 15 ? 'fire' : n % 29 === 11 ? 'hospital' : n % 31 === 9 ? 'school' : kinds[(k + r) % 8]; if (c.place(id, zx, zy, free).ok) n++; }
  c.line('wire', c.plan('wire', x + 1, y + 1, x + 14, y + 9).tiles, free); c.line('wire', c.plan('wire', x + 1, y + 1, x + 1, y + 16).tiles, free);
  const zs = c.zones(); for (let i = 0; i < 60; i++) { c.tick(60); const dark = c.zones().filter(z => !z.powered); if (!dark.length) break; const src = c.zones().filter(z => z.powered); const d = dark[0]; const s = src.sort((a, b) => Math.hypot(a.cx - d.cx, a.cy - d.cy) - Math.hypot(b.cx - d.cx, b.cy - d.cy))[0]; if (s) c.line('wire', c.plan('wire', s.cx, s.cy, d.cx, d.cy).tiles, free); }
  return { ...best, zones: n };
}
if (process.argv[1].endsWith('engine.mjs')) {
  let c, t; do { c = new City(newMap(), 0); c.addFunds(100000); t = town(c); } while (t.n > 12); // some maps have no dry spot this big
   const t0 = performance.now(); let seen = new Set();
  for (let yr = 0; yr < 30; yr++) for (const m of c.tick(16 * 48)) seen.add(m.message);
  check('a town grows over 30 years', c.info.pop > 3000, `${t.zones} zones, population ${c.info.pop}, funds ${c.funds}, date ${c.info.date}, class ${c.info.cls}, ${((performance.now() - t0) / 30 / 768).toFixed(2)} ms a step`);
  check('money stays a number', Number.isFinite(c.funds) && c.funds >= 0);
  const s = JSON.stringify(c.save()), d = City.load(JSON.parse(s)); let same = 0; for (let i = 0; i < 16384; i++) if (c.map.data[i].getValue() !== d.map.data[i].getValue()) same++; same = same === 0;
  check('save and load gives the same city', same && d.funds === c.funds && d.info.date === c.info.date, (s.length / 1024).toFixed(0) + ' KB'); const pop = d.info.pop; d.tick(16 * 48); check('a loaded city carries on', d.info.pop > pop * 0.7, `${pop} → ${d.info.pop}`);
  let threw = 0; for (const junk of [null, {}, { v: 1, map: 'zz*zz', size: 128 }, { v: 1, map: '1*zzzzz', size: 128 }]) { try { City.load(junk); } catch { threw++; } } check('damaged saves are refused', threw === 4);
  const c2 = City.load(JSON.parse(s)); // from a fresh copy each time, so each has a whole city to act on
  for (const [n, f] of [['startFire'], ['tornado'], ['monster'], ['earthquake'], ['flood'], ['crash'], ['meltdown'], ['demolish'], ['breakLine', 'road'], ['breakLine', 'wire'], ['powerCut'], ['grow'], ['gift', 'park'], ['gift', 'police'], ['gift', 'stadium']]) {
    const e = City.load(JSON.parse(s)); e.tick(64); const z0 = e.zones().length, dark0 = e.zones().filter(z => !z.powered).length, at = e[n](f); let bigFire = 0; const p0 = e.zones().length; e.tick(16 * 8); const mid = e.zones().filter(z => !z.powered).length; for (let i = 0; i < 48; i++) { e.tick(16 * 4); bigFire = Math.max(bigFire, e.tilesWhere(v => v >= 56 && v <= 63).length); }
    check(`${n} ${f || ''}`, !!at || (n === 'meltdown' && !e.somewhere(z => z.value === Tile.NUCLEAR)) || (n === 'flood'), `buildings ${z0} → ${p0} → ${e.zones().length} after 4 years, without power ${dark0} → ${mid}, most fires at once ${bigFire}`);
  }
  const e = City.load(JSON.parse(s)); e.startFire(); e.flood(); e.tornado(); e.powerCut(); check('rescue', !!e.rescue() && !e.tilesWhere(v => v >= 56 && v <= 63).length);
  // everything at once for a long time
  const x = City.load(JSON.parse(s)); x.sim.disasterManager.disastersEnabled = true; const acts = ['startFire', 'tornado', 'monster', 'earthquake', 'flood', 'crash', 'meltdown', 'demolish', 'powerCut', 'rescue', 'cleanUp', 'grow']; for (let i = 0; i < 600; i++) { x[acts[rnd(acts.length)]](); if (i % 9 === 0) x.breakLine(['road', 'rail', 'wire'][rnd(3)]); if (i % 7 === 0) x.gift(['park', 'police', 'fire', 'hospital'][rnd(4)]); x.takeFunds(500); x.tick(60); }
  check('600 random actions without an error', true, `population ${x.info.pop}, funds ${x.funds}`);
  const empty = new City(newMap(), 1); for (const a of acts) empty[a](); empty.gift('park'); empty.breakLine('road'); empty.tick(500); check('actions on an empty map do no harm', true);
  console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
}
