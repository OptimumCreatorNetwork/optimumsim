// The 3D view. The map is drawn in blocks of 16 x 16 tiles, each one mesh, rebuilt only when something in it changes.
import { AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, CanvasTexture, Raycaster, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, Plane, Matrix4, Quaternion } from 'three';
import { Tile, isWet, isWater, isBridge, zoneSize, describe, isEmptyZone, BUILD } from './city.js';
import { ZoneUtils } from './micro/Tile.js';
import { own } from './path.js';
import { Builder, building, houseTile, lotSign, shade, rng, plane, TURN } from './models.js';

const CH = 16, DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
const hash = (x, y, k = 0) => { let h = Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263) ^ Math.imul(k + 7, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (x, y, s) => { x /= s; y /= s; const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, e = (t) => t * t * (3 - 2 * t), U = e(u), V = e(v); return (hash(a, b, 3) * (1 - U) + hash(a + 1, b, 3) * U) * (1 - V) + (hash(a, b + 1, 3) * (1 - U) + hash(a + 1, b + 1, 3) * U) * V; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const DEEP = -0.55, SEA = -0.13;

export class View {
  constructor(canvas) {
    this.canvas = canvas; this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.scene = new Scene(); this.camera = new PerspectiveCamera(32, 1, 1, 420);
    this.cam = { x: 64, z: 64, yaw: 0.7, pitch: 0.86, dist: 46 }; this.to = { ...this.cam }; this.shake = 0;
    this.u = { night: { value: 0 }, snow: { value: 0 }, autumn: { value: 0 }, time: { value: 0 } };
    this.sun = new DirectionalLight(0xfff1d8, 2.6); this.sun.castShadow = true; const sh = this.sun.shadow; sh.mapSize.set(2048, 2048); sh.bias = -0.0006; sh.normalBias = 0.03; this.sky = new HemisphereLight(0xcfe6ff, 0x7d8a5a, 1.5); this.amb = new AmbientLight(0xffffff, 0.25);
    this.scene.add(this.sun, this.sun.target, this.sky, this.amb);
    this.mat = this.cityMaterial(); this.ground = new Group(); this.scene.add(this.ground); this.things = new Group(); this.scene.add(this.things);
    this.fx = new Effects(this.scene, this.mat); this.ghost = new Ghost(this.scene); this.sprites = new Map(); this.cars = null; this.quality = 2; this.slow = 0; this.dayMode = 'auto'; this.clock = 0.86; this.seasons = true; this.month = 5; this.shadowT = 0; this.bg = new Color();
    this.resize();
  }
  cityMaterial() {
    const m = new MeshLambertMaterial({ color: 0xffffff }), u = this.u;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNight: u.night, uSnow: u.snow, uAutumn: u.autumn });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tint; attribute vec4 win; varying vec3 vTint; varying vec4 vWin; varying vec3 vUpN; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = pow(tint, vec3(2.2)); vWin = win; vUpN = normal; vAt = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight, uSnow, uAutumn; varying vec3 vTint; varying vec4 vWin; varying vec3 vUpN; varying vec3 vAt;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
        .replace('#include <color_fragment>', `vec3 tintC = vTint; vec3 glowC = vTint * vWin.w * (0.25 + 1.5 * uNight);
float st = floor(vWin.z + 0.001), sd = floor(fract(vWin.z) * 255. + .5) / 255.;
if (st > 0.5 && st < 8.5) {
  vec2 cell = floor(vWin.xy), f = fract(vWin.xy), aa = max(fwidth(vWin.xy), vec2(0.001));
  vec4 r = st < 1.5 ? vec4(.2, .8, .3, .8) : st < 2.5 ? vec4(.06, .94, .18, .84) : st < 3.5 ? vec4(.3, .7, .32, .76) : st < 4.5 ? vec4(.12, .88, .34, .86) : st < 5.5 ? vec4(.03, .97, .1, .93) : vec4(.15, .85, .55, .8);
  vec2 a = smoothstep(r.xz - aa, r.xz + aa, f) * (1. - smoothstep(r.yw - aa, r.yw + aa, f));
  float w = a.x * a.y, area = (r.y - r.x) * (r.w - r.z), far = smoothstep(.3, .8, max(aa.x, aa.y)); w = mix(w, area, far);
  float h = h21(cell + sd * 91.7), lit = step(st > 4.5 ? .5 : .42, h); lit = mix(lit, .55, far);
  vec3 glass = mix(vec3(.05, .09, .15), vec3(.22, .36, .47), h * .7 + (st > 4.5 ? .3 : 0.));
  tintC = mix(tintC, glass, w * .92);
  if (sd < 0.97) glowC += w * lit * uNight * mix(vec3(1., .62, .26), vec3(.95, .9, .75), h21(cell * 1.7 + sd)) * .95;
}
if (st > 8.5) tintC = mix(tintC, mix(vec3(.75, .28, .05), vec3(.72, .48, .06), sd), uAutumn * .8);
if (uSnow > 0.) { float sn = uSnow * smoothstep(.55, .95, normalize(vUpN).y) * step(-.09, vAt.y) * (.88 + .12 * h21(floor(vAt.xz * 9.))); tintC = mix(tintC, vec3(.86, .9, .96), sn * (vWin.w > 0. ? .1 : .8)); }
diffuseColor.rgb = tintC;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glowC;');
    };
    return m;
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [1, 1.25, 2][this.quality])); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 44 : 32; this.camera.updateProjectionMatrix();
  }
  setQuality(q) { this.quality = q; this.renderer.shadowMap.enabled = q > 0; this.sun.castShadow = q > 0; this.mat.needsUpdate = true; this.resize(); this.shadowT = 0; }

  /* ---------- the map ---------- */
  setCity(city) {
    this.city = city; const S = this.S = city.size; this.nc = Math.ceil(S / CH);
    for (const m of [...this.ground.children]) { m.geometry.dispose(); this.ground.remove(m); } for (const [, s] of this.sprites) this.things.remove(s.mesh); this.sprites.clear();
    this.key = new Int32Array(S * S).fill(-1); this.dirty = new Set(); this.chunks = []; this.smoke = []; this.version = -1; this.fires = []; this.rads = []; this.dark = []; this.fx.clear();
    this.water?.geometry.dispose(); if (this.water) this.scene.remove(this.water, this.skirt); this.water = waterMesh(S, this.u); this.skirt = skirtMesh(S, this.mat); this.scene.add(this.water, this.skirt);
    if (!this.cars) this.cars = new Cars(this.scene, this.mat); this.cars.reset(city);
    this.scan(true); this.flush(999);
  }
  /** see which tiles look different from what is drawn */
  scan(force) {
    const c = this.city, S = this.S, tiles = c.map.tilesData, data = c.map.data, key = this.key; this.fires.length = this.rads.length = this.dark.length = 0;
    for (let i = 0; i < S * S; i++) {
      const v = data[i].getValue(); let k = ZoneUtils.normalizeRoad(v); const zone = data[i].isZone();
      if (v >= Tile.FIRE && v <= Tile.LASTFIRE) { k = Tile.FIRE; this.fires.push(i); } else if (v === Tile.RADTILE) this.rads.push(i); else if (v >= Tile.FLOOD && v <= Tile.LASTFLOOD) k = Tile.FLOOD; else if (isWater(v)) k = Tile.RIVER;
      if (zone) { const p = data[i].isPowered(); k += 2048 + (p ? 4096 : 0); if (!p) this.dark.push(i); }
      if (k !== key[i]) { key[i] = k; const x = i % S, y = (i / S) | 0; this.mark(x, y); }
    }
    this.fx.setDark(this.dark, S, c);
  }
  mark(x, y) { for (const [a, b] of [[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]]) if (a >= 0 && b >= 0 && a < this.S && b < this.S) this.dirty.add((a / CH | 0) + (b / CH | 0) * this.nc); }
  flush(max) { let n = 0; for (const id of this.dirty) { this.dirty.delete(id); this.buildChunk(id); this.shadowT = 0; if (++n >= max) break; } return n; }
  buildChunk(id) {
    const cx = id % this.nc, cy = (id / this.nc) | 0, b = new Builder(), x1 = Math.min(this.S, cx * CH + CH), y1 = Math.min(this.S, cy * CH + CH);
    for (let y = cy * CH; y < y1; y++) for (let x = cx * CH; x < x1; x++) this.tile(b, x, y);
    const g = toGeometry(b), old = this.chunks[id]; if (old) { old.geometry.dispose(); old.geometry = g; } else { const m = new Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.chunks[id] = m; this.ground.add(m); }
    this.smoke[id] = b.smoke;
  }
  v(x, y) { return x < 0 || y < 0 || x >= this.S || y >= this.S ? -1 : ZoneUtils.normalizeRoad(this.city.map.data[y * this.S + x].getValue()); }
  wet(x, y) { return isWet(this.v(Math.max(0, Math.min(this.S - 1, x)), Math.max(0, Math.min(this.S - 1, y)))); }
  grass(x, y) { const n = smooth(x, y, 9) * 0.65 + smooth(x + 50, y, 3.5) * 0.35; return mix([104, 168, 78], [150, 196, 98], n); }
  tile(b, x, y) {
    const v = this.v(x, y), wet = isWet(v); b.at(x, y);
    if (wet) this.shore(b, x, y);
    else { const c = [this.grass(x, y), this.grass(x, y + 1), this.grass(x + 1, y + 1), this.grass(x + 1, y)]; b.quad([0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0], c); }
    if (isWater(v) || v === Tile.DIRT) { if (v === Tile.DIRT && hash(x, y) < 0.02) { const r = hash(x, y, 1); b.lathe(0.3 + r * 0.4, 0.5, [[0.05 + r * 0.04, 0], [0, 0.07]], 5, 0x9a9f98, { turn: r * 6 }); } return; }
    const r = hash(x, y, 2);
    if (v >= Tile.TREEBASE && v < Tile.RUBBLE && !(v >= 40 && v <= 43)) { const n = r > 0.35 ? 2 : 1; for (let i = 0; i < n; i++) { const a = hash(x, y, 10 + i), c = hash(x, y, 20 + i); b.tree(n === 1 ? 0.3 + a * 0.4 : 0.22 + i * 0.42 + a * 0.16, 0.2 + c * 0.6, 1.1 + hash(x, y, 30 + i) * 0.55, smooth(x, y, 14) * 0.6 + hash(x, y, 40 + i) * 0.4); } return; }
    if ((v >= 40 && v <= 43) || v === Tile.FOUNTAIN) { b.flat(0, 0, 1, 1, 0.008, 0x7cc45c); if (v === Tile.FOUNTAIN) { b.flat(0.08, 0.08, 0.92, 0.92, 0.014, 0xd8cfb8); b.lathe(0.5, 0.5, [[0.3, 0], [0.3, 0.09], [0.25, 0.09]], 12, 0xe6e2d8, { top: 0x54b8dc }); b.lathe(0.5, 0.5, [[0.05, 0.05], [0.03, 0.26], [0.09, 0.3], [0, 0.4]], 8, 0xbfe6f2); } else { b.flat(0.42, 0, 0.58, 1, 0.014, 0xdccfae); b.tree(0.2, 0.25, 0.95, r); b.tree(0.8, 0.72, 0.85, hash(x, y, 5)); b.box(0.64, 0, 0.3, 0.72, 0.07, 0.52, 0x9a6b45); for (let i = 0; i < 4; i++) b.box(0.1 + hash(x, y, 50 + i) * 0.22, 0, 0.6 + i * 0.09, 0.14 + hash(x, y, 50 + i) * 0.22, 0.05, 0.64 + i * 0.09, [0xff5fa8, 0xffd34a, 0xffffff, 0xb07cff][i]); } return; }
    if (v >= Tile.RUBBLE && v <= Tile.LASTRUBBLE) return this.rubble(b, x, y, 0x8a8178);
    if (v >= Tile.FLOOD && v <= Tile.LASTFLOOD) { b.flat(0, 0, 1, 1, 0.05, 0x3f93b0); return; }
    if (v === Tile.RADTILE) { b.flat(0, 0, 1, 1, 0.012, 0x6f7a3a); b.lathe(0.5, 0.5, [[0.3, 0.02], [0.24, 0.05], [0, 0.07]], 7, 0x9cff3a, { glow: 0.7 }); return; }
    if (v >= Tile.FIRE && v <= Tile.LASTFIRE) { b.flat(0, 0, 1, 1, 0.012, 0x3d3632); return this.rubble(b, x, y, 0x4a403a); }
    const ro = own.road(v), ra = own.rail(v), wi = own.wire(v);
    if (ro >= 0 || ra >= 0 || wi >= 0) { if (ro >= 0) this.road(b, x, y, wet); if (ra >= 0) this.rail(b, x, y, wet, ro >= 0); if (wi >= 0) this.wire(b, x, y, wet); return; }
    // buildings: drawn once, by their centre tile
    const t = this.city.map.data[y * this.S + x];
    if (t.isZone()) {
      const s = zoneSize(v), d = describe(v), seed = Math.floor(hash(x, y, 7) * 1e9), turn = TURN[d.kind] && d.level ? Math.floor(hash(x, y, 8) * 4) : 0, from = b.w.length; b.at(x - 1, y - 1, turn, s); building(b, d, seed);
      if (isEmptyZone(v) && !(v === Tile.FREEZ && this.houses(x, y))) lotSign(b, d.kind);
      if (!t.isPowered()) for (let i = from; i < b.w.length; i += 4) { if (b.w[i + 2] >= 1 && b.w[i + 2] < 9) b.w[i + 2] = Math.floor(b.w[i + 2]) + 0.985; b.w[i + 3] *= 0.15; } // no power, no lights
    } else if (v >= Tile.LHTHR && v <= Tile.HHTHR) houseTile(b, Math.min(3, Math.floor((v - Tile.LHTHR) / 3)), Math.floor(hash(x, y, 9) * 1e9));
    else if (!this.city.zoneAt(x, y)) { b.flat(0, 0, 1, 1, 0.011, 0xa8a396); if (r < 0.5) this.rubble(b, x, y, 0x9a9488); }
  }
  houses(x, y) { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const v = this.v(x + i, y + j); if (v >= Tile.LHTHR && v <= Tile.HHTHR) return true; } return false; }
  rubble(b, x, y, col) { b.flat(0, 0, 1, 1, 0.012, shade(col, 0.85)); for (let i = 0; i < 6; i++) { const a = hash(x, y, 60 + i), c = hash(x, y, 70 + i), s = 0.05 + hash(x, y, 80 + i) * 0.09; b.at(x + a * 0.8, y + c * 0.8); b.lathe(0.1, 0.1, [[s, 0], [s * 0.7, s * 0.9]], 4, shade(col, 0.8 + a * 0.4), { turn: c * 6 }); } b.at(x, y); }
  /** water tiles slope down from the land beside them, so the shore comes out rounded */
  shore(b, x, y) {
    const w = (i, j) => this.wet(x + i, y + j), D = DEEP, n = w(0, -1), e = w(1, 0), s = w(0, 1), o = w(-1, 0);
    const corner = +n + +e + +s + +o === 2 && n !== s; // land on two sides that meet: the shore cuts across, so slanting shores come out straight
    const P = [[0, 0, n && o && w(-1, -1)], [0.5, 0, n], [1, 0, n && e && w(1, -1)], [0, 0.5, o], [0.5, 0.5, true, corner], [1, 0.5, e], [0, 1, s && o && w(-1, 1)], [0.5, 1, s], [1, 1, s && e && w(1, 1)]].map(([a, c, deep, up]) => ({ p: [a, up ? SEA + 0.02 : deep ? D : 0, c], c: deep && !up ? [176, 170, 120] : mix([226, 208, 150], this.grass(x + a, y + c), corner ? (up ? 0.6 : 0.95) : 0.45) }));
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const a = P[j * 3 + i], c = P[j * 3 + i + 1], d = P[j * 3 + i + 4], f = P[j * 3 + i + 3]; if ((i + j) % 2 === 0) { b.poly([a.p, f.p, d.p], [a.c, f.c, d.c]); b.poly([a.p, d.p, c.p], [a.c, d.c, c.c]); } else { b.poly([a.p, f.p, c.p], [a.c, f.c, c.c]); b.poly([c.p, f.p, d.p], [c.c, f.c, d.c]); } }
  }
  joins(kind, x, y) { // which neighbours a road, rail or line joins on to
    const f = own[kind], me = f(this.v(x, y)), out = [false, false, false, false];
    for (let d = 0; d < 4; d++) { if (me !== 2 && me !== (d & 1)) continue; const v = this.v(x + DX[d], y + DZ[d]), o = f(v); out[d] = o === 2 || (o >= 0 && o === (d & 1)); }
    return out;
  }
  road(b, x, y, wet) {
    const j = this.joins('road', x, y), n = j.filter(Boolean).length, A = 0x55585f, K = 0xb9b5aa, L = 0xf3ead0, h = wet ? 0.06 : 0.016, k = h + 0.006, W = 0.11;
    if (wet) { b.box(0, h - 0.09, 0, 1, h - 0.002, 1, 0x9a968e); const ud = own.road(this.v(x, y)) === 0; for (const t of [0.02, 0.92]) ud ? b.box(t, h, 0, t + 0.06, h + 0.09, 1, 0xd8d3c8) : b.box(0, h, t, 1, h + 0.09, t + 0.06, 0xd8d3c8); if ((x + y) % 2 === 0) b.box(0.36, DEEP, 0.36, 0.64, h - 0.08, 0.64, 0x8f8b84); }
    if (n === 2 && !(j[0] && j[2]) && !(j[1] && j[3])) { // a bend: drawn round
      const r = j[0] ? (j[1] ? 0 : 3) : (j[1] ? 1 : 2), N = 7; b.at(x, y, r, 1);
      const arc = (r0, r1, yy, col, from = 0, to = 1, glow = 0) => { for (let i = 0; i < N; i++) { const p = from + (to - from) * i / N, q = from + (to - from) * (i + 1) / N, P = (rr, t) => [1 - Math.cos(t * Math.PI / 2) * rr, yy, Math.sin(t * Math.PI / 2) * rr]; b.quad(P(r0, p), P(r1, p), P(r1, q), P(r0, q), col, null, 0, glow); } };
      // round the corner at the top right
      arc(W * 0.0, W, h, K); arc(W, 1 - W, h, A); arc(1 - W, 1, h, K); arc(0.49, 0.515, k, L, 0.1, 0.4); arc(0.49, 0.515, k, L, 0.6, 0.9); b.at(x, y); return;
    }
    b.flat(0, 0, 1, 1, h, A);
    const edge = [[0, 0, 1, W], [1 - W, 0, 1, 1], [0, 1 - W, 1, 1], [0, 0, W, 1]]; for (let d = 0; d < 4; d++) if (!j[d] && n > 0) b.flat(...edge[d], h + 0.004, K);
    if (n > 2) for (const [cx, cz] of [[0, 0], [1 - W, 0], [0, 1 - W], [1 - W, 1 - W]]) b.flat(cx, cz, cx + W, cz + W, h + 0.005, K);
    if (n === 2 || n === 1) { const ud = j[0] || j[2]; for (const t of [0.12, 0.62]) ud ? b.flat(0.488, t, 0.512, t + 0.26, k, L) : b.flat(t, 0.488, t + 0.26, 0.512, k, L); if (n === 2 && !wet && (x + y) % 3 === 0) { const [px, pz, qx, qz] = ud ? [0.05, 0.5, 0.3, 0.5] : [0.5, 0.05, 0.5, 0.3]; b.bar([px, 0, pz], [px, 0.42, pz], 0.012, 0x6a6f76); b.bar([px, 0.42, pz], [qx, 0.44, qz], 0.01, 0x6a6f76); b.box(qx - 0.03, 0.42, qz - 0.03, qx + 0.03, 0.44, qz + 0.03, 0xffe2a0, { glow: 1.6 }); } }
    if (n > 2) for (let d = 0; d < 4; d++) if (j[d]) for (let i = 0; i < 4; i++) { const t = 0.2 + i * 0.16; if (d === 0) b.flat(t, 0.02, t + 0.08, 0.1, k, 0xe8e6de); if (d === 2) b.flat(t, 0.9, t + 0.08, 0.98, k, 0xe8e6de); if (d === 3) b.flat(0.02, t, 0.1, t + 0.08, k, 0xe8e6de); if (d === 1) b.flat(0.9, t, 0.98, t + 0.08, k, 0xe8e6de); }
  }
  rail(b, x, y, wet, onRoad) {
    const j = this.joins('rail', x, y), n = j.filter(Boolean).length, h = wet ? 0.05 : onRoad ? 0.024 : 0.014, S = 0x8d9299, T = 0x6e5240;
    if (wet) { b.box(0.12, h - 0.1, 0.12, 0.88, h, 0.88, 0x7d6a58); const ud = own.rail(this.v(x, y)) === 0; ud ? b.box(0.18, h - 0.1, 0, 0.82, h, 1, 0x8b7763) : b.box(0, h - 0.1, 0.18, 1, h, 0.82, 0x8b7763); if ((x + y) % 2 === 0) b.box(0.38, DEEP, 0.38, 0.62, h - 0.08, 0.62, 0x6d5a4a); }
    const seg = (pts) => { // a run of track along a line of points
      for (let i = 0; i < pts.length - 1; i++) { const [a, c] = [pts[i], pts[i + 1]], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, Q = (p, o, yy) => [p[0] + nx * o, yy, p[1] + nz * o], strip = (o0, o1, yy, col) => b.quad(Q(a, o1, yy), Q(c, o1, yy), Q(c, o0, yy), Q(a, o0, yy), col); if (!onRoad && !wet) strip(-0.27, 0.27, h, 0xa79c8c); strip(-0.15, -0.115, h + 0.03, S); strip(0.115, 0.15, h + 0.03, S); }
      if (!onRoad) { const L = pts.length > 2 ? 5 : Math.round(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) * 6); for (let i = 0; i < L; i++) { const t = (i + 0.5) / L * (pts.length - 1), q = Math.min(pts.length - 2, Math.floor(t)), f = t - q, a = pts[q], c = pts[q + 1], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz), ux = dx / l * 0.03, uz = dz / l * 0.03, nx = -dz / l * 0.21, nz = dx / l * 0.21, px = a[0] + dx * f, pz = a[1] + dz * f, yy = h + 0.012; b.quad([px + nx - ux, yy, pz + nz - uz], [px + nx + ux, yy, pz + nz + uz], [px - nx + ux, yy, pz - nz + uz], [px - nx - ux, yy, pz - nz - uz], T); } }
    };
    const E = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], on = [0, 1, 2, 3].filter(d => j[d]);
    if (n === 2 && (on[0] & 1) !== (on[1] & 1)) seg(curve(E[on[0]], E[on[1]])); else if (j[0] && j[2] || (!n && own.rail(this.v(x, y)) !== 1) || (n === 1 && !(on[0] & 1))) { seg([E[0], E[2]]); if (j[1]) seg(j[2] ? curve(E[1], E[2]) : curve(E[1], E[0])); if (j[3]) seg(j[0] ? curve(E[3], E[0]) : curve(E[3], E[2])); } else { seg([E[3], E[1]]); if (j[0]) seg(curve(E[0], E[1])); if (j[2]) seg(curve(E[2], E[3])); }
  }
  wire(b, x, y, wet) {
    const j = this.joins('wire', x, y); let on = [0, 1, 2, 3].filter(d => j[d]); const me = own.wire(this.v(x, y));
    if (on.length < 2) for (let d = 0; d < 4 && on.length < 2; d++) if (!j[d] && (me === 2 || me === (d & 1)) && this.city.zoneAt(x + DX[d], y + DZ[d])) on.push(d); // hook up to a building at the end
    const E = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], H = 0.78, y0 = wet ? DEEP : 0, post = (px, pz, ax, az) => { b.bar([px, y0, pz], [px, H + 0.06, pz], 0.022, 0x7a5c42); b.bar([px - ax * 0.17, H, pz - az * 0.17], [px + ax * 0.17, H, pz + az * 0.17], 0.016, 0x7a5c42); for (const s of [-0.14, 0.14]) b.box(px + ax * s - 0.012, H, pz + az * s - 0.012, px + ax * s + 0.012, H + 0.05, pz + az * s + 0.012, 0xdfe6ea); };
    const cable = (p, q, nx, nz, sag, hq = H, hp = H) => { for (const s of [-0.14, 0.14]) { const N = 3; let last = null; for (let i = 0; i <= N; i++) { const t = i / N, c = [p[0] + (q[0] - p[0]) * t + nx * s, hp + (hq - hp) * t + 0.05 - sag * 4 * t * (1 - t), p[1] + (q[1] - p[1]) * t + nz * s]; if (last) b.bar(last, c, 0.007, 0x2e3238); last = c; } } };
    const crossing = me !== 2, C = [0.5, 0.5];
    if (on.length === 2 && ((on[0] ^ on[1]) & 1)) { // a bend: the line cuts the corner, so stepped lines run smoothly at an angle
      const p = E[on[0]], q = E[on[1]], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l; post(m[0], m[1], nx, nz); cable(m, p, nx, nz, 0.015); cable(m, q, nx, nz, 0.015); return;
    }
    const ud = on.length ? !(on[0] & 1) : me !== 1, nx = ud ? 1 : 0, nz = ud ? 0 : 1; const straight = on.length === 2 && on[0] + 2 === on[1];
    if (!crossing && (!straight || (x + y) % 2 === 0)) post(0.5, 0.5, nx, nz);
    const low = straight && !((x + y) % 2 === 0) ? 0.03 : 0;
    for (const d of on) { const o = d & 1; cable(C, E[d], o ? 0 : 1, o ? 1 : 0, 0.01, H, H - low * 0); }
  }

  /* ---------- every frame ---------- */
  pick(px, py) { const r = this.ray || (this.ray = new Raycaster()), p = this.plane || (this.plane = new Plane(new Vector3(0, 1, 0), 0)), out = new Vector3(); r.setFromCamera(new Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), this.camera); return r.ray.intersectPlane(p, out) ? { x: out.x, z: out.z } : null; }
  screen(x, y, z) { const v = new Vector3(x, y, z).project(this.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, on: v.z < 1 }; }
  look(x, z, dist) { this.to.x = x; this.to.z = z; if (dist) this.to.dist = dist; }
  clampCam() { const t = this.to, S = this.S; t.x = Math.max(0, Math.min(S, t.x)); t.z = Math.max(0, Math.min(S, t.z)); t.dist = Math.max(9, Math.min(150, t.dist)); t.pitch = Math.max(0.3, Math.min(1.45, t.pitch)); }
  frame(dt, now) {
    const c = this.cam, t = this.to; this.clampCam(); const k = 1 - Math.exp(-dt * 11); for (const p of ['x', 'z', 'yaw', 'pitch', 'dist']) c[p] += (t[p] - c[p]) * k;
    const cy = Math.cos(c.pitch), sy = Math.sin(c.pitch); this.shake *= Math.exp(-dt * 2.6); const sh = this.shake > 0.005 && !this.calm ? this.shake * c.dist * 0.012 : 0;
    this.camera.position.set(c.x + Math.sin(c.yaw) * cy * c.dist + (Math.random() - 0.5) * sh, sy * c.dist + (Math.random() - 0.5) * sh, c.z + Math.cos(c.yaw) * cy * c.dist); this.camera.lookAt(c.x + (Math.random() - 0.5) * sh, 0, c.z); this.camera.near = Math.max(0.5, c.dist * 0.08); this.camera.far = c.dist + this.S * 1.6 + 40; this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
    this.u.time.value = now / 1000; this.light(dt);
    if (this.city) {
      this.scanT = (this.scanT || 0) - dt; if (this.scanT <= 0) { this.scanT = 0.12; this.scan(); }
      this.flush(3); this.moveSprites(dt, now); this.cars.frame(dt, this.city, this.cam); this.effects(dt);
    }
    this.shadowT -= dt; if (this.quality > 0 && this.shadowT <= 0) { this.shadowT = this.quality > 1 ? 0.05 : 0.25; this.renderer.shadowMap.needsUpdate = true; }
    this.renderer.render(this.scene, this.camera);
  }
  light(dt) {
    if (this.dayMode === 'auto') this.clock = (this.clock + dt / 260) % 1; const aim = this.dayMode === 'day' ? 0 : this.dayMode === 'night' ? 1 : Math.max(0, Math.min(1, (-Math.cos(this.clock * Math.PI * 2) - 0.1) * 2.2)); // clock .5 is midnight
    const n = this.nightNow = this.nightNow === undefined ? aim : this.nightNow + (aim - this.nightNow) * Math.min(1, dt * 1.5); this.u.night.value = n;
    const m = this.month, snow = this.seasons && (m === 11 || m <= 1) ? 0.9 : 0, aut = this.seasons && m >= 8 && m <= 10 ? 1 : 0; this.u.snow.value += (snow - this.u.snow.value) * Math.min(1, dt * 0.7); this.u.autumn.value += (aut - this.u.autumn.value) * Math.min(1, dt * 0.7);
    const dusk = Math.max(0, 1 - Math.abs(n - 0.45) * 2.6); this.sun.color.setRGB(1 - n * 0.55, 0.93 - n * 0.38 - dusk * 0.2, 0.8 + n * 0.2 - dusk * 0.32); this.sun.intensity = 2.7 - n * 2.15; this.sky.intensity = 1.55 - n * 1.0; this.sky.color.setRGB(0.78 - n * 0.42, 0.88 - n * 0.42, 1); this.amb.intensity = 0.25 + n * 0.1;
    this.bg.setRGB(0.36 - n * 0.345 + dusk * 0.3, 0.62 - n * 0.605 + dusk * 0.0, 0.85 - n * 0.80 - dusk * 0.12); this.scene.background = this.bg;
    const c = this.cam, r = Math.min(70, 9 + c.dist * 0.62), s = this.sun.shadow.camera; if (Math.abs((this.shR || 0) - r) > r * 0.06) { this.shR = r; s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 190; s.updateProjectionMatrix(); }
    const step = this.shR / 256, X = Math.round(c.x / step) * step, Z = Math.round(c.z / step) * step; this.sun.target.position.set(X, 0, Z); this.sun.position.set(X - 38, 62, Z + 26); this.sun.target.updateMatrixWorld();
  }
  effects(dt) {
    const fx = this.fx, S = this.S, near = (x, z) => Math.abs(x - this.cam.x) < this.cam.dist * 1.1 && Math.abs(z - this.cam.z) < this.cam.dist * 1.1;
    const f = this.fires; for (let i = 0; i < f.length; i++) if (Math.random() < dt * 9) { const x = f[i] % S + Math.random(), z = (f[i] / S | 0) + Math.random(); if (near(x, z)) { fx.flame(x, 0.05, z); if (Math.random() < 0.16) fx.puff(x, 0.6, z, 0.13, 0x6a6460); } }
    for (const l of this.smoke) if (l) for (const s of l) if (Math.random() < dt * 1.7 && near(s.x, s.z) && this.city.blackout === 0) fx.puff(s.x, s.y, s.z, Math.abs(s.k) * 0.17, s.k < 0 ? 0xf4f7f8 : 0xc9c5c0, 0.35);
    fx.frame(dt, this.camera);
  }
  moveSprites(dt, now) {
    const list = this.city.sim.spriteManager.spriteList, alive = new Set();
    for (const s of list) {
      if (!s.frame) continue; alive.add(s); let o = this.sprites.get(s);
      if (s.type === 7) { if (!o) { this.sprites.set(s, { mesh: null }); this.fx.explode(s.x / 16 + 0.5, 0.2, s.y / 16 + 0.5, 1); } continue; }
      const tx = s.x / 16 + (s.type === 1 ? 0 : 0.5), tz = s.y / 16 + (s.type === 1 ? 0 : 0.5);
      if (!o) { o = { mesh: spriteMesh(s.type, this.mat), x: tx, z: tz, a: 0, h: s.type === 3 ? 0.3 : 0, trail: [] }; if (!o.mesh) continue; this.things.add(o.mesh); this.sprites.set(s, o); }
      const k = 1 - Math.exp(-dt * 7), ox = o.x, oz = o.z; o.x += (tx - o.x) * k; o.z += (tz - o.z) * k; const mx = o.x - ox, mz = o.z - oz;
      if (Math.hypot(mx, mz) > dt * 0.06) { const want = Math.atan2(-mx, -mz); let d = want - o.a; d = Math.atan2(Math.sin(d), Math.cos(d)); o.a += d * Math.min(1, dt * (s.type === 5 ? 3 : 6)); }
      const m = o.mesh; m.position.set(o.x, 0, o.z); m.rotation.y = o.a; const t = now / 1000;
      if (s.type === 3) { o.h += (4.2 - o.h) * Math.min(1, dt * 0.5); m.position.y = o.h; } else if (s.type === 2) { m.position.y = 3 + Math.sin(t * 2) * 0.15; m.userData.spin.rotation.y = t * 25; } else if (s.type === 4) m.position.y = SEA + Math.sin(t * 1.5) * 0.02;
      else if (s.type === 5) { m.position.y = Math.abs(Math.sin(t * 6)) * 0.22; m.scale.y = 1 + Math.sin(t * 12) * 0.05; if (Math.random() < dt * 6) this.fx.puff(o.x + Math.random() - 0.5, 0.1, o.z + Math.random() - 0.5, 0.25, 0xb8a98c); }
      else if (s.type === 6) { m.rotation.y = 0; m.userData.rings.forEach((r, i) => { r.rotation.y = t * (9 - i); r.position.x = Math.sin(t * 3 + i * 0.7) * 0.05 * i; r.position.z = Math.cos(t * 2.6 + i * 0.7) * 0.05 * i; }); if (Math.random() < dt * 25) this.fx.debris(o.x, 0.1, o.z, 2.4); }
      else if (s.type === 1) { o.trail.unshift([o.x, o.z, o.a]); if (o.trail.length > 400) o.trail.pop(); m.position.set(0, 0, 0); m.rotation.y = 0; let run = 0, at = 0; m.children.forEach((w, i) => { const need = i * 0.62; while (at < o.trail.length - 1 && run < need) { run += Math.hypot(o.trail[at][0] - o.trail[at + 1][0], o.trail[at][1] - o.trail[at + 1][1]); at++; } const p = o.trail[at]; w.position.set(p[0], 0.05, p[1]); w.rotation.y = p[2]; w.visible = i === 0 || run >= need * 0.98; }); }
    }
    for (const [s, o] of this.sprites) if (!alive.has(s)) { if (o.mesh) this.things.remove(o.mesh); this.sprites.delete(s); }
  }

  /** little pictures of the buildings for the toolbar, drawn by the game itself */
  thumbs(ids, size = 112) {
    const scene = new Scene(), cam = new PerspectiveCamera(24, 1, 0.5, 60), out = {}, R = this.renderer, night = this.u.night.value, snow = this.u.snow.value; this.u.night.value = this.u.snow.value = 0;
    const sun = new DirectionalLight(0xfff1d8, 2.7); sun.position.set(-5, 9, 7); scene.add(sun, new HemisphereLight(0xcfe6ff, 0x7d8a5a, 1.7)); const pr = R.getPixelRatio(), cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); R.setPixelRatio(1); R.setSize(size, size, false); scene.background = null; R.setClearColor(0, 0); const sm = R.shadowMap.enabled; R.shadowMap.enabled = false;
    for (const id of ids) {
      const b = new Builder(), s = BUILD[id].size || 1; let h = 0.5, w = s;
      if (BUILD[id].tile !== undefined) { const lv = { residential: 3, commercial: 5, industrial: 3 }[id]; building(b, lv ? { kind: id, level: lv, rich: 2 } : { kind: id }, id === 'commercial' ? 11 : 5); h = { commercial: 3.6, industrial: 1.4, residential: 1.4, coal: 2.4, nuclear: 1.8 }[id] || 1.1; }
      else { const v = lineTiles(id), fake = Object.create(View.prototype); Object.assign(fake, { S: 4, city: { map: { data: v.map(t => ({ getValue: () => t, isZone: () => false, isPowered: () => true })) }, zoneAt: () => null } }); for (let i = 0; i < 16; i++) if (v[i]) fake.tile(b, i % 4, i >> 2); w = 4; h = id === 'wire' ? 0.8 : 0.2; }
      const m = new Mesh(toGeometry(b), this.mat); scene.add(m); let d = (w * 1.28 + h * 0.7) * 2.15; if (BUILD[id].tile === undefined) d *= 0.6; cam.position.set(w / 2 + d * 0.52, h * 0.4 + d * 0.62, w / 2 + d * 0.6); cam.lookAt(w / 2, h * 0.38, w / 2); cam.updateMatrixWorld(); R.render(scene, cam); g.clearRect(0, 0, size, size); g.drawImage(R.domElement, 0, 0); out[id] = cv.toDataURL('image/png'); scene.remove(m); m.geometry.dispose();
    }
    R.setPixelRatio(pr); R.shadowMap.enabled = sm; this.u.night.value = night; this.u.snow.value = snow; this.mat.needsUpdate = true; this.resize(); return out;
  }
}
function lineTiles(id) { const a = new Array(16).fill(0), v = { road: 66, wire: 210, rail: 226, park: 41 }[id]; for (const i of id === 'park' ? [5, 6, 9, 10] : [12, 8, 9, 5, 6, 2, 3]) a[i] = id === 'wire' || id === 'rail' || id === 'road' ? v + 6 : v; if (id === 'park') a[6] = Tile.FOUNTAIN; return a; }
const curve = (p, q, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; return [a * p[0] + b * 0.5 + c * q[0], a * p[1] + b * 0.5 + c * q[1]]; });
export function toGeometry(b) {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(b.p), 3)); const n = new Int8Array(b.n.length); for (let i = 0; i < n.length; i++) n[i] = Math.round(b.n[i] * 127); g.setAttribute('normal', new BufferAttribute(n, 3, true)); const c = new Uint8Array(b.c.length); for (let i = 0; i < c.length; i++) c[i] = b.c[i]; g.setAttribute('tint', new BufferAttribute(c, 3, true)); g.setAttribute('win', new BufferAttribute(new Float32Array(b.w), 4)); g.computeBoundingSphere(); return g;
}
function waterMesh(S, u) {
  const g = new PlaneGeometry(S, S); g.rotateX(-Math.PI / 2); const m = new Mesh(g, new ShaderMaterial({ transparent: true, uniforms: { t: u.time, n: u.night }, vertexShader: 'varying vec3 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 p; uniform float t, n; float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); } float v(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main(){ vec2 q = p.xz; float a = v(q * 1.6 + vec2(t * .35, t * .2)), b = v(q * 2.7 - vec2(t * .3, t * .42)), k = a * .55 + b * .45; vec3 V = normalize(cameraPosition - p); float fr = pow(1. - max(V.y, 0.), 3.);
vec3 c = mix(vec3(.02, .23, .36), vec3(.05, .40, .50), k); c = mix(c, vec3(.45, .68, .82), fr * .55); c += smoothstep(.70, .82, k) * vec3(.28, .33, .34); c *= mix(1., .16, n); c = mix(c, vec3(.02, .05, .13), n * .4); gl_FragColor = vec4(c, .86); #include <colorspace_fragment>
}`.replace(' #include', '\n#include') })); m.position.set(S / 2, SEA, S / 2); m.renderOrder = 1; return m;
}
function skirtMesh(S, mat) { const b = new Builder(), y = -2.2, e = 0xffffff; for (const [a, c] of [[[0, S], [S, S]], [[S, S], [S, 0]], [[S, 0], [0, 0]], [[0, 0], [0, S]]]) { b.quad([a[0], y, a[1]], [c[0], y, c[1]], [c[0], DEEP - 0.0, c[1]], [a[0], DEEP, a[1]], 0x7a5a42); b.quad([a[0], DEEP, a[1]], [c[0], DEEP, c[1]], [c[0], -0.12, c[1]], [a[0], -0.12, a[1]], 0x9a7a52); } const m = new Mesh(toGeometry(b), mat); return m; }

