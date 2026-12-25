// Puts it together: the city, the 3D view, the controls and the buttons.
import { City, newMap, BUILD, DIFFICULTY, TXT, Messages, Tile, describe, isWater, isEmptyZone } from './city.js';
import { View } from './view.js';
import * as gifts from './gifts.js';
import { play, wake, sound, setSound } from './sound.js';
/* global VERSION */
const $ = (s) => document.querySelector(s), money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...kids); return e; };
const icon = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
const I = { pause: 'M6 4h4v16H6zM14 4h4v16h-4z', s1: 'M8 4l11 8-11 8z', s2: 'M3 5l9 7-9 7zM12 5l9 7-9 7z', s3: 'M1 6l7 6-7 6zM8 6l7 6-7 6zM15 6l7 6-7 6z', gift: 'M3 8h5.2A3 3 0 0 1 12 4.3 3 3 0 0 1 15.8 8H21v4H3zM4 13h7v8H4zM13 13h7v8h-7zM10.500 8a1.300 1.300 0 1 0-1.300-1.300zM13.500 8a1.300 1.300 0 1 1 1.300-1.300z', chart: 'M4 13h4v7H4zM10 8h4v12h-4zM16 4h4v16h-4z', gear: 'M10 2h4l.6 2.700 1.700.7L18.700 4l2.800 2.800-1.500 2.300.7 1.800 2.300.6v4l-2.700.6-.7 1.700 1.500 2.300-2.800 2.800-2.300-1.500-1.700.7L14 22h-4l-.6-2.700-1.700-.7L5.300 20l-2.800-2.800L4 15l-.7-1.800L1 12.500v-3l2.700-.6.7-1.700L2.500 5 5.300 2.500 7.700 4l1.700-.7zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z', hand: 'M12 2l3.500 4h-2.300v4.800H18V8.500l4 3.500-4 3.500v-2.300h-4.800V18h2.300L12 22l-3.500-4h2.300v-4.800H6v2.300L2 12l4-3.500v2.300h4.800V6H8.500z' };

const STEPS = [0, 8, 18, 80]; // simulation steps a second at each speed
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch {} } };
const opts = { day: 'auto', seasons: true, disasters: false, quality: 'auto', calm: matchMedia('(prefers-reduced-motion: reduce)').matches, ...(() => { try { return JSON.parse(store.get('os:opts')) || {}; } catch { return {}; } })() };

const game = { city: null, view: null, tool: null, started: false, playing: () => game.started && !document.querySelector('.modal'), stepsPerSecond: () => STEPS[game.city.speed] || STEPS[2],
  lookAt(x, y) { if (performance.now() - busyAt < 4000 && drag) return; game.view.look(x + 0.5, y + 0.5, Math.min(game.view.to.dist, 34)); },
  fireworks(n) { const c = centre(); for (let i = 0; i < n; i++) setTimeout(() => { game.view.fx.firework(c.x + (Math.random() - 0.5) * 16, 6 + Math.random() * 4, c.y + (Math.random() - 0.5) * 16); play('pop'); }, i * 260 + Math.random() * 150); } };
let drag = null, busyAt = 0, hover = null, acc = 0, lastMoney = 0, difficulty = 1;

/* ---------- start ---------- */
let view;
try { view = game.view = new View($('#c')); } catch (e) { console.error(e); $('#load').textContent = 'This browser can\'t show 3D. Turn on hardware acceleration in its settings, or try another browser.'; throw e; }
let saved = null;

/** what is behind the first screen: your saved city, or fresh land */
function preview() {
  try { if (saved) { use(City.load(saved)); $('#cont').hidden = false; $('#cont small').textContent = `${saved.name || 'My city'}, ${game.city.info.date}, ${money(game.city.funds)}`; } } catch (e) { console.warn('saved city', e); saved = null; }
  if (!saved) { $('#cont').hidden = true; use(new City(newMap(), 1)); }
  view.cam.dist = view.to.dist = 62; view.to.pitch = view.cam.pitch = 0.66;
}
function use(city) {
  game.city = city; view.setCity(city); city.sim.disasterManager.disastersEnabled = opts.disasters; const c = centre(); view.look(c.x + 0.5, c.y + 0.5); Object.assign(view.cam, { x: view.to.x, z: view.to.z }); lastMoney = city.funds; view.month = monthOf(); applyOpts(); ui(true); mapDue = 0;
}
function centre() { const z = game.city.zones(); if (z.length) return { x: z.reduce((a, b) => a + b.cx, 0) / z.length, y: z.reduce((a, b) => a + b.cy, 0) / z.length }; const S = game.city.size; let best = { n: -1 }; for (let y = 24; y < S - 24; y += 4) for (let x = 24; x < S - 24; x += 4) { let n = 0; for (let j = -10; j <= 10; j += 2) for (let i = -10; i <= 10; i += 2) { const v = game.city.value(x + i, y + j); n += v === 0 ? 2 : isWater(v) ? 0 : 1; } n -= Math.hypot(x - S / 2, y - S / 2) * 0.6; if (n > best.n) best = { x, y, n }; } return best; }
const monthOf = () => TXT.months.indexOf(String(game.city.info.date || '').slice(0, 3));
function begin(city) { if (city) use(city); steps.done = null; steps.off = false; game.started = true; document.body.classList.remove('menu'); $('#start').hidden = true; view.to.dist = 40; view.to.pitch = 0.86; setSpeed(2); ui(true); steps(); news(city ? 'Your city starts here' : 'Welcome back', 'good'); saveSoon = 5; }

