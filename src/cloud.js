// Saving to the player's account on the website. The Optimum Games plugin says where (?save=/), and the browser's
// own sign-in to the site is all it needs. Without the plugin, or signed out, cities stay in this browser.
const q = new URLSearchParams(location.search).get('save'), slug = (location.pathname.match(/\/optimum-games\/([a-z0-9-]+)\//) || [])[1];
// only ever an address on this same website
const base = slug ? (q && /^\/(?![\/\\])/.test(q) ? q : '/') : null;
export const cloud = { on: !!base, user: null, login: '', state: base ? 'checking' : 'none', at: 0, server: null };
async function ask(body, extra = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), extra.keepalive ? 30000 : 12000);
  try { const r = await fetch(base + (base.includes('?') ? '&' : '?') + 'ogames_save=1', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: slug, slot: 'city', ...body }), signal: c.signal, ...extra }); const j = await r.json().catch(() => null); return { status: r.status, ...(j || { error: 'no_answer' }) }; } catch { return { status: 0, error: 'offline' }; } finally { clearTimeout(t); }
}
/** who is signed in, and what they have saved */
export async function session() {
  if (!cloud.on) return cloud; const r = await ask({ do: 'session' });
  if (r.status !== 200) { cloud.on = r.status === 0; cloud.state = r.status === 0 ? 'offline' : 'none'; return cloud; }
  cloud.login = /^https?:\/\//.test(r.login || '') ? r.login : ''; cloud.user = r.user || null; cloud.server = r.save || null; cloud.state = r.user ? 'ready' : 'out'; if (r.save) cloud.at = r.save.saved * 1000; return cloud;
}
export async function fetchCity() { const r = await ask({ do: 'get' }); if (r.status !== 200) return null; try { return { city: JSON.parse(r.data), rev: r.rev, saved: r.saved, info: r.info }; } catch { return null; } }
/** save; rev is the save this one carries on from. Answers { rev } or { newer: what's there } or { error } */
export async function putCity(text, info, rev, { force = false, leaving = false } = {}) {
  const r = await ask({ do: 'put', data: text, info, rev, force }, leaving ? { keepalive: text.length < 55000 } : {});
  if (r.status === 200) { cloud.state = 'saved'; cloud.at = r.saved * 1000; return { rev: r.rev }; }
  if (r.status === 409) { cloud.state = 'newer'; return { newer: r.save }; }
  if (r.status === 401) { cloud.state = 'out'; cloud.user = null; cloud.login = r.login || cloud.login; return { error: 'out' }; }
  if (r.status === 410) return putCity(text, info, 0, { force, leaving }); // deleted on the website: start again
  cloud.state = 'offline'; return { error: 'offline' };
}
