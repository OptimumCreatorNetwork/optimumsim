// The 3D view. The map is drawn in blocks of 16 x 16 tiles, each one mesh, rebuilt only when something in it changes.
import { AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, CanvasTexture, Raycaster, Scene, ShaderMaterial, Fog, DataTexture, RedFormat, LinearFilter, LineSegments, LineBasicMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, Plane, Matrix4, Quaternion } from 'three';
import { CustomToneMapping, ShaderChunk } from 'three';
// bright things ease off towards white instead of all ending up the same white; everything else keeps its colour
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\([^}]*\}/, 'vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; float m = max(color.r, max(color.g, color.b)), a = .58; if (m <= a) return color; float t = m - a, n = a + (1. - a) * t / (t + (1. - a)); return mix(color * n / m, vec3(n), .22 * smoothstep(1., 2.4, m)); }');
import { Forest } from './trees.js';
import { span } from './spans.js';
import { Tile, isWet, isWater, zoneSize, describe, isEmptyZone, BUILD, land } from './city.js';
import { DECK, rampAt, RING } from './layers.js';
import { Traffic, Buses, Underground } from './moving.js';
import { ZoneUtils } from './micro/Tile.js';
import { own } from './path.js';
import { Builder, building, houseTile, lotSign, shade, rng, plane, bus, busStop, metroStop, roundabout, miniRound, motorway, SIGNS } from './models.js';