/* ---------- every frame ---------- */
let last = 0, fps = 60, saveSoon = 30, mapDue = 0, uiDue = 0, frames = 0;
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden) { last = now; return; } const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
  if (game.started) {
    acc += dt * STEPS[game.city.speed]; const n = Math.min(30, Math.floor(acc)); acc = Math.min(1, acc - n);
    if (n > 0) { let msgs = []; try { msgs = game.city.tick(n); } catch (e) { console.error('simulation', e); if (!loop.told) { loop.told = true; news('Something went wrong in the city. It carries on, but save it to be safe.', 'bad'); } } for (const m of msgs) tell(m); view.month = monthOf(); }
    if ((saveSoon -= dt) <= 0) save();
  } else view.to.yaw += dt * 0.025;
  keys(dt); view.frame(dt, now);
  if ((uiDue -= dt) <= 0) { uiDue = 0.2; ui(); steps(); } if ((mapDue -= dt) <= 0) { mapDue = 1; minimap(); }
  fps += (1 / Math.max(dt, 0.004) - fps) * 0.04; frames++;
  if (opts.quality === 'auto' && frames > 240 && fps < 24 && view.quality > 0) { view.setQuality(view.quality - 1); frames = 60; fps = 40; }
}
function save() { saveSoon = 30; if (!game.started) return false; try { return store.set('os:city', JSON.stringify(game.city.save())); } catch (e) { console.warn('save', e); return false; } }
addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
addEventListener('resize', () => view.resize());

/* ---------- news ---------- */
const QUIET = new Set([Messages.WELCOME, Messages.WELCOMEBACK, Messages.EXPLOSION_REPORTED, Messages.BOND_PAYMENT_DUE]); const told = new Map();
function tell(m) {
  if (QUIET.has(m.message)) { if (m.message === Messages.EXPLOSION_REPORTED) play('boom'); return; }
  const bad = TXT.badMessages[m.message], t = bad || TXT.goodMessages[m.message] || TXT.neutralMessages[m.message]; if (!t) return;
  const now = performance.now(), wait = m.message === Messages.NO_MONEY ? 25000 : bad ? 9000 : 40000; if (now - (told.get(m.message) || -1e9) < wait) return; told.set(m.message, now);
  const text = m.message === Messages.NO_MONEY ? 'The city has run out of money' : String(t).trim().replace(/\s+!+$/, '!'); news(text, bad ? 'bad' : TXT.goodMessages[m.message] ? 'good' : '', m.data && m.data.x !== undefined ? m.data : null); if (bad) play('alert');
}
function news(text, cls = '', at = null) {
  const box = $('#news'), b = el('button', { className: cls, textContent: text, onclick() { if (at) view.look(at.x + 0.5, at.y + 0.5, 28); b.remove(); } }); if (at) b.title = 'Click to go there'; box.prepend(b); while (box.children.length > 4) box.lastChild.remove(); setTimeout(() => b.remove(), 9000);
}

