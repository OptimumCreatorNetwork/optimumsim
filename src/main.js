// Puts it together: the city, the 3D view, the controls and the buttons.
import { City, newMap, MAPS, BIGGEST, CREWS, MOST, DISASTERS, BUILD, DIFFICULTY, BUS_COLOURS, BUS_COST, TXT, Messages, Tile, describe, isWater, isEmptyZone } from './city.js';
import { View } from './view.js';
import { problems } from './advice.js';
import { cloud, session, fetchCity, putCity } from './cloud.js';
import * as gifts from './gifts.js';
import { play, wake, sound, setSound } from './sound.js';
/* global VERSION */
const $ = (s) => document.querySelector(s), money = (n) => '£' + Math.round(n).toLocaleString('en-GB');
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...kids); return e; };
const icon = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
const I = { pause: 'M6 4h4v16H6zM14 4h4v16h-4z', s1: 'M8 4l11 8-11 8z', s2: 'M3 5l9 7-9 7zM12 5l9 7-9 7z', s3: 'M1 6l7 6-7 6zM8 6l7 6-7 6zM15 6l7 6-7 6z', gift: 'M3 8h5.2A3 3 0 0 1 12 4.3 3 3 0 0 1 15.8 8H21v4H3zM4 13h7v8H4zM13 13h7v8h-7zM10.500 8a1.300 1.300 0 1 0-1.300-1.300zM13.500 8a1.300 1.300 0 1 1 1.300-1.300z', chart: 'M4 13h4v7H4zM10 8h4v12h-4zM16 4h4v16h-4z', gear: 'M10 2h4l.6 2.700 1.700.7L18.700 4l2.800 2.800-1.500 2.300.7 1.800 2.300.6v4l-2.700.6-.7 1.700 1.500 2.300-2.800 2.800-2.300-1.500-1.700.7L14 22h-4l-.6-2.700-1.700-.7L5.300 20l-2.800-2.800L4 15l-.7-1.800L1 12.500v-3l2.700-.6.7-1.700L2.500 5 5.300 2.500 7.700 4l1.700-.7zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z', undo: 'M9 5V1L2 8l7 7v-4.500c5 0 8.500 1.500 11 5-1-5-4-10-11-10.500z', homes: 'M12 3l10 9h-3v9h-5v-6h-4v6H5v-9H2z', buildings: 'M3 21V8l7-3v16zM12 21V3h9v18zM14 6v2h2V6zM17.500 6v2h2V6zM14 10v2h2v-2zM17.500 10v2h2v-2zM14 14v2h2v-2zM17.500 14v2h2v-2zM5 11v2h2v-2zM5 15v2h2v-2z', services: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', workmen: 'M12 3a7 7 0 0 1 7 7v2h2v3H3v-3h2v-2a7 7 0 0 1 5-6.700V9h4V3.300A7 7 0 0 0 12 3zM7 17h10a5 5 0 0 1-10 0z', disasters: 'M4 4h16l-2 3H7zM6 8.500h13l-2 3H8.500zM9 13h8l-2 3h-4zM11 17.500h4L12 22z', bell: 'M12 2a6 6 0 0 1 6 6v5l2 3v1H4v-1l2-3V8a6 6 0 0 1 6-6zM9.500 18.500h5a2.500 2.500 0 0 1-5 0z', land: 'M3 3h7v2H6.400l4 4L9 10.400l-4-4V10H3zM21 21h-7v-2h3.600l-4-4L15 13.600l4 4V14h2z', utilities: 'M13 2L4 14h6l-1.500 8L19 9h-7z', transport: 'M5 3h14a2 2 0 0 1 2 2v12h-2v3h-3v-3H8v3H5v-3H3V5a2 2 0 0 1 2-2zM5 6v6h14V6zM6 14v1.500h3V14zM15 14v1.500h3V14z', cloud: 'M7 19a5 5 0 0 1-.6-9.960A6 6 0 0 1 18 10.100 4.500 4.500 0 0 1 17.500 19z', hand: 'M12 2l3.500 4h-2.300v4.800H18V8.500l4 3.500-4 3.500v-2.300h-4.800V18h2.300L12 22l-3.500-4h2.300v-4.800H6v2.300L2 12l4-3.500v2.300h4.800V6H8.500z' };

/** the tabs along the bottom, and what is in each. A plain word is a small heading */
const TABS = [
  ['homes', 'Homes', ['residential', 'bungalow', 'cottage', 'terrace', 'villa', 'eco', 'flats', 'tower', 'skyscraper', 'estate', 'riverside']],
  ['buildings', 'Buildings', ['=Shops and food', 'commercial', 'cornershop', 'supermarket', 'mall', 'retailpark', 'cafe', 'restaurant', 'takeaway', 'pub', 'bank', 'petrol', 'hotel', '=Fun', 'cinema', 'arcade', 'gym', 'pool', 'museum', 'themepark', 'zoo', 'golf', 'stadium', 'arena', '=Landmarks', 'palace', 'castle', 'cathedral', 'parliament', 'grandmuseum', 'ruins', 'observatory', 'monument', '=Work', 'industrial', 'garage', 'farm', 'techpark', 'office', 'warehouse', 'carfactory', 'business']],
  ['services', 'Services', ['police', 'fire', 'hospital', 'bighospital', 'clinic', 'dentist', 'school', 'academy', 'library', 'university', 'postoffice', 'townhall', 'church', 'park', 'playground', 'garden', 'botanical']],
  ['utilities', 'Utilities', ['=Power', 'wire', 'coal', 'nuclear', 'wind', 'solar', '=Water', 'pipe', 'pump', 'watertower', '=Waste', 'recycling']],
  ['transport', 'Transport', ['road', 'stonebridge', 'steelbridge', 'suspension', 'miniround', 'roundabout', 'motorway', 'busstop', 'busroute', 'busstation', 'busdepot', 'carpark', 'multistorey', 'metroline', 'metro', 'rail', 'station', 'port', 'dock', 'cruise', 'airport', 'intairport']],
  ['workmen', 'Workmen', []],
  ['disasters', 'Disasters', Object.keys(DISASTERS)],
];
const SHORT = { residential: 'Homes (grow)', commercial: 'Shops (grow)', industrial: 'Factories', coal: 'Coal power', nuclear: 'Nuclear', police: 'Police', fire: 'Fire', terrace: 'Terraces', office: 'Offices', mall: 'Shopping centre', intairport: 'Int. airport', bighospital: 'Gen. hospital', botanical: 'Botanical', warehouse: 'Warehouse', metro: 'Metro station', multistorey: 'Multi-storey', miniround: 'Mini roundabout', suspension: 'Suspension', grandmuseum: 'Grand museum' };
const thing = (id) => BUILD[id] || DISASTERS[id]; let force = 2, digging = false, turn = -1;
const STEPS = [0, 8, 18, 80]; // simulation steps a second at each speed
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch {} } };
const opts = { day: 'auto', seasons: true, disasters: false, quality: 'auto', real: true, people: 'normal', bikes: 'normal', traffic: 'normal', web: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, ...(() => { try { return JSON.parse(store.get('os:opts')) || {}; } catch { return {}; } })() };

