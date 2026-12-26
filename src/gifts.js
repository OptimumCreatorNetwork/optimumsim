/* Optimum Sim: gifts from a LIVE that do things in the city.

   ACTIONS below is the list of things a gift can do. To add one, add an entry: it then shows up in the settings panel
   by itself. Each has: group, name, icon, what (one line for the panel), say (what the banner says), and run(o), where
   o = { n: how many, amount, by: who sent it, gift: the gift's name }. run returns nothing/false when there was nothing
   to do, or where it happened ({ x, y, shake }) or true. `amount` (optional) adds a number box to the rule, with that
   number to start with.

   Gifts arrive in one of three ways:
   - from Optimum Creator Studio on the same computer (its gift alerts feed, ws://127.0.0.1:7477), when switched on
   - window.OptimumSim.gift({ name, coins, count, by }) or .action('fire', { by, count, amount })
   - postMessage from the page around the game: { type: 'optimum-sim', gift: {…} } or { type: 'optimum-sim', action: 'fire', by, count }
   Part of Optimum Sim, GPL-3. */
import { play } from './sound.js';
const G = window, now = () => performance.now(), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), money = (n) => '£' + Math.round(n).toLocaleString('en-US');
let game = null; const city = () => game.city;
const times = (n, f) => { let at = null; for (let i = 0; i < Math.min(n, 10); i++) at = f() || at; return at; };
const RANDOM = ['fire', 'tornado', 'monster', 'quake', 'flood', 'typhoon', 'lightning', 'crash', 'meteor'];