/* ---------- moving things ---------- */
function part(f, mat) { const b = new Builder(); f(b); const m = new Mesh(toGeometry(b), mat); m.castShadow = true; return m; }
function spriteMesh(type, mat) {
  if (type === 1) { const g = new Group(); g.add(part(b => { b.box(-0.13, 0.03, -0.28, 0.13, 0.26, 0.28, 0xd8307f, { win: 3, u: 0.14, v: 0.24, seed: 0.3 }); b.box(-0.1, 0.05, -0.36, 0.1, 0.16, -0.28, 0x3a3f48); b.box(-0.03, 0.13, -0.37, 0.03, 0.17, -0.36, 0xfff2c0, { glow: 2 }); }, mat)); for (let i = 0; i < 3; i++) g.add(part(b => b.box(-0.12, 0.03, -0.27, 0.12, 0.24, 0.27, [0x5a6fd0, 0xe8ecf0, 0x5a6fd0][i], { win: 2, u: 0.12, v: 0.22, seed: 0.5 }), mat)); return g; }
  if (type === 2) { const g = new Group(); g.add(part(b => { b.lathe(0, -0.05, [[0, -0.12], [0.16, -0.05], [0.18, 0.05], [0.1, 0.16], [0, 0.18]], 8, 0xf2b030, { sz: 1.5 }); b.bar([0, 0.05, 0.15], [0, 0.1, 0.62], 0.025, 0xf2b030); b.box(-0.02, 0.05, 0.56, 0.02, 0.26, 0.66, 0x3a3f48); b.bar([-0.12, -0.2, -0.25], [-0.12, -0.2, 0.2], 0.012, 0x3a3f48); b.bar([0.12, -0.2, -0.25], [0.12, -0.2, 0.2], 0.012, 0x3a3f48); }, mat)); const s = part(b => { b.box(-0.6, 0.2, -0.02, 0.6, 0.215, 0.02, 0x2c3038); b.box(-0.02, 0.2, -0.6, 0.02, 0.215, 0.6, 0x2c3038); }, mat); g.add(s); g.userData.spin = s; return g; }
  if (type === 3) return part(b => plane(b, 0, 0, 1.1, 0xff2d95), mat);
  if (type === 4) return part(b => { b.poly([[0, 0.2, -0.95], [-0.24, 0.2, -0.5], [0.24, 0.2, -0.5]], 0xb4533f); b.quad([-0.24, 0.2, -0.5], [-0.16, -0.1, -0.5], [0, -0.1, -0.8], [0, 0.2, -0.95], 0x34404e); b.quad([0, 0.2, -0.95], [0, -0.1, -0.8], [0.16, -0.1, -0.5], [0.24, 0.2, -0.5], 0x34404e); b.box(-0.24, -0.1, -0.5, 0.24, 0.2, 0.8, 0x34404e, { top: 0xb4533f }); b.box(-0.17, 0.2, 0.4, 0.17, 0.52, 0.72, 0xf2f4f6, { win: 2, u: 0.12, v: 0.16, seed: 0.3 }); for (let i = 0; i < 4; i++) b.box(-0.18, 0.2, -0.42 + i * 0.2, 0.18, 0.32 + (i % 2) * 0.1, -0.25 + i * 0.2, [0xd8433c, 0x3b7fc4, 0xf0a030, 0x4fa35a][i]); }, mat);
  if (type === 5) return part(b => { // a big wobbly one-eyed jelly with horns, our own
    const P = 0x8a3ff0, D = 0x6426c0; b.lathe(0, 0, [[0.75, 0.25], [0.95, 0.6], [0.88, 1.2], [0.66, 1.75], [0.36, 2.1], [0, 2.22]], 12, P, { glow: 0.12 }); b.lathe(0, 0, [[0.55, 0.14], [0.75, 0.25]], 12, D); for (const [x, z] of [[-0.5, -0.35], [0.5, -0.35], [-0.5, 0.45], [0.5, 0.45]]) b.lathe(x, z, [[0.24, 0], [0.2, 0.34]], 7, D); for (const s of [-1, 1]) { b.bar([s * 0.42, 1.85, 0], [s * 0.72, 2.45, -0.1], 0.08, 0xffd34a); b.bar([s * 0.85, 1.1, -0.1], [s * 1.35, 0.95, -0.5], 0.11, P); b.lathe(s * 1.38, -0.52, [[0, 0.78], [0.18, 0.93], [0, 1.1]], 7, 0xff2d95, { glow: 0.3 }); } for (const [r, d, c, g] of [[0.36, 0, 0xffffff, 0.4], [0.2, 0.03, 0xff2d95, 0.7], [0.1, 0.05, 0x1a0b33, 0]]) { const n = 14, z = -0.9 - d; b.poly(Array.from({ length: n }, (_, i) => [-Math.cos(i / n * 6.2832) * r, 1.35 + Math.sin(i / n * 6.2832) * r, z]).reverse(), c, null, 0, g); b.poly(Array.from({ length: n }, (_, i) => [-Math.cos(i / n * 6.2832) * r, 1.35 + Math.sin(i / n * 6.2832) * r, z]), c, null, 0, g); } b.box(-0.35, 0.75, -0.96, 0.35, 0.83, -0.85, 0x1a0b33); for (let i = 0; i < 4; i++) b.box(-0.3 + i * 0.17, 0.75 - 0.08, -0.97, -0.22 + i * 0.17, 0.78, -0.9, 0xffffff); }, mat);
  if (type === 6) { const g = new Group(); g.userData.rings = []; for (let i = 0; i < 8; i++) { const r = 0.16 + i * i * 0.028 + i * 0.05, y = i * 0.42, m = part(b => b.lathe(0, 0, [[r, y], [r * 1.25 + 0.06, y + 0.4]], 7, i % 2 ? 0x8b8f98 : 0xa7abb4, { open: true }), mat); m.material = tornadoMat(mat); g.userData.rings.push(m); g.add(m); } return g; }
  return null;
}
let tMat; const tornadoMat = () => tMat || (tMat = new MeshLambertMaterial({ color: 0x9aa0aa, transparent: true, opacity: 0.72, side: 2 }));