const game = { city: null, view: null, tool: null, started: false, playing: () => game.started && !document.querySelector('.modal'), stepsPerSecond: () => STEPS[game.city.speed] || STEPS[2],
  get force() { return force; }, lookAt(x, y) { if (performance.now() - busyAt < 4000 && drag) return; game.view.look(x + 0.5, y + 0.5, Math.min(game.view.to.dist, 34)); },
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
  if (log && !game.started) log.length = 0; game.city = city; force = force || 2; view.setCity(city); city.sim.disasterManager.disastersEnabled = opts.disasters; const c = centre(); view.look(c.x + 0.5, c.y + 0.5); Object.assign(view.cam, { x: view.to.x, z: view.to.z }); lastMoney = city.funds; view.month = monthOf(); applyOpts(); ui(true); mapDue = 0; route.stops = []; routePanel();
}
function centre() { const z = game.city.zones(); if (z.length) return { x: z.reduce((a, b) => a + b.cx, 0) / z.length, y: z.reduce((a, b) => a + b.cy, 0) / z.length }; const S = game.city.size; let best = { n: -1 }; for (let y = 24; y < S - 24; y += 4) for (let x = 24; x < S - 24; x += 4) { let n = 0; for (let j = -10; j <= 10; j += 2) for (let i = -10; i <= 10; i += 2) { const v = game.city.value(x + i, y + j); n += v === 0 ? 2 : isWater(v) ? 0 : 1; } n -= Math.hypot(x - S / 2, y - S / 2) * 0.6; if (n > best.n) best = { x, y, n }; } return best; }
const monthOf = () => TXT.months.indexOf(String(game.city.info.date || '').slice(0, 3));
/* ---------- where the city is kept ---------- */
let who = '', meta = { rev: 0, dirty: false }, putting = false, putSoon = 45, choice = null, ready = Promise.resolve();
const cityKey = () => who ? 'os:city:u' + who : 'os:city', metaKey = () => 'os:meta:u' + who;
const readMeta = () => { try { const m = JSON.parse(store.get(metaKey())); if (m && Number.isInteger(m.rev)) return { rev: m.rev, dirty: !!m.dirty, sent: String(m.sent || '') }; } catch {} return { rev: 0, dirty: false }; };
const keepMeta = () => { if (who) store.set(metaKey(), JSON.stringify(meta)); };
const brief = () => ({ name: game.city.name, date: game.city.info.date || '', people: game.city.info.pop || 0, money: game.city.funds });
/** find out who is signed in, and get their newest city */
function account() {
  ready = (async () => {
    await session(); cloudUi(); if (cloud.state === 'offline' || !cloud.on) { if (who && cloud.state === 'none') who = ''; return; }
    const id = cloud.user ? String(cloud.user.id) : '', was = who; who = id; id ? store.set('os:user', id) : store.del('os:user'); if (game.started) return;
    let mine = null; try { mine = JSON.parse(store.get(cityKey())); } catch {} meta = id ? readMeta() : { rev: 0, dirty: false };
    // a save sent as the page closed never heard back: if the newest one there is ours, all is well
    if (meta.sent) { if (cloud.server && cloud.server.info && cloud.server.info.id === meta.sent) meta.rev = cloud.server.rev; else meta.dirty = true; meta.sent = ''; keepMeta(); }
    if (id && !mine && !cloud.server) { try { mine = JSON.parse(store.get('os:city')); } catch {} if (mine) { store.set(cityKey(), JSON.stringify(mine)); meta = { rev: 0, dirty: true }; keepMeta(); } } // a city begun before signing in comes along
    if (id && cloud.server && opts.web) {
      if (mine && meta.dirty && cloud.server.rev !== meta.rev) choice = cloud.server;                       // both changed: the player chooses
      else if (!mine || cloud.server.rev !== meta.rev) { const c = await fetchCity(); if (game.started) return; if (c) { try { City.load(c.city); mine = c.city; store.set(cityKey(), JSON.stringify(mine)); meta = { rev: c.rev, dirty: false }; keepMeta(); } catch (e) { console.warn('website city', e); } } }
    }
    if (JSON.stringify(mine) !== JSON.stringify(saved) || was !== id) { saved = mine; confirmNew.ok = false; preview(); }
  })().catch(e => console.warn('account', e)).finally(cloudUi);
}
async function toWebsite(o = {}) {
  if (!who || !cloud.on || !opts.web || putting || !game.started || choice && !o.force) return; putting = true; putSoon = 60; meta.dirty = false; meta.sent = Math.random().toString(36).slice(2, 12); keepMeta(); const text = JSON.stringify(game.city.save());
  if (!o.leaving) { cloud.busy = true; cloudUi(); } const r = await putCity(text, { ...brief(), id: meta.sent }, meta.rev, o); putting = false; meta.sent = ''; cloud.busy = false;
  if (r.rev) { meta.rev = r.rev; choice = null; } else { meta.dirty = true; if (r.newer) { choice = r.newer; choose(); } } keepMeta(); cloudUi();
}
/** the same city was played in two places: ask which one to keep */
function choose() {
  const s = choice, i = s.info || {}, line = (t, a) => el('p', {}, el('b', { textContent: t }), el('br'), a), when = new Date(s.saved * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }), b = game.city ? brief() : {};
  modal('Which city do you want?', el('div', {}, el('p', { textContent: 'Your city was also played somewhere else. Only one can be kept.' }), line('On the website', `${i.name || 'City'}, ${i.date || ''}, ${Number(i.people || 0).toLocaleString('en-GB')} people, saved ${when}`), line('On this computer', `${b.name}, ${b.date}, ${Number(b.people || 0).toLocaleString('en-GB')} people`)), [
    ['Keep this computer\'s', () => { choice = null; if (!game.started) begin(); toWebsite({ force: true }); }],
    ['Use the website\'s', async () => { const c = await fetchCity(); if (!c) return news('Couldn\'t get it from the website. Try again in a moment.', 'bad'); try { const n = City.load(c.city); choice = null; meta = { rev: c.rev, dirty: false }; keepMeta(); store.set(cityKey(), JSON.stringify(c.city)); game.started ? (use(n), setSpeed(2)) : begin(n, true); cloudUi(); } catch { news('That city couldn\'t be opened', 'bad'); } }]]);
}
const cloudText = () => !cloud.on && cloud.state !== 'offline' ? 'Saved in this browser' : cloud.busy ? 'Saving to the website…' : cloud.state === 'checking' ? 'Checking your account…' : cloud.state === 'offline' ? 'Can\'t reach the website. Saved in this browser for now' : !cloud.user ? 'Sign in to the website to save your city to your account' : !opts.web ? 'Saving to the website is off' : cloud.state === 'newer' ? 'Click to choose which city to keep. Saved in this browser until then' : cloud.at ? `Saved to your account at ${new Date(cloud.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Your city will be saved to your account';
function cloudUi() {
  const b = $('#cloud'); if (b) { b.hidden = cloud.state === 'none'; b.title = cloudText(); b.setAttribute('aria-label', b.title); b.className = cloud.busy ? 'busy' : !cloud.user || !opts.web ? 'off' : cloud.state === 'offline' || cloud.state === 'newer' ? 'bad' : 'ok'; }
  const s = $('#who'); if (s) { s.replaceChildren(); if (cloud.user) s.append(`Signed in as ${cloud.user.name}. Your city saves to the website.`); else if (cloud.state === 'out' && cloud.login) s.append(el('a', { href: cloud.login, target: '_top', textContent: 'Sign in' }), ' to save your city to the website and carry on anywhere.'); }
  const t = $('#cloudLine'); if (t) t.textContent = cloudText() + '.';
}
function begin(city, keep) { if (city) use(city); steps.done = null; steps.off = false; game.started = true; document.body.classList.remove('menu'); $('#start').hidden = true; view.to.dist = 40; view.to.pitch = 0.86; setSpeed(2); ui(true); steps(); if (game.city.newToWater) thirst(); news(city && !keep ? 'Your city starts here' : 'Welcome back', 'good'); saveSoon = 5; putSoon = keep ? 60 : 12; if (city && !keep) saved = null; tray(null); }

/** told once, when a city from before there was water is opened */
function thirst() { const c = game.city; c.newToWater = false; if (!c.thirsty.size) c.waterNow(); if (!c.thirsty.size) return; modal('Your city needs water now', el('div', {}, el('p', { textContent: 'Every building needs water as well as power. Nothing gets knocked down, but buildings without water stop growing until they have some.' }), el('p', { textContent: 'Build a water pump beside a river or the sea, or a water tower anywhere. Then lay water pipes past your buildings: a pipe serves everything within two squares. You\'ll find them all in Utilities.' })), [['Later'], ['Show me', () => { tray('utilities'); setTool('pump'); }]]); }

/* ---------- every frame ---------- */
let bellDue = 2, routeTick = false, crewTick = false, last = 0, fps = 60, saveSoon = 30, mapDue = 0, uiDue = 0, frames = 0;
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden) { last = now; return; } const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
  if (game.started) {
    acc += dt * STEPS[game.city.speed]; const n = Math.min(30, Math.floor(acc)); acc = Math.min(1, acc - n);
    if (n > 0) { let msgs = []; try { msgs = game.city.tick(n); } catch (e) { console.error('simulation', e); if (!loop.told) { loop.told = true; news('Something went wrong in the city. It carries on, but save it to be safe.', 'bad'); } } for (const m of msgs) tell(m); if (game.city.fixed && game.city.fixed.n !== loop.fixed) { loop.fixed = game.city.fixed.n; view.fx.dust(game.city.fixed.x + 0.5, game.city.fixed.y + 0.5, 7); } view.month = monthOf(); }
    if (who && (putSoon -= dt) <= 0) { putSoon = 60; toWebsite(); }
    if ((saveSoon -= dt) <= 0) save();
  } else view.to.yaw += dt * 0.025;
  keys(dt); view.frame(dt, now);
  if ((uiDue -= dt) <= 0) { uiDue = 0.2; ui(); steps(); if (!$('#routes').hidden && !route.stops.length && (routeTick = !routeTick)) routePanel(); if (tray.id === 'workmen' && !$('#tray').hidden && (crewTick = !crewTick)) crewRows(); } if ((mapDue -= dt) <= 0) { mapDue = 1; minimap(); heat(); if (game.started && --bellDue <= 0) { bellDue = 4; bell(); } }
  fps += (1 / Math.max(dt, 0.004) - fps) * 0.04; frames++;
  if (opts.quality === 'auto' && frames > 240 && fps < 24 && view.quality > 0) { view.setQuality(view.quality - 1); frames = 60; fps = 40; }
}
/** how many problems you haven't marked as read. One that goes away is forgotten, so if it comes back it counts again */
function bell() { const c = game.city, read = c.read || (c.read = new Set()), l = problems(c).filter(p => p.bad > 2), now = new Set(l.map(p => p.id)); for (const k of [...read]) if (!now.has(k)) read.delete(k); const n = l.filter(p => !read.has(p.id)).length, e = $('#bell b'); e.textContent = n; e.hidden = !n; return l; }
function save() { saveSoon = 30; if (!game.started) return false; try { if (who) { meta.dirty = true; keepMeta(); } return store.set(cityKey(), JSON.stringify(game.city.save())); } catch (e) { console.warn('save', e); return false; } }
const leave = () => { if (save() && who) toWebsite({ leaving: true }); };
addEventListener('pagehide', leave); document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
addEventListener('resize', () => view.resize());

/* ---------- news ---------- */
const QUIET = new Set([Messages.WELCOME, Messages.WELCOMEBACK, Messages.EXPLOSION_REPORTED, Messages.BOND_PAYMENT_DUE]); const told = new Map();
function tell(m) {
  if (m.text) { news(m.text, m.cls || '', m.at || null); if (m.cls === 'bad') play('alert'); return; }
  if (QUIET.has(m.message)) { if (m.message === Messages.EXPLOSION_REPORTED) play('boom'); return; }
  const bad = TXT.badMessages[m.message], t = bad || TXT.goodMessages[m.message] || TXT.neutralMessages[m.message]; if (!t) return;
  const now = performance.now(), wait = m.message === Messages.NO_MONEY ? 25000 : bad ? 9000 : 40000; if (now - (told.get(m.message) || -1e9) < wait) return; told.set(m.message, now);
  if (m.message === Messages.ACHIEVEMENT_UNLOCKED && m.data && m.data.name) { news(`Achievement: ${m.data.name}. ${m.data.desc}`, 'good', null, () => newsBook('done')); return play('good'); }
  const text = m.message === Messages.NO_MONEY ? 'The city has run out of money' : String(t).trim().replace(/\s+!+$/, '!'); news(text, bad ? 'bad' : TXT.goodMessages[m.message] ? 'good' : '', m.data && m.data.x !== undefined ? m.data : null, m.message === Messages.HEAVY_TRAFFIC || m.message === Messages.TRAFFIC_JAMS || m.message === Messages.HIGH_CRIME || m.message === Messages.HIGH_POLLUTION || !(m.data && m.data.x !== undefined) && bad ? () => newsBook('now') : null); if (bad) play('alert');
}
var log = []; // every message, newest first
function news(text, cls = '', at = null, open = null) {
  if (game.started) { log.unshift({ text, cls, at: at && { x: at.x, y: at.y }, when: game.city.info.date, of: game.city }); if (log.length > 80) log.pop(); }
  const box = $('#news'), b = el('button', { className: cls, textContent: text, onclick() { if (at) view.look(at.x + 0.5, at.y + 0.5, 28); else if (open) open(); b.remove(); } }); b.title = at ? 'Click to go there' : open ? 'Click for more' : ''; box.prepend(b); while (box.children.length > 4) box.lastChild.remove(); setTimeout(() => b.remove(), 9000);
}

/** the city news: what is wrong now, every message so far, and achievements */
function newsBook(tab = 'now') {
  const c = game.city, box = el('div', { className: 'book' }), go = (at) => { closeModal(); view.look(at.x + 0.5, at.y + 0.5, 30); }, tabs = el('div', { className: 'seg', role: 'tablist' }), names = { now: 'Problems', all: 'Messages', done: 'Achievements' };
  const show = (t) => {
    tab = t; [...tabs.children].forEach(b => { const on = b.dataset.t === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    if (t === 'now') { const l = problems(c), fresh = bell().some(p => !c.read.has(p.id)); box.replaceChildren(...(l.length ? [...(fresh ? [el('div', { className: 'row read' }, el('button', { className: 'btn go', textContent: 'Mark as read', title: 'Clear the number on the bell. It comes back when there is a new problem', onclick() { for (const p of problems(c)) if (p.bad > 2) c.read.add(p.id); bell(); play('tick'); show('now'); } }))] : []), ...l.map(p => el('div', { className: 'item' + (p.bad > 2 && !c.read.has(p.id) ? ' bad' : '') }, el('span', {}, el('b', { textContent: p.title }), el('small', { textContent: p.help })), p.map || p.at ? el('button', { className: 'btn', textContent: 'Show me', onclick() { closeModal(); if (p.map) showMap(p.map); if (p.at) view.look(p.at.x + 0.5, p.at.y + 0.5, p.map ? 42 : 26); } }) : ''))] : [el('p', { textContent: 'Nothing is wrong. Well done.' })])); }
    else if (t === 'all') { const l = log.filter(m => m.of === c || m.of.name === c.name); box.replaceChildren(...(l.length ? l.map(m => el('div', { className: 'item ' + m.cls }, el('span', {}, el('b', { textContent: m.text }), el('small', { textContent: m.when })), m.at ? el('button', { className: 'btn', textContent: 'Go there', onclick: () => go(m.at) }) : '')) : [el('p', { textContent: 'No messages yet.' })])); }
    else { const l = c.sim.achievements.getAll().sort((a, b) => b.unlocked - a.unlocked), n = l.filter(a => a.unlocked).length; box.replaceChildren(el('p', { textContent: `${n} of ${l.length} so far.` }), ...l.map(a => el('div', { className: 'item ' + (a.unlocked ? 'good' : 'off') }, el('i', { textContent: a.unlocked ? '🏆' : '🔒' }), el('span', {}, el('b', { textContent: a.name }), el('small', { textContent: a.desc }))))); }
    box.scrollTop = 0;
  };
  for (const [k, n] of Object.entries(names)) tabs.append(el('button', { textContent: n, 'data-t': k, role: 'tab', onclick: () => show(k) })); show(tab); modal('City news', el('div', {}, tabs, box));
}
/** colour the city itself by traffic, crime and so on */
const MAPS_TEXT = { water: 'Water: blue has it, red doesn\'t', power: 'Power: gold has it, red doesn\'t', links: 'Motorways and metro', populationDensityMap: 'Crowding', trafficDensityMap: 'Traffic', pollutionDensityMap: 'Pollution', crimeRateMap: 'Crime', landValueMap: 'Land value', policeStationEffectMap: 'Police cover', fireStationEffectMap: 'Fire cover' }, GOOD = /landValue|Station/;
let mapKind = 'city';
function showMap(kind) { mapKind = kind; mapDue = 0; $('#map select').value = kind; const t = MAPS_TEXT[kind]; $('#chip').hidden = !t; $('#chip span').textContent = t || ''; $('#chip i').hidden = kind === 'power' || kind === 'water' || kind === 'links'; $('#chip i').className = GOOD.test(kind) ? 'good' : ''; heat(); }
function heat() {
  const c = game.city, k = mapKind, bm = c.sim.blockMaps[k]; if (k === 'water' && game.started) { const out = []; for (const z of c.zones()) if (c.needsWater(z) && Math.abs(z.cx - view.cam.x) < 90 && Math.abs(z.cy - view.cam.z) < 90) for (let j = 0; j < z.size; j++) for (let i = 0; i < z.size; i++) out.push({ x: z.x + i, y: z.y + j, c: c.isDry(z.cx, z.cy) ? 0xff2040 : 0x2f9bff }); return view.heat.show(out); } if (k === 'city' || k === 'links' || !game.started) return view.heat.hide(); const S = c.size, R = Math.min(60, 10 + view.cam.dist * 0.95), x0 = Math.max(0, Math.floor(view.cam.x - R)), x1 = Math.min(S - 1, Math.ceil(view.cam.x + R)), y0 = Math.max(0, Math.floor(view.cam.z - R)), y1 = Math.min(S - 1, Math.ceil(view.cam.z + R)), cells = [], step = (x1 - x0) * (y1 - y0) > 7000 && k !== 'trafficDensityMap' && k !== 'power' ? 2 : 1, max = k.includes('Effect') ? 1000 : k === 'populationDensityMap' ? 300 : 240, good = GOOD.test(k);
  for (let y = y0; y <= y1; y += step) for (let x = x0; x <= x1; x += step) { const t = c.map.data[y * S + x], v = t.getValue(); if (k === 'power') { if (t.isConductive()) cells.push({ x, y, c: t.isPowered() || v < Tile.RESBASE && c.sim.powerManager.powerGridMap.worldGet(x, y) ? 0xffd34a : 0xff2040 }); continue; } const road = v >= Tile.ROADBASE && v <= Tile.LASTROAD; if (k === 'trafficDensityMap' && !road || isWater(v)) continue; const q = Math.max(0, Math.min(1, bm.worldGet(x, y) / max)); if (q < (road && k === 'trafficDensityMap' ? 0 : 0.06)) continue; cells.push({ x, y, h: c.hill[y * S + x] ? c.hill[y * S + x] + 0.3 : 0, c: heatColour(good ? 1 - q : q) }); }
  view.heat.show(cells);
}
const heatColour = (q) => { const m = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), G = [60, 210, 110], Y = [255, 210, 60], R = [255, 40, 60], r = q < 0.5 ? m(G, Y, q * 2) : m(Y, R, q * 2 - 1); return r[0] << 16 | r[1] << 8 | r[2]; };

/* ---------- the screen ---------- */
function buildUI() {
  const b = document.body, btn = (d, title, f, extra = {}) => el('button', { title, 'aria-label': title, onclick: f, ...extra }, icon(d));
  b.append(el('div', { id: 'top' },
    el('div', { id: 'stats', className: 'panel' }, el('button', { id: 'name', title: 'Change the city\'s name', onclick: () => rename() }, el('small', { textContent: 'Your city' }), el('b')), el('div', { id: 'money' }, el('small', { id: 'flow', textContent: 'Money' }), el('b')), el('div', {}, el('small', { textContent: 'People' }), el('b', { id: 'pop' })), el('div', { className: 'wide' }, el('small', { id: 'cls' }), el('b', { id: 'date' })),
      el('div', { title: 'What people want more of: homes (green), shops (blue), factories (yellow)' }, el('div', { id: 'rci' }, ...['#4fd36a', '#4a9bff', '#ffc93a'].map(c => { const i = el('i'); i.style.setProperty('--c', c); return i; })))),
    el('div', { className: 'panel bar', id: 'speed' }, ...[['pause', 'Pause (Space)'], ['s1', 'Slow'], ['s2', 'Normal'], ['s3', 'Fast']].map(([k, t], i) => btn(I[k], t, () => setSpeed(i)))),
    el('div', { className: 'gap' }),
    el('div', { className: 'panel bar' }, btn(I.cloud, 'Saving', () => choice ? choose() : settings(), { id: 'cloud', hidden: true }), btn(I.bell, 'City news: messages, problems and achievements', () => newsBook(), { id: 'bell' }), btn(I.chart, 'Money and city report', () => budget()), btn(I.gear, 'Settings', () => settings()), btn(I.gift, 'Gift actions', () => gifts.open(), { id: 'giftBtn' }))));
  $('#bell').append(el('b', { hidden: true })); b.append(el('div', { id: 'chip', className: 'panel', hidden: true }, el('span'), el('i'), el('button', { title: 'Stop showing this', 'aria-label': 'Stop showing this', textContent: '✕', onclick: () => showMap('city') })));
  $('#giftBtn').append(el('span', { textContent: 'Gifts' }));
  const small = (id, name, ic, f, title) => el('button', { 'data-id': id, title, onclick: f }, icon(ic), el('span', { textContent: name }));
  b.append(el('div', { id: 'tools', className: 'panel', role: 'toolbar', 'aria-label': 'Build' }, small('hand', 'Look', I.hand, () => { setTool(null); tray(null); }, 'Look around: drag to move, click something to see what it is'),
    small('bulldozer', 'Bulldoze', 'M3 6h8l3 6h2v6H3zM5 8v4h6.500l-2-4zM18 9h2v7l2 2v2h-4zM3 19h13v2H3z', () => { tray(null); setTool(game.tool === 'bulldozer' ? null : 'bulldozer'); }, 'Bulldozer: click a building, or drag over an area'),
    small('undo', 'Undo', I.undo, undo, 'Undo the last thing you built or knocked down, and get the money back (Ctrl+Z)'), el('hr'),
    ...TABS.map(([id, name]) => el('button', { 'data-tab': id, title: name, 'aria-expanded': 'false', onclick() { tray(tray.id === id ? null : id); } }, icon(I[id]), el('span', { textContent: name })))),
    el('div', { id: 'tray', className: 'panel', hidden: true }), el('div', { id: 'routes', className: 'panel', hidden: true }), el('button', { id: 'turn', className: 'panel', hidden: true, title: 'Turn the building (R)', onclick: () => turnIt() }, icon('M12 4a8 8 0 1 0 8 8h-2.500a5.500 5.500 0 1 1-5.500-5.500V10l5-4.700L12 .500z'), el('span', { textContent: 'Turn' })));
  b.append(el('div', { id: 'news', 'aria-live': 'polite' }), el('div', { id: 'tip', hidden: true }), el('div', { id: 'info', className: 'panel', hidden: true }),
    el('div', { id: 'map', className: 'panel' }, el('canvas', { width: 128, height: 128 }), el('select', { 'aria-label': 'Map shows', onchange() { showMap(this.value); } }, ...[['city', 'City map'], ['power', 'Power'], ['water', 'Water'], ['links', 'Motorways and metro'], ['populationDensityMap', 'Crowding'], ['trafficDensityMap', 'Traffic'], ['pollutionDensityMap', 'Pollution'], ['crimeRateMap', 'Crime'], ['landValueMap', 'Land value'], ['policeStationEffectMap', 'Police cover'], ['fireStationEffectMap', 'Fire cover']].map(([v, t]) => new Option(t, v))), el('button', { id: 'grow', onclick: buyLand }, icon(I.land), el('span', { textContent: 'Buy land' }))),
    el('div', { id: 'steps', className: 'panel', hidden: true }));
  const mc = $('#map canvas'), go = (e) => { const r = mc.getBoundingClientRect(); view.look((e.clientX - r.left) / r.width * game.city.size, (e.clientY - r.top) / r.height * game.city.size); }; mc.onpointerdown = (e) => { mc.setPointerCapture(e.pointerId); go(e); }; mc.onpointermove = (e) => { if (e.buttons) go(e); };
  const seg = el('div', { className: 'seg', role: 'group', 'aria-label': 'Difficulty' }, ...DIFFICULTY.map((d, i) => el('button', { className: i === difficulty ? 'on' : '', onclick(e) { difficulty = i; [...seg.children].forEach((c, k) => c.classList.toggle('on', k === i)); } }, d.name, el('small', { textContent: money(d.money) }))));
  b.append(el('div', { id: 'start' }, el('h1', {}, 'Optimum', el('span', { textContent: 'Sim' })), el('p', { textContent: 'Build a city. Your viewers\' gifts can pay for it, or knock it down.' }),
    el('div', { id: 'who' }), el('div', { className: 'col' }, el('button', { className: 'btn go', id: 'cont', hidden: true, async onclick() { wake(); const s = this.querySelector('small'), t = s.textContent; s.textContent = 'Checking for your newest city…'; await Promise.race([ready, new Promise(r => setTimeout(r, 6000))]); s.textContent = t; if (game.started) return; choice ? choose() : begin(); } }, 'Carry on', el('small')),
      el('button', { className: 'btn', id: 'new', onclick() { wake(); if (saved && !confirmNew.ok) return confirmNew(); nameNew(new City(saved ? newMap() : game.city.map, difficulty)); } }, 'New city', el('small', { textContent: 'On the land you choose' })), seg,
      el('button', { className: 'btn', id: 'maps', onclick: () => chooseMap() }, 'Choose a map', el('small', { textContent: `${Object.keys(MAPS).length} kinds of land` })),
      el('button', { className: 'btn', onclick() { wake(); gifts.open(); } }, 'Gift actions')),
    el('footer', { innerHTML: `Version ${VERSION}. Free software, no warranty. <a href="SOURCE.txt" target="_blank" rel="noopener">Source code and credits</a>` })));
}
const nameBox = (value) => el('input', { type: 'text', value, maxLength: 30, placeholder: 'My city', 'aria-label': 'City name', id: 'nameIt' });
const onEnter = (box, f) => { box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); f(); } }); setTimeout(() => { box.focus(); box.select(); }, 30); };
/** ask what a new city is called, then start it */
function nameNew(city) { const box = nameBox(''), go = () => { city.name = box.value.trim() || 'My city'; closeModal(); begin(city); }; modal('Name your city', el('div', {}, el('p', { textContent: 'You can change it whenever you like.' }), box), [['Back'], ['Start building', go]]); onEnter(box, go); }
function rename() { const c = game.city, box = nameBox(c.name), go = () => { c.name = box.value.trim() || 'My city'; closeModal(); ui(true); save(); putSoon = Math.min(putSoon, 5); }; modal('City name', box, [['Cancel'], ['Save', go]]); onEnter(box, go); }
function confirmNew(map) { modal('Start a new city?', el('p', { textContent: 'Your saved city will be replaced once the new one saves itself, here and on the website if you\'re signed in. To keep it, carry on with it first and use Settings, Save to a file.' }), [['Keep my city'], ['Start a new city', () => { confirmNew.ok = true; saved = null; $('#cont').hidden = true; use(new City(map && map.width ? map : newMap(), 1)); }]]); }
/** pictures of each kind of land; click one to see it */
function chooseMap() {
  const box = el('div', { className: 'maps' }), draw = () => { box.replaceChildren(...Object.entries(MAPS).map(([k, m]) => { const map = newMap(k), S = map.width, c = el('canvas', { width: S, height: S }), g = c.getContext('2d'), im = g.createImageData(S, S); for (let i = 0; i < S * S; i++) { const v = map.data[i].getValue(), h = map.hill[i], e = i % S && map.hill[i - 1] ? (map.hill[i] - map.hill[i - 1]) * 60 : 0, q = isWater(v) ? [44, 104, 142] : h ? [118 + h * 18 + e, 122 + h * 16 + e, 84 + h * 24 + e] : v ? [84, 134, 70] : [140, 182, 98]; im.data.set([q[0], q[1], q[2], 255], i * 4); } g.putImageData(im, 0, 0); return el('button', { title: m.help, 'data-map': k, onclick() { closeModal(); if (saved && !confirmNew.ok) return confirmNew(map); saved = null; $('#cont').hidden = true; use(new City(map, 1)); $('#new small').textContent = `On this land: ${m.name}`; } }, c, el('b', { textContent: m.name }), el('small', { textContent: m.help })); })); };
  draw(); const m = modal('Choose a map', el('div', {}, box, el('button', { className: 'btn', style: 'margin-top:12px', textContent: 'Show me different ones', onclick: draw })), [['Back']]); m.firstChild.classList.add('big');
}
/** more room, for a price */
function buyLand() {
  const c = game.city, p = c.landPrice(), S = c.size; if (!game.started) return; if (!p) return modal('Buy land', el('p', { textContent: `Your city is ${S} squares across. That's as big as it can get.` }));
  const can = c.funds >= p, m = modal('Buy land', el('div', {}, el('p', { textContent: `Your land is ${S} by ${S} squares. For ${money(p)} it grows by 16 squares on every side, to ${S + 32} by ${S + 32}.` }), el('p', { textContent: can ? `You have ${money(c.funds)}. What you see past the edge is what you get. This can't be undone.` : `You have ${money(c.funds)}, so you need ${money(p - c.funds)} more.` })), can ? [['Not now'], [`Buy for ${money(p)}`, () => { const r = c.expand(); if (!r.ok) return news(r.why, 'bad'); const t = { ...view.to }; use(r.city); Object.assign(view.to, t, { x: t.x + r.moved, z: t.z + r.moved }); Object.assign(view.cam, view.to); setSpeed(r.city.speed); view.to.dist = Math.min(150, t.dist * 1.25); play('good'); news(`Your city now has room for ${r.city.size} by ${r.city.size} squares`, 'good'); save(); putSoon = 5; }]] : [['OK']]); return m;
}
/* ---------- the build menu ---------- */
const shots = {}; let drawing = 0;
/** open one tab's buildings, or none. Pictures are drawn the first time a tab is opened */
function tray(id) {
  tray.id = id; const box = $('#tray'); box.hidden = !id; document.body.classList.toggle('open', !!id); for (const t of $('#tools').querySelectorAll('[data-tab]')) t.setAttribute('aria-expanded', t.dataset.tab === id); if (!id) return;
  const list = TABS.find(t => t[0] === id)[2]; box.setAttribute('aria-label', TABS.find(t => t[0] === id)[1]); box.classList.toggle('rows', id === 'workmen'); if (id === 'workmen') { box.replaceChildren(); crewRows(); return marks(); } if (id === 'disasters') return disasterTray(box, list);
  box.replaceChildren(...list.map(k => k[0] === '=' ? el('h4', { textContent: k.slice(1) }) : el('button', { 'data-id': k, title: BUILD[k].name + ': ' + BUILD[k].help, onclick() { setTool(k); if ((innerHeight < 640 || innerWidth < 760)) tray(null); } }, el('img', { alt: '', src: shots[k] || 'data:,' }), el('span', { textContent: SHORT[k] || BUILD[k].name }), el('em', { textContent: k === 'busroute' ? 'free' : money(BUILD[k].cost) }))));
  marks(); lastMoney = -1; ui(true); const todo = list.filter(k => k[0] !== '=' && !shots[k]), me = ++drawing;
  const next = () => { if (me !== drawing || !todo.length) return; Object.assign(shots, view.thumbs(todo.splice(0, 3))); for (const i of box.querySelectorAll('button')) { const s = shots[i.dataset.id], im = i.firstChild; if (s && im.src !== s) im.src = s; } requestAnimationFrame(next); }; requestAnimationFrame(next);
}
/** hire and lay off teams */
function crewRows() {
  const c = game.city, box = $('#tray'); c.watch(); if (!box.children.length) box.replaceChildren(el('p', { textContent: 'Teams drive out and fix things by themselves. Repairs also cost what the road or line costs.' }), ...Object.entries(CREWS).map(([k, C]) => el('div', { className: 'crew', 'data-crew': k }, el('i', { textContent: C.icon }), el('span', {}, el('b', { textContent: C.name }), el('small', { textContent: C.help }), el('em')), el('button', { className: 'btn', textContent: '−', 'aria-label': `One less: ${C.name}`, onclick() { if (game.city.layOff(k)) { play('tick'); crewRows(); } } }), el('strong'), el('button', { className: 'btn go', textContent: '+', 'aria-label': `Hire: ${C.name}`, title: `Hire for ${money(C.hire)}`, onclick() { const r = game.city.hire(k); if (!r.ok) { news(r.why, 'bad'); play('no'); } else play('coin'); crewRows(); ui(true); } }))));
  for (const e of box.querySelectorAll('.crew')) { const k = e.dataset.crew, C = CREWS[k], n = c.crewCount(k), jobs = c.jobs(k).length, busy = c.crews.filter(q => q.t === k && q.job >= 0).length; e.querySelector('strong').textContent = n; e.querySelector('em').textContent = `${money(C.hire)} to hire, ${money(C.wage)} a month each. ` + (jobs ? `${jobs} ${jobs === 1 ? 'job' : 'jobs'} waiting` + (n ? `, ${busy} out working` : '') : 'Nothing to fix'); e.classList.toggle('need', jobs > 0 && !n); const [a, b] = e.querySelectorAll('button'); a.disabled = !n; b.disabled = n >= MOST || c.funds < C.hire; }
}
function disasterTray(box, list) {
  const seg = el('div', { className: 'seg', role: 'group', 'aria-label': 'How big' }, ...['Small', 'Medium', 'Huge'].map((t, i) => el('button', { className: i + 1 === force ? 'on' : '', textContent: t, onclick() { force = i + 1; [...seg.children].forEach((e, k) => e.classList.toggle('on', k === i)); } })));
  box.replaceChildren(el('div', { className: 'full' }, el('span', { textContent: 'Choose one, then click where it should hit.' }), seg, el('button', { className: 'btn', textContent: 'Stop them all', onclick() { const r = game.city.rescue(); play(r ? 'good' : 'no'); news(r ? 'All clear' : 'Nothing to stop', r ? 'good' : ''); } })), ...list.map(k => el('button', { 'data-id': k, title: DISASTERS[k].help, onclick() { setTool(k); if (innerHeight < 640 || innerWidth < 760) tray(null); } }, el('i', { textContent: DISASTERS[k].icon }), el('span', { textContent: DISASTERS[k].name })))); marks();
}
function marks() {
  for (const b of document.querySelectorAll('#tools [data-id], #tray [data-id]')) { const on = b.dataset.id === (game.tool || 'hand'); b.classList.toggle('on', on); if (b.dataset.id !== 'undo') b.setAttribute('aria-pressed', on); }
  for (const t of $('#tools').querySelectorAll('[data-tab]')) { const [, name, list] = TABS.find(x => x[0] === t.dataset.tab), has = game.tool && list.includes(game.tool); t.classList.toggle('on', !!has); t.lastChild.textContent = has ? (SHORT[game.tool] || thing(game.tool).name).replace(' (grow)', '') : name; }
}
function undo() { if (!game.started) return; if (route.stops.length) { const p = game.city.past, i = route.stops.pop(), l = p && p[p.length - 1]; if (!(l && l.name === 'busstop' && l.stops.more.includes(i))) { play('tick'); routePanel(); return preview3(); } } const u = game.city.undo(); if (!u) { news('Nothing to undo'); return play('no'); } game.city.powerNow(); play('coin'); news(`Undone: ${u.name === 'bulldozer' ? 'bulldozing' : BUILD[u.name]?.name.toLowerCase() || u.name}${u.cost > 0 ? `, ${money(u.cost)} back` : ''}`, 'good'); route.stops = route.stops.filter(s => game.city.stops.has(s)); routePanel(); preview3(); ui(true); }