const EXN = Object.fromEntries(Object.keys(BUILD).filter(k => BUILD[k].extra).map((k, i) => [k, i + 1])), SOURCES = new Set([Tile.POWERPLANT, Tile.NUCLEAR, 'wind', 'solar']);
const CH = 16, DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
const hash = (x, y, k = 0) => { let h = Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263) ^ Math.imul(k + 7, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (x, y, s) => { x /= s; y /= s; const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, e = (t) => t * t * (3 - 2 * t), U = e(u), V = e(v); return (hash(a, b, 3) * (1 - U) + hash(a + 1, b, 3) * U) * (1 - V) + (hash(a, b + 1, 3) * (1 - U) + hash(a + 1, b + 1, 3) * U) * V; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const DEEP = -0.55, SEA = -0.13, RIM = 72, BEYOND = [2, 4, 7, 11, 16, 23, 32, 43, 56, 71, 90, 115, 145, 180, 225];

export class View {
  constructor(canvas) {
    this.canvas = canvas; this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.toneMapping = CustomToneMapping; this.renderer.toneMappingExposure = 1; this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.scene = new Scene(); this.camera = new PerspectiveCamera(32, 1, 1, 420); this.scene.fog = new Fog(0x9cc4de, 60, 400);
    this.cam = { x: 64, z: 64, yaw: 0.7, pitch: 0.86, dist: 46 }; this.to = { ...this.cam }; this.shake = 0;
    this.u = { night: { value: 0 }, snow: { value: 0 }, autumn: { value: 0 }, real: { value: 1 }, signs: { value: signPicture() }, time: { value: 0 }, under: { value: 0 }, depth: { value: null }, box: { value: new Vector3() }, sky: { value: new Color() }, sun: { value: new Vector3(-0.5, 0.8, 0.34).normalize() } };
    this.sun = new DirectionalLight(0xfff1d8, 2.6); this.sun.castShadow = true; const sh = this.sun.shadow; sh.mapSize.set(2048, 2048); sh.bias = -0.0006; sh.normalBias = 0.03; this.sky = new HemisphereLight(0xcfe6ff, 0x7d8a5a, 1.5); this.amb = new AmbientLight(0xffffff, 0.25);
    this.scene.add(this.sun, this.sun.target, this.sky, this.amb);
    this.mat = this.cityMaterial(); this.forest = new Forest(this.scene, this.cityMaterial(true)); this.dummy = new Mesh(new BufferGeometry(), this.mat); this.dummy.visible = false; this.scene.add(this.dummy); this.ground = new Group(); this.scene.add(this.ground); this.things = new Group(); this.scene.add(this.things);
    this.fx = new Effects(this.scene, this.mat); this.storm = new Storm(this.scene); this.ghost = new Ghost(this.scene); this.ghost.also = () => this.model(null); this.heat = new Ghost(this.scene, 7000, 0.62, 0.045); this.heat.mesh.renderOrder = 2; this.sprites = new Map(); this.cars = null; this.quality = 2; this.slow = 0; this.dayMode = 'auto'; this.clock = 0.86; this.seasons = true; this.month = 5; this.shadowT = 0; this.bg = new Color();
    this.resize();
  }
  cityMaterial(leaves) {
    const m = new MeshLambertMaterial({ color: 0xffffff }), u = this.u;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uUnder: u.under, uReal: u.real, uSigns: u.signs, uNight: u.night, uSnow: u.snow, uAutumn: u.autumn });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tint; attribute vec4 win; varying vec3 vTint; varying vec4 vWin; varying vec3 vUpN; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = pow(tint, vec3(2.2)); vWin = win; vUpN = normal; vAt = position;' + (leaves ? '\n#ifdef USE_INSTANCING_COLOR\nvTint *= instanceColor;\n#endif\nif (win.z > 8.5 && win.z < 19.5) vWin.z = 9. + fract(instanceMatrix[3].x * 1.37 + instanceMatrix[3].z * 2.71) * .96;' : ''));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight, uSnow, uAutumn, uReal, uUnder; uniform sampler2D uSigns; varying vec3 vTint; varying vec4 vWin; varying vec3 vUpN; varying vec3 vAt;
float vn(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); vec2 e = vec2(1., 0.); float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), b = fract(sin(dot(i + e, vec2(127.1, 311.7))) * 43758.5), c = fract(sin(dot(i + e.yx, vec2(127.1, 311.7))) * 43758.5), d = fract(sin(dot(i + 1., vec2(127.1, 311.7))) * 43758.5); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
        .replace('#include <color_fragment>', `vec3 tintC = vTint; float baseGlow = vWin.w;
${leaves ? `// the leafy cards round a tree: cut to the shape of leaves or needles
if (vWin.x > .5) { vec2 lq = vWin.xy - 1.5; float ln = vWin.z > 30.5 ? vn(vec2(vWin.x * 17., vWin.y * 5.) + vTint.g * 40.) : vn(vWin.xy * 8.5 + vTint.g * 60.) * .7 + vn(vWin.xy * 19.) * .3; if (length(lq) * 2.05 + (ln - .5) * 1.5 > .82) discard; tintC *= .74 + .55 * ln; }` : ''}
vec3 nn = normalize(vUpN); float wall = 1. - smoothstep(.2, .35, abs(nn.y));
// ---- the realistic look: brick, render, roof tiles, paving and grass, drawn only as finely as the screen can show
if (uReal > .5 && vWin.z < 8.5 && baseGlow < .3) {
  vec2 w2 = abs(nn.x) > abs(nn.z) ? vec2(vAt.z, vAt.y) : vec2(vAt.x, vAt.y); float lum = dot(tintC, vec3(.3, .6, .1)); tintC = mix(vec3(lum), tintC, .82);
  float px = max(length(dFdx(vAt)), length(dFdy(vAt)));
  if (wall > .5) {
    float warm = smoothstep(1.5, 2.3, vTint.r / max(vTint.b, .02)) * step(.03, lum) * step(.12, vTint.g / max(vTint.r, .01)) * step(vTint.r, vTint.b * 11.); vec2 q = w2 * vec2(17., 40.); q.x += .5 * mod(floor(q.y), 2.); vec2 bf = fract(q), ba = max(fwidth(q), vec2(.001)); float near = 1. - smoothstep(.25, .75, max(ba.x, ba.y));
    float mortar = 1. - smoothstep(.05, .05 + ba.x, bf.x) * smoothstep(.1, .1 + ba.y, bf.y); float each = .82 + .36 * h21(floor(q));
    tintC = mix(tintC, mix(tintC * each, vec3(.52, .49, .44), mortar * .75), warm * near);
    tintC *= 1. + (1. - warm) * (vn(w2 * vec2(9., 26.)) - .5) * .13; tintC *= .93 + .14 * vn(w2 * 3.3);
    tintC *= .72 + .28 * smoothstep(-.02, .13, vAt.y);                       // dirt and shade where a wall meets the ground
  } else if (nn.y < .97) {
    float down = abs(nn.x) > abs(nn.z) ? vAt.z : vAt.x; vec2 q = vec2(down * 15., vAt.y * 26.); q.x += .5 * mod(floor(q.y), 2.); vec2 bf = fract(q), ba = max(fwidth(q), vec2(.001)); float near = 1. - smoothstep(.25, .8, max(ba.x, ba.y));
    tintC = mix(tintC, tintC * (.72 + .42 * bf.y) * (.86 + .28 * h21(floor(q))) * (.75 + .25 * smoothstep(.0, .1, bf.x)), near);
  } else {
    float green = smoothstep(1.25, 1.7, vTint.g / max(vTint.r, .01)) + smoothstep(1.9, 2.6, vTint.g / max(vTint.b, .01)) * step(vTint.r, vTint.g * 1.02); green = clamp(green, 0., 1.); tintC *= mix(vec3(1.), vec3(.60, .70, .62), green); vec2 g = vAt.xz; float fine = 1. - smoothstep(.012, .05, px);
    tintC *= mix(1., .76 + .48 * vn(g * 46.), green * fine); tintC *= mix(1., .86 + .28 * vn(g * 2.7), green); tintC = mix(tintC, tintC * vec3(1.1, .97, .78), green * smoothstep(.55, .9, vn(g * .9)) * .55);
    float grit = (1. - green) * fine; tintC *= 1. + grit * (vn(g * 70.) - .5) * .28; tintC *= 1. - (1. - green) * .16 * smoothstep(.5, .85, vn(g * 5.));
    float pave = (1. - green) * smoothstep(.45, .6, lum) * step(vAt.y, .05); vec2 pq = g * 8., pf = fract(pq), pa = max(fwidth(pq), vec2(.001)); tintC *= 1. - pave * (1. - smoothstep(.3, .8, max(pa.x, pa.y))) * .22 * (1. - smoothstep(.03, .03 + pa.x, pf.x) * smoothstep(.03, .03 + pa.y, pf.y));
  }
}
if (vWin.z > 39.5) { // the ground: meadow, bare earth, sand near the water and rock where it is steep
  float px = max(length(dFdx(vAt)), length(dFdy(vAt))), fine = (1. - smoothstep(.012, .06, px)) * uReal, mid = 1. - smoothstep(.1, .6, px); vec2 g = vAt.xz; float sand = smoothstep(.0, .22, vTint.r - vTint.g * .92) * step(vAt.y, .02), steep = smoothstep(.93, .72, nn.y) * smoothstep(.25, .9, vAt.y), big = vn(g * .11), patchy = vn(g * .55 + 7.) * .6 + vn(g * 1.9) * .4;
  tintC = mix(tintC, tintC * mix(vec3(.84, .93, .80), vec3(1.12, 1.04, .88), big), 1. - sand); tintC = mix(tintC, tintC * mix(vec3(.86, .93, .82), vec3(1.12, 1.05, .92), patchy), mid * (1. - sand)); tintC *= mix(1., .72 + .56 * vn(g * 52.), fine * (1. - sand)); tintC *= mix(1., .86 + .28 * vn(g * 90.), fine * sand); tintC = mix(tintC, vec3(.33, .25, .14), smoothstep(.78, .97, vn(g * .8 + 31.) * .75 + vn(g * 6.) * .25) * .3 * (1. - sand) * (1. - steep));
  vec3 rock = mix(vec3(.20, .185, .17), vec3(.42, .395, .36), vn(vec2(vAt.x + vAt.z, vAt.y * 3.4) * 2.2) * .6 + vn(g * 5.) * .4); rock *= mix(1., .8 + .4 * vn(vec2(vAt.x * 9. + vAt.z * 9., vAt.y * 22.)), fine); tintC = mix(tintC, rock, max(steep, smoothstep(2.1, 3.3, vAt.y + vn(g * .9) * .8) * .8)); tintC = mix(tintC, vec3(.66, .70, .77), smoothstep(4.0, 4.9, vAt.y + vn(g * 1.1)) * smoothstep(.6, .85, nn.y));
  tintC = mix(tintC, tintC * vec3(.62, .60, .55), smoothstep(-.045, -.10, vAt.y)); // wet where the water laps
}
vec3 glowC = vTint * vWin.w * (0.25 + 1.5 * uNight);
float st = floor(vWin.z + 0.001), sd = floor(fract(vWin.z) * 255. + .5) / 255.;
if (st > 0.5 && st < 8.5) {
  vec2 cell = floor(vWin.xy), f = fract(vWin.xy), aa = max(fwidth(vWin.xy), vec2(0.001));
  vec4 r = st < 1.5 ? vec4(.2, .8, .3, .8) : st < 2.5 ? vec4(.06, .94, .18, .84) : st < 3.5 ? vec4(.3, .7, .32, .76) : st < 4.5 ? vec4(.12, .88, .34, .86) : st < 5.5 ? vec4(.03, .97, .1, .93) : vec4(.15, .85, .55, .8);
  vec2 a = smoothstep(r.xz - aa, r.xz + aa, f) * (1. - smoothstep(r.yw - aa, r.yw + aa, f));
  float w = a.x * a.y, area = (r.y - r.x) * (r.w - r.z), far = smoothstep(.3, .8, max(aa.x, aa.y)); w = mix(w, area, far);
  float h = h21(cell + sd * 91.7), lit = step(st > 4.5 ? .5 : .42, h); lit = mix(lit, .55, far);
  vec3 glass = mix(vec3(.05, .09, .15), vec3(.22, .36, .47), h * .7 + (st > 4.5 ? .3 : 0.)); float frame = 0.;
  if (uReal > .5) { // panes, frames, sills, curtains, and the sky in the glass
    float near = 1. - smoothstep(.06, .22, max(aa.x, aa.y)); vec2 p = (f - r.xz) / (r.yw - r.xz); vec3 eye = normalize(vAt - cameraPosition); vec3 rf = reflect(eye, nn); float sky = clamp(rf.y * 1.6 + .25, 0., 1.);
    glass = mix(glass, mix(vec3(.16, .20, .22), vec3(.42, .60, .78), sky) * (1. - .85 * uNight), st > 4.5 ? .62 : .38); glass *= .82 + .3 * vn(vAt.xz * 1.3 + vAt.y * 2.1);
    float cur = step(.45, h) * (st < 4.5 && st != 2. ? 1. : 0.) * (step(p.x, .2 + .12 * h) + step(.8 - .12 * h, p.x)); glass = mix(glass, mix(vec3(.62, .56, .48), vec3(.5, .3, .28), step(.8, h)), clamp(cur, 0., 1.) * .7 * near);
    vec2 fw = vec2(.07) + aa / (r.yw - r.xz) * .5; frame = 1. - step(fw.x, p.x) * step(p.x, 1. - fw.x) * step(fw.y, p.y) * step(p.y, 1. - fw.y); if (st < 1.5 || (st > 2.5 && st < 4.5)) frame = max(frame, 1. - step(.035, abs(p.x - .5))); if (st > 2.5 && st < 3.5) frame = max(frame, 1. - step(.035, abs(p.y - .5))); frame *= near;
    vec3 fc = st > 4.5 || (st > 1.5 && st < 2.5) ? vec3(.12, .13, .15) : vec3(.8, .8, .76); glass = mix(glass, fc, frame);
    float sill = smoothstep(r.z - .09, r.z - .07, f.y) * step(f.y, r.z) * step(r.x - .04, f.x) * step(f.x, r.y + .04); if (st < 4.5 && st != 2.) tintC = mix(tintC, vec3(.72, .7, .65), sill * near * .85); float under = step(r.z - .2, f.y) * step(f.y, r.z - .09) * step(r.x, f.x) * step(f.x, r.y); if (st < 4.5) tintC *= 1. - .22 * under * near;
  }
  tintC = mix(tintC, glass, w * .92);
  if (sd < 0.97) glowC += w * lit * (1. - frame * .8) * uNight * mix(vec3(1., .62, .26), vec3(.95, .9, .75), h21(cell * 1.7 + sd)) * .95;
}
if (st > 19.5 && st < 30.) { float a = texture2D(uSigns, vec2(vWin.x, vWin.y)).a; float col = fract(vWin.z) * 3., edge = step(floor(col), vWin.x * 3.) * step(vWin.x * 3., floor(col) + 1.); a *= edge; vec3 ink = dot(vTint, vec3(.3, .6, .1)) > .5 ? vec3(.06, .04, .1) : vec3(1., .97, .9); tintC = mix(tintC, ink, a); glowC = mix(glowC, ink * vWin.w * (.3 + 1.2 * uNight), a); }
if (st > 8.5 && st < 19.5) tintC = mix(tintC, mix(vec3(.75, .28, .05), vec3(.72, .48, .06), sd), uAutumn * .8);
if (uSnow > 0.) { float sn = uSnow * smoothstep(.55, .95, normalize(vUpN).y) * step(-.09, vAt.y) * (.88 + .12 * h21(floor(vAt.xz * 9.))); tintC = mix(tintC, vec3(.86, .9, .96), sn * (vWin.w > 0. ? .1 : .8)); }
if (uUnder > .01) { float l = dot(tintC, vec3(.3, .6, .1)); tintC = mix(tintC, vec3(.035, .045, .10) + l * vec3(.10, .13, .24), uUnder); glowC *= 1. - uUnder; }
diffuseColor.rgb = tintC;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glowC;');
    };
    return m;
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [1, 1.25, 2][this.quality])); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 44 : 32; this.camera.updateProjectionMatrix();
  }
  setReal(on) { this.wantReal = on; this.u.real.value = on && this.quality > 0 ? 1 : 0; }
  setQuality(q) { this.quality = q; this.renderer.shadowMap.enabled = q > 0; this.sun.castShadow = q > 0; this.mat.needsUpdate = true; this.resize(); this.shadowT = 0; this.setReal(this.wantReal); }

  /* ---------- the map ---------- */
  setCity(city) {
    this.city = city; const S = this.S = city.size; this.nc = Math.ceil(S / CH);
    this.forest.clear(); this.bridgeSeen = new Map(); this.turnSeen = ''; this.model(null); for (const m of [...this.ground.children]) { m.geometry.dispose(); this.ground.remove(m); } for (const [, s] of this.sprites) this.things.remove(s.mesh); this.sprites.clear();
    this.key = new Int32Array(S * S).fill(-1); this.dirty = new Set(); this.chunks = []; this.smoke = []; this.version = -1; this.fires = []; this.rads = []; this.dark = []; this.fx.clear();
    this.deckSeen = new Map(); this.metroSeen = ''; this.roundSeen = ''; this.landAt = city.landVersion; this.survey(); this.outside();
    if (!this.cars) { this.cars = new Traffic(this.scene, this.u); this.buses = new Buses(this.cars.all, this.mat, toGeometry); this.under = new Underground(this.scene); } this.cars.facing = (z) => this.turnFor(z.extra || '', z.x, z.y, z.size); this.cars.reset(); this.buses.reset(); this.under.v = -1; this.under.pv = '';
    this.scan(true); this.flush(999);
  }
  /** the lie of the land, in and around the city: G holds water, hills and trees for RIM squares past every edge */
  survey() {
    const S = this.S, n = this.gn = S + RIM * 2, c = this.city, o = c.world.off, H = this.gh = new Float32Array(n * n), W = this.gw = new Uint8Array(n * n), T = this.gt = new Uint8Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, a = x - RIM, b = y - RIM; if (a >= 0 && b >= 0 && a < S && b < S) { H[i] = c.hill[b * S + a]; W[i] = isWet(c.map.data[b * S + a].getValue()) ? 1 : 0; } else { const l = land(c.world, a - o, b - o); W[i] = l.w ? 1 : 0; H[i] = l.h; T[i] = l.t ? 1 : 0; } }
    // how far each square of water is from land, for its colour and the waves at the edge
    const D = new Float32Array(n * n); for (let i = 0; i < n * n; i++) D[i] = W[i] ? 99 : 0; const at = (x, y) => D[Math.max(0, Math.min(n - 1, y)) * n + Math.max(0, Math.min(n - 1, x))];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (D[i]) D[i] = Math.min(D[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.41, at(x + 1, y - 1) + 1.41); } for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; if (D[i]) D[i] = Math.min(D[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.41, at(x - 1, y + 1) + 1.41); }
    const px = new Uint8Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; let v = D[i]; if (v < 5) { v = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) v += at(x + a, y + b) * (a && b ? 1 : a || b ? 2 : 4); v /= 16; } px[i] = Math.min(255, v * 21); } const t = new DataTexture(px, n, n, RedFormat); t.minFilter = t.magFilter = LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; this.u.depth.value?.dispose(); this.u.depth.value = t; this.u.box.value.set(-RIM, -RIM, n);
  }
  /** how high the ground is at a corner between squares */
  corner(x, y) { const n = this.gn, a = x + RIM, b = y + RIM; if (a < 1 || b < 1 || a >= n || b >= n) return this.farOff(x, y); const H = this.gh, i = b * n + a, p = H[i], q = H[i - 1], r = H[i - n], s = H[i - n - 1]; return p && q && r && s ? (p + q + r + s) / 4 : 0; }
  farOff(x, y) { const o = this.city.world.off, l = land(this.city.world, Math.round(x) - o, Math.round(y) - o), d = Math.max(0, Math.max(-x, x - this.S, -y, y - this.S) - RIM), up = Math.min(1, d / 90); return l.w ? (DEEP) : l.h * (1 + up * 1.6) + (l.h ? up * 5 * smooth(x, y, 38) : 0); }
  normal(x, y) { const a = this.corner(x - 1, y) - this.corner(x + 1, y), b = this.corner(x, y - 1) - this.corner(x, y + 1), l = Math.hypot(a, 2, b); return [a / l, 2 / l, b / l]; }
  /** everything past the edge of your land */
  outside() {
    for (const m of [this.water, this.far]) if (m) { this.scene.remove(m); m.geometry.dispose(); if (m === this.water) m.material.dispose(); }
    const S = this.S, b = new Builder(), xs = [...BEYOND.map(v => -v).reverse(), ...Array.from({ length: S + 1 }, (_, i) => i), ...BEYOND.map(v => S + v)], n = xs.length, m = BEYOND.length, P = [], K = [], N = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = xs[i], y = xs[j], inside = x > 0 && y > 0 && x < S && y < S; if (inside) { P.push(null); K.push(null); N.push(null); continue; } let h = this.corner(x, y); if (!h && Math.max(-x, x - S, -y, y - S) <= RIM) { const all = [[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([a, c]) => this.gw[Math.max(0, Math.min(this.gn - 1, y + c + RIM)) * this.gn + Math.max(0, Math.min(this.gn - 1, x + a + RIM))]); if (all) h = DEEP; } P.push([x, h, y]); K.push(h < 0 ? [150, 146, 104] : this.grass(x, y)); N.push(h > 0 ? this.normal(x, y) : [0, 1, 0]); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { if (i >= m && i < m + S && j >= m && j < m + S) continue; const q = [j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1]; this.ground4(b, q.map(k => P[k]), q.map(k => K[k]), q.map(k => N[k])); }
    b.grove = []; let trees = 0; const G = this.gn; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { if (!this.gt[y * G + x] || trees > 2400) continue; const a = x - RIM, c = y - RIM, d = Math.max(-a, a - S, -c, c - S); if (hash(a, c, 61) > (d < 20 ? 0.75 : d < 40 ? 0.45 : 0.3)) continue; trees++; b.at(a, c, 0, 1, this.corner(a + 1, c + 1) * 0.5 + this.corner(a, c) * 0.5); b.tree(0.2 + hash(a, c, 62) * 0.6, 0.2 + hash(a, c, 63) * 0.6, 1.25 + hash(a, c, 64) * 0.7, smooth(a, c, 14) * 0.6 + hash(a, c, 65) * 0.4); }
    b.at(0, 0); for (let i = 0; i < S; i++) for (const [x, y, q] of [[i, 0, [i, -0.05, i + 0.7, 0]], [i, S - 1, [i, S, i + 0.7, S + 0.05]], [0, i, [-0.05, i, 0, i + 0.7]], [S - 1, i, [S, i, S + 0.05, i + 0.7]]]) if (!this.wet(x, y) && !this.corner(x, y) && !this.corner(x + 1, y + 1)) b.flat(...q, 0.02, 0xf6efda); // where your land ends
    { const by = new Map(); for (const t of b.grove) { const k = 'o' + Math.floor(t[0] / 20) + ',' + Math.floor(t[2] / 20); by.has(k) ? by.get(k).push(t) : by.set(k, [t]); } for (const k of [...this.forest.groups.keys()]) if (typeof k === 'string') this.forest.set(k, null); for (const [k, l] of by) this.forest.set(k, l); }
    this.far = new Mesh(toGeometry(b), this.mat); this.far.receiveShadow = true; this.scene.add(this.far); this.water = waterMesh(S, this.u); this.scene.add(this.water);
  }
  /** one square of ground from its four corners */
  ground4(b, p, c, nn) { const k = b.n.length; b.quad(p[0], p[1], p[2], p[3], c, null, 40); let q = k; for (const i of [0, 1, 2, 0, 2, 3]) { b.n[q++] = nn[i][0]; b.n[q++] = nn[i][1]; b.n[q++] = nn[i][2]; } }
  /** see which tiles look different from what is drawn */
  scan(force) {
    const c = this.city, S = this.S, tiles = c.map.tilesData, data = c.map.data, key = this.key; this.fires.length = this.rads.length = this.dark.length = 0;
    for (let i = 0; i < S * S; i++) {
      const v = data[i].getValue(); let k = ZoneUtils.normalizeRoad(v); const zone = data[i].isZone();
      if (v >= Tile.FIRE && v <= Tile.LASTFIRE) { k = Tile.FIRE; this.fires.push(i); } else if (v === Tile.RADTILE) this.rads.push(i); else if (v >= Tile.FLOOD && v <= Tile.LASTFLOOD) k = Tile.FLOOD; else if (isWater(v)) k = Tile.RIVER;
      if (zone) { const p = data[i].isPowered(); k += 2048 + (p ? 4096 : 0); if (!p) this.dark.push(i); }
      const ex = c.extras.get(i); if (ex && zone) k += (EXN[ex.t] || 0) << 14; else if (c.stops.has(i)) k += 1 << 22;
      if (k !== key[i]) { key[i] = k; const x = i % S, y = (i / S) | 0; this.mark(x, y); }
    }
    this.fx.setDark(this.dark, S, c); this.fx.setDry(c.thirsty, S, c); const sig = (t) => t.l | t.r << 4 | t.d << 6; const near = (i) => { const x = i % S, y = (i / S) | 0; this.mark(x, y); const z = c.zoneAt(x, y); if (z) this.mark(z.cx, z.cy); };
    if (this.layerAt !== c.layerVersion || this.layerOf !== c) { this.layerAt = c.layerVersion; this.layerOf = c; const now = new Map(); for (const [i, t] of c.deck) { const k = sig(t); now.set(i, k); if (this.deckSeen.get(i) !== k) near(i); } for (const i of this.deckSeen.keys()) if (!now.has(i)) near(i); this.deckSeen = now; { const r = c.joined().whole.map(i => i + ':' + c.rounds.get(i)).join(); if (r !== this.roundSeen) { for (const q of new Set([...r.split(','), ...(this.roundSeen || '').split(',')])) if (q) { const i = +q.split(':')[0]; near(i); for (const [a, b] of RING) if (this.v(i % S + a, (i / S | 0) + b) >= 0) near(i + b * S + a); } this.roundSeen = r; } } const m = [...c.metros].join(); if (m !== this.metroSeen) { for (const i of new Set([...m.split(','), ...this.metroSeen.split(',')])) if (i) near(+i); this.metroSeen = m; } }
    { const now = new Map(); for (const [i, q] of c.bridges) { const k = q.s + ',' + q.k + ',' + q.n; now.set(i, k); if (this.bridgeSeen.get(i) !== k) this.mark(i % S, (i / S) | 0); } for (const i of this.bridgeSeen.keys()) if (!now.has(i)) this.mark(i % S, (i / S) | 0); this.bridgeSeen = now; const t = [...c.turns].map(q => q.join(':')).join(); if (t !== this.turnSeen) { for (const q of new Set([...t.split(','), ...this.turnSeen.split(',')])) if (q) { const i = parseInt(q); this.mark(i % S, (i / S) | 0); } this.turnSeen = t; } }
    if (c.landVersion !== this.landAt) { this.landAt = c.landVersion; this.survey(); this.outside(); for (const i of c.flat) this.mark(i % S, (i / S) | 0); }
  }
  mark(x, y) { for (const [a, b] of [[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]]) if (a >= 0 && b >= 0 && a < this.S && b < this.S) this.dirty.add((a / CH | 0) + (b / CH | 0) * this.nc); }
  flush(max) { let n = 0; for (const id of this.dirty) { this.dirty.delete(id); this.buildChunk(id); this.shadowT = 0; if (++n >= max) break; } return n; }
  buildChunk(id) {
    const cx = id % this.nc, cy = (id / this.nc) | 0, b = new Builder(), grove = b.grove = [], x1 = Math.min(this.S, cx * CH + CH), y1 = Math.min(this.S, cy * CH + CH);
    for (let y = cy * CH; y < y1; y++) for (let x = cx * CH; x < x1; x++) this.tile(b, x, y);
    const g = toGeometry(b), old = this.chunks[id]; if (old) { old.geometry.dispose(); old.geometry = g; } else { const m = new Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.chunks[id] = m; this.ground.add(m); }
    this.smoke[id] = b.smoke; this.forest.set(id, grove);
  }
  v(x, y) { return x < 0 || y < 0 || x >= this.S || y >= this.S ? -1 : ZoneUtils.normalizeRoad(this.city.map.data[y * this.S + x].getValue()); }
  wet(x, y) { if (x >= 0 && y >= 0 && x < this.S && y < this.S || !this.gw) return isWet(this.v(Math.max(0, Math.min(this.S - 1, x)), Math.max(0, Math.min(this.S - 1, y)))); return !!this.gw[(y + RIM) * this.gn + x + RIM]; }
  grass(x, y) { const n = smooth(x, y, 9) * 0.65 + smooth(x + 50, y, 3.5) * 0.35; return mix([74, 108, 56], [104, 134, 72], n); }
  tile(b, x, y) {
    const v = this.v(x, y), wet = isWet(v); b.at(x, y);
    const hx = this.gh ? [this.corner(x, y), this.corner(x, y + 1), this.corner(x + 1, y + 1), this.corner(x + 1, y)] : [0, 0, 0, 0], up = hx[0] || hx[1] || hx[2] || hx[3] ? (hx[0] + hx[1] + hx[2] + hx[3]) / 4 : 0;
    if (wet || this.gh && !up && !this.solid(x, y) && this.nearWater(x, y)) this.shore(b, x, y);
    else { const c = [this.grass(x, y), this.grass(x, y + 1), this.grass(x + 1, y + 1), this.grass(x + 1, y)]; this.gh ? this.ground4(b, [[0, hx[0], 0], [0, hx[1], 1], [1, hx[2], 1], [1, hx[3], 0]], c, up ? [this.normal(x, y), this.normal(x, y + 1), this.normal(x + 1, y + 1), this.normal(x + 1, y)] : FLAT) : b.quad([0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0], c); }
    if (up) b.at(x, y, 0, 1, up);
    const dk = this.city.deck && this.city.deck.get(y * this.S + x); if (dk) { motorway(b, x, y, dk, DECK, rampAt, wet ? 'water' : own.road(v) >= 0 || own.rail(v) >= 0 ? 'road' : v >= Tile.RESBASE ? 'building' : ''); b.at(x, y); if (dk.r === 1 || dk.r === 2) return; }
    if (v === Tile.DIRT && this.city.rounds && this.city.rounds.get(y * this.S + x) === 3 && this.city.joined().whole.includes(y * this.S + x)) { b.at(x - 1, y - 1); roundabout(b); b.at(x, y); return; }
    if (isWater(v) || v === Tile.DIRT) { if (v === Tile.DIRT && hash(x, y) < (up ? 0.12 : 0.02)) { const r = hash(x, y, 1); b.lathe(0.3 + r * 0.4, 0.5, [[0.05 + r * 0.04, 0], [0, 0.07]], 5, 0x9a9f98, { turn: r * 6 }); } return; }
    const r = hash(x, y, 2);
    if (v >= Tile.TREEBASE && v < Tile.RUBBLE && !(v >= 40 && v <= 43)) { const n = dk ? 0 : r > 0.35 ? 2 : 1; for (let i = 0; i < n; i++) { const a = hash(x, y, 10 + i), c = hash(x, y, 20 + i); b.tree(n === 1 ? 0.3 + a * 0.4 : 0.22 + i * 0.42 + a * 0.16, 0.2 + c * 0.6, 1.1 + hash(x, y, 30 + i) * 0.55, smooth(x, y, 14) * 0.6 + hash(x, y, 40 + i) * 0.4); } return; }
    if ((v >= 40 && v <= 43) || v === Tile.FOUNTAIN) { b.flat(0, 0, 1, 1, 0.008, 0x7cc45c); if (v === Tile.FOUNTAIN) { b.flat(0.08, 0.08, 0.92, 0.92, 0.014, 0xd8cfb8); b.lathe(0.5, 0.5, [[0.3, 0], [0.3, 0.09], [0.25, 0.09]], 12, 0xe6e2d8, { top: 0x54b8dc }); b.lathe(0.5, 0.5, [[0.05, 0.05], [0.03, 0.26], [0.09, 0.3], [0, 0.4]], 8, 0xbfe6f2); } else { b.flat(0.42, 0, 0.58, 1, 0.014, 0xdccfae); b.tree(0.2, 0.25, 0.95, r); b.tree(0.8, 0.72, 0.85, hash(x, y, 5)); b.box(0.64, 0, 0.3, 0.72, 0.07, 0.52, 0x9a6b45); for (let i = 0; i < 4; i++) b.box(0.1 + hash(x, y, 50 + i) * 0.22, 0, 0.6 + i * 0.09, 0.14 + hash(x, y, 50 + i) * 0.22, 0.05, 0.64 + i * 0.09, [0xff5fa8, 0xffd34a, 0xffffff, 0xb07cff][i]); } return; }
    if (v >= Tile.RUBBLE && v <= Tile.LASTRUBBLE) return this.rubble(b, x, y, 0x8a8178, up);
    if (v >= Tile.FLOOD && v <= Tile.LASTFLOOD) { b.flat(0, 0, 1, 1, 0.05, 0x3f93b0); return; }
    if (v === Tile.RADTILE) { b.flat(0, 0, 1, 1, 0.012, 0x6f7a3a); b.lathe(0.5, 0.5, [[0.3, 0.02], [0.24, 0.05], [0, 0.07]], 7, 0x9cff3a, { glow: 0.7 }); return; }
    if (v >= Tile.FIRE && v <= Tile.LASTFIRE) { b.flat(0, 0, 1, 1, 0.012, 0x3d3632); return this.rubble(b, x, y, 0x4a403a); }
    const ro = own.road(v), ra = own.rail(v), wi = own.wire(v);
    if (ro >= 0 || ra >= 0 || wi >= 0) { if (ro >= 0) this.road(b, x, y, wet); if (ra >= 0) this.rail(b, x, y, wet, ro >= 0); if (wi >= 0) this.wire(b, x, y, wet); return; }
    // buildings: drawn once, by their centre tile
    const t = this.city.map.data[y * this.S + x];
    if (t.isZone()) {
      const s = zoneSize(v), d = describe(v, this.city.extra(x, y)?.t), seed = Math.floor(hash(x, y, 7) * 1e9), turn = !d.level && !d.extra && isEmptyZone(v) ? 0 : this.turnFor(d.kind, x - 1, y - 1, s), from = b.w.length; b.at(x - 1, y - 1, turn, s); const p0 = b.p.length; building(b, d, seed);
      if (this.city.deck && this.city.deck.size) { let low = false; for (let j = 0; j < s && !low; j++) for (let i = 0; i < s && !low; i++) low = this.city.deck.has((y - 1 + j) * this.S + x - 1 + i); if (low) { let top = 0; for (let i = p0 + 1; i < b.p.length; i += 3) top = Math.max(top, b.p[i]); if (top > 1.28) for (let i = p0 + 1; i < b.p.length; i += 3) b.p[i] *= 1.28 / top; } }
      if (!d.extra && isEmptyZone(v) && !(v === Tile.FREEZ && this.houses(x, y))) lotSign(b, d.kind);
      if (!t.isPowered()) if (!BUILD[d.kind]?.noPower) for (let i = from; i < b.w.length; i += 4) { if (b.w[i + 2] >= 1 && b.w[i + 2] < 9) b.w[i + 2] = Math.floor(b.w[i + 2]) + 0.985; b.w[i + 3] *= 0.15; } // no power, no lights
    } else if (v >= Tile.LHTHR && v <= Tile.HHTHR) houseTile(b, Math.min(3, Math.floor((v - Tile.LHTHR) / 3)), Math.floor(hash(x, y, 9) * 1e9));
    else if (!this.city.zoneAt(x, y)) { b.flat(0, 0, 1, 1, 0.011, 0xa8a396); if (r < 0.5) this.rubble(b, x, y, 0x9a9488); }
  }
  /** buildings face the road; where there's a choice, the side the camera usually sees */
  facing(x, y, s) { let best = 0, n = 0; for (const [r, w] of [[0, 1.3], [3, 1.2], [1, 1], [2, 0.9]]) { let k = 0; for (let i = 0; i < s; i++) for (const d of [0, 1]) { const [a, b] = r === 0 ? [x + i, y + s + d] : r === 1 ? [x - 1 - d, y + i] : r === 2 ? [x + i, y - 1 - d] : [x + s + d, y + i]; if (own.road(this.v(a, b)) >= 0) { k += d ? 0.85 : 1; break; } } if (k * w > n) { n = k * w; best = r; } } return best; }
  /** which way a building is turned: as the player chose, or else by itself */
  turnFor(kind, x, y, s) { const c = this.city, B = BUILD[kind] || {}; if (B.shore) return c.dockTurn ? Math.max(0, c.dockTurn(x, y, s)) : 0; const t = c.turns && c.turns.get((y + 1) * this.S + x + 1); return t !== undefined ? t : B.nearWater && c.waterTurn ? c.waterTurn(x, y, s) : /airport/.test(kind) ? 0 : this.facing(x, y, s); }
  /** the building about to be placed, shown where it would go */
  model(id, x, y, turn) {
    const m = this.dummy; if (!id) { m.visible = false; return; } const s = BUILD[id].size || 1; if (turn < 0 || turn === undefined) turn = BUILD[id].shore ? Math.max(0, this.city.dockTurn(x, y, s)) : BUILD[id].nearWater ? this.city.waterTurn(x, y, s) : /airport/.test(id) ? 0 : this.facing(x, y, s);
    this.dummyTurn = turn; const k = id + turn; if (this.dummyIs !== k) { this.dummyIs = k; const b = new Builder(); b.at(0, 0, turn, s); building(b, { kind: id, extra: BUILD[id].extra, level: 0 }, 5); m.geometry.dispose(); m.geometry = toGeometry(b); } m.position.set(x, 0.03, y); m.visible = true;
  }
  sourceAt(x, y) { const z = this.city.zoneAt(x, y); return z && (z.extra || z.value); }
  houses(x, y) { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const v = this.v(x + i, y + j); if (v >= Tile.LHTHR && v <= Tile.HHTHR) return true; } return false; }
  rubble(b, x, y, col, up = 0) { if (!up) b.flat(0, 0, 1, 1, 0.012, shade(col, 0.85)); for (let i = 0; i < 6; i++) { const a = hash(x, y, 60 + i), c = hash(x, y, 70 + i), s = 0.05 + hash(x, y, 80 + i) * 0.09; b.at(x + a * 0.8, y + c * 0.8, 0, 1, up); b.lathe(0.1, 0.1, [[s, 0], [s * 0.7, s * 0.9]], 4, shade(col, 0.8 + a * 0.4), { turn: c * 6 }); } b.at(x, y); }
  /** something is built here, or it is a hill: the ground stays level right up to its edges */
  solid(x, y) { const v = this.v(x, y); if (v < 0) return false; return !isWet(v) && !(v === Tile.DIRT || (v >= Tile.TREEBASE && v <= Tile.LASTRUBBLE)) || this.city.hill && this.city.hill[y * this.S + x] > 0 || !!(this.city.deck && this.city.deck.has(y * this.S + x) && this.city.deck.get(y * this.S + x).r); }
  nearWater(x, y) { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (this.wet(x + i, y + j)) return true; return false; }
  /** beaches, and the bed of rivers and lakes. How much water is around each point decides how low the ground is there, so
      shores come out as smooth curves; next to buildings and roads they are straight, like a quay */
  shore(b, x, y) {
    let all = true; for (let j = -2; j <= 2 && all; j++) for (let i = -2; i <= 2 && all; i++) all = this.wet(x + i, y + j); if (all) { b.quad([0, DEEP, 0], [0, DEEP, 1], [1, DEEP, 1], [1, DEEP, 0], 0x787656, null, 40); return; }
    const N = 5, M = [], here = this.wet(x, y), hard = (i, j) => this.solid(x + i, y + j); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) M.push(this.wet(x + i, y + j) ? 1 : 0);
    const n = hard(0, -1), o = hard(-1, 0), e = hard(1, 0), u = hard(0, 1), c = [hard(-1, -1), hard(1, -1), hard(-1, 1), hard(1, 1)], V = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const wx = KERNEL[i], wy = KERNEL[j]; let f = 0; for (let q = 0; q < 5; q++) { let r = 0; for (let k = 0; k < 5; k++) r += M[q * 5 + k] * wx[k]; f += r * wy[q]; } const m = Math.max(Math.abs(i / N - 0.5), Math.abs(j / N - 0.5)); f = here ? Math.max(f, 0.8 - m * 0.9) : m < 0.45 ? Math.min(f, 0.42) : f;
      if ((i === 0 && o) || (i === N && e) || (j === 0 && n) || (j === N && u) || (i === 0 && j === 0 && c[0]) || (i === N && j === 0 && c[1]) || (i === 0 && j === N && c[2]) || (i === N && j === N && c[3])) f = Math.min(f, 0.3);
      const t = Math.max(0, Math.min(1, (f - 0.32) / 0.55)), h = DEEP * t * t * (3 - 2 * t), s = Math.max(0, Math.min(1, (f - 0.2) / 0.16)); V.push([[i / N, h, j / N], h < -0.2 ? mix([196, 182, 134], [120, 118, 86], Math.min(1, (-0.2 - h) * 4)) : mix(this.grass(x + i / N, y + j / N), [212, 196, 146], s)]);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = [V[j * (N + 1) + i], V[(j + 1) * (N + 1) + i], V[(j + 1) * (N + 1) + i + 1], V[j * (N + 1) + i + 1]]; this.ground4(b, q.map(v => v[0]), q.map(v => v[1]), FLAT); }
  }
  joins(kind, x, y) { // which neighbours a road, rail or line joins on to
    const f = own[kind], me = f(this.v(x, y)), out = [false, false, false, false];
    for (let d = 0; d < 4; d++) { if (me !== 2 && me !== (d & 1)) continue; const v = this.v(x + DX[d], y + DZ[d]), o = f(v); out[d] = o === 2 || (o >= 0 && o === (d & 1)); if (kind === 'road' && !out[d] && this.city.deck && this.city.deck.size) { const a = x + DX[d], c = y + DZ[d], t = a >= 0 && c >= 0 && a < this.S && c < this.S && this.city.deck.get(c * this.S + a); if (t && t.r === 1 && t.d === d) out[d] = true; } }
    return out;
  }
  road(b, x, y, wet) {
    if (this.city.stops && this.city.stops.has(y * this.S + x)) { const q = this.joins('road', x, y); busStop(b, q[0] || q[2] || !(q[1] || q[3]), wet ? 0.066 : 0.022); }
    if (this.city.metros && this.city.metros.has(y * this.S + x)) { const q = this.joins('road', x, y); metroStop(b, q[0] || q[2] || !(q[1] || q[3]), 0.022); }
    const ring = this.city.joined && this.city.joined().ring.get(y * this.S + x); if (ring) { const j = this.joins('road', x, y), A = 0x55585f; for (let d = 0; d < 4; d++) if (j[d]) { const o = this.city.joined().ring.get(this.city.step(y * this.S + x, d)); if (o && o.c === ring.c) continue; const F = (a, c, e, f, h, col) => d === 0 ? b.flat(a, c, e, f, h, col) : d === 2 ? b.flat(a, 1 - f, e, 1 - c, h, col) : d === 3 ? b.flat(c, a, f, e, h, col) : b.flat(1 - f, a, 1 - c, e, h, col); F(0, 0, 1, 0.5, 0.0155, 0xb9b5aa); F(0.11, 0, 0.89, 0.5, 0.0175, A); const s = d === 0 || d === 1 ? 1 : 0; for (let i = 0; i < 4; i++) F((s ? 0.52 : 0.14) + i * 0.09, 0.08, (s ? 0.57 : 0.19) + i * 0.09, 0.105, 0.0215, 0xf3ead0); } return; }
    const j = this.joins('road', x, y), n = j.filter(Boolean).length, A = 0x55585f, K = 0xb9b5aa, L = 0xf3ead0, h = wet ? 0.06 : 0.016, k = h + 0.006, W = 0.11;
    const br = this.city.bridges && this.city.bridges.get(y * this.S + x); if (wet && br) { b.at(x, y, br.a ? 3 : 0, 1); span(b, br.s, br.n, br.k, DEEP, SEA); b.at(x, y); return; }
    if (wet) { b.box(0, h - 0.09, 0, 1, h - 0.002, 1, 0x9a968e); const ud = own.road(this.v(x, y)) === 0; for (const t of [0.02, 0.92]) ud ? b.box(t, h, 0, t + 0.06, h + 0.09, 1, 0xd8d3c8) : b.box(0, h, t, 1, h + 0.09, t + 0.06, 0xd8d3c8); if ((x + y) % 2 === 0) b.box(0.36, DEEP, 0.36, 0.64, h - 0.08, 0.64, 0x8f8b84); }
    if (n === 2 && !(j[0] && j[2]) && !(j[1] && j[3])) { // a bend: drawn round
      const r = j[0] ? (j[1] ? 0 : 3) : (j[1] ? 1 : 2), N = 7; b.at(x, y, r, 1);
      const arc = (r0, r1, yy, col, from = 0, to = 1, glow = 0) => { for (let i = 0; i < N; i++) { const p = from + (to - from) * i / N, q = from + (to - from) * (i + 1) / N, P = (rr, t) => [1 - Math.cos(t * Math.PI / 2) * rr, yy, Math.sin(t * Math.PI / 2) * rr]; b.quad(P(r0, p), P(r1, p), P(r1, q), P(r0, q), col, null, 0, glow); } };
      // round the corner at the top right
      arc(W * 0.0, W, h, K); arc(W, 1 - W, h, A); arc(1 - W, 1, h, K); arc(0.49, 0.515, k, L, 0.1, 0.4); arc(0.49, 0.515, k, L, 0.6, 0.9); b.at(x, y); return;
    }
    b.flat(0, 0, 1, 1, h, A); const mini = this.city.rounds && this.city.rounds.get(y * this.S + x) === 1; if (mini) miniRound(b, h);
    const edge = [[0, 0, 1, W], [1 - W, 0, 1, 1], [0, 1 - W, 1, 1], [0, 0, W, 1]]; for (let d = 0; d < 4; d++) if (!j[d] && n > 0) b.flat(...edge[d], h + 0.004, K);
    if (n > 2) for (const [cx, cz] of [[0, 0], [1 - W, 0], [0, 1 - W], [1 - W, 1 - W]]) b.flat(cx, cz, cx + W, cz + W, h + 0.005, K);
    if (n === 2 || n === 1) { const ud = j[0] || j[2]; for (const t of [0.12, 0.62]) ud ? b.flat(0.488, t, 0.512, t + 0.26, k, L) : b.flat(t, 0.488, t + 0.26, 0.512, k, L); if (n === 2 && !wet && (x + y) % 3 === 0) { const [px, pz, qx, qz] = ud ? [0.05, 0.5, 0.3, 0.5] : [0.5, 0.05, 0.5, 0.3]; b.bar([px, 0, pz], [px, 0.42, pz], 0.012, 0x6a6f76); b.bar([px, 0.42, pz], [qx, 0.44, qz], 0.01, 0x6a6f76); b.box(qx - 0.03, 0.42, qz - 0.03, qx + 0.03, 0.44, qz + 0.03, 0xffe2a0, { glow: 1.6 }); } }
    if (n > 2 && !mini) for (let d = 0; d < 4; d++) if (j[d]) for (let i = 0; i < 4; i++) { const t = 0.2 + i * 0.16; if (d === 0) b.flat(t, 0.02, t + 0.08, 0.1, k, 0xe8e6de); if (d === 2) b.flat(t, 0.9, t + 0.08, 0.98, k, 0xe8e6de); if (d === 3) b.flat(0.02, t, 0.1, t + 0.08, k, 0xe8e6de); if (d === 1) b.flat(0.9, t, 0.98, t + 0.08, k, 0xe8e6de); }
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
    if (on.length < 2) for (let d = 0; d < 4 && on.length < 2; d++) if (!j[d] && (me === 2 || me === (d & 1)) && SOURCES.has(this.sourceAt(x + DX[d], y + DZ[d]))) on.push(d); // wires go right up to a power station; other buildings only need one nearby
    const E = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], H = 0.78, y0 = wet ? DEEP : 0, post = (px, pz, ax, az) => { b.bar([px, y0, pz], [px, H + 0.06, pz], 0.022, 0x8a8076); b.bar([px - ax * 0.17, H, pz - az * 0.17], [px + ax * 0.17, H, pz + az * 0.17], 0.016, 0x8a8076); for (const s of [-0.14, 0.14]) b.box(px + ax * s - 0.012, H, pz + az * s - 0.012, px + ax * s + 0.012, H + 0.05, pz + az * s + 0.012, 0xdfe6ea); };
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
  pick(px, py) { const r = this.ray || (this.ray = new Raycaster()), p = this.plane || (this.plane = new Plane(new Vector3(0, 1, 0), 0)), out = new Vector3(); r.setFromCamera(new Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), this.camera); if (!r.ray.intersectPlane(p, out)) return null; if (!this.gh) return { x: out.x, z: out.z };
    const o = r.ray.origin, d = r.ray.direction, from = Math.max(0, (5.5 - o.y) / d.y), to = -o.y / d.y; for (let t = from; t < to; t += 0.2) { const x = o.x + d.x * t, z = o.z + d.z * t; if (x < 0 || z < 0 || x >= this.S || z >= this.S) continue; if (this.city.hill[Math.floor(z) * this.S + Math.floor(x)] > o.y + d.y * t) return { x, z }; } return { x: out.x, z: out.z }; }
  screen(x, y, z) { const v = new Vector3(x, y, z).project(this.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, on: v.z < 1 }; }
  look(x, z, dist) { this.to.x = x; this.to.z = z; if (dist) this.to.dist = dist; }
  clampCam() { const t = this.to, S = this.S; t.x = Math.max(0, Math.min(S, t.x)); t.z = Math.max(0, Math.min(S, t.z)); t.dist = Math.max(4.5, Math.min(170, t.dist)); t.pitch = Math.max(0.3, Math.min(1.45, t.pitch)); }
  frame(dt, now) {
    const c = this.cam, t = this.to; this.clampCam(); const k = 1 - Math.exp(-dt * 11); for (const p of ['x', 'z', 'yaw', 'pitch', 'dist']) c[p] += (t[p] - c[p]) * k;
    const cy = Math.cos(c.pitch), sy = Math.sin(c.pitch); this.shake *= Math.exp(-dt * 2.6); const sh = this.shake > 0.005 && !this.calm ? this.shake * c.dist * 0.012 : 0;
    this.camera.position.set(c.x + Math.sin(c.yaw) * cy * c.dist + (Math.random() - 0.5) * sh, sy * c.dist + (Math.random() - 0.5) * sh, c.z + Math.cos(c.yaw) * cy * c.dist); if (this.gh) { const p = this.camera.position, g = this.corner(Math.round(p.x), Math.round(p.z)); if (p.y < g + 1.2) p.y = g + 1.2; } this.camera.lookAt(c.x + (Math.random() - 0.5) * sh, 0, c.z); this.camera.near = Math.max(0.25, c.dist * 0.07); this.camera.far = c.dist + this.S * 1.3 + 230; this.scene.fog.near = c.dist * 1.2 + 40; this.scene.fog.far = this.camera.far * 0.96; this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
    this.u.time.value = now / 1000; this.light(dt);
    if (this.city) {
      this.scanT = (this.scanT || 0) - dt; if (this.scanT <= 0) { this.scanT = 0.12; this.scan(); }
      this.flush(3); this.moveSprites(dt, now); const ug = !!this.wantUnder; this.u.under.value += ((ug ? 1 : 0) - this.u.under.value) * Math.min(1, dt * 7); this.cars.all.visible = this.u.under.value < 0.5; this.cars.frame(dt, this.city, this.cam, this.quality); this.cars.wash = (x, z) => { if (Math.abs(x - this.cam.x) < this.cam.dist && Math.random() < 0.5) this.fx.add({ x: x + (Math.random() - 0.5) * 0.4, y: SEA - 0.02, z: z + (Math.random() - 0.5) * 0.4, vx: 0, vy: 0, vz: 0, g: 0, s: 0.034, grow: 0.7, life: 1.1, age: 0, col: 0xa9cdd6, hot: false }); }; this.buses.frame(dt, this.city); this.under.frame(dt, this.city, this.u.under.value > 0.4, this.underKind); this.storm.frame(dt, this.city, this.cam, this); this.effects(dt);
    }
    this.shadowT -= dt; if (this.quality > 0 && this.shadowT <= 0) { this.shadowT = this.quality > 1 ? 0.05 : 0.25; this.renderer.shadowMap.needsUpdate = true; }
    this.forest.frame(this.camera, c.dist, this.quality); this.renderer.render(this.scene, this.camera);
  }
  light(dt) {
    if (this.dayMode === 'auto') this.clock = (this.clock + dt / 420) % 1; const aim = this.dayMode === 'day' ? 0 : this.dayMode === 'night' ? 1 : Math.max(0, Math.min(1, (-Math.cos(this.clock * Math.PI * 2) + 0.12) * 1.25)); // clock .5 is midnight
    const n = this.nightNow = this.nightNow === undefined ? aim : this.nightNow + (aim - this.nightNow) * Math.min(1, dt * 1.5); this.u.night.value = n;
    const m = this.month, snow = this.seasons && (m === 11 || m <= 1) ? 0.9 : 0, aut = this.seasons && m >= 8 && m <= 10 ? 1 : 0; this.u.snow.value += (snow - this.u.snow.value) * Math.min(1, dt * 0.7); this.u.autumn.value += (aut - this.u.autumn.value) * Math.min(1, dt * 0.7);
    const dusk = Math.max(0, 1 - Math.abs(n - 0.45) * 2.6); this.sun.color.setRGB(1 - n * 0.55 + dusk * 0.42, 0.93 - n * 0.38 - dusk * 0.12, 0.8 + n * 0.2 - dusk * 0.5); this.sun.intensity = 2.3 - n * 1.75 + dusk * 0.25; this.sky.intensity = 1.1 - n * 0.55; this.sky.color.setRGB(0.78 - n * 0.42 + dusk * 0.3, 0.88 - n * 0.42 - dusk * 0.04, 1 - dusk * 0.14); this.amb.intensity = 0.16 + n * 0.19;
    this.bg.setRGB(0.36 - n * 0.345 + dusk * 0.3, 0.62 - n * 0.605 + dusk * 0.0, 0.85 - n * 0.80 - dusk * 0.12); const gl = this.storm.gloom; if (gl > 0.01) { this.sun.intensity *= 1 - gl * 0.72; this.sky.intensity *= 1 - gl * 0.35; this.bg.lerp(this.grey || (this.grey = new Color(0.16, 0.19, 0.22)), gl * (1 - n * 0.8)); } if (this.storm.flash > 0) this.amb.intensity += this.storm.flash * 3; this.scene.background = this.bg; this.scene.fog.color.copy(this.bg).lerp(this.white || (this.white = new Color(0.9, 0.93, 0.95)), 0.28 * (1 - n) * (1 - gl)); this.bg.copy(this.scene.fog.color); this.u.sky.value.copy(this.scene.fog.color);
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
    const un = this.u.under.value; this.u.under.value = 0; const sun = new DirectionalLight(0xfff1d8, 2.7); sun.position.set(-5, 9, 7); scene.add(sun, new HemisphereLight(0xcfe6ff, 0x7d8a5a, 1.35)); const pr = R.getPixelRatio(), cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); R.setPixelRatio(1); R.setSize(size, size, false); scene.background = null; R.setClearColor(0, 0); const sm = R.shadowMap.enabled; R.shadowMap.enabled = false;
    for (const id of ids) {
      const b = new Builder(), s = BUILD[id].size || 1; let h = 0.5, w = s;
      if (BUILD[id].tile !== undefined) { const lv = { residential: 3, commercial: 5, industrial: 3 }[id]; building(b, lv ? { kind: id, level: lv, rich: 2 } : { kind: id, extra: BUILD[id].extra }, id === 'commercial' ? 11 : 5); h = { commercial: 3.6, industrial: 1.4, residential: 1.4, coal: 2.4, nuclear: 1.8, tower: 3.2, skyscraper: 6, office: 6, hotel: 2.8, flats: 1.6, wind: 2.8, watertower: 2.5, university: 2, townhall: 2.2, themepark: 1.8, cinema: 1.7, palace: 2.4, castle: 2.6, cathedral: 3.4, parliament: 4.4, grandmuseum: 1.7, observatory: 1.7, monument: 2.8, ruins: 1.4 }[id] || 1.1; }
      else if (/^(roundabout|miniround)$/.test(id)) { w = 4; h = 0.1; b.flat(0, 0, 4, 4, 0, 0x86b45c); const A = 0x55585f; if (id === 'roundabout') { b.flat(1.6, 0, 2.4, 4, 0.01, A); b.flat(0, 1.6, 4, 2.4, 0.01, A); b.at(0.5, 0.5); roundabout(b); } else { b.flat(1.1, 0, 2.9, 4, 0.01, A); b.flat(0, 1.1, 4, 2.9, 0.01, A); b.lathe(2, 2, [[0.75, 0.012], [0.4, 0.09], [0, 0.11]], 20, 0xf6f6f2); } b.at(0, 0); }
      else if (id === 'motorway') { w = 4; h = 1; for (let i = 0; i < 4; i++) motorway(b, i, 1, i === 0 ? { l: 2, r: 3, d: 1 } : { l: 10, r: 0, d: 0 }, DECK, rampAt, ''); b.at(0, 0); b.flat(0, 0, 4, 4, 0, 0x86b45c); b.box(1.3, 0, 1.2, 2.1, 0.5, 1.8, 0xc98a62, { win: 3, u: 0.2, v: 0.25, seed: 0.3 }); b.gable(1.3, 1.2, 2.1, 1.8, 0.5, 0.25, 0x7b4a3c, true, 0xc98a62); }
      else if (id === 'metroline') { w = 4; h = 0.6; b.box(0, -0.3, 1.2, 4, 0, 2.8, 0x4a3a2c, { top: 0x6b5540 }); b.lathe(0, 0, [[0, 0]], 3, 0); for (let i = 0; i < 3; i++) b.box(0.3 + i * 1.15, 0.05, 1.6, 1.4 + i * 1.15, 0.75, 2.4, 0xf4f4f8, { win: 2, u: 0.28, v: 0.7, seed: 0.3, top: 0x2f3b8f }); b.box(0.29, 0.05, 1.59, 3.71, 0.2, 2.41, 0xff2d95); }
      else if (id === 'pipe') { w = 4; h = 0.5; b.flat(0, 0, 4, 1.35, 0, 0x86b45c); b.flat(0, 2.65, 4, 4, 0, 0x86b45c); b.quad([0, 0, 1.35], [0, -0.35, 1.5], [4, -0.35, 1.5], [4, 0, 1.35], 0x6b5540); b.flat(0, 1.5, 4, 2.5, -0.35, 0x5a4634); b.quad([0, -0.35, 2.5], [0, 0, 2.65], [4, 0, 2.65], [4, -0.35, 2.5], 0x6b5540); b.bar([0, 0, 2], [4, 0, 2], 0.24, 0x2f86c4); for (const x of [0.8, 2, 3.2]) b.bar([x - 0.09, 0, 2], [x + 0.09, 0, 2], 0.31, 0x5fd0ff); }
      else if (/bridge$|^suspension$/.test(id)) { const n = { stonebridge: 4, steelbridge: 5, suspension: 10 }[id], q = { stonebridge: 1, steelbridge: 2, suspension: 3 }[id]; w = n; h = id === 'suspension' ? 3 : 0.6; b.flat(0, 0, n, n, SEA, 0x3f93b8); for (let k = 0; k < n; k++) { b.at(k, n / 2 - 0.5, 3, 1); span(b, q, n, k, DEEP, SEA); } b.at(0, 0); }
      else { const v = lineTiles(id), fake = Object.create(View.prototype); Object.assign(fake, { S: 4, city: { map: { data: v.map(t => ({ getValue: () => t, isZone: () => false, isPowered: () => true })) }, zoneAt: () => null, stops: new Set(id === 'busstop' ? [5] : []), metros: new Set(id === 'metro' ? [5] : []) } }); for (let i = 0; i < 16; i++) if (v[i]) fake.tile(b, i % 4, i >> 2); if (id === 'busroute') bus(b, 1.7, 1.6, 0xff2d95); w = 4; h = id === 'wire' ? 0.8 : 0.2; }
      const m = new Mesh(toGeometry(b), this.mat); scene.add(m); let d = (w * 1.28 + h * 0.7) * 2.15; if (BUILD[id].tile === undefined) d *= id === 'metro' ? 0.36 : id[0] === 'b' ? 0.42 : id === 'metroline' || id === 'pipe' ? 0.75 : /bridge$|^suspension$/.test(id) ? 0.62 : /^(roundabout|miniround)$/.test(id) ? 0.7 : 0.6; cam.position.set(w / 2 + d * 0.52, h * 0.4 + d * 0.62, w / 2 + d * 0.6); cam.lookAt(w / 2, h * 0.38, w / 2); cam.updateMatrixWorld(); R.render(scene, cam); g.clearRect(0, 0, size, size); g.drawImage(R.domElement, 0, 0); out[id] = cv.toDataURL('image/png'); scene.remove(m); m.geometry.dispose();
    }
    R.setPixelRatio(pr); R.shadowMap.enabled = sm; this.u.under.value = un; this.u.night.value = night; this.u.snow.value = snow; this.mat.needsUpdate = true; this.resize(); return out;
  }
}
function signPicture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d'), t = new CanvasTexture(c); t.anisotropy = 8;
  const draw = () => { g.clearRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; SIGNS.forEach((s, i) => { let z = 25; const x = (i % 3 + 0.5) * 1024 / 3, y = (Math.floor(i / 3) + 0.53) * 32; do g.font = `700 ${z}px Barlow, sans-serif`; while (g.measureText(s).width > 320 && z-- > 10); g.fillText(s, x, y); }); t.needsUpdate = true; };
  draw(); if (document.fonts) document.fonts.load('700 25px Barlow').then(draw).catch(() => {}); return t;
}
function lineTiles(id) { const a = new Array(16).fill(0), v = { road: 66, wire: 210, rail: 226, park: 41, busstop: 67, busroute: 67, metro: 67 }[id]; if (id[0] === 'b' || id === 'metro') return a.map((_, i) => i % 4 === 1 ? v : 0); for (const i of id === 'park' ? [5, 6, 9, 10] : [12, 8, 9, 5, 6, 2, 3]) a[i] = id === 'wire' || id === 'rail' || id === 'road' ? v + 6 : v; if (id === 'park') a[6] = Tile.FOUNTAIN; return a; }
// how much each of the five squares around counts, for six points across a square
const KERNEL = Array.from({ length: 6 }, (_, i) => { const u = i / 5, w = [-2, -1, 0, 1, 2].map(k => { let a = 0; for (let q = 0; q < 8; q++) { const d = k + (q + 0.5) / 8 - u; a += Math.exp(-d * d / 0.72); } return a; }), t = w.reduce((a, c) => a + c, 0); return w.map(v => v / t); });
const FLAT = [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]];
const curve = (p, q, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; return [a * p[0] + b * 0.5 + c * q[0], a * p[1] + b * 0.5 + c * q[1]]; });
export function toGeometry(b) {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(b.p), 3)); const n = new Int8Array(b.n.length); for (let i = 0; i < n.length; i++) n[i] = Math.round(b.n[i] * 127); g.setAttribute('normal', new BufferAttribute(n, 3, true)); const c = new Uint8Array(b.c.length); for (let i = 0; i < c.length; i++) c[i] = b.c[i]; g.setAttribute('tint', new BufferAttribute(c, 3, true)); g.setAttribute('win', new BufferAttribute(new Float32Array(b.w), 4)); g.computeBoundingSphere(); return g;
}
function waterMesh(S, u) {
  const R = 235, g = new PlaneGeometry(S + R * 2, S + R * 2); g.rotateX(-Math.PI / 2); const m = new Mesh(g, new ShaderMaterial({ transparent: true, uniforms: { t: u.time, n: u.night, d: u.depth, box: u.box, sky: u.sky, sun: u.sun, under: u.under, fr: { value: new Vector2(60, 400) } }, vertexShader: 'varying vec3 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 p; uniform float t, n, under; uniform sampler2D d; uniform vec3 box, sky, sun; uniform vec2 fr;
float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); } float v(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
float wave(vec2 q){ return v(q * .55 + vec2(t * .22, t * .13)) * .5 + v(q * 1.7 - vec2(t * .28, t * .36)) * .3 + v(q * 4.6 + vec2(t * .5, -t * .44)) * .14 + v(q * 11. - t * .7) * .06; }
void main(){ vec2 q = p.xz; float dist = length(cameraPosition - p), fine = 1. - smoothstep(30., 120., dist), e = .06 + dist * .0012; float a = wave(q), bx = wave(q + vec2(e, 0.)), bz = wave(q + vec2(0., e)); vec3 N = normalize(vec3((a - bx) / e * .16, 1., (a - bz) / e * .16)); vec3 V = normalize(cameraPosition - p);
  float far = texture2D(d, (q - box.xy) / box.z).r * 12.1, deep = smoothstep(.4, 7.5, far + (a - .5) * 1.2);
  vec3 c = mix(vec3(.10, .36, .36), vec3(.035, .19, .27), smoothstep(0., .45, deep)); c = mix(c, vec3(.012, .085, .16), smoothstep(.35, 1., deep)); c *= .82 + .42 * a;
  float fres = .03 + .97 * pow(1. - max(dot(N, V), 0.), 5.); vec3 R = reflect(-V, N); vec3 up = mix(sky * 1.02, vec3(.17, .36, .62) * (1. - n * .9), smoothstep(.0, .75, R.y)); c = mix(c, up, clamp(fres * 1.25 + .06, 0., 1.));
  vec3 H = normalize(V + sun); float spec = pow(max(dot(N, H), 0.), 210.) * 1.9 + pow(max(dot(N, H), 0.), 40.) * .10; c += spec * vec3(1., .93, .78) * (1. - n) * (.35 + .65 * fine);
  float edge = far + (v(q * 2.3 + t * .12) - .5) * .5, swash = .82 + .2 * sin(t * .8 + v(q * .35) * 9.); float foam = smoothstep(.16, .0, abs(edge - swash)) * smoothstep(.42, .7, v(q * 5.5 + t * .22)) * .6 + smoothstep(.75, .4, edge) * .55 * smoothstep(.35, .75, v(q * 7. - t * .2)); foam += smoothstep(.79, .9, a) * .16 * fine * smoothstep(2., 6., far); c = mix(c, vec3(.88, .93, .94) * (1. - n * .75), clamp(foam, 0., 1.) * .8);
  c = mix(c, c * vec3(.13, .16, .30), n * .82); float al = mix(.50, .95, smoothstep(.2, 3.2, far)); al = max(al, clamp(foam, 0., 1.)); c = mix(c, vec3(.03, .05, .12), under); c = mix(c, sky, smoothstep(fr.x, fr.y, dist)); gl_FragColor = vec4(c, al);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); m.position.set(S / 2, SEA, S / 2); m.renderOrder = 1; m.onBeforeRender = (r, sc) => { m.material.uniforms.fr.value.set(sc.fog.near, sc.fog.far); }; return m;
}

/* ---------- moving things ---------- */
function part(f, mat) { const b = new Builder(); f(b); const m = new Mesh(toGeometry(b), mat); m.castShadow = true; return m; }
function spriteMesh(type, mat) {
  if (type === 1) { const g = new Group(); g.add(part(b => { b.box(-0.13, 0.03, -0.28, 0.13, 0.26, 0.28, 0xd8307f, { win: 3, u: 0.14, v: 0.24, seed: 0.3 }); b.box(-0.1, 0.05, -0.36, 0.1, 0.16, -0.28, 0x3a3f48); b.box(-0.03, 0.13, -0.37, 0.03, 0.17, -0.36, 0xfff2c0, { glow: 2 }); }, mat)); for (let i = 0; i < 3; i++) g.add(part(b => b.box(-0.12, 0.03, -0.27, 0.12, 0.24, 0.27, [0x5a6fd0, 0xe8ecf0, 0x5a6fd0][i], { win: 2, u: 0.12, v: 0.22, seed: 0.5 }), mat)); return g; }
  if (type === 2) { const g = new Group(); g.add(part(b => { b.lathe(0, -0.05, [[0, -0.12], [0.16, -0.05], [0.18, 0.05], [0.1, 0.16], [0, 0.18]], 8, 0xf2b030, { sz: 1.5 }); b.bar([0, 0.05, 0.15], [0, 0.1, 0.62], 0.025, 0xf2b030); b.box(-0.02, 0.05, 0.56, 0.02, 0.26, 0.66, 0x3a3f48); b.bar([-0.12, -0.2, -0.25], [-0.12, -0.2, 0.2], 0.012, 0x3a3f48); b.bar([0.12, -0.2, -0.25], [0.12, -0.2, 0.2], 0.012, 0x3a3f48); }, mat)); const s = part(b => { b.box(-0.6, 0.2, -0.02, 0.6, 0.215, 0.02, 0x2c3038); b.box(-0.02, 0.2, -0.6, 0.02, 0.215, 0.6, 0x2c3038); }, mat); g.add(s); g.userData.spin = s; return g; }
  if (type === 3) return part(b => plane(b, 0, 0, 0.9, 0xff2d95), mat);
  if (type === 4) return part(b => { b.poly([[0, 0.2, -0.95], [-0.24, 0.2, -0.5], [0.24, 0.2, -0.5]], 0xb4533f); b.quad([-0.24, 0.2, -0.5], [-0.16, -0.1, -0.5], [0, -0.1, -0.8], [0, 0.2, -0.95], 0x34404e); b.quad([0, 0.2, -0.95], [0, -0.1, -0.8], [0.16, -0.1, -0.5], [0.24, 0.2, -0.5], 0x34404e); b.box(-0.24, -0.1, -0.5, 0.24, 0.2, 0.8, 0x34404e, { top: 0xb4533f }); b.box(-0.17, 0.2, 0.4, 0.17, 0.52, 0.72, 0xf2f4f6, { win: 2, u: 0.12, v: 0.16, seed: 0.3 }); for (let i = 0; i < 4; i++) b.box(-0.18, 0.2, -0.42 + i * 0.2, 0.18, 0.32 + (i % 2) * 0.1, -0.25 + i * 0.2, [0xd8433c, 0x3b7fc4, 0xf0a030, 0x4fa35a][i]); }, mat);
  if (type === 5) return part(b => { // a big wobbly one-eyed jelly with horns, our own
    const P = 0x8a3ff0, D = 0x6426c0; b.lathe(0, 0, [[0.75, 0.25], [0.95, 0.6], [0.88, 1.2], [0.66, 1.75], [0.36, 2.1], [0, 2.22]], 12, P, { glow: 0.12 }); b.lathe(0, 0, [[0.55, 0.14], [0.75, 0.25]], 12, D); for (const [x, z] of [[-0.5, -0.35], [0.5, -0.35], [-0.5, 0.45], [0.5, 0.45]]) b.lathe(x, z, [[0.24, 0], [0.2, 0.34]], 7, D); for (const s of [-1, 1]) { b.bar([s * 0.42, 1.85, 0], [s * 0.72, 2.45, -0.1], 0.08, 0xffd34a); b.bar([s * 0.85, 1.1, -0.1], [s * 1.35, 0.95, -0.5], 0.11, P); b.lathe(s * 1.38, -0.52, [[0, 0.78], [0.18, 0.93], [0, 1.1]], 7, 0xff2d95, { glow: 0.3 }); } for (const [r, d, c, g] of [[0.36, 0, 0xffffff, 0.4], [0.2, 0.03, 0xff2d95, 0.7], [0.1, 0.05, 0x1a0b33, 0]]) { const n = 14, z = -0.9 - d; b.poly(Array.from({ length: n }, (_, i) => [-Math.cos(i / n * 6.2832) * r, 1.35 + Math.sin(i / n * 6.2832) * r, z]).reverse(), c, null, 0, g); b.poly(Array.from({ length: n }, (_, i) => [-Math.cos(i / n * 6.2832) * r, 1.35 + Math.sin(i / n * 6.2832) * r, z]), c, null, 0, g); } b.box(-0.35, 0.75, -0.96, 0.35, 0.83, -0.85, 0x1a0b33); for (let i = 0; i < 4; i++) b.box(-0.3 + i * 0.17, 0.75 - 0.08, -0.97, -0.22 + i * 0.17, 0.78, -0.9, 0xffffff); }, mat);
  if (type === 6) { const g = new Group(); g.userData.rings = []; for (let i = 0; i < 8; i++) { const r = 0.16 + i * i * 0.028 + i * 0.05, y = i * 0.42, m = part(b => b.lathe(0, 0, [[r, y], [r * 1.25 + 0.06, y + 0.4]], 7, i % 2 ? 0x8b8f98 : 0xa7abb4, { open: true }), mat); m.material = tornadoMat(mat); g.userData.rings.push(m); g.add(m); } return g; }
  return null;
}
let tMat; const tornadoMat = () => tMat || (tMat = new MeshLambertMaterial({ color: 0x9aa0aa, transparent: true, opacity: 0.72, side: 2 }));

/** rain, wind, cloud and lightning */
class Storm {
  constructor(scene) {
    this.n = 1500; this.gloom = 0; this.flash = 0; const p = this.p = new Float32Array(this.n * 6), g = new BufferGeometry(); this.s = Float32Array.from({ length: this.n * 3 }, () => Math.random()); g.setAttribute('position', new BufferAttribute(p, 3).setUsage(DynamicDrawUsage)); this.rain = new LineSegments(g, new LineBasicMaterial({ color: 0xbfd6e6, transparent: true, opacity: 0.38, depthWrite: false })); this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
    this.cn = 150; this.cloud = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshLambertMaterial({ color: 0x8d99a6, transparent: true, opacity: 0.26, depthWrite: false }), this.cn); this.cloud.frustumCulled = false; this.cloud.visible = false; this.cloud.renderOrder = 4; scene.add(this.cloud); this.o = new Object3D(); this.puffs = Array.from({ length: this.cn }, (_, i) => ({ a: i * 0.42 + (i % 3) * 2.094, r: 0.16 + 0.84 * (i / this.cn), y: Math.random(), s: 0.7 + Math.random() * 0.8 }));
    const bg = new BufferGeometry(); bg.setAttribute('position', new BufferAttribute(new Float32Array(3 * 3 * 40), 3)); this.bolt = new Mesh(bg, new MeshBasicMaterial({ color: 0xe8f1ff, side: 2, transparent: true })); this.bolt.frustumCulled = false; this.bolt.visible = false; scene.add(this.bolt); this.seen = 0; this.spin = 0;
  }
  frame(dt, c, cam, view) {
    const s = c.storm, on = !!s, near = on ? Math.max(0, 1 - Math.max(0, Math.hypot(s.x - cam.x, s.y - cam.z) - s.r) / 40) : 0; this.gloom += ((on ? 0.25 + 0.75 * near : 0) - this.gloom) * Math.min(1, dt * 1.2); this.flash = Math.max(0, this.flash - dt * 3.2);
    const wet = this.gloom > 0.3; this.rain.visible = wet; if (wet) { const R = Math.min(26, cam.dist * 0.7 + 4), H = R * 0.9, q = this.s, p = this.p, w = s && s.kind === 'typhoon' ? 0.75 : 0.18, v = dt * 1.7; for (let i = 0; i < this.n; i++) { let y = q[i * 3 + 1] - v * (0.8 + (i % 7) * 0.06); if (y < 0) { y += 1; q[i * 3] = Math.random(); q[i * 3 + 2] = Math.random(); } q[i * 3 + 1] = y; const x = cam.x + (q[i * 3] * 2 - 1) * R - y * H * w, z = cam.z + (q[i * 3 + 2] * 2 - 1) * R, l = R * 0.035; p.set([x, y * H, z, x - l * w, y * H + l, z], i * 6); } this.rain.geometry.attributes.position.needsUpdate = true; this.rain.material.opacity = 0.42 * Math.min(1, this.gloom * 1.3); }
    this.cloud.visible = on && s.kind === 'typhoon'; if (this.cloud.visible) { this.spin += dt * 0.55; const o = this.o, big = s.r * 1.25, k = Math.min(1, s.left / 80); this.puffs.forEach((p, i) => { const a = p.a - this.spin * (1.5 - p.r), r = p.r * big; o.position.set(s.x + Math.cos(a) * r, 7.6 + p.y * 1.2 + (1 - p.r) * 1.6, s.y + Math.sin(a) * r); o.scale.set(p.s * (1.1 + p.r * 1.2) * k, p.s * 0.5 * k, p.s * (1.1 + p.r * 1.2) * k); o.updateMatrix(); this.cloud.setMatrixAt(i, o.matrix); }); this.cloud.count = this.cn; this.cloud.instanceMatrix.needsUpdate = true; if (c.speed && Math.random() < dt * 14) view.fx.debris(s.x + (Math.random() - 0.5) * s.r, 0.3, s.y + (Math.random() - 0.5) * s.r, 4); }
    if (c.bolt && c.bolt.n !== this.seen) { this.seen = c.bolt.n; if (c.storm) { const { x, y } = c.bolt, P = []; let a = [x + 2 + Math.random() * 2, 13, y - 1]; for (let i = 1; i <= 14; i++) { const t = i / 14, q = [a[0] + (x + 0.5 - a[0]) / (15 - i) + (i < 14 ? (Math.random() - 0.5) * 1.1 : 0), 13 * (1 - t), a[2] + (y + 0.5 - a[2]) / (15 - i) + (i < 14 ? (Math.random() - 0.5) * 1.1 : 0)], w = 0.07 * (1.2 - t * 0.6); P.push(a[0] - w, a[1], a[2] - w, a[0] + w, a[1], a[2] + w, q[0], q[1], q[2]); a = q; } const at = this.bolt.geometry.attributes.position; at.array.fill(0); at.array.set(P); at.needsUpdate = true; this.life = 0.35; this.flash = view.calm ? 0.15 : 0.8; view.fx.explode(x + 0.5, 0.2, y + 0.5, 0.35); view.onBolt && view.onBolt(); } }
    this.life = Math.max(0, (this.life || 0) - dt); this.bolt.visible = this.life > 0; this.bolt.material.opacity = Math.min(1, this.life * 5);
  }
}

class Effects {
  constructor(scene) {
    this.max = 900; this.P = []; const g = new IcosahedronGeometry(1, 0); this.soft = new InstancedMesh(g, new MeshLambertMaterial({ color: 0xffffff }), this.max); this.hot = new InstancedMesh(g, new MeshBasicMaterial({ color: 0xffffff }), this.max); for (const m of [this.soft, this.hot]) { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(DynamicDrawUsage); m.setColorAt(0, new Color(1, 1, 1)); scene.add(m); } this.m = new Matrix4(); this.q = new Quaternion(); this.v = new Vector3(); this.s = new Vector3(); this.c = new Color();
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#130b33'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); x.strokeStyle = '#ffd34a'; x.lineWidth = 3; x.stroke(); x.fillStyle = '#ffd34a'; x.beginPath(); x.moveTo(37, 8); x.lineTo(17, 36); x.lineTo(30, 36); x.lineTo(26, 56); x.lineTo(47, 27); x.lineTo(34, 27); x.fill(); const t = new CanvasTexture(cv); t.colorSpace = SRGBColorSpace; this.dark = new Points(new BufferGeometry(), new PointsMaterial({ map: t, size: 1.1, transparent: true, alphaTest: 0.3, depthTest: false, sizeAttenuation: true })); this.dark.frustumCulled = false; this.dark.renderOrder = 5; this.dark.visible = false; scene.add(this.dark);
    const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const y = c2.getContext('2d'); y.fillStyle = '#0b2347'; y.beginPath(); y.arc(32, 32, 30, 0, 7); y.fill(); y.strokeStyle = '#5fd0ff'; y.lineWidth = 3; y.stroke(); y.fillStyle = '#5fd0ff'; y.beginPath(); y.moveTo(32, 9); y.bezierCurveTo(38, 21, 47, 30, 47, 39); y.arc(32, 39, 15, 0, Math.PI); y.bezierCurveTo(17, 30, 26, 21, 32, 9); y.fill(); y.strokeStyle = '#0b2347'; y.lineWidth = 9; y.beginPath(); y.moveTo(13, 13); y.lineTo(51, 51); y.stroke(); y.strokeStyle = '#ff5f7a'; y.lineWidth = 4.5; y.stroke(); const t2 = new CanvasTexture(c2); t2.colorSpace = SRGBColorSpace; this.dry = new Points(new BufferGeometry(), new PointsMaterial({ map: t2, size: 1.1, transparent: true, alphaTest: 0.3, depthTest: false, sizeAttenuation: true })); this.dry.frustumCulled = false; this.dry.renderOrder = 5; this.dry.visible = false; scene.add(this.dry);
  }
  /** a drop with a line through it over every building that has power but no water */
  setDry(set, S, city) { const l = []; for (const i of set) { const t = city.map.data[i]; if (t && t.isZone() && t.isPowered()) l.push(i); } const k = l.join(); if (k === this.dryIs) return; this.dryIs = k; this.dry.visible = l.length > 0; if (!l.length) return; const p = new Float32Array(l.length * 3); l.forEach((i, n) => { const s = zoneSize(city.map.data[i].getValue()); p.set([i % S - 1 + s / 2, 1.7, (i / S | 0) - 1 + s / 2], n * 3); }); this.dry.geometry.dispose(); this.dry.geometry = new BufferGeometry(); this.dry.geometry.setAttribute('position', new BufferAttribute(p, 3)); }
  clear() { this.P.length = 0; }
  setDark(list, S, city) { const k = list.join(); if (k === this.dk) return; this.dk = k; this.dark.visible = list.length > 0; if (!list.length) return; list = list.filter(i => { const m = city.extras.get(i); return !(m && BUILD[m.t].noPower); }); this.dark.visible = list.length > 0; if (!list.length) return; const p = new Float32Array(list.length * 3); list.forEach((i, n) => { const s = zoneSize(city.map.data[i].getValue()); p[n * 3] = i % S - 1 + s / 2; p[n * 3 + 1] = 1.7; p[n * 3 + 2] = (i / S | 0) - 1 + s / 2; }); this.dark.geometry.dispose(); this.dark.geometry = new BufferGeometry(); this.dark.geometry.setAttribute('position', new BufferAttribute(p, 3)); }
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
  constructor(scene, max = 2600, opacity = 0.72, y = 0.09) { const g = new PlaneGeometry(0.94, 0.94); g.rotateX(-Math.PI / 2); this.max = max; this.y = y; this.mesh = new InstancedMesh(g, new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false }), this.max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.count = 0; this.mesh.setColorAt(0, new Color()); scene.add(this.mesh); this.m = new Matrix4(); this.c = new Color(); }
  /** cells: [{x, y, c}] */
  show(cells) { const n = Math.min(this.max, cells.length); for (let i = 0; i < n; i++) { const t = cells[i]; this.m.makeTranslation(t.x + 0.5, t.h || this.y, t.y + 0.5); this.mesh.setMatrixAt(i, this.m); this.mesh.setColorAt(i, this.c.set(t.c)); } this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
  hide() { this.mesh.count = 0; if (this.also) this.also(); }
}