export const ACTIONS = {
  disaster: { group: 'Disasters', name: 'Random disaster', icon: '🎲', what: 'Any one of the disasters below.', say: 'sent a disaster', big: true,
    run(o) { for (const id of [...RANDOM].sort(() => Math.random() - 0.5)) { const at = ACTIONS[id].run(o); if (at) { o.say = ACTIONS[id].say; o.icon = ACTIONS[id].icon; return at; } } } },
  fire: { group: 'Disasters', name: 'Start a fire', icon: '🔥', what: 'Fire breaks out in a building and may spread. Fire stations help.', say: 'started a fire', run: (o) => times(o.n, () => city().startFire()) },
  tornado: { group: 'Disasters', name: 'Tornado', icon: '🌪️', what: 'A tornado wanders through the city.', say: 'sent a tornado', run: (o) => { play('wind'); return times(Math.min(o.n, 4), () => city().tornado()); } },
  monster: { group: 'Disasters', name: 'Monster', icon: '👾', what: 'A giant jelly monster stomps through town.', say: 'let a monster loose', run: (o) => { play('roar'); return times(Math.min(o.n, 4), () => city().monster()); } },
  quake: { group: 'Disasters', name: 'Earthquake', icon: '🏚️', what: 'Shakes part of the city, breaking buildings and roads.', say: 'set off an earthquake', run: (o) => { const at = times(Math.min(o.n, 3), () => city().earthquake()); if (at) play('rumble'); return at; } },
  flood: { group: 'Disasters', name: 'Flood', icon: '🌊', what: 'Water rises over the shore nearest the city.', say: 'flooded the city', run: (o) => times(Math.min(o.n, 4), () => city().flood()) },
  typhoon: { group: 'Disasters', name: 'Typhoon', icon: '🌀', what: 'Wind and rain cross the city, flooding shores and tearing down power lines.', say: 'sent a typhoon', run: () => { const at = city().typhoon(null, 2); if (at) play('wind'); return at; } },
  lightning: { group: 'Disasters', name: 'Lightning storm', icon: '⛈️', what: 'Lightning strikes the city and starts fires.', say: 'sent a lightning storm', run: () => { const at = city().thunder(null, 2); if (at) play('rumble'); return at; } },
  crash: { group: 'Disasters', name: 'Plane crash', icon: '✈️', what: 'A plane comes down on a building.', say: 'brought a plane down', run: (o) => times(o.n, () => { const at = city().crash(); return at && { ...at, shake: 0.6 }; }) },
  meteor: { group: 'Disasters', name: 'Meteor', icon: '☄️', what: 'Flattens a small area.', say: 'dropped a meteor', run: (o) => times(o.n, () => { const at = city().crash(3.4, null); if (at) play('boom'); return at && { ...at, shake: 1.2 }; }) },
  meltdown: { group: 'Disasters', name: 'Nuclear meltdown', icon: '☢️', what: 'Blows up a nuclear power station, if there is one.', say: 'caused a meltdown', run: () => city().meltdown() },

  moneyUp: { group: 'Money', name: 'Give money', icon: '💰', what: 'Adds the amount you set.', say: 'gave the city', amount: 1000, run(o) { const n = o.amount * o.n; city().addFunds(n); o.say = `gave the city ${money(n)}`; play('coin'); return true; } },
  moneyDown: { group: 'Money', name: 'Take money', icon: '💸', what: 'Takes away the amount you set.', say: 'took money', amount: 500, run(o) { const n = Math.min(o.amount * o.n, city().funds - (cfg.keep ? 1000 : 0)); if (n <= 0) return; city().takeFunds(n); o.say = `took ${money(n)} from the city`; play('lose'); return true; } },

  demolish: { group: 'Break things', name: 'Demolish a building', icon: '🧨', what: 'Knocks down a random building. Power stations are left until last.', say: 'demolished a building', run: (o) => { const at = times(o.n, () => city().demolish()); if (at) play('boom'); return at; } },
  breakRoad: { group: 'Break things', name: 'Break a road', icon: '🚧', what: 'Digs up a stretch of road.', say: 'broke a road', amount: 3, unit: 'tiles', run: (o) => { const at = times(o.n, () => city().breakLine('road', clamp(o.amount, 1, 50))); if (at) play('break'); return at; } },
  breakWire: { group: 'Break things', name: 'Break a power line', icon: '⚡', what: 'Cuts a stretch of power line.', say: 'broke a power line', amount: 2, unit: 'tiles', run: (o) => { const at = times(o.n, () => city().breakLine('wire', clamp(o.amount, 1, 50))); if (at) play('break'); return at; } },
  burstPipe: { group: 'Break things', name: 'Burst a water pipe', icon: '💧', what: 'Breaks a stretch of water pipe, so buildings past it run dry.', say: 'burst a water pipe', amount: 3, unit: 'tiles', run: (o) => { const at = times(o.n, () => city().burstPipe(clamp(o.amount, 1, 50))); if (at) play('break'); return at; } },
  powerCut: { group: 'Break things', name: 'Power cut', icon: '🔌', what: 'The whole city goes dark for a while.', say: 'cut the power', amount: 20, unit: 'seconds', run: (o) => { const at = city().powerCut(Math.round(clamp(o.amount, 1, 600) * o.n * game.stepsPerSecond())); if (at) play('down'); return at; } },

  rescue: { group: 'Help', name: 'Emergency rescue', icon: '🚒', what: 'Puts out fires, dries floods, clears radiation, and sends monsters and tornadoes away.', say: 'rescued the city', run: () => { const at = city().rescue(); if (at) play('good'); return at; } },
  cleanUp: { group: 'Help', name: 'Clear the rubble', icon: '🧹', what: 'Clears all the rubble for free.', say: 'cleared the rubble', run: () => city().cleanUp() },
  repair: { group: 'Help', name: 'Repair everything', icon: '🛠️', what: 'Every broken road, bridge, power line, water pipe, motorway and building goes back up for free.', say: 'repaired the city', run: (o) => { const at = city().repairAll(); if (at) { play('good'); o.say = `repaired ${at.n} ${at.n === 1 ? 'thing' : 'things'}`; } return at; } },
  grow: { group: 'Help', name: 'Building boom', icon: '🏗️', what: 'Homes, shops and factories grow a size.', say: 'started a building boom', amount: 6, unit: 'buildings', run: (o) => { const at = city().grow(clamp(o.amount, 1, 200) * o.n); if (at) { play('good'); game.view.fx.sparkle(at.x + 0.5, at.y + 0.5); } return at; } },
  freeBuilding: { group: 'Help', name: 'Free building', icon: '🎁', what: 'Something useful for free: a park, police, a school, a cinema, a café and more.', say: 'gave a free building', run: (o) => times(o.n, () => { const F = { police: 'police station', fire: 'fire station', hospital: 'hospital', school: 'school', park: 'park', cinema: 'cinema', arcade: 'gaming arcade', dentist: 'dentist', watertower: 'water tower', monument: 'monument', playground: 'playground', cafe: 'café', restaurant: 'restaurant', pub: 'pub', library: 'library', garden: 'garden', museum: 'museum', pool: 'swimming pool', supermarket: 'supermarket' }, L = Object.keys(F), id = L[Math.floor(Math.random() * L.length)], at = city().gift(id); if (at) { o.say = `gave a free ${F[id]}`; play('good'); game.view.fx.sparkle(at.x + 0.5, at.y + 0.5); } return at; }) },
  fireworks: { group: 'Help', name: 'Fireworks', icon: '🎆', what: 'Just for fun: fireworks over the city.', say: 'set off fireworks', run: (o) => { game.fireworks(8 * Math.min(o.n, 10)); return true; } },
};