/* ---------- bus routes ---------- */
const route = { stops: [] };
function routePanel() {
  const box = $('#routes'), c = game.city, on = game.started && (game.tool === 'busroute' || game.tool === 'busstop' || digging || /^(metro|pipe$|pump$|watertower$)/.test(game.tool || '')); box.hidden = !on; if (!on) return; if (digging === 'pipe' || /^(pipe|pump|watertower)$/.test(game.tool)) return waterPanel(box); if (digging || /^metro/.test(game.tool)) return metroPanel(box); const css = (i) => '#' + BUS_COLOURS[i].toString(16).padStart(6, '0'), n = route.stops.length, kids = [el('b', { textContent: 'Bus routes' })];
  if (game.tool === 'busroute') kids.push(el('p', { textContent: n === 0 ? 'Click the road where the first stop goes. New stops cost £50.' : n === 1 ? 'Now click the next stop.' : `${n} stops. Click more, or finish.` }), el('div', { className: 'row' }, el('button', { className: 'btn go', textContent: 'Finish route', disabled: n < 2, onclick: finishRoute }), n ? el('button', { className: 'btn', textContent: 'Start again', onclick() { route.stops = []; routePanel(); preview3(); } }) : ''));
  else kids.push(el('p', { textContent: 'Click a road to add a stop. Then choose Bus route to join your stops up.' }));
  for (const r of c.routes) kids.push(el('div', { className: 'rt' }, el('i', { style: `background:${css(r.colour)}` }), el('span', {}, r.name, el('small', { textContent: r.path ? `${r.stops.length} stops, ${c.busCount(r)} ${c.busCount(r) === 1 ? 'bus' : 'buses'}, ${c.passengers(r).toLocaleString('en-GB')} people a month` : 'Stopped: the road is broken' })), el('button', { textContent: '✕', title: 'Close ' + r.name, 'aria-label': 'Close ' + r.name, onclick() { c.undoable('busroute', () => c.removeRoute(r.id)); routePanel(); preview3(); } })));
  swap(box, ...kids);
}
/** put these in, unless that is what is there already: a button that is replaced while you press it misses the click */
function swap(box, ...kids) { const t = el('div', {}, ...kids); if (t.innerHTML !== box.innerHTML) box.replaceChildren(...t.childNodes); }
function waterPanel(box) {
  const c = game.city, W = c.waterInfo, dry = c.thirsty.size;
  swap(box, el('b', { textContent: 'Water' }), el('p', { textContent: digging ? 'Drag over pipes to dig them up.' : game.tool === 'pipe' ? 'Drag from a pump or water tower past your buildings. A pipe serves everything within two squares.' : game.tool === 'pump' ? 'Click beside a river, a lake or the sea. It needs power. Then lay pipes from it.' : 'Click anywhere, then lay pipes from it.' }),
    el('div', { className: 'rt' }, el('i', { style: `background:${dry ? '#ff4d6d' : '#3aa8ff'}` }), el('span', {}, !W.need ? 'Nothing needs water yet' : dry ? `${dry} ${dry === 1 ? 'building has' : 'buildings have'} no water` : 'Every building has water', el('small', { textContent: W.give ? `Using ${Math.round(Math.min(100, W.need / W.give * 100))}% of what your pumps and towers give${W.short ? '. Build another' : ''}` : 'No pump or water tower is working' })), ''),
    el('div', { className: 'row', style: 'margin-top:10px' }, !digging && game.tool !== 'pipe' ? el('button', { className: 'btn go', textContent: 'Lay pipes', onclick: () => setTool('pipe') }) : '', c.pipes.size ? el('button', { className: 'btn' + (digging ? ' go' : ''), textContent: digging ? 'Stop digging up' : 'Dig up pipes', onclick() { if (digging) return setTool('pipe'); dig('pipe'); } }) : ''));
}
const dig = (kind) => { setTool('bulldozer'); digging = kind; view.wantUnder = true; view.underKind = kind; routePanel(); };
function metroPanel(box) {
  const c = game.city, on = c.joined().on, riders = [...on].reduce((a, i) => a + c.metroRiders(i), 0), lone = c.metros.size - on.size;
  swap(box, el('b', { textContent: 'Metro' }), el('p', { textContent: digging ? 'Drag over tunnels to dig them up.' : game.tool === 'metro' ? 'Click a road to add a station. Then join it up with a tunnel.' : 'Drag from one place to another. A station is added at each end.' }), el('div', { className: 'rt' }, el('i', { style: 'background:#ff2d95' }), el('span', {}, `${on.size} ${on.size === 1 ? 'station' : 'stations'} running`, el('small', { textContent: `${riders.toLocaleString('en-GB')} people a month${lone ? `. ${lone} not joined up yet` : ''}` })), ''), c.tubes.size ? el('div', { className: 'row', style: 'margin-top:10px' }, el('button', { className: 'btn' + (digging ? ' go' : ''), textContent: digging ? 'Stop digging up' : 'Dig up tunnels', onclick() { if (digging) return setTool('metroline'); dig('tube'); } })) : '');
}
function finishRoute() { const c = game.city, r = c.undoable('busroute', () => c.addRoute(route.stops)); if (!r.ok) { news(r.why, 'bad'); return play('no'); } route.stops = []; play('good'); news(`${r.route.name} is running`, 'good'); routePanel(); preview3(); }
function routeClick(x, y) {
  const c = game.city, i = y * c.size + x; if (!c.stops.has(i)) { const r = c.undoable('busstop', () => c.addStop(x, y)); if (!r.ok) { news(r.why, 'bad'); return play('no'); } play('build'); view.fx.dust(x + 0.5, y + 0.5, 4); } else play('tick');
  if (route.stops.length > 1 && route.stops[0] === i) return finishRoute(); if (route.stops[route.stops.length - 1] !== i) { if (route.stops.length && !c.drive(route.stops[route.stops.length - 1], i)) { news('No road joins that stop to the last one', 'bad'); return play('no'); } route.stops.push(i); } routePanel(); preview3();
}
function routeCells() { const c = game.city, out = [], put = (p, col) => { for (const t of p) out.push({ x: t.x, y: t.y, c: col }); }; for (const r of c.routes) if (r.path) put(r.path, BUS_COLOURS[r.colour]); if (route.stops.length > 1) for (let k = 0; k < route.stops.length - 1; k++) { const l = c.drive(route.stops[k], route.stops[k + 1]); if (l) put(l.map(i => ({ x: i % c.size, y: (i / c.size) | 0 })), 0xffffff); } for (const s of c.stops) out.push({ x: s % c.size, y: (s / c.size) | 0, c: route.stops.includes(s) ? 0xffffff : 0xffd34a }); const last = new Map(out.map(t => [t.x + t.y * c.size, t])); return [...last.values()]; }
function setSpeed(s) { game.city.speed = s; game.city.sim.speed = Math.max(1, Math.min(4, s)); if (s) setSpeed.last = s; [...$('#speed').children].forEach((c, i) => c.classList.toggle('on', i === s)); }
const compact = (n) => n >= 1e7 ? '£' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M' : money(n);
function ui(force) {
  const c = game.city; if (!c || (!game.started && !force)) return; const i = c.info, m = $('#money'); if (c.funds !== lastMoney || force) { m.lastChild.textContent = compact(c.funds); if (c.funds !== lastMoney) { m.className = c.funds > lastMoney ? 'up' : 'down'; clearTimeout(ui.t); ui.t = setTimeout(() => { m.className = ''; }, 900); } lastMoney = c.funds; for (const b of document.querySelectorAll('#tray [data-id]')) if (BUILD[b.dataset.id]) b.classList.toggle('poor', BUILD[b.dataset.id].cost > c.funds); }
  const u = $('#tools [data-id=undo]'); u.disabled = !(c.past && c.past.length);
  { const n = c.sim.budget.yearNet, t = n === undefined || !(i.pop > 0) ? 'Money' : `${n >= 0 ? '+' : '−'}${money(Math.abs(n) / 12)} a month`; const f = $('#flow'); if (f.textContent !== t) { f.textContent = t; f.style.color = t === 'Money' ? '' : n >= 0 ? '#7dffa2' : '#ff7a9c'; f.parentElement.title = 'What the city makes or loses each month, after costs. Open the city report to change taxes and spending.'; } }
  { const e = $('#name b'); if (e.textContent !== c.name) e.textContent = c.name; } $('#pop').textContent = (i.pop || 0).toLocaleString('en-GB'); $('#date').textContent = i.date; $('#cls').textContent = String(i.cls || '').replace(/^(.)(.*)$/, (_, a, b) => a + b.toLowerCase());
  [i.res / 2000, i.com / 1500, i.ind / 1500].forEach((v, k) => { v = Math.max(-1, Math.min(1, v || 0)); const s = $('#rci').children[k].style; s.setProperty('--t', (v > 0 ? 50 - v * 50 : 50) + '%'); s.setProperty('--h', Math.max(3, Math.abs(v) * 50) + '%'); });
}
/** the first things to do, ticked off as they get done */
function steps() {
  const box = $('#steps'); if (!game.started || steps.off) { box.hidden = true; return; } const z = game.city.zones(), has = (t) => z.some(q => t(describe(q.value, q.extra).kind, q)), is = (k, sim, plain) => k === plain || BUILD[k].sim === sim;
  const road = game.city.sim.census.roadTotal > 0, list = [['Build a power station', has(k => k === 'coal' || k === 'nuclear' || k === 'wind' || k === 'solar')], ['Mark land for homes, shops and factories', has((k, q) => is(k, 'homes', 'residential')) && has((k, q) => is(k, 'shops', 'commercial')) && has((k, q) => is(k, 'work', 'industrial'))], ['Run a power line close to them (within two squares)', has((k, q) => (BUILD[k].sim || /residential|commercial|industrial/.test(k)) && q.powered)], ['Put a road beside them', road && z.length > 1], ['Give them water: a pump or water tower, with pipes close by', has((k, q) => (BUILD[k].sim || /residential|commercial|industrial/.test(k)) && !game.city.isDry(q.cx, q.cy))], ['Reach 500 people', (game.city.info.pop || 0) >= 500]];
  steps.done = steps.done || new Set(); list.forEach((l, i) => { if (l[1]) steps.done.add(i); l[1] = steps.done.has(i); });
  if (list.every(l => l[1])) { steps.off = true; if (steps.seen) news('Your city is up and running', 'good'); return; } const k = list.map(l => +l[1]).join(''); if (k === steps.k && !box.hidden) return; steps.k = k; steps.seen = true; box.hidden = false; const now = list.findIndex(l => !l[1]);
  box.replaceChildren(el('b', { textContent: 'Getting started' }), el('button', { textContent: '✕', title: 'Hide', onclick() { steps.off = true; box.hidden = true; } }), el('ol', {}, ...list.map(([t, d], i) => el('li', { className: d ? 'done' : i === now ? 'now' : '', textContent: t }))));
}
function minimap() {
  if (!game.started) return; const cv = $('#map canvas'), S = game.city.size, g = cv.getContext('2d'); if (cv.width !== S) cv.width = cv.height = S; const im = g.createImageData(S, S), d = im.data, kind = mapKind, links = kind === 'links', c = game.city, bm = c.sim.blockMaps[kind], max = kind.includes('Effect') ? 1000 : kind === 'populationDensityMap' ? 300 : 250;
  for (let i = 0; i < S * S; i++) { const t = c.map.data[i], v = t.getValue(); let q = isWater(v) ? [38, 98, 140] : v === Tile.DIRT ? (c.hill[i] ? [150 + c.hill[i] * 12, 150 + c.hill[i] * 10, 110 + c.hill[i] * 20] : [128, 178, 92]) : v < Tile.RUBBLE ? [84, 142, 74] : v < Tile.FLOOD ? [140, 128, 116] : v < Tile.RADTILE ? [80, 150, 200] : v === Tile.RADTILE ? [170, 255, 60] : v < Tile.ROADBASE ? [255, 110, 30] : v <= Tile.LASTROAD ? [60, 62, 70] : v <= Tile.LASTPOWER ? [235, 200, 90] : v <= Tile.LASTRAIL ? [120, 90, 70] : v < Tile.COMBASE ? [96, 214, 112] : v < Tile.INDBASE ? [90, 160, 255] : v < Tile.PORTBASE ? [250, 200, 70] : [235, 120, 200];
    if (kind === 'power') { const p = t.isConductive() ? (t.isPowered() || v >= Tile.POWERBASE && v <= Tile.LASTPOWER && c.sim.powerManager.powerGridMap.worldGet(i % S, i / S | 0) ? [255, 214, 74] : [214, 40, 80]) : null; q = p || q.map(x => x * 0.35); }
    else if (kind === 'water') { const w = c.pipes.has(i) ? (c.waterInfo.wet.has(i) ? [95, 208, 255] : [150, 145, 170]) : null; q = w || q.map(x => x * 0.35); }
    else if (bm) { const k = Math.min(1, bm.worldGet(i % S, i / S | 0) / max); q = q.map((x, n) => x * 0.4 * (1 - k) + [255, 45, 149][n] * k); }
    if (links) q = q.map(x => x * 0.4); if (c.tubes.has(i) && links) q = [40, 200, 240]; if (c.deck.has(i) && (links || !bm && kind !== 'power')) q = [240, 170, 60]; if (c.metros.has(i) && links) q = [255, 45, 149];
    d[i * 4] = q[0]; d[i * 4 + 1] = q[1]; d[i * 4 + 2] = q[2]; d[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); g.strokeStyle = '#fff'; g.lineWidth = 1.5; const a = view.pick(0, 0), b = view.pick(innerWidth, 0), e = view.pick(innerWidth, innerHeight), f = view.pick(0, innerHeight), pts = a && b && e && f && view.cam.pitch > 0.45 ? [a, b, e, f] : null; if (pts) { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x, p.z)); g.closePath(); g.stroke(); } else { g.beginPath(); g.arc(view.cam.x, view.cam.z, 7, 0, 7); g.stroke(); }
}