/* ---------- the screen ---------- */
function buildUI() {
  const b = document.body, btn = (d, title, f, extra = {}) => el('button', { title, 'aria-label': title, onclick: f, ...extra }, icon(d));
  b.append(el('div', { id: 'top' },
    el('div', { id: 'stats', className: 'panel' }, el('div', { id: 'money' }, el('small', { textContent: 'Money' }), el('b')), el('div', {}, el('small', { textContent: 'People' }), el('b', { id: 'pop' })), el('div', { className: 'wide' }, el('small', { id: 'cls' }), el('b', { id: 'date' })),
      el('div', { title: 'What people want more of: homes (green), shops (blue), factories (yellow)' }, el('div', { id: 'rci' }, ...['#4fd36a', '#4a9bff', '#ffc93a'].map(c => { const i = el('i'); i.style.setProperty('--c', c); return i; })))),
    el('div', { className: 'panel bar', id: 'speed' }, ...[['pause', 'Pause (Space)'], ['s1', 'Slow'], ['s2', 'Normal'], ['s3', 'Fast']].map(([k, t], i) => btn(I[k], t, () => setSpeed(i)))),
    el('div', { className: 'gap' }),
    el('div', { className: 'panel bar' }, btn(I.chart, 'Money and city report', () => budget()), btn(I.gear, 'Settings', () => settings()), btn(I.gift, 'Gift actions', () => gifts.open(), { id: 'giftBtn' }))));
  $('#giftBtn').append(el('span', { textContent: 'Gifts' }));
  const tb = (id, name, cost, img) => el('button', { 'data-id': id, title: BUILD[id] ? BUILD[id].name + ': ' + BUILD[id].help : 'Look around: drag to move, click something to see what it is', onclick() { setTool(id === 'hand' ? null : game.tool === id ? null : id); } }, img, name, el('em', { textContent: cost }));
  const short = { coal: 'Coal power', nuclear: 'Nuclear', police: 'Police', fire: 'Fire', wire: 'Power line', port: 'Sea port' }, order = ['residential', 'commercial', 'industrial', 0, 'road', 'wire', 'rail', 0, 'coal', 'nuclear', 0, 'park', 'police', 'fire', 'hospital', 'school', 0, 'stadium', 'port', 'airport'];
  b.append(el('div', { id: 'tools', className: 'panel', role: 'toolbar', 'aria-label': 'Build' }, tb('hand', 'Look', '', icon(I.hand)), tb('bulldozer', 'Bulldoze', '$1', icon('M3 6h8l3 6h2v6H3zM5 8v4h6.500l-2-4zM18 9h2v7l2 2v2h-4zM3 19h13v2H3z')), el('hr'), ...order.map(id => id ? tb(id, short[id] || BUILD[id].name, money(BUILD[id].cost), el('img', { alt: '' })) : el('hr'))));
  $('#tools').addEventListener('wheel', (e) => { $('#tools').scrollLeft += e.deltaY + e.deltaX; }, { passive: true });
  b.append(el('div', { id: 'news', 'aria-live': 'polite' }), el('div', { id: 'tip', hidden: true }), el('div', { id: 'info', className: 'panel', hidden: true }),
    el('div', { id: 'map', className: 'panel' }, el('canvas', { width: 128, height: 128 }), el('select', { 'aria-label': 'Map shows', onchange() { mapDue = 0; } }, ...[['city', 'City map'], ['power', 'Power'], ['populationDensityMap', 'Crowding'], ['trafficDensityMap', 'Traffic'], ['pollutionDensityMap', 'Pollution'], ['crimeRateMap', 'Crime'], ['landValueMap', 'Land value'], ['policeStationEffectMap', 'Police cover'], ['fireStationEffectMap', 'Fire cover']].map(([v, t]) => new Option(t, v)))),
    el('div', { id: 'steps', className: 'panel', hidden: true }));
  const mc = $('#map canvas'), go = (e) => { const r = mc.getBoundingClientRect(); view.look((e.clientX - r.left) / r.width * game.city.size, (e.clientY - r.top) / r.height * game.city.size); }; mc.onpointerdown = (e) => { mc.setPointerCapture(e.pointerId); go(e); }; mc.onpointermove = (e) => { if (e.buttons) go(e); };
  const seg = el('div', { className: 'seg', role: 'group', 'aria-label': 'Difficulty' }, ...DIFFICULTY.map((d, i) => el('button', { className: i === difficulty ? 'on' : '', onclick(e) { difficulty = i; [...seg.children].forEach((c, k) => c.classList.toggle('on', k === i)); } }, d.name, el('small', { textContent: money(d.money) }))));
  b.append(el('div', { id: 'start' }, el('h1', {}, 'Optimum', el('span', { textContent: 'Sim' })), el('p', { textContent: 'Build a city. Your viewers\' gifts can pay for it, or knock it down.' }),
    el('div', { className: 'col' }, el('button', { className: 'btn go', id: 'cont', hidden: true, onclick() { wake(); begin(); } }, 'Carry on', el('small')),
      el('button', { className: 'btn', id: 'new', onclick() { wake(); if (saved && !confirmNew.ok) return confirmNew(); begin(new City(saved ? newMap() : game.city.map, difficulty)); } }, 'New city', el('small', { textContent: 'On the land you choose' })), seg,
      el('button', { className: 'btn', onclick() { if (saved) { saved = null; confirmNew.ok = true; $('#cont').hidden = true; } use(new City(newMap(), 1)); } }, 'Different land'),
      el('button', { className: 'btn', onclick() { wake(); gifts.open(); } }, 'Gift actions')),
    el('footer', { innerHTML: `Version ${VERSION}. Free software, no warranty. <a href="SOURCE.txt" target="_blank" rel="noopener">Source code and credits</a>` })));
}
function confirmNew() { modal('Start a new city?', el('p', { textContent: 'Your saved city will be replaced once the new one saves itself. To keep it, carry on with it first and use Settings, Save to a file.' }), [['Keep my city'], ['Start a new city', () => { confirmNew.ok = true; saved = null; $('#cont').hidden = true; use(new City(newMap(), 1)); }]]); }
function setSpeed(s) { game.city.speed = s; game.city.sim.speed = Math.max(1, Math.min(4, s)); if (s) setSpeed.last = s; [...$('#speed').children].forEach((c, i) => c.classList.toggle('on', i === s)); }
const compact = (n) => n >= 1e7 ? '$' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M' : money(n);
function ui(force) {
  const c = game.city; if (!c || (!game.started && !force)) return; const i = c.info, m = $('#money'); if (c.funds !== lastMoney || force) { m.lastChild.textContent = compact(c.funds); if (c.funds !== lastMoney) { m.className = c.funds > lastMoney ? 'up' : 'down'; clearTimeout(ui.t); ui.t = setTimeout(() => { m.className = ''; }, 900); } lastMoney = c.funds; for (const b of $('#tools').querySelectorAll('[data-id]')) if (BUILD[b.dataset.id]) b.classList.toggle('poor', BUILD[b.dataset.id].cost > c.funds); }
  $('#pop').textContent = (i.pop || 0).toLocaleString('en-US'); $('#date').textContent = i.date; $('#cls').textContent = String(i.cls || '').replace(/^(.)(.*)$/, (_, a, b) => a + b.toLowerCase());
  [i.res / 2000, i.com / 1500, i.ind / 1500].forEach((v, k) => { v = Math.max(-1, Math.min(1, v || 0)); const s = $('#rci').children[k].style; s.setProperty('--t', (v > 0 ? 50 - v * 50 : 50) + '%'); s.setProperty('--h', Math.max(3, Math.abs(v) * 50) + '%'); });
}
/** the first things to do, ticked off as they get done */
function steps() {
  const box = $('#steps'); if (!game.started || steps.off) { box.hidden = true; return; } const z = game.city.zones(), has = (t) => z.some(q => t(describe(q.value).kind, q));
  const road = game.city.sim.census.roadTotal > 0, list = [['Build a power station', has(k => k === 'coal' || k === 'nuclear')], ['Mark land for homes, shops and factories', has(k => k === 'residential') && has(k => k === 'commercial') && has(k => k === 'industrial')], ['Join them to the power station with a power line', has((k, q) => /residential|commercial|industrial/.test(k) && q.powered)], ['Put a road beside them', road && z.length > 1], ['Reach 500 people', (game.city.info.pop || 0) >= 500]];
  steps.done = steps.done || new Set(); list.forEach((l, i) => { if (l[1]) steps.done.add(i); l[1] = steps.done.has(i); });
  if (list.every(l => l[1])) { steps.off = true; if (steps.seen) news('Your city is up and running', 'good'); return; } const k = list.map(l => +l[1]).join(''); if (k === steps.k && !box.hidden) return; steps.k = k; steps.seen = true; box.hidden = false; const now = list.findIndex(l => !l[1]);
  box.replaceChildren(el('b', { textContent: 'Getting started' }), el('button', { textContent: '✕', title: 'Hide', onclick() { steps.off = true; box.hidden = true; } }), el('ol', {}, ...list.map(([t, d], i) => el('li', { className: d ? 'done' : i === now ? 'now' : '', textContent: t }))));
}
function minimap() {
  if (!game.started) return; const cv = $('#map canvas'), S = game.city.size, g = cv.getContext('2d'); if (cv.width !== S) cv.width = cv.height = S; const im = g.createImageData(S, S), d = im.data, kind = $('#map select').value, c = game.city, bm = c.sim.blockMaps[kind], max = kind.includes('Effect') ? 1000 : kind === 'populationDensityMap' ? 300 : 250;
  for (let i = 0; i < S * S; i++) { const t = c.map.data[i], v = t.getValue(); let q = isWater(v) ? [38, 98, 140] : v === Tile.DIRT ? [128, 178, 92] : v < Tile.RUBBLE ? [84, 142, 74] : v < Tile.FLOOD ? [140, 128, 116] : v < Tile.RADTILE ? [80, 150, 200] : v === Tile.RADTILE ? [170, 255, 60] : v < Tile.ROADBASE ? [255, 110, 30] : v <= Tile.LASTROAD ? [60, 62, 70] : v <= Tile.LASTPOWER ? [235, 200, 90] : v <= Tile.LASTRAIL ? [120, 90, 70] : v < Tile.COMBASE ? [96, 214, 112] : v < Tile.INDBASE ? [90, 160, 255] : v < Tile.PORTBASE ? [250, 200, 70] : [235, 120, 200];
    if (kind === 'power') { const p = t.isConductive() ? (t.isPowered() || v >= Tile.POWERBASE && v <= Tile.LASTPOWER && c.sim.powerManager.powerGridMap.worldGet(i % S, i / S | 0) ? [255, 214, 74] : [214, 40, 80]) : null; q = p || q.map(x => x * 0.35); }
    else if (bm) { const k = Math.min(1, bm.worldGet(i % S, i / S | 0) / max); q = q.map((x, n) => x * 0.4 * (1 - k) + [255, 45, 149][n] * k); }
    d[i * 4] = q[0]; d[i * 4 + 1] = q[1]; d[i * 4 + 2] = q[2]; d[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); g.strokeStyle = '#fff'; g.lineWidth = 1.5; const a = view.pick(0, 0), b = view.pick(innerWidth, 0), e = view.pick(innerWidth, innerHeight), f = view.pick(0, innerHeight), pts = a && b && e && f && view.cam.pitch > 0.45 ? [a, b, e, f] : null; if (pts) { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x, p.z)); g.closePath(); g.stroke(); } else { g.beginPath(); g.arc(view.cam.x, view.cam.z, 7, 0, 7); g.stroke(); }
}