/* ---------- the next gift in line ---------- */
const queue = []; let nextAt = 0;
function tick() {
  if (!game || !queue.length || !game.playing() || now() < nextAt) return; nextAt = now() + 700;
  const o = queue.shift(), A = ACTIONS[o.id]; let at = null;
  try { at = A.run(o); } catch (e) { console.error('gift action', o.id, e); }
  if (at && typeof at === 'object' && at.x !== undefined) { if (cfg.look) game.lookAt(at.x, at.y); if (at.shake) game.view.shake = Math.max(game.view.shake, at.shake); }
  banner(o, A, !!at);
}
setInterval(tick, 100);

/** put an action in line */
export function action(id, o = {}) {
  const A = Object.hasOwn(ACTIONS, id) && ACTIONS[id]; if (!A) return false;
  const amount = A.amount ? clamp(Math.round(+o.amount || A.amount), 1, 1e8) : 0;
  queue.push({ id, amount, n: clamp(Math.floor(+o.count || 1), 1, 1000), by: String(o.by || '').slice(0, 40), gift: String(o.gift || '').slice(0, 60), image: String(o.image || '') });
  if (queue.length > 100) queue.shift();
  return true;
}

/* ---------- settings (kept in this browser) ---------- */
const DEFAULTS = { studio: false, banner: true, look: true, keep: true, rules: [
  { on: true, action: 'moneyUp', gift: 'Rose', coins: 0, amount: 1000 }, { on: true, action: 'moneyDown', gift: 'GG', coins: 0, amount: 500 }, { on: true, action: 'breakRoad', gift: 'Ice Cream Cone', coins: 0, amount: 3 },
  { on: true, action: 'demolish', gift: 'Finger Heart', coins: 0 }, { on: true, action: 'rescue', gift: 'Perfume', coins: 0 }, { on: true, action: 'disaster', gift: 'Doughnut', coins: 0 } ] };
export let cfg = JSON.parse(JSON.stringify(DEFAULTS)); let seen = [];
try { const s = JSON.parse(localStorage.getItem('os:gifts') || 'null'); if (s && Array.isArray(s.rules)) cfg = { ...cfg, ...s, rules: s.rules.filter(r => r && typeof r === 'object') }; const l = JSON.parse(localStorage.getItem('os:giftsSeen') || '[]'); if (Array.isArray(l)) seen = l.filter(x => x && x.name); } catch {}
const save = () => { try { localStorage.setItem('os:gifts', JSON.stringify(cfg)); } catch {} };

const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** a gift arrived: do what its rules say. A rule naming the gift wins over the "any gift worth at least" rules,
    and of those the highest one the gift reaches is used */
export function gift(g) {
  const name = String(g.name || ''), coins = +g.coins || 0, count = Math.max(1, Math.floor(+g.count || 1));
  if (name && !seen.some(x => x.name === name)) { seen.push({ name, coins }); seen = seen.slice(-200); try { localStorage.setItem('os:giftsSeen', JSON.stringify(seen)); } catch {} if (panel) fillNames(); }
  const on = cfg.rules.filter(r => r.on && Object.hasOwn(ACTIONS, r.action));
  let hits = on.filter(r => r.gift && norm(r.gift) === norm(name));
  if (!hits.length) { const c = on.filter(r => !r.gift && r.coins > 0 && coins >= r.coins), top = Math.max(0, ...c.map(r => r.coins)); hits = c.filter(r => r.coins === top); }
  for (const r of hits) action(r.action, { by: g.by, count, gift: name, image: g.image, amount: r.amount });
  return hits.length;
}