/* ---------- windows ---------- */
function modal(title, body, buttons = [['Done']]) {
  closeModal(); const m = el('div', { className: 'modal', role: 'dialog', 'aria-label': title, onpointerdown(e) { if (e.target === m) closeModal(); } }, el('div', {}, el('h2', { textContent: title }), body, el('div', { className: 'row end' }, ...buttons.map(([t, f], i) => el('button', { className: 'btn' + (i === buttons.length - 1 ? ' go' : ''), textContent: t, onclick() { closeModal(); f && f(); } }))))); document.body.append(m); m.querySelector('.row.end .btn:last-child').focus({ preventScroll: true }); return m;
}
function closeModal() { document.querySelector('.modal')?.remove(); }
function budget() {
  const B = game.city.sim.budget, i = game.city.info, box = el('div'), draw = () => {
    const g = el('div', { className: 'grid' }), slide = (name, v, max, text, set) => { const o = el('span', { textContent: text(v) }); g.append(el('span', { textContent: name }), el('input', { type: 'range', min: 0, max, value: v, 'aria-label': name, oninput() { set(+this.value); o.textContent = text(+this.value); } }), o); };
    const h = el('div', { className: 'grid' }), pay = (name, key, cost) => { const f = B[key + 'MaintenanceBudget'], o = el('span', { textContent: money(f * B[key + 'Percent']) }); h.append(el('span', { textContent: name }), el('input', { type: 'range', min: 0, max: 100, value: Math.round(B[key + 'Percent'] * 100), 'aria-label': name, oninput() { B[key + 'Percent'] = this.value / 100; B.updateFundEffects(); o.textContent = money(f * B[key + 'Percent']); } }), o); };
    slide('Homes', B.resTaxRate, 20, v => v + '%', v => B.setZoneTax(v, B.comTaxRate, B.indTaxRate)); slide('Shops', B.comTaxRate, 20, v => v + '%', v => B.setZoneTax(B.resTaxRate, v, B.indTaxRate)); slide('Factories', B.indTaxRate, 20, v => v + '%', v => B.setZoneTax(B.resTaxRate, B.comTaxRate, v));
    pay('Roads and rail', 'road'); pay('Fire stations', 'fire'); pay('Police', 'police'); pay('Water', 'water'); pay('Schools and hospitals', 'education');
    const dl = el('div', { className: 'grid' }); for (const [n, v, good] of [['Happiness', i.happiness, 1], ['Crime', i.crime / 2.5, 0], ['Pollution', i.pollution / 2.5, 0], ['Traffic', i.traffic / 2.4, 0], ['Health', i.health / 2, 1], ['Education', i.education / 2, 1]]) { const p = Math.max(0, Math.min(100, v || 0)); dl.append(el('span', { textContent: n }), el('i', { style: `height:8px;border-radius:4px;background:linear-gradient(90deg,${(good ? p > 45 : p < 45) ? '#7dffa2' : '#ff4d6d'} ${p}%,rgba(255,255,255,.13) ${p}%)` }), el('span', { textContent: Math.round(p) + '%' })); }
    const yc = game.city.yearCosts(), also = [[yc.upkeep, 'for special buildings'], [yc.buses, 'to run buses'], [yc.metro, 'to run the metro'], [yc.pipes, 'to look after water pipes'], [yc.motorways, 'to look after motorways'], [yc.wages, 'in wages for workmen']].filter(q => q[0]).map(q => `${money(q[0])} ${q[1]}`), fares = yc.fares + yc.metroFares, sum = el('p'), tell = () => { const n = B.yearNet; sum.textContent = n === undefined ? 'Money comes in and goes out every month. The first month isn\'t over yet.' : `${money(B.taxFund / 12)} a month in taxes. After costs, the city ${n >= 0 ? 'makes' : 'loses'} ${money(Math.abs(n) / 12)} a month.`; }; tell(); clearInterval(budget.t); budget.t = setInterval(() => sum.isConnected ? tell() : clearInterval(budget.t), 500);
    box.replaceChildren(sum, el('h3', { textContent: 'Taxes' }), g, el('h3', { textContent: 'Spending each year' }), h, also.length || yc.parking ? el('p', { style: 'margin:10px 0 0', textContent: `Also each year: ${also.join(', ') || 'nothing more to pay'}.${fares ? ` Bus and metro fares bring in ${money(fares)}.` : ''}${yc.parking ? ` Parking brings in ${money(yc.parking)}.` : ''}` }) : '', el('h3', { textContent: 'Loans' }), el('p', { textContent: B.bondDebt ? `You owe ${money(B.bondDebt)}. Interest is ${money(B.getBondAnnualPayment())} a year.` : 'You owe nothing. Loans cost 7% interest a year.' }),
      el('div', { className: 'row' }, el('button', { className: 'btn', textContent: 'Borrow £5,000', disabled: B.bondDebt + 5000 > B.MAX_BOND_DEBT, onclick() { B.issueBond(5000); play('coin'); draw(); } }), el('button', { className: 'btn', textContent: 'Pay back £5,000', disabled: !B.bondDebt || !B.totalFunds, onclick() { B.repayBond(5000); draw(); } })), el('h3', { textContent: 'How the city is doing' }), dl, el('div', { className: 'row', style: 'margin-top:14px' }, el('button', { className: 'btn', textContent: 'Buy land', onclick: buyLand })));
  }; draw(); modal('City report', box);
}
function applyOpts() { view.dayMode = opts.day; view.seasons = opts.seasons; view.calm = opts.calm; if (view.cars) { const N = { none: 0, few: 0.35, normal: 1, lots: 1.9 }; view.cars.many = { people: N[opts.people] ?? 1, bikes: N[opts.bikes] ?? 1, traffic: N[opts.traffic] ?? 1 }; view.cars.t = 0; } view.setReal(opts.real); if (opts.quality !== 'auto' && view.quality !== +opts.quality) view.setQuality(+opts.quality); if (game.city) game.city.sim.disasterManager.disastersEnabled = opts.disasters; }
function settings() {
  const put = () => { store.set('os:opts', JSON.stringify(opts)); applyOpts(); }, s = el('div', { className: 'set' }), sel = (t, k, list) => s.append(el('span', { textContent: t }), el('select', { 'aria-label': t, onchange() { opts[k] = this.value; if (k === 'quality' && this.value === 'auto') { view.setQuality(2); frames = 0; fps = 60; } put(); } }, ...list.map(([v, n]) => new Option(n, v, false, String(opts[k]) === v)))), chk = (t, small, on, f) => s.append(el('span', {}, t, small ? el('small', { textContent: small }) : ''), el('input', { type: 'checkbox', checked: on, 'aria-label': t, onchange() { f(this.checked); } }));
  const name = el('input', { type: 'text', value: game.city.name, maxLength: 30, 'aria-label': 'City name', style: 'padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:#0b0622;color:#fff;font:inherit;width:190px', oninput() { game.city.name = this.value.trim() || 'My city'; ui(true); } }); s.append(el('span', { textContent: 'City name' }), name);
  sel('Day and night', 'day', [['auto', 'Changes'], ['day', 'Always day'], ['night', 'Always night']]); sel('Picture', 'quality', [['auto', 'Automatic'], ['2', 'Best'], ['1', 'Medium'], ['0', 'Fastest']]);
  for (const [t, k] of [['People', 'people'], ['Bikes', 'bikes'], ['Traffic', 'traffic']]) sel(t, k, [['none', 'None'], ['few', 'A few'], ['normal', 'Normal'], ['lots', 'Lots']]);
  chk('Realistic buildings', 'Bricks, roof tiles and window frames when you zoom in. Turn off for a simpler look.', opts.real, v => { opts.real = v; put(); }); chk('Seasons', 'Autumn leaves and winter snow.', opts.seasons, v => { opts.seasons = v; put(); }); chk('Random disasters', 'They can also happen by themselves, not only from gifts and the Disasters tab.', opts.disasters, v => { opts.disasters = v; put(); }); chk('Sound', '', sound.on, v => { wake(); setSound(v); }); chk('Less movement', 'No screen shake.', opts.calm, v => { opts.calm = v; put(); });
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, async onchange() { try { const c = City.load(JSON.parse(await this.files[0].text())); closeModal(); use(c); setSpeed(2); news('City opened', 'good'); } catch (e) { msg.textContent = 'That file isn\'t an Optimum Sim city.'; } this.value = ''; } }), msg = el('p');
  modal('Settings', el('div', {}, s, el('h3', { textContent: 'Your city' }), el('p', { textContent: 'It saves itself in this browser every half minute' + (cloud.on ? ', and to your account on the website every minute while you\'re signed in.' : '.') }), cloud.on || cloud.state === 'offline' ? el('div', { className: 'set', style: 'margin-bottom:14px' }, el('span', {}, 'Save to the website', el('small', { id: 'cloudLine', textContent: cloudText() + '.' })), el('input', { type: 'checkbox', checked: opts.web, disabled: !cloud.user, 'aria-label': 'Save to the website', onchange() { opts.web = this.checked; put(); cloudUi(); if (opts.web) toWebsite(); } })) : '', el('div', { className: 'row' }, cloud.user ? el('button', { className: 'btn', textContent: 'Save now', onclick() { save(); choice ? choose() : toWebsite(); } }) : cloud.login ? el('a', { className: 'btn', href: cloud.login, target: '_top', textContent: 'Sign in', onclick() { save(); } }) : '', el('button', { className: 'btn', textContent: 'Save to a file', onclick() { const u = URL.createObjectURL(new Blob([JSON.stringify(game.city.save())], { type: 'application/json' })); el('a', { href: u, download: (game.city.name.replace(/[^\p{L}\p{N} _-]/gu, '') || 'city') + '.json' }).click(); setTimeout(() => URL.revokeObjectURL(u), 9000); } }), el('button', { className: 'btn', textContent: 'Open a file', onclick: () => file.click() }), file, el('button', { className: 'btn', textContent: 'Main menu', async onclick() { const ok = save(); await Promise.race([toWebsite(), new Promise(r => setTimeout(r, 3000))]); if (!ok) { msg.textContent = 'This browser wouldn\'t save the city. Use Save to a file first.'; return; } location.reload(); } })), msg,
    el('h3', { textContent: 'Controls' }), el('p', { textContent: 'Drag to move, right-drag to turn, wheel to zoom. W A S D or the arrow keys move, Q and E turn the view. R turns the building you are placing. While building, hold the middle button (or Space) and drag to move. Ctrl+Z undoes. Esc puts the tool away. On a phone, use two fingers to move, turn and zoom.' })));
}

