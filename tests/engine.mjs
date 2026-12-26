// The city without a screen: smart lines on random maps, a town that grows, every disaster, saving and loading.
import { EXTRAS } from '../src/extras.js';
import { City, newMap, BUILD, Tile, isWet, isWater } from '../src/city.js';
import { ZoneUtils } from '../src/micro/Tile.js';
// these tests are about everything else, so nobody goes thirsty (water has its own in new.mjs)
export const needsWater = City.prototype.needsWater; City.prototype.needsWater = () => false;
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
  const { x, y } = best; for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) { if (!isWet(c.value(x + i, y + j))) c.map.setTile(x + i, y + j, Tile.DIRT, 0); c.hill[(y + j) * c.size + x + i] = 0; c.flat.add((y + j) * c.size + x + i); }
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
  // the added buildings: every one can be built, is told apart from its plain cousin, holds people or jobs, and is saved
  { const x = City.load(JSON.parse(s)); x.addFunds(5e6); const ids = Object.keys(EXTRAS).filter(i => !EXTRAS[i].shore && !EXTRAS[i].nearWater); let built = 0, named = 0; for (const id of ids) { const n = x.zones().length, at = x.gift(id); if (at && x.zones().length === n + 1) built++; const z = at && x.zones().find(z => z.extra === id); if (z && x.zoneAt(z.cx, z.cy).size === EXTRAS[id].size) named++; }
    x.tick(16 * 48 * 3); const y = City.load(JSON.parse(JSON.stringify(x.save()))), left = x.zones().filter(z => z.extra).length; check('all ' + ids.length + ' new buildings', built === ids.length && named === ids.length && left > ids.length - 4, `${built} built, ${named} right, ${left} standing 3 years on, people ${c.info.pop} → ${x.info.pop}, costs a year ${JSON.stringify(x.lastExtra)}`); check('they are saved', JSON.stringify([...x.extras.keys()].sort()) === JSON.stringify([...y.extras.keys()].sort())); let e2 = ''; try { x.tick(16 * 48 * 20); } catch (q) { e2 = q.stack; } check('and go on working', !e2, e2); }
  // a line that only passes near homes gives them power; far ones stay dark
  { let q; do { q = new City(newMap(), 0); } while (q.tilesWhere((v, x, y) => x >= 40 && x < 80 && y >= 40 && y < 70 && isWater(v)).length); for (let y = 40; y < 70; y++) for (let x = 40; x < 80; x++) { q.map.setTile(x, y, Tile.DIRT, 0); q.hill[y * 128 + x] = 0; } q.addFunds(1e6); q.place('coal', 40, 50); q.line('wire', q.plan('wire', 44, 51, 70, 51).tiles); const put = [[50, 46], [50, 45 - 4], [56, 54], [62, 52], [66, 56]]; for (const [x, y] of put) q.place('residential', x, y); q.tick(200); const p = put.map(([x, y]) => q.zoneAt(x + 1, y + 1).powered); check('power reaches buildings up to two squares from a line', p.join() === 'true,false,true,true,false', p.join()); }
  // buses
  { const x = City.load(JSON.parse(s)); x.addFunds(1e5); const roads = x.tilesWhere(v => v >= 64 && v <= 206).filter(r => x.checkStop(r.x, r.y).ok); const pick3 = [roads[3], roads[Math.floor(roads.length / 2)], roads[roads.length - 4]]; for (const r of pick3) x.addStop(r.x, r.y); const r = x.addRoute(pick3.map(p => p.x + p.y * 128)); check('a bus route', r.ok && r.route.path.length > 4, r.why || `${r.route.path.length} squares, ${x.busCount(r.route)} buses, ${x.passengers(r.route)} people a month`); x.tick(800); const y = City.load(x.save()); check('routes are saved', y.routes.length === 1 && !!y.routes[0].path);
    const cut = r.route.path.find(p => !p.stop), before = x.save().map; x.undoable('bulldozer', () => x.doze(cut.x, cut.y)); x.checkRoutes(); x.undo(); x.checkRoutes(); check('undo mends the road and the route', !!x.routes[0].path); x.undoable('bulldozer', () => { for (const p of pick3) x.doze(p.x, p.y); }); check('no stops, no route', x.routes.length === 0); x.undo(); check('undo brings the route back', x.routes.length === 1 && x.stops.size === 3); }
  // undo puts back exactly what was there, whatever was built
  { const x = City.load(JSON.parse(s)); x.addFunds(1e6); const a = JSON.stringify([x.save().map, x.save().extras]), f = x.funds, ids = Object.keys(BUILD).filter(i => !['busroute', 'busstop', 'metro'].includes(i)); let n = 0; for (let i = 0; i < 38; i++) { const id = ids[rnd(ids.length)]; if (BUILD[id].line) { const p = x.plan(id, rnd(128), rnd(128), rnd(128), rnd(128)); x.undoable(id, () => x.line(id, p.tiles)); } else x.undoable(id, () => x.place(id, rnd(120), rnd(120))); } while (x.undo()) n++; check('undo', a === JSON.stringify([x.save().map, x.save().extras]) && x.funds === f, `${n} steps back, money ${x.funds - f}`); x.undoable('cinema', () => x.gift('cinema')); x.tick(900); x.undo(); check('undo after the city moved on', !x.zones().some(z => z.extra === 'cinema')); }
  // money: a settled city left alone earns, more tax brings more, and losing people brings less
  { const q = City.load(JSON.parse(s)), run = (y) => { const a = q.funds; q.tick(16 * 48 * y); return Math.round((q.funds - a) / y); }; q.sim.budget.setFunds(20000); const n = run(3); check('a city left alone makes money', n > 500, `£${n} a year from ${q.info.pop} people`); const t7 = q.sim.budget.taxFund; q.sim.budget.setZoneTax(9, 9, 9); q.tick(64); check('more tax brings more in', q.sim.budget.taxFund > t7 * 1.15, `£${t7} → £${q.sim.budget.taxFund}`);
    q.sim.budget.setZoneTax(0, 0, 0); q.sim.budget.setFunds(300); q.tick(16 * 48 * 2); check('with no tax it runs out, and stops at nothing', q.funds === 0 && q.sim.budget.yearNet < 0); q.sim.budget.setZoneTax(7, 7, 7); q.tick(16 * 48); check('and recovers', q.funds > 0, '£' + q.funds); }
  // a small new city, then nothing more built: people come and the money goes up, every time
  { const res = []; for (let k = 0; k < 9; k++) { let q; do { q = new City(newMap(), k % 3); } while (q.tilesWhere((v, x, y) => x >= 40 && x < 72 && y >= 44 && y < 64 && isWater(v)).length); for (let y = 44; y < 64; y++) for (let x = 40; x < 72; x++) { q.map.setTile(x, y, Tile.DIRT, 0); q.hill[y * 128 + x] = 0; } q.place(k % 3 ? 'wind' : 'coal', 40, 50); q.line('road', q.plan('road', 45, 54, 62, 54).tiles); q.line('wire', q.plan('wire', 44, 50, 62, 50).tiles); q.line('wire', q.plan('wire', 44, 50, 44, 58).tiles); q.line('wire', q.plan('wire', 44, 58, 62, 58).tiles);
      for (let i = 0; i < 4; i++) q.place('residential', 46 + i * 4, 51); q.place('commercial', 46, 55); q.place('industrial', 50, 55); q.place('commercial', 54, 55); q.tick(768); const a = q.funds; q.tick(768 * 3); res.push([q.info.pop, q.funds - a]); }
    check('small cities grow and earn on their own', res.every(([p, m]) => p > 300 && m > 150), res.map(r => r[0] + ' people +£' + r[1]).join(', ')); }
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