class Cars {
  constructor(scene, mat) {
    const b = new Builder(); b.box(-0.055, 0.02, -0.11, 0.055, 0.075, 0.11, 0xffffff); b.box(-0.048, 0.075, -0.05, 0.048, 0.115, 0.08, 0xc8d4de); this.n = 420; const g = toGeometry(b), m = new MeshLambertMaterial({ color: 0xffffff }); this.mesh = new InstancedMesh(g, m, this.n); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.frustumCulled = false; const C = [0xe04438, 0xf2f2f2, 0x2f3540, 0x3f78d0, 0xf2b632, 0xff2d95, 0x58a868, 0x9aa4ae], c = new Color(); for (let i = 0; i < this.n; i++) this.mesh.setColorAt(i, c.set(C[i % C.length])); scene.add(this.mesh); this.list = []; this.d = new Object3D(); this.t = 0; this.mesh.count = 0;
  }
  reset() { this.list = []; this.t = 0; this.roads = []; }
  joins(city, x, y) { const S = city.size, val = (a, b) => a < 0 || b < 0 || a >= S || b >= S ? -1 : ZoneUtils.normalizeRoad(city.map.data[b * S + a].getValue()), me = own.road(val(x, y)), o = []; if (me < 0) return o; for (let d = 0; d < 4; d++) if (me === 2 || me === (d & 1)) { const k = own.road(val(x + DX[d], y + DZ[d])); if (k === 2 || (k >= 0 && k === (d & 1))) o.push(d); } return o; }
  frame(dt, city) {
    this.t -= dt; if (this.t <= 0) { this.t = 2; const l = this.roads = [], d = city.map.data; let busy = 0; for (let i = 0; i < d.length; i++) { const v = d[i].getValue(); if (v >= Tile.ROADBASE && v <= Tile.LASTROAD) { l.push(i); if (v >= 80) { busy += v >= 144 ? 2 : 1; l.push(i, i); } } } this.want = Math.min(this.n, Math.floor(l.length * 0.4), Math.floor(busy * 1.2 + (city.info.pop || 0) / 160)); }
    while (this.list.length < this.want) { const i = this.roads[Math.floor(Math.random() * this.roads.length)], x = i % city.size, y = (i / city.size) | 0, j = this.joins(city, x, y); if (!j.length) { this.want--; continue; } const out = j[Math.floor(Math.random() * j.length)]; this.list.push({ x, y, from: (out + 2) & 3, out, t: Math.random(), s: 0.8 + Math.random() * 0.7 }); }
    if (this.list.length > this.want) this.list.length = Math.max(this.want, this.list.length - 2);
    const E = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], m = this.mesh, d = this.d, stop = city.speed === 0; let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i]; if (!stop) c.t += dt * c.s; if (c.t >= 1) { c.t -= 1; c.x += DX[c.out]; c.y += DZ[c.out]; c.from = (c.out + 2) & 3; const j = this.joins(city, c.x, c.y); if (!j.length) { this.list.splice(i, 1); continue; } const o = j.filter(k => k !== c.from); c.out = o.length ? o[Math.floor(Math.random() * o.length)] : c.from; }
      const p = E[c.from], q = E[c.out], t = c.t; let x, z, tx, tz;
      if (c.from === c.out) { const u = t < 0.5 ? t : 1 - t; x = p[0] + (0.5 - p[0]) * u * 1.6; z = p[1] + (0.5 - p[1]) * u * 1.6; const s = t < 0.5 ? 1 : -1; tx = (0.5 - p[0]) * s; tz = (0.5 - p[1]) * s; }
      else { const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), e = t * t; x = a * p[0] + b * 0.5 + e * q[0]; z = a * p[1] + b * 0.5 + e * q[1]; tx = 2 * (1 - t) * (0.5 - p[0]) + 2 * t * (q[0] - 0.5); tz = 2 * (1 - t) * (0.5 - p[1]) + 2 * t * (q[1] - 0.5); }
      const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; d.position.set(c.x + x - tz * 0.18, isBridge(city.value(c.x, c.y)) ? 0.065 : 0.02, c.y + z + tx * 0.18); d.rotation.y = Math.atan2(-tx, -tz); d.updateMatrix(); m.setMatrixAt(n++, d.matrix);
    }
    m.count = n; m.instanceMatrix.needsUpdate = true;
  }
}