/* ---------- building ---------- */
function setTool(id) { digging = false; turn = -1; view.wantUnder = /^metro|^pipe$/.test(id || ''); if (view.wantUnder) view.underKind = id === 'pipe' ? 'pipe' : 'tube'; $('#turn').hidden = !canTurn(id); if (game.tool === 'busroute' && id !== 'busroute') route.stops = []; game.tool = id; drag = null; view.ghost.hide(); $('#tip').hidden = true; $('#info').hidden = true; marks(); $('#c').style.cursor = id ? 'crosshair' : 'grab'; routePanel(); if (id) preview3(); }
const canTurn = (id) => { const B = BUILD[id]; return !!B && B.tile !== undefined && !B.shore && !(B.area && !B.extra); };
/** a quarter turn, starting from the way it would have faced */
function turnIt() { if (!canTurn(game.tool)) return; turn = ((turn < 0 ? view.faces ?? 0 : turn) + 1) & 3; play('tick'); preview3(); }
const STYLE = /bridge$|^suspension$/;
const corner = (b, t) => ({ x: Math.floor(t.x - (b.size - 1) / 2), y: Math.floor(t.z - (b.size - 1) / 2) });
const PINK = 0xff2d95, OK = 0xffffff, BAD = 0xff3355, KEEP = 0x5fd0ff, WATER = 0xffd34a;
/** the places an area tool would fill between where the drag began and where it is now */
function area(id, a, b) {
  const B = BUILD[id], s = B.size, out = [], n = (d) => Math.sign(d) * Math.floor(Math.abs(d) / s); const nx = n(b.x - a.x), ny = n(b.y - a.y);
  for (let j = 0; j <= Math.abs(ny) && j < 60; j++) for (let i = 0; i <= Math.abs(nx) && i < 60; i++) out.push({ x: a.x + i * s * (Math.sign(nx) || 1), y: a.y + j * s * (Math.sign(ny) || 1) }); return out;
}
function preview3() {
  view.model(null); let show = null;
  const id = game.tool, B = thing(id); if (id === 'busroute' && !hover) return view.ghost.show(routeCells()); if (!id || !hover) return view.ghost.hide(); const c = game.city, cells = []; let text = '', bad = false, cost = 0;
  if (B.aim) { const x = Math.floor(hover.x), y = Math.floor(hover.z), R = { dquake: 14 + force * 6, dtyphoon: 7 + force * 2.5, dlightning: 6 + force * 2, dmeteor: 1.8 + force * 1.6, dcrash: 0.9 + force * 0.7 }[id] || 0.5; bad = c.value(x, y) < 0; for (let j = Math.floor(-R); j <= R; j++) for (let i = Math.floor(-R); i <= R; i++) { const d = Math.hypot(i, j); if (c.value(x + i, y + j) >= 0 && (R < 8 ? d <= R : d <= R && d > R - 1 || d < 0.6)) cells.push({ x: x + i, y: y + j, c: BAD }); } text = B.name; } else
  if (id === 'metro') { const x = Math.floor(hover.x), y = Math.floor(hover.z), k = c.checkMetro(x, y); cells.push({ x, y, c: k.ok ? OK : BAD }); bad = !k.ok; text = k.ok ? money(k.cost) : k.why; }
  else if (digging) { const at = { x: Math.floor(hover.x), y: Math.floor(hover.z) }; for (const p of drag && drag.tool ? area('bulldozer', drag.a, at) : [at]) cells.push({ ...p, c: (digging === 'pipe' ? c.pipes : c.tubes).has(p.y * c.size + p.x) ? BAD : 0x777788 }); }
  else if (id === 'busroute' || id === 'busstop') {
    const x = Math.floor(hover.x), y = Math.floor(hover.z), i = y * c.size + x, has = c.stops.has(i), r = has ? null : c.checkStop(x, y); cells.push(...routeCells(), { x, y, c: has || r.ok ? 0xffffff : BAD }); bad = !has && !r.ok; text = bad ? r.why : id === 'busstop' ? (has ? 'There\'s a stop here' : money(50)) : route.stops.length > 1 && route.stops[0] === i ? 'Finish the route' : has ? 'Add this stop' : `New stop, ${money(50)}`;
  } else if (B.line) {
    const at = { x: Math.floor(hover.x), y: Math.floor(hover.z) };
    if (drag && drag.tool) { const p = drag.plan = c.plan(id, drag.a.x, drag.a.y, at.x, at.y); for (const t of p.tiles) cells.push({ x: t.x, y: t.y, c: p.cost > c.funds ? BAD : t.have ? KEEP : t.station ? PINK : t.r ? 0xffa51f : t.water || t.cross || t.over ? WATER : OK }); const n = p.tiles.filter(t => !t.have).length; text = !p.tiles.length ? p.why || 'No way through' : !p.reached ? `${money(p.cost)}, as close as it can get` : n ? money(p.cost) : 'Already joined'; bad = p.cost > c.funds || !p.tiles.length; if (id === 'wire' && p.tiles.length) { const z = c.reached(p.tiles); if (z.length) text += `, reaches ${z.length} ${z.length === 1 ? 'building' : 'buildings'}`; for (const q of z) for (let j = 0; j < q.size; j++) for (let i = 0; i < q.size; i++) cells.push({ x: q.x + i, y: q.y + j, c: KEEP }); } if (id === 'pipe' && p.tiles.length) { const z = c.quenched(p.tiles); if (z.length) text += `, reaches ${z.length} ${z.length === 1 ? 'building' : 'buildings'} with no water`; for (const q of z) for (let j = 0; j < q.size; j++) for (let i = 0; i < q.size; i++) cells.push({ x: q.x + i, y: q.y + j, c: KEEP }); } if (p.cost > c.funds) text = `${money(p.cost)}: not enough money`; }
    else { const z = c.zoneAt(at.x, at.y); if (z) for (let j = 0; j < z.size; j++) for (let i = 0; i < z.size; i++) cells.push({ x: z.x + i, y: z.y + j, c: KEEP }); else cells.push({ ...at, c: KEEP }); text = STYLE.test(id) ? 'Drag across the water, bank to bank' : id === 'pipe' ? (c.waterInfo.give ? 'Drag past buildings that need water' : 'Drag from a pump or water tower') : id === 'motorway' ? 'Drag from one road to another' : id === 'metroline' ? 'Drag to the next station' : z ? 'Drag from here' : 'Drag to where it should end'; }
  } else {
    const at = corner(B, hover), list = drag && drag.tool && B.area ? area(id, drag.a, at) : [at]; let n = 0; if (canTurn(id) && B.size) show = list[list.length - 1];
    for (const p of list) { const r = c.check(id, p.x, p.y); if (r.hill && list.length === 1) text = r.ok ? `Flatten the hill, ${money(r.cost)}` : r.why; let ok = r.ok || r.why === 'Not enough money'; if (ok) { cost += r.cost; n++; } if (ok && cost > c.funds) { ok = false; bad = true; text = 'Not enough money'; } if (!r.ok && list.length === 1) { bad = true; text = r.why || ''; }
      const z = id === 'bulldozer' && c.zoneAt(p.x, p.y); if (z && list.length === 1) { for (let j = 0; j < z.size; j++) for (let i = 0; i < z.size; i++) cells.push({ x: z.x + i, y: z.y + j, c: BAD }); } else for (let j = 0; j < B.size; j++) for (let i = 0; i < B.size; i++) cells.push({ x: p.x + i, y: p.y + j, c: id === 'bulldozer' ? (ok ? BAD : 0x777788) : ok ? OK : BAD }); }
    if (!text) text = id === 'bulldozer' ? (cost > 24 && n > 1 ? money(cost) : '') : money(cost) + (n > 1 ? ` for ${n}` : '');
  }
  view.ghost.show(cells); if (show) { view.model(id, show.x, show.y, turn); if (turn < 0) view.faces = view.dummyTurn; } const t = $('#tip'); t.hidden = !text; t.textContent = text; t.classList.toggle('bad', bad); t.style.left = Math.min(innerWidth - t.offsetWidth - 26, hover.px) + 'px'; t.style.top = Math.min(innerHeight - 60, hover.py) + 'px';
}
function apply() {
  const id = game.tool, B = thing(id), c = game.city; if (!hover || !id) return; if (B.aim) return strike(id, Math.floor(hover.x), Math.floor(hover.z));
  if (digging) { const n = c.undoable(digging === 'pipe' ? 'pipe' : 'metroline', () => { let k = 0; for (const p of area('bulldozer', drag.a, { x: Math.floor(hover.x), y: Math.floor(hover.z) })) if (digging === 'pipe' ? c.dozePipe(p.y * c.size + p.x) : c.dozeTube(p.y * c.size + p.x)) k++; return k; }); c.waterNow(); play(n ? 'break' : 'no'); routePanel(); return ui(true); }
  if (id === 'busroute') return routeClick(Math.floor(hover.x), Math.floor(hover.z));
  c.undoable(id, () => lay(id, B, c)); c.powerNow(); if (id === 'busstop' || id === 'bulldozer' || /^(metro|pipe$|pump$|watertower$)/.test(id)) routePanel(); ui(true);
}
function strike(id, x, y) {
  const c = game.city; if (c.value(x, y) < 0) return; if (c.speed === 0) setSpeed(setSpeed.last || 2); const r = c.strike(id, { x, y }, force); if (!r) { play('no'); return news(id === 'dmeltdown' ? 'There\'s no nuclear power station' : id === 'dflood' ? 'There\'s no water near enough' : 'Nothing there for it to hit', 'bad'); }
  play({ dfire: 'break', dquake: 'rumble', dtyphoon: 'wind', dtornado: 'wind', dlightning: 'boom', dflood: 'wind', dmonster: 'roar' }[id] || 'boom'); if (r.shake) view.shake = Math.max(view.shake, r.shake); setTool(null);
}
function lay(id, B, c) {
  if (B.line) { const p = drag.plan || c.plan(id, drag.a.x, drag.a.y, Math.floor(hover.x), Math.floor(hover.z)); if (!p.tiles.length) { if (p.why) news(p.why, 'bad'); return play('no'); } if (p.cost > c.funds) { news('Not enough money for that', 'bad'); return play('no'); } const r = c.line(id, p.tiles); if (r.built) { play('build'); for (const t of p.tiles) if (!t.have) view.fx.dust(t.x + 0.5, t.y + 0.5, 2); } else if (r.why) play('no'); return; }
  const at = corner(B, hover), list = B.area ? area(id, drag.a, at) : [at]; let n = 0, why = ''; const hit = new Set();
  for (const p of list) { if (id === 'bulldozer') { const z = c.zoneAt(p.x, p.y); if (z) { const k = z.cx + z.cy * 999; if (hit.has(k)) continue; hit.add(k); } if (hit.size && !z && list.length > 1 && c.value(p.x, p.y) >= Tile.RUBBLE && c.value(p.x, p.y) <= Tile.LASTRUBBLE && inRubble(hit, p)) continue; } const r = c.place(id, p.x, p.y, false, canTurn(id) && turn >= 0 ? turn : undefined); if (r.ok) { n++; for (let k = 0; k < B.size; k++) view.fx.dust(p.x + B.size / 2, p.y + B.size / 2, 6); } else { why = r.why; if (why === 'Not enough money') break; } }
  if (n) play(id === 'bulldozer' ? 'break' : 'build'); else if (why || id !== 'bulldozer') { play('no'); if (why) news(why, 'bad'); }
}
const inRubble = (hit, p) => [...hit].some(k => { const y = Math.floor(k / 999), x = k % 999; return p.x >= x - 1 && p.x <= x + 4 && p.y >= y - 1 && p.y <= y + 4; });
function inspect(px, py) {
  const g = view.pick(px, py), box = $('#info'); if (!g) return; const x = Math.floor(g.x), y = Math.floor(g.z), c = game.city, v = c.value(x, y); if (v < 0) { box.hidden = true; return; } const z = c.zoneAt(x, y), bm = c.sim.blockMaps, q = (m, s, l) => l[Math.max(0, Math.min(l.length - 1, bm[m].worldGet(x, y) >> s))];
  const q9 = y * c.size + x, d = z && describe(z.value, z.extra), n = c.deck.has(q9) && !z ? (c.deck.get(q9).r ? 'Motorway slip road' : 'Motorway') : c.roundAt(q9) >= 0 ? (c.rounds.get(c.roundAt(q9)) === 3 ? 'Roundabout' : 'Mini roundabout') : c.metros.has(q9) ? (c.joined().on.has(q9) ? 'Metro station' : 'Metro station (not joined up)') : c.hill[q9] ? 'Hill' : z ? BUILD[d.kind].name + (!z.extra && isEmptyZone(z.value) ? ' (nobody yet)' : '') : isWater(v) ? 'Water' : v === Tile.DIRT ? 'Grass' : v < Tile.RUBBLE ? 'Trees' : v < Tile.FLOOD ? 'Rubble' : v < Tile.RADTILE ? 'Flood water' : v === Tile.RADTILE ? 'Radiation' : v < Tile.ROADBASE ? 'Fire' : v <= Tile.LASTROAD ? (c.stops.has(y * c.size + x) ? 'Bus stop' : c.bridges.has(q9) ? ['', 'Stone bridge', 'Steel bridge', 'Suspension bridge'][c.bridges.get(q9).s] : 'Road') : v <= Tile.LASTPOWER ? 'Power line' : v <= Tile.LASTRAIL ? 'Railway' : v === Tile.FOUNTAIN ? 'Park' : 'Building';
  const B2 = z ? BUILD[d.kind] : {}; const rows = [['Land value', q('landValueMap', 6, ['Low', 'Fair', 'Good', 'High'])], ['Crime', q('crimeRateMap', 6, ['Safe', 'Some', 'High', 'Dangerous'])], ['Pollution', q('pollutionDensityMap', 6, ['None', 'Some', 'High', 'Very high'])]]; if (z) { if (B2.sim) rows.unshift([B2.sim === 'homes' ? 'People' : 'Jobs', Math.round((B2.people || B2.jobs * 8) * 20 * c.extra(z.cx, z.cy).o).toLocaleString('en-GB')]); if (B2.upkeep) rows.push(['Costs', money(B2.upkeep) + ' a year']); if (c.needsWater(z)) rows.unshift(['Water', c.isDry(z.cx, z.cy) ? 'No water' : 'Yes']); if (!B2.noPower) rows.unshift(['Power', z.powered ? 'Yes' : 'No power']); } if (z && (d.level !== undefined || z.extra && !B2.noRoad) && !c.byRoad(z)) rows.splice(1, 0, ['Road', 'Not beside one']);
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
  if (!hover) return; const B = thing(game.tool); drag = { tool: true, a: B.line || digging || B.aim ? { x: Math.floor(hover.x), y: Math.floor(hover.z) } : corner(B, hover) }; preview3();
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
  hover = where(e) || hover; if (!cancel) { if (thing(game.tool).line) preview3(); apply(); } drag = null; if (e.pointerType === 'touch') { hover = null; view.ghost.hide(); $('#tip').hidden = true; } else preview3();
};
cv.addEventListener('pointerup', (e) => up(e, false)); cv.addEventListener('pointercancel', (e) => up(e, true));
cv.addEventListener('pointerleave', () => { if (!drag) { hover = null; view.ghost.hide(); $('#tip').hidden = true; } });
cv.addEventListener('wheel', (e) => { e.preventDefault(); if (!game.started) return; const k = Math.exp(Math.max(-80, Math.min(80, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0022), g = view.pick(e.clientX, e.clientY), t = view.to, old = t.dist; t.dist = Math.max(4.5, Math.min(170, t.dist * k)); if (g && k < 1) { const f = 1 - t.dist / old; t.x += (g.x - t.x) * f; t.z += (g.z - t.z) * f; } }, { passive: false });
function pan(dx, dy) { const t = view.to, k = t.dist * 2 * Math.tan(view.camera.fov * Math.PI / 360) / innerHeight, a = -dx * k, b = -dy * k / Math.sin(t.pitch), c = Math.cos(t.yaw), s = Math.sin(t.yaw); t.x += a * c + b * s; t.z += -a * s + b * c; }
function keys(dt) { if (!held.size || !game.started) return; const h = (...k) => k.some(x => held.has(x)), s = innerHeight * 0.9 * dt, x = (h('KeyA', 'ArrowLeft') ? 1 : 0) - (h('KeyD', 'ArrowRight') ? 1 : 0), y = (h('KeyW', 'ArrowUp') ? 1 : 0) - (h('KeyS', 'ArrowDown') ? 1 : 0); if (x || y) pan(x * s, y * s); if (h('KeyQ')) view.to.yaw -= dt * 1.6; if (h('KeyE')) view.to.yaw += dt * 1.6; if (h('Equal', 'NumpadAdd')) view.to.dist *= Math.exp(-dt * 1.4); if (h('Minus', 'NumpadSubtract')) view.to.dist *= Math.exp(dt * 1.4); }
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyZ' && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && game.started && !document.querySelector('.modal')) { e.preventDefault(); return undo(); }
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return; wake();
  if (e.key === 'Escape') { if (document.querySelector('.modal')) return closeModal(); if (drag) { drag = null; preview3(); } else if (game.tool) setTool(null); else tray(null); return; }
  if (!game.started || document.querySelector('.modal')) return; if (e.code === 'Space' && e.target.tagName === 'BUTTON') e.target.blur(); if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.code === 'Space' && !e.repeat) spaceAt = performance.now(); held.add(e.code); if (e.code === 'KeyR') turnIt(); if (/^Digit[1-3]$/.test(e.code)) setSpeed(+e.code[5]);
});
addEventListener('keyup', (e) => { held.delete(e.code); if (e.code === 'Space' && game.started && !document.querySelector('.modal') && performance.now() - spaceAt < 300 && !drag && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) setSpeed(game.city.speed ? 0 : setSpeed.last || 2); });
addEventListener('blur', () => held.clear());
try { const u = store.get('os:user'); if (/^\d+$/.test(u || '')) { who = u; } const s = store.get(cityKey()); if (s) saved = JSON.parse(s); } catch {}
window.__sim = game; // for the tests
buildUI(); preview();
$('#load').remove(); requestAnimationFrame(loop); gifts.start(game); account(); view.onBolt = () => play('boom');
setTool(null);