/* ---------- windows ---------- */
function modal(title, body, buttons = [['Done']]) {
  closeModal(); const m = el('div', { className: 'modal', role: 'dialog', 'aria-label': title, onpointerdown(e) { if (e.target === m) closeModal(); } }, el('div', {}, el('h2', { textContent: title }), body, el('div', { className: 'row end' }, ...buttons.map(([t, f], i) => el('button', { className: 'btn' + (i === buttons.length - 1 ? ' go' : ''), textContent: t, onclick() { closeModal(); f && f(); } }))))); document.body.append(m); m.querySelector('.row.end .btn:last-child').focus(); return m;
}
function closeModal() { document.querySelector('.modal')?.remove(); }
function budget() {
  const B = game.city.sim.budget, i = game.city.info, box = el('div'), draw = () => {
    const g = el('div', { className: 'grid' }), slide = (name, v, max, text, set) => { const o = el('span', { textContent: text(v) }); g.append(el('span', { textContent: name }), el('input', { type: 'range', min: 0, max, value: v, 'aria-label': name, oninput() { set(+this.value); o.textContent = text(+this.value); } }), o); };
    const h = el('div', { className: 'grid' }), pay = (name, key, cost) => { const f = B[key + 'MaintenanceBudget'], o = el('span', { textContent: money(f * B[key + 'Percent']) }); h.append(el('span', { textContent: name }), el('input', { type: 'range', min: 0, max: 100, value: Math.round(B[key + 'Percent'] * 100), 'aria-label': name, oninput() { B[key + 'Percent'] = this.value / 100; B.updateFundEffects(); o.textContent = money(f * B[key + 'Percent']); } }), o); };
    slide('Homes', B.resTaxRate, 20, v => v + '%', v => B.setZoneTax(v, B.comTaxRate, B.indTaxRate)); slide('Shops', B.comTaxRate, 20, v => v + '%', v => B.setZoneTax(B.resTaxRate, v, B.indTaxRate)); slide('Factories', B.indTaxRate, 20, v => v + '%', v => B.setZoneTax(B.resTaxRate, B.comTaxRate, v));
    pay('Roads and rail', 'road'); pay('Fire stations', 'fire'); pay('Police', 'police'); pay('Water', 'water'); pay('Schools and hospitals', 'education');
    const dl = el('div', { className: 'grid' }); for (const [n, v, good] of [['Happiness', i.happiness, 1], ['Crime', i.crime / 2.5, 0], ['Pollution', i.pollution / 2.5, 0], ['Traffic', i.traffic / 2.4, 0], ['Health', i.health / 2, 1], ['Education', i.education / 2, 1]]) { const p = Math.max(0, Math.min(100, v || 0)); dl.append(el('span', { textContent: n }), el('i', { style: `height:8px;border-radius:4px;background:linear-gradient(90deg,${(good ? p > 45 : p < 45) ? '#7dffa2' : '#ff4d6d'} ${p}%,rgba(255,255,255,.13) ${p}%)` }), el('span', { textContent: Math.round(p) + '%' })); }
    const net = B.taxFund - (B.roadSpend + B.fireSpend + B.policeSpend + B.waterSpend + B.educationSpend) - B.getBondAnnualPayment();
    box.replaceChildren(el('p', { textContent: `Last year: ${money(B.taxFund)} in taxes, ${net >= 0 ? money(net) + ' more' : money(-net) + ' less'} than was spent. Taxes come in once a year.` }), el('h3', { textContent: 'Taxes' }), g, el('h3', { textContent: 'Spending each year' }), h, el('h3', { textContent: 'Loans' }), el('p', { textContent: B.bondDebt ? `You owe ${money(B.bondDebt)}. Interest is ${money(B.getBondAnnualPayment())} a year.` : 'You owe nothing. Loans cost 7% interest a year.' }),
      el('div', { className: 'row' }, el('button', { className: 'btn', textContent: 'Borrow $5,000', disabled: B.bondDebt + 5000 > B.MAX_BOND_DEBT, onclick() { B.issueBond(5000); play('coin'); draw(); } }), el('button', { className: 'btn', textContent: 'Pay back $5,000', disabled: !B.bondDebt || !B.totalFunds, onclick() { B.repayBond(5000); draw(); } })), el('h3', { textContent: 'How the city is doing' }), dl);
  }; draw(); modal('City report', box);
}
function applyOpts() { view.dayMode = opts.day; view.seasons = opts.seasons; view.calm = opts.calm; if (opts.quality !== 'auto' && view.quality !== +opts.quality) view.setQuality(+opts.quality); if (game.city) game.city.sim.disasterManager.disastersEnabled = opts.disasters; }
function settings() {
  const put = () => { store.set('os:opts', JSON.stringify(opts)); applyOpts(); }, s = el('div', { className: 'set' }), sel = (t, k, list) => s.append(el('span', { textContent: t }), el('select', { 'aria-label': t, onchange() { opts[k] = this.value; if (k === 'quality' && this.value === 'auto') { view.setQuality(2); frames = 0; fps = 60; } put(); } }, ...list.map(([v, n]) => new Option(n, v, false, String(opts[k]) === v)))), chk = (t, small, on, f) => s.append(el('span', {}, t, small ? el('small', { textContent: small }) : ''), el('input', { type: 'checkbox', checked: on, 'aria-label': t, onchange() { f(this.checked); } }));
  const name = el('input', { type: 'text', value: game.city.name, maxLength: 30, 'aria-label': 'City name', style: 'padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:#0b0622;color:#fff;font:inherit;width:190px', oninput() { game.city.name = this.value.trim() || 'My city'; } }); s.append(el('span', { textContent: 'City name' }), name);
  sel('Day and night', 'day', [['auto', 'Changes'], ['day', 'Always day'], ['night', 'Always night']]); sel('Picture', 'quality', [['auto', 'Automatic'], ['2', 'Best'], ['1', 'Medium'], ['0', 'Fastest']]);
  chk('Seasons', 'Autumn leaves and winter snow.', opts.seasons, v => { opts.seasons = v; put(); }); chk('Random disasters', 'They can also happen by themselves, not only from gifts.', opts.disasters, v => { opts.disasters = v; put(); }); chk('Sound', '', sound.on, v => { wake(); setSound(v); }); chk('Less movement', 'No screen shake.', opts.calm, v => { opts.calm = v; put(); });
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, async onchange() { try { const c = City.load(JSON.parse(await this.files[0].text())); closeModal(); use(c); setSpeed(2); news('City opened', 'good'); } catch (e) { msg.textContent = 'That file isn\'t an Optimum Sim city.'; } this.value = ''; } }), msg = el('p');
  modal('Settings', el('div', {}, s, el('h3', { textContent: 'Your city' }), el('p', { textContent: 'It saves itself in this browser every half minute.' }), el('div', { className: 'row' }, el('button', { className: 'btn', textContent: 'Save to a file', onclick() { const u = URL.createObjectURL(new Blob([JSON.stringify(game.city.save())], { type: 'application/json' })); el('a', { href: u, download: (game.city.name.replace(/[^\p{L}\p{N} _-]/gu, '') || 'city') + '.json' }).click(); setTimeout(() => URL.revokeObjectURL(u), 9000); } }), el('button', { className: 'btn', textContent: 'Open a file', onclick: () => file.click() }), file, el('button', { className: 'btn', textContent: 'Main menu', onclick() { const ok = save(); if (!ok) { msg.textContent = 'This browser wouldn\'t save the city. Use Save to a file first.'; return; } location.reload(); } })), msg,
    el('h3', { textContent: 'Controls' }), el('p', { textContent: 'Drag to move, right-drag to turn, wheel to zoom. W A S D or the arrow keys move, Q and E turn. While building, hold the middle button (or Space) and drag to move. Esc puts the tool away. On a phone, use two fingers to move, turn and zoom.' })));
}