/* ---------- Optimum Creator Studio on this computer ---------- */
// Browsers now ask before a website may talk to an app on the computer, and don't even ask when the game sits inside
// another site's page. So after a few tries, say so and offer the game in a tab of its own.
let misses = 0;
async function help() {
  const el = panel && panel.querySelector('.why'); if (!el) return;
  if (!cfg.studio || misses < 3) { el.replaceChildren(); return; }
  let denied = false; try { denied = (await navigator.permissions.query({ name: 'loopback-network' })).state === 'denied'; } catch {}
  el.replaceChildren(denied ? 'Your browser is blocking the connection. ' : 'Can\'t find Creator Studio yet. Check that it\'s open on this computer. ');
  if (G.top !== G) el.append('Inside a web page the browser may not allow it, so try ', Object.assign(document.createElement('a'), { href: location.href, target: '_blank', rel: 'noopener', textContent: 'opening the game in its own tab' }), '.');
  else if (denied) el.append('Click the icon beside the address, open the site\'s settings, and allow access to apps on this device.');
}
let ws = null, wsState = 'off', port = 7477, retry = 0; const streaks = new Map();
function setState(s) { wsState = s; const el = panel && panel.querySelector('.st'); if (el) { el.className = 'st ' + s; el.textContent = { off: 'Off', trying: 'Looking for Creator Studio…', on: 'Connected to Creator Studio' }[s]; } }
function connect() {
  clearTimeout(retry); if (ws) { const w = ws; ws = null; try { w.close(); } catch {} }
  if (!cfg.studio) return setState('off');
  if (wsState !== 'on') setState('trying');
  let w; try { w = ws = new WebSocket(`ws://127.0.0.1:${port}/api/ws?w=giftAlerts`); } catch { retry = setTimeout(connect, 5000); return; }
  w.onopen = () => { if (ws === w) { misses = 0; setState('on'); help(); } };
  w.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.kind !== 'gift' || !m.gift) return; const g = m.gift;
    // a run of the same gift arrives as a growing count: only what's new counts
    const key = g.key || (g.user && g.user.username) + '|' + g.name, last = streaks.get(key), total = Math.max(1, +g.count || 1);
    const fresh = last && Date.now() - last.t < 15000 && total >= last.n && !last.end ? total - last.n : last && last.end && Date.now() - last.t < 3000 && total === last.n ? 0 : total;
    streaks.set(key, { n: total, t: Date.now(), end: !!g.end }); if (streaks.size > 500) streaks.delete(streaks.keys().next().value);
    if (fresh > 0) gift({ name: g.name, coins: g.coins, count: fresh, by: g.user && (g.user.nickname || g.user.username), image: g.image }); };
  w.onclose = () => { if (ws !== w) return; misses = wsState === 'on' ? 0 : misses + 1; help(); ws = null; const was = wsState === 'on'; setState(cfg.studio ? 'trying' : 'off'); if (!was) port = port >= 7480 ? 7477 : port + 1; if (cfg.studio) retry = setTimeout(connect, was ? 1000 : 2500); };
}