class Effects {
  constructor(scene) {
    this.max = 900; this.P = []; const g = new IcosahedronGeometry(1, 0); this.soft = new InstancedMesh(g, new MeshLambertMaterial({ color: 0xffffff }), this.max); this.hot = new InstancedMesh(g, new MeshBasicMaterial({ color: 0xffffff }), this.max); for (const m of [this.soft, this.hot]) { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(DynamicDrawUsage); m.setColorAt(0, new Color(1, 1, 1)); scene.add(m); } this.m = new Matrix4(); this.q = new Quaternion(); this.v = new Vector3(); this.s = new Vector3(); this.c = new Color();
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#130b33'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); x.strokeStyle = '#ffd34a'; x.lineWidth = 3; x.stroke(); x.fillStyle = '#ffd34a'; x.beginPath(); x.moveTo(37, 8); x.lineTo(17, 36); x.lineTo(30, 36); x.lineTo(26, 56); x.lineTo(47, 27); x.lineTo(34, 27); x.fill(); const t = new CanvasTexture(cv); t.colorSpace = SRGBColorSpace; this.dark = new Points(new BufferGeometry(), new PointsMaterial({ map: t, size: 1.1, transparent: true, alphaTest: 0.3, depthTest: false, sizeAttenuation: true })); this.dark.frustumCulled = false; this.dark.renderOrder = 5; this.dark.visible = false; scene.add(this.dark);
  }
  clear() { this.P.length = 0; }
  setDark(list, S, city) { const k = list.join(); if (k === this.dk) return; this.dk = k; this.dark.visible = list.length > 0; if (!list.length) return; const p = new Float32Array(list.length * 3); list.forEach((i, n) => { const s = zoneSize(city.map.data[i].getValue()); p[n * 3] = i % S - 1 + s / 2; p[n * 3 + 1] = 1.7; p[n * 3 + 2] = (i / S | 0) - 1 + s / 2; }); this.dark.geometry.dispose(); this.dark.geometry = new BufferGeometry(); this.dark.geometry.setAttribute('position', new BufferAttribute(p, 3)); }
  add(o) { if (this.P.length < this.max) this.P.push(o); }
  puff(x, y, z, s, col, rise = 0.6) { this.add({ x, y, z, vx: 0.12 + Math.random() * 0.1, vy: rise + Math.random() * 0.2, vz: -0.06 + Math.random() * 0.1, g: 0, s, grow: 1.5, life: 2.2 + Math.random(), age: 0, col, hot: false }); }
  flame(x, y, z) { this.add({ x, y, z, vx: 0, vy: 0.8 + Math.random() * 0.6, vz: 0, g: 0, s: 0.12 + Math.random() * 0.1, grow: -0.6, life: 0.5 + Math.random() * 0.3, age: 0, col: [0xffc93a, 0xff8a1f, 0xff5a1a][Math.floor(Math.random() * 3)], hot: true }); }
  debris(x, y, z, r) { const a = Math.random() * 6.28; this.add({ x: x + Math.cos(a) * 0.4, y, z: z + Math.sin(a) * 0.4, vx: Math.cos(a + 1.5) * r, vy: 1 + Math.random() * 3, vz: Math.sin(a + 1.5) * r, g: 4, s: 0.04 + Math.random() * 0.06, grow: 0, life: 1.2, age: 0, col: [0x8a7a66, 0xb0a48e, 0x6b8a4a, 0xc05a4a][Math.floor(Math.random() * 4)], hot: false }); }
  explode(x, y, z, k) { for (let i = 0; i < 26 * k; i++) { const a = Math.random() * 6.28, r = Math.random() * 1.6; this.add({ x, y, z, vx: Math.cos(a) * r, vy: 1 + Math.random() * 2.4, vz: Math.sin(a) * r, g: 2, s: 0.16 + Math.random() * 0.22, grow: -0.4, life: 0.5 + Math.random() * 0.6, age: 0, col: [0xfff0b0, 0xffb02e, 0xff6a1f][i % 3], hot: true }); } for (let i = 0; i < 12 * k; i++) this.puff(x + Math.random() - 0.5, y + 0.3, z + Math.random() - 0.5, 0.2, 0x6b6460, 1); for (let i = 0; i < 14 * k; i++) this.debris(x, y, z, 2.5); }
  dust(x, z, n = 6) { for (let i = 0; i < n; i++) this.add({ x: x + (Math.random() - 0.5) * 0.9, y: 0.05, z: z + (Math.random() - 0.5) * 0.9, vx: (Math.random() - 0.5) * 0.7, vy: 0.4, vz: (Math.random() - 0.5) * 0.7, g: 0, s: 0.09, grow: 0.6, life: 0.55, age: 0, col: 0xd9cdb4, hot: false }); }
  firework(x, y, z) { const C = [0xff2d95, 0x5fd0ff, 0xffd34a, 0x8aff7a, 0xb07cff], c = C[Math.floor(Math.random() * 5)], n = 46; for (let i = 0; i < n; i++) { const a = i * 2.39996, u = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - u * u), v = 4.6; this.add({ x, y, z, vx: Math.cos(a) * r * v, vy: u * v, vz: Math.sin(a) * r * v, g: 1.6, s: 0.19, grow: -0.6, life: 1.3 + Math.random() * 0.4, age: 0, col: c, hot: true, drag: 1.6 }); } }
  sparkle(x, z, col = 0xffd34a) { for (let i = 0; i < 22; i++) { const a = i * 0.7; this.add({ x: x + Math.cos(a) * 1.3, y: 0.2, z: z + Math.sin(a) * 1.3, vx: 0, vy: 1.2 + Math.random() * 1.8, vz: 0, g: 0, s: 0.07, grow: -0.5, life: 1 + Math.random() * 0.6, age: 0, col, hot: true }); } }
  frame(dt) {
    let a = 0, b = 0; const P = this.P; for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.age += dt; if (p.age >= p.life || p.y < -0.3) { P[i] = P[P.length - 1]; P.pop(); continue; } if (p.drag) { const k = Math.exp(-dt * p.drag); p.vx *= k; p.vy *= k; p.vz *= k; } p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    for (const p of P) { const t = p.age / p.life, s = Math.max(0.001, p.s * (1 + p.grow * t) * Math.min(1, (1 - t) * 3.2)); this.m.compose(this.v.set(p.x, p.y, p.z), this.q, this.s.set(s, s, s)); this.c.set(p.col); if (p.hot) { this.hot.setMatrixAt(a, this.m); this.hot.setColorAt(a++, this.c); } else { this.soft.setMatrixAt(b, this.m); this.soft.setColorAt(b++, this.c); } }
    for (const [m, n] of [[this.hot, a], [this.soft, b]]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    if (this.dark.visible) this.dark.material.opacity = 0.55 + 0.45 * Math.abs(Math.sin(performance.now() / 420));
  }
}
/** the coloured squares that show what is about to be built */
class Ghost {
  constructor(scene) { const g = new PlaneGeometry(0.94, 0.94); g.rotateX(-Math.PI / 2); this.max = 2600; this.mesh = new InstancedMesh(g, new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false }), this.max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.count = 0; this.mesh.setColorAt(0, new Color()); scene.add(this.mesh); this.m = new Matrix4(); this.c = new Color(); }
  /** cells: [{x, y, c}] */
  show(cells) { const n = Math.min(this.max, cells.length); for (let i = 0; i < n; i++) { const t = cells[i]; this.m.makeTranslation(t.x + 0.5, 0.09, t.y + 0.5); this.mesh.setMatrixAt(i, this.m); this.mesh.setColorAt(i, this.c.set(t.c)); } this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
  hide() { this.mesh.count = 0; }
}