/* ---------- building ---------- */
function setTool(id) { game.tool = id; drag = null; view.ghost.hide(); $('#tip').hidden = true; $('#info').hidden = true; for (const b of $('#tools').querySelectorAll('[data-id]')) { const on = b.dataset.id === (id || 'hand'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } $('#c').style.cursor = id ? 'crosshair' : 'grab'; if (id && hover) preview3(); }
const corner = (b, t) => ({ x: Math.floor(t.x - (b.size - 1) / 2), y: Math.floor(t.z - (b.size - 1) / 2) });
const PINK = 0xff2d95, OK = 0xffffff, BAD = 0xff3355, KEEP = 0x5fd0ff, WATER = 0xffd34a;
/** the places an area tool would fill between where the drag began and where it is now */
function area(id, a, b) {
  const B = BUILD[id], s = B.size, out = [], n = (d) => Math.sign(d) * Math.floor(Math.abs(d) / s); const nx = n(b.x - a.x), ny = n(b.y - a.y);
  for (let j = 0; j <= Math.abs(ny) && j < 60; j++) for (let i = 0; i <= Math.abs(nx) && i < 60; i++) out.push({ x: a.x + i * s * (Math.sign(nx) || 1), y: a.y + j * s * (Math.sign(ny) || 1) }); return out;
}
function preview3() {
  const id = game.tool, B = BUILD[id]; if (!id || !hover) return view.ghost.hide(); const c = game.city, cells = []; let text = '', bad = false, cost = 0;
  if (B.line) {
    const at = { x: Math.floor(hover.x), y: Math.floor(hover.z) };
    if (drag && drag.tool) { const p = drag.plan = c.plan(id, drag.a.x, drag.a.y, at.x, at.y); for (const t of p.tiles) cells.push({ x: t.x, y: t.y, c: p.cost > c.funds ? BAD : t.have ? KEEP : t.water || t.cross ? WATER : OK }); const n = p.tiles.filter(t => !t.have).length; text = !p.tiles.length ? 'No way through' : !p.reached ? `${money(p.cost)}, as close as it can get` : n ? money(p.cost) : 'Already joined'; bad = p.cost > c.funds || !p.tiles.length; if (p.cost > c.funds) text = `${money(p.cost)}: not enough money`; }
    else { const z = c.zoneAt(at.x, at.y); if (z) for (let j = 0; j < z.size; j++) for (let i = 0; i < z.size; i++) cells.push({ x: z.x + i, y: z.y + j, c: KEEP }); else cells.push({ ...at, c: KEEP }); text = z ? 'Drag from here' : 'Drag to where it should end'; }
  } else {
    const at = corner(B, hover), list = drag && drag.tool && B.area ? area(id, drag.a, at) : [at]; let n = 0;
    for (const p of list) { const r = c.check(id, p.x, p.y); let ok = r.ok || r.why === 'Not enough money'; if (ok) { cost += r.cost; n++; } if (ok && cost > c.funds) { ok = false; bad = true; text = 'Not enough money'; } if (!r.ok && list.length === 1) { bad = true; text = r.why || ''; }
      const z = id === 'bulldozer' && c.zoneAt(p.x, p.y); if (z && list.length === 1) { for (let j = 0; j < z.size; j++) for (let i = 0; i < z.size; i++) cells.push({ x: z.x + i, y: z.y + j, c: BAD }); } else for (let j = 0; j < B.size; j++) for (let i = 0; i < B.size; i++) cells.push({ x: p.x + i, y: p.y + j, c: id === 'bulldozer' ? (ok ? BAD : 0x777788) : ok ? OK : BAD }); }
    if (!text) text = id === 'bulldozer' ? '' : money(cost) + (n > 1 ? ` for ${n}` : '');
  }
  view.ghost.show(cells); const t = $('#tip'); t.hidden = !text; t.textContent = text; t.classList.toggle('bad', bad); t.style.left = Math.min(innerWidth - t.offsetWidth - 26, hover.px) + 'px'; t.style.top = Math.min(innerHeight - 60, hover.py) + 'px';
}
function apply() {
  const id = game.tool, B = BUILD[id], c = game.city; if (!hover || !id) return;
  if (B.line) { const p = drag.plan || c.plan(id, drag.a.x, drag.a.y, Math.floor(hover.x), Math.floor(hover.z)); if (!p.tiles.length) return play('no'); if (p.cost > c.funds) { news('Not enough money for that', 'bad'); return play('no'); } const r = c.line(id, p.tiles); if (r.built) { play('build'); for (const t of p.tiles) if (!t.have) view.fx.dust(t.x + 0.5, t.y + 0.5, 2); } else if (r.why) play('no'); return; }
  const at = corner(B, hover), list = B.area ? area(id, drag.a, at) : [at]; let n = 0, why = ''; const hit = new Set();
  for (const p of list) { if (id === 'bulldozer') { const z = c.zoneAt(p.x, p.y); if (z) { const k = z.cx + z.cy * 999; if (hit.has(k)) continue; hit.add(k); } if (hit.size && !z && list.length > 1 && c.value(p.x, p.y) >= Tile.RUBBLE && c.value(p.x, p.y) <= Tile.LASTRUBBLE && inRubble(hit, p)) continue; } const r = c.place(id, p.x, p.y); if (r.ok) { n++; for (let k = 0; k < B.size; k++) view.fx.dust(p.x + B.size / 2, p.y + B.size / 2, 6); } else { why = r.why; if (why === 'Not enough money') break; } }
  if (n) play(id === 'bulldozer' ? 'break' : 'build'); else if (why || id !== 'bulldozer') { play('no'); if (why) news(why, 'bad'); }
}
const inRubble = (hit, p) => [...hit].some(k => { const y = Math.floor(k / 999), x = k % 999; return p.x >= x - 1 && p.x <= x + 4 && p.y >= y - 1 && p.y <= y + 4; });
function inspect(px, py) {
  const g = view.pick(px, py), box = $('#info'); if (!g) return; const x = Math.floor(g.x), y = Math.floor(g.z), c = game.city, v = c.value(x, y); if (v < 0) { box.hidden = true; return; } const z = c.zoneAt(x, y), bm = c.sim.blockMaps, q = (m, s, l) => l[Math.max(0, Math.min(l.length - 1, bm[m].worldGet(x, y) >> s))];
  const d = z && describe(z.value), n = z ? BUILD[d.kind].name + (isEmptyZone(z.value) ? ' (nobody yet)' : '') : isWater(v) ? 'Water' : v === Tile.DIRT ? 'Grass' : v < Tile.RUBBLE ? 'Trees' : v < Tile.FLOOD ? 'Rubble' : v < Tile.RADTILE ? 'Flood water' : v === Tile.RADTILE ? 'Radiation' : v < Tile.ROADBASE ? 'Fire' : v <= Tile.LASTROAD ? 'Road' : v <= Tile.LASTPOWER ? 'Power line' : v <= Tile.LASTRAIL ? 'Railway' : v === Tile.FOUNTAIN ? 'Park' : 'Building';
  const rows = [['Land value', q('landValueMap', 6, ['Low', 'Fair', 'Good', 'High'])], ['Crime', q('crimeRateMap', 6, ['Safe', 'Some', 'High', 'Dangerous'])], ['Pollution', q('pollutionDensityMap', 6, ['None', 'Some', 'High', 'Very high'])]]; if (z) rows.unshift(['Power', z.powered ? 'Yes' : 'No power']); if (z && d.level !== undefined && !c.sim.traffic.findPerimeterRoad({ x: z.cx, y: z.cy })) rows.splice(1, 0, ['Road', 'Not beside one']);
  box.replaceChildren(el('b', { textContent: n }), el('dl', {}, ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]))); box.hidden = false; box.style.left = Math.max(110, Math.min(innerWidth - 110, px)) + 'px'; box.style.top = Math.max(190, py) + 'px'; clearTimeout(inspect.t); inspect.t = setTimeout(() => { box.hidden = true; }, 5000);
}