/* ---------- the banner ---------- */
const css = `
.os-b{position:fixed;left:50%;top:max(9vh,64px);transform:translate(-50%,-14px);display:flex;align-items:center;gap:12px;max-width:min(560px,86vw);padding:10px 18px 10px 12px;border-radius:14px;color:#fff;font:600 clamp(15px,2.1vmin,24px)/1.25 Barlow,system-ui,sans-serif;background:rgba(16,9,44,.92);box-shadow:0 0 0 2px #ff2d95,0 10px 34px rgba(255,45,149,.35);opacity:0;transition:.25s;pointer-events:none;z-index:5}
.os-b.in{opacity:1;transform:translate(-50%,0)}.os-b i{font-style:normal;font-size:1.7em;line-height:1}.os-b img{width:1.9em;height:1.9em;object-fit:contain}.os-b b{color:#ff9fd6}.os-b.no{box-shadow:0 0 0 2px #6d5fc0,0 10px 30px rgba(0,0,0,.4)}
.os-p{position:fixed;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;background:rgba(4,2,14,.72);font:500 15px/1.45 Barlow,system-ui,sans-serif;color:#ece9ff;touch-action:auto;user-select:text;-webkit-user-select:text}
.os-p>div{box-sizing:border-box;width:min(720px,96vw);max-height:94vh;overflow:auto;padding:22px;border-radius:16px;background:#130b33;box-shadow:0 0 0 2px #5a4ba6,0 24px 70px rgba(0,0,0,.6)}
.os-p h2{margin:0 0 4px;font-size:23px;color:#ff9fd6}.os-p p{margin:0 0 14px;color:#b9b2dd}.os-p label{display:flex;gap:9px;align-items:flex-start;margin:8px 0;cursor:pointer}.os-p label small{display:block;color:#a49ccc;font-size:13px}
.os-p input[type=checkbox]{width:18px;height:18px;margin:2px 0 0;accent-color:#ff2d95;flex:none}
.os-p .row{display:grid;grid-template-columns:22px minmax(0,1.25fr) minmax(0,1.5fr) auto auto;gap:8px;align-items:center;padding:8px 0;border-top:1px solid #2c2160}
.os-p select,.os-p input[type=text],.os-p input[type=number]{box-sizing:border-box;width:100%;min-width:0;padding:8px 9px;border:1px solid #4b3f8f;border-radius:8px;background:#0b0622;color:#fff;font:inherit}
.os-p .what{display:grid;gap:6px}.os-p .amt{display:flex;gap:6px;align-items:center;color:#b9b2dd;font-size:14px}.os-p .amt input{width:110px!important}
.os-p .when{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:6px}
.os-p button{padding:8px 13px;border:0;border-radius:8px;background:#35297a;color:#fff;font:inherit;font-weight:600;cursor:pointer}.os-p button:hover{background:#4637a0}.os-p button.go{background:#c9116b}.os-p button.go:hover{background:#ec1f85}.os-p :is(button,input,select):focus-visible{outline:2px solid #5fd0ff;outline-offset:1px}
.os-p .foot{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;margin-top:16px}.os-p .st{display:inline-block;margin:0 0 6px 27px;font-size:13px;color:#a49ccc}.os-p .why{margin:0 0 6px 27px;font-size:13px;color:#ffd34a}.os-p .why:empty{display:none}.os-p a{color:#5fd0ff}.os-p .st.on{color:#53fc88}.os-p .st.trying{color:#ffd34a}
@media(max-width:620px){.os-p .row{grid-template-columns:22px minmax(0,1fr) auto auto}.os-p .what{display:grid;gap:6px}.os-p .amt{display:flex;gap:6px;align-items:center;color:#b9b2dd;font-size:14px}.os-p .amt input{width:110px!important}
.os-p .when{grid-column:2/5;grid-row:2}}
@media(prefers-reduced-motion:reduce){.os-b{transition:none}}`;
const st = document.createElement('style'); st.textContent = css; document.head.append(st);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let shown = null, hideT = 0;
function banner(o, A, ok) {
  if (!cfg.banner) return; const many = A.amount && A.group === 'Money' ? 1 : o.n;
  if (shown) shown.remove(); clearTimeout(hideT);
  const b = shown = el('div', { className: 'os-b' + (ok ? '' : ' no') });
  b.append(/^https:\/\//.test(o.image) ? el('img', { src: o.image, alt: '' }) : el('i', { textContent: o.icon || A.icon }));
  const line = el('span'); line.append(el('b', { textContent: o.by || 'A viewer' }), ok ? ` ${o.say || A.say}` : ` tried “${A.name}”, but there was nothing to do`, o.gift ? ` (${o.gift}${o.n > 1 ? ' ×' + o.n : ''})` : many > 1 ? ` ×${many}` : ''); b.append(line);
  document.body.append(b); requestAnimationFrame(() => b.classList.add('in')); void b.offsetWidth;
  hideT = setTimeout(() => { b.classList.remove('in'); setTimeout(() => { b.remove(); if (shown === b) shown = null; }, 300); }, 3500);
}

/* ---------- the settings panel ---------- */
let panel = null;
const fillNames = () => { const d = panel.querySelector('datalist'); d.replaceChildren(...[...seen].sort((a, b) => a.name.localeCompare(b.name)).map(g => el('option', { value: g.name, label: g.coins ? g.coins + ' coins' : '' }))); };
export function open() {
  if (panel) return close();
  const rows = el('div');
  const draw = () => rows.replaceChildren(...cfg.rules.map((r, i) => {
    const row = el('div', { className: 'row' }), when = el('div', { className: 'when' });
    const byCoins = !r.gift && r.coins > 0 || r.by === 'coins';
    const val = byCoins ? el('input', { type: 'number', min: 1, value: r.coins || 1, title: 'Coins', oninput() { r.coins = Math.max(1, +this.value || 1); save(); } })
      : el('input', { type: 'text', value: r.gift || '', placeholder: 'Gift name', oninput() { r.gift = this.value.trim(); save(); } });
    val.setAttribute('aria-label', byCoins ? 'Coins' : 'Gift name'); if (!byCoins) val.setAttribute('list', 'os-gifts');
    const kind = el('select', { onchange() { r.by = this.value; if (this.value === 'coins') { r.gift = ''; r.coins = r.coins || 100; } else r.coins = 0; save(); draw(); } }, new Option('This gift', 'gift', false, !byCoins), new Option('Coins or more', 'coins', false, byCoins)); kind.setAttribute('aria-label', 'When');
    when.append(kind, val);
    const act = el('select', { onchange() { r.action = this.value; r.amount = ACTIONS[r.action].amount || 0; save(); draw(); } }, ...[...new Set(Object.values(ACTIONS).map(a => a.group))].map(g => { const o = el('optgroup', { label: g }); for (const [id, a] of Object.entries(ACTIONS)) if (a.group === g) o.append(new Option(a.icon + ' ' + a.name, id, false, r.action === id)); return o; })); act.setAttribute('aria-label', 'What it does'); const A = ACTIONS[r.action]; act.title = A.what; const what = el('div', { className: 'what' }, act);
    if (A.amount) { const box = el('input', { type: 'number', min: 1, value: r.amount || A.amount, oninput() { r.amount = Math.max(1, Math.round(+this.value) || A.amount); save(); } }); box.setAttribute('aria-label', A.unit || 'Amount'); what.append(el('span', { className: 'amt' }, A.unit ? '' : '£', box, A.unit || '')); }
    const on = el('input', { type: 'checkbox', checked: r.on, onchange() { r.on = this.checked; save(); } }); on.setAttribute('aria-label', 'On');
    row.append(on, what, when, el('button', { textContent: 'Test', onclick() { if (!game.playing()) return note('Start a city first, then test.'); close(); action(r.action, { by: 'Test', gift: r.gift, amount: r.amount }); } }), el('button', { textContent: '✕', title: 'Remove', onclick() { cfg.rules.splice(i, 1); save(); draw(); } }));
    return row;
  }));
  const msg = el('p'), note = (t) => { msg.textContent = t; };
  const check = (key, title, small, then) => el('label', {}, el('input', { type: 'checkbox', checked: cfg[key], onchange() { cfg[key] = this.checked; save(); then && then(); } }), el('span', {}, title, el('small', { textContent: small })));
  const box = el('div', {}, el('h2', { textContent: 'Gift actions' }), el('p', { textContent: 'Choose what your viewers\' gifts do to the city.' }),
    check('studio', 'Use gifts from Optimum Creator Studio', 'Creator Studio must be open on this computer and connected to your LIVE. Your browser may ask to allow access to apps on this device: choose Allow.', () => { port = 7477; misses = 0; connect(); help(); }), el('span', { className: 'st' }), el('div', { className: 'why' }),
    check('banner', 'Show who sent it', 'A short message each time a gift does something.'), check('look', 'Move the view to where it happens', 'So everyone sees it.'), check('keep', 'Leave me at least £1,000', 'When this is off, gifts can take all your money.'),
    rows, msg, el('datalist', { id: 'os-gifts' }),
    el('div', { className: 'foot' }, el('span', {}, el('button', { textContent: '+ Add another', onclick() { cfg.rules.push({ on: true, action: 'moneyUp', gift: '', coins: 0, amount: 1000 }); save(); draw(); } })), el('button', { className: 'go', textContent: 'Done', onclick: () => close() })));
  panel = el('div', { className: 'os-p', onpointerdown(e) { if (e.target === panel) close(); } }, box); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Gift actions');
  for (const ev of ['keydown', 'keyup']) panel.addEventListener(ev, (e) => { if (e.key === 'Escape' && ev === 'keydown') close(); e.stopPropagation(); });
  document.body.append(panel); draw(); fillNames(); setState(wsState); help(); box.querySelector('input').focus();
}
export function close() { if (panel) { panel.remove(); panel = null;  } }


/** joins the gifts to the running game */
export function start(g) { game = g; connect(); }
G.OptimumSim = { gift, action, settings: open, actions: () => Object.fromEntries(Object.entries(ACTIONS).map(([k, a]) => [k, a.name])) };
addEventListener('message', (e) => {
  if (e.source !== G.parent && e.source !== G && e.source !== G.opener) return;
  const m = e.data; if (!m || m.type !== 'optimum-sim') return;
  if (m.gift && typeof m.gift === 'object') gift(m.gift); else if (typeof m.action === 'string') action(m.action, m);
});