/* ---------- mouse, touch and keys ---------- */
const cv = $('#c'), touches = new Map(), held = new Set(); let pinch = null, spaceAt = 0;
const where = (e) => { const g = view.pick(e.clientX, e.clientY); return g ? { ...g, px: e.clientX, py: e.clientY } : null; };
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  wake(); cv.focus({ preventScroll: true }); if (!game.started) return; busyAt = performance.now(); try { cv.setPointerCapture(e.pointerId); } catch {} $('#info').hidden = true;
  if (e.pointerType === 'touch') { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size === 2) { drag = null; view.ghost.hide(); $('#tip').hidden = true; pinch = null; return; } if (touches.size > 2) return; }
  hover = where(e); const pan = e.button === 1 || held.has('Space') || (e.button === 0 && !game.tool), turn = e.button === 2;
  if (drag && drag.tool && turn) { drag = null; preview3(); return; }
  if (pan || turn) { drag = { pan: !turn, turn, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, grab: hover }; if (pan) cv.style.cursor = 'grabbing'; return; }
  if (!hover) return; const B = BUILD[game.tool]; drag = { tool: true, a: B.line ? { x: Math.floor(hover.x), y: Math.floor(hover.z) } : corner(B, hover) }; preview3();
});
cv.addEventListener('pointermove', (e) => {
  if (!game.started) return;
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size >= 2) { const [a, b] = [...touches.values()], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), r: Math.atan2(b.y - a.y, b.x - a.x) }; if (pinch) { pan(m.x - pinch.x, m.y - pinch.y); view.to.dist *= Math.max(0.8, Math.min(1.25, pinch.d / Math.max(20, m.d))); let r = m.r - pinch.r; r = Math.atan2(Math.sin(r), Math.cos(r)); view.to.yaw += r; } pinch = m; return; } }
  if (drag && (drag.pan || drag.turn)) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) drag.moved = true; if (drag.moved) { if (drag.turn) { view.to.yaw -= dx * 0.006; view.to.pitch += dy * 0.005; } else pan(dx, dy); } return; }
  const old = hover; hover = where(e); if (!game.tool || !hover) return; const f = (h) => h ? Math.floor(h.x * 2) + ',' + Math.floor(h.z * 2) : ''; if (f(old) !== f(hover)) preview3(); else { const t = $('#tip'); t.style.left = Math.min(innerWidth - t.offsetWidth - 26, hover.px) + 'px'; t.style.top = Math.min(innerHeight - 60, hover.py) + 'px'; }
});
const up = (e, cancel) => {
  if (e.pointerType === 'touch') { const n = touches.size; touches.delete(e.pointerId); if (n > 1) { pinch = null; drag = null; return; } }
  const d = drag; if (!game.started || !d) return; if (d.pan || d.turn) { drag = null; cv.style.cursor = game.tool ? 'crosshair' : 'grab'; if (!d.moved && !cancel) { if (d.turn) setTool(null); else if (e.button === 0 && !game.tool) inspect(e.clientX, e.clientY); } return; }
  hover = where(e) || hover; if (!cancel) { if (BUILD[game.tool].line) preview3(); apply(); } drag = null; if (e.pointerType === 'touch') { hover = null; view.ghost.hide(); $('#tip').hidden = true; } else preview3();
};
cv.addEventListener('pointerup', (e) => up(e, false)); cv.addEventListener('pointercancel', (e) => up(e, true));
cv.addEventListener('pointerleave', () => { if (!drag) { hover = null; view.ghost.hide(); $('#tip').hidden = true; } });
cv.addEventListener('wheel', (e) => { e.preventDefault(); if (!game.started) return; const k = Math.exp(Math.max(-80, Math.min(80, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0022), g = view.pick(e.clientX, e.clientY), t = view.to, old = t.dist; t.dist = Math.max(9, Math.min(150, t.dist * k)); if (g && k < 1) { const f = 1 - t.dist / old; t.x += (g.x - t.x) * f; t.z += (g.z - t.z) * f; } }, { passive: false });
function pan(dx, dy) { const t = view.to, k = t.dist * 2 * Math.tan(view.camera.fov * Math.PI / 360) / innerHeight, a = -dx * k, b = -dy * k / Math.sin(t.pitch), c = Math.cos(t.yaw), s = Math.sin(t.yaw); t.x += a * c + b * s; t.z += -a * s + b * c; }
function keys(dt) { if (!held.size || !game.started) return; const h = (...k) => k.some(x => held.has(x)), s = innerHeight * 0.9 * dt, x = (h('KeyA', 'ArrowLeft') ? 1 : 0) - (h('KeyD', 'ArrowRight') ? 1 : 0), y = (h('KeyW', 'ArrowUp') ? 1 : 0) - (h('KeyS', 'ArrowDown') ? 1 : 0); if (x || y) pan(x * s, y * s); if (h('KeyQ')) view.to.yaw -= dt * 1.6; if (h('KeyE')) view.to.yaw += dt * 1.6; if (h('Equal', 'NumpadAdd')) view.to.dist *= Math.exp(-dt * 1.4); if (h('Minus', 'NumpadSubtract')) view.to.dist *= Math.exp(dt * 1.4); }
addEventListener('keydown', (e) => {
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return; wake();
  if (e.key === 'Escape') { if (document.querySelector('.modal')) return closeModal(); if (drag) { drag = null; preview3(); } else setTool(null); return; }
  if (!game.started || document.querySelector('.modal')) return; if (e.code === 'Space' && e.target.tagName === 'BUTTON') e.target.blur(); if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.code === 'Space' && !e.repeat) spaceAt = performance.now(); held.add(e.code); if (/^Digit[1-3]$/.test(e.code)) setSpeed(+e.code[5]);
});
addEventListener('keyup', (e) => { held.delete(e.code); if (e.code === 'Space' && game.started && !document.querySelector('.modal') && performance.now() - spaceAt < 300 && !drag && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) setSpeed(game.city.speed ? 0 : setSpeed.last || 2); });
addEventListener('blur', () => held.clear());
try { const s = store.get('os:city'); if (s) saved = JSON.parse(s); } catch {}
window.__sim = game; // for the tests
buildUI(); preview();
$('#load').remove(); requestAnimationFrame(loop); gifts.start(game);
setTimeout(() => { const t = view.thumbs(Object.keys(BUILD).filter(k => k !== 'bulldozer')); for (const [k, u] of Object.entries(t)) $(`#tools [data-id=${k}] img`).src = u; }, 30);
setTool(null);
