// Everything that moves along the streets: cars, taxis, vans and lorries, deliveries, buses, cyclists, people on foot,
// repair teams and metro trains. All drive on the left. One draw for each kind, however many there are.
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D } from 'three';
import { Tile, isBridge, BUS_COLOURS, CREWS } from './city.js';
import { ZoneUtils } from './micro/Tile.js';
import { own } from './path.js';
import { DX, DY, DECK, rampAt } from './layers.js';
import { Builder, bus, plane, PORT_CRANES } from './models.js';
import { EXTRAS } from './extras.js';
import { bridgeHeight } from './bridges.js';
import { beasts, PENS } from './beasts.js';
const rnd = (n) => Math.floor(Math.random() * n), pick = (a) => a[rnd(a.length)];
const PAINT = 0xff00ff, GLASS = 0x18222e, TYRE = 0x17181b, HUB = 0xb9bec6;

/* ---------- the shapes ---------- */
/** turn shapes into something that can be drawn many times: PAINT takes each one's own colour, glow lights up at night,
    and legs (parts marked with b.leg) swing */
function shape(f, beast) {
  const b = new Builder(); b.leg = 0; const box = b.box.bind(b); b.box = (x0, y0, z0, x1, y1, z1, c, o = {}) => box(x0, y0, z0, x1, y1, z1, c, c === PAINT && o.top === undefined ? { ...o, top: PAINT } : o); const legs = [], poly = b.poly.bind(b); b.poly = (...a) => { poly(...a); while (legs.length < b.p.length / 3) legs.push(b.leg); }; f(b);
  const n = b.p.length / 3, g = new BufferGeometry(), c = new Float32Array(n * 3), x = new Float32Array(n * 3), k = new Color();
  for (let i = 0; i < n; i++) { const p = b.c[i * 3] === 255 && b.c[i * 3 + 1] === 0 && b.c[i * 3 + 2] === 255; k.setRGB(b.c[i * 3] / 255, b.c[i * 3 + 1] / 255, b.c[i * 3 + 2] / 255, 'srgb'); if (p) k.setRGB(1, 1, 1); c.set([k.r, k.g, k.b], i * 3); x.set([beast ? 2 : p ? 1 : 0, b.w[i * 4 + 3], legs[i]], i * 3); }
  g.setAttribute('position', new BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(b.n), 3)); g.setAttribute('hue', new BufferAttribute(c, 3)); g.setAttribute('part', new BufferAttribute(x, 3)); return g;
}
function paint(u) {
  const m = new MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = u.night; s.uniforms.uTime = u.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 hue; attribute vec3 part; uniform float uTime; varying vec3 vHue; varying vec2 vPart;').replace('#include <color_vertex>', 'vHue = part.x > 1.5 ? hue : mix(hue, hue * instanceColor, part.x); vPart = part.xy;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += part.z * (part.x > 1.5 ? instanceColor.r * sin(instanceColor.g) : sin(uTime * 9. + instanceMatrix[3].x * 7. + instanceMatrix[3].z * 5.));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying vec3 vHue; varying vec2 vPart;').replace('#include <color_fragment>', 'diffuseColor.rgb = vHue;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vHue * vPart.y * (.25 + 1.5 * uNight);');
  }; return m;
}
/** a wheel on each side */
function wheels(b, zs, w, r = 0.021) { for (const z of zs) for (const s of [-1, 1]) { const x = s * w, N = 9, P = (rr, xx) => Array.from({ length: N }, (_, i) => { const a = i / N * 6.2832 * s; return [xx, r + Math.sin(a) * rr, z - Math.cos(a) * rr]; }); b.poly(P(r, x + s * 0.004).reverse(), TYRE); b.poly(P(r * 0.55, x + s * 0.0045).reverse(), HUB); const o = P(r, x + s * 0.004), q = P(r, x - s * 0.018); for (let i = 0; i < N; i++) { const j = (i + 1) % N; b.quad(o[i], o[j], q[j], q[i], TYRE); } } }
/** a body with sloping ends. pts: [z, y] along the top from the back to the front */
function hull(b, w, y0, pts, col, taper = 0) {
  for (let i = 0; i < pts.length - 1; i++) { const [z0, h0] = pts[i], [z1, h1] = pts[i + 1], a = w - taper * (h0 - y0), c = w - taper * (h1 - y0); b.quad([-a, h0, z0], [a, h0, z0], [c, h1, z1], [-c, h1, z1], col); for (const s of [-1, 1]) { const q = [[s * w, y0, z0], [s * w, y0, z1], [s * c, h1, z1], [s * a, h0, z0]]; b.poly(s > 0 ? q : q.reverse(), col); } }
  const [zb, hb] = pts[0], [zf, hf] = pts[pts.length - 1], a = w - taper * (hb - y0), c = w - taper * (hf - y0); b.quad([-w, y0, zb], [w, y0, zb], [a, hb, zb], [-a, hb, zb], col); b.quad([w, y0, zf], [-w, y0, zf], [-c, hf, zf], [c, hf, zf], col);
}
function lights(b, w, zf, zb, y) { for (const s of [-1, 1]) { const x0 = s * w - (s > 0 ? 0.022 : 0), x1 = x0 + 0.022; b.box(x0, y, zf - 0.003, x1, y + 0.013, zf + 0.004, 0xfff6da, { glow: 1.6 }); b.box(x0, y + 0.002, zb - 0.004, x1, y + 0.016, zb + 0.003, 0xe01818, { glow: 0.9 }); } b.box(-0.017, y - 0.012, zf - 0.0035, 0.017, y - 0.003, zf + 0.002, 0xf5f5f5); b.box(-0.017, y - 0.008, zb - 0.002, 0.017, y + 0.001, zb + 0.0035, 0xf2cf2a); }
/** cars: z runs from the back (+) to the front (-). body: the paintwork; cab: the glasshouse; roof */
function carShape(len, w, body, cab, roof, o = {}) {
  return (b) => {
    const L = len / 2; wheels(b, [-L * 0.62, L * 0.6], w); hull(b, w, 0.016, body, o.col ?? PAINT, 0.12); hull(b, w * 0.93, body.reduce((m, p) => Math.max(m, p[1]), 0) - 0.004, cab, GLASS, 0.32);
    const [r0, r1, h] = roof, q = w * 0.93 - 0.32 * (h - 0.06); b.box(-q, h - 0.002, r1, q, h + 0.0035, r0, o.col ?? PAINT, { top: o.col ?? PAINT }); for (const s of [-1, 1]) for (const z of o.posts || [(r0 + r1) / 2]) b.bar([s * (w * 0.93 + 0.0008), 0.058, z], [s * (q + 0.0008), h, z], 0.0022, o.col ?? PAINT);
    lights(b, w * 0.93, -L, L, 0.036); for (const s of [-1, 1]) b.box(s > 0 ? w : -w - 0.009, 0.06, -L * 0.36, s > 0 ? w + 0.009 : -w, 0.07, -L * 0.36 + 0.008, 0x22252a); b.box(-w * 0.95, 0.014, -L - 0.004, w * 0.95, 0.026, -L + 0.006, 0x26282c); b.box(-w * 0.95, 0.014, L - 0.006, w * 0.95, 0.026, L + 0.004, 0x26282c); if (o.more) o.more(b);
  };
}
const beacon = (b, y, z, w = 0.03, c = 0xffa51f) => b.box(-w, y, z - 0.008, w, y + 0.012, z + 0.008, c, { glow: 2 });
const van = (len, w, h, o = {}) => (b) => {
  const L = len / 2; wheels(b, [-L * 0.62, L * 0.6], w, 0.023); hull(b, w, 0.018, [[L, h], [-L * 0.42, h], [-L * 0.74, h * 0.56], [-L, h * 0.46]], o.col ?? PAINT, 0.03); b.quad([w * 0.9, h * 0.6, -L * 0.735], [-w * 0.9, h * 0.6, -L * 0.735], [-w * 0.86, h * 0.95, -L * 0.455], [w * 0.86, h * 0.95, -L * 0.455], GLASS); for (const s of [-1, 1]) { const x = s * (w + 0.0008), q = [[x, h * 0.56, -L * 0.7], [x, h * 0.56, -L * 0.3], [x, h * 0.88, -L * 0.3], [x, h * 0.88, -L * 0.48]]; b.poly(s > 0 ? q.reverse() : q, GLASS); if (o.stripe) { const t = [[x, h * 0.34, -L * 0.2], [x, h * 0.34, L * 0.94], [x, h * 0.62, L * 0.94], [x, h * 0.62, -L * 0.2]]; b.poly(s > 0 ? t.reverse() : t, o.stripe); } }
  b.quad([-0.001, h * 0.2, L + 0.0008], [0.001, h * 0.2, L + 0.0008], [0.001, h * 0.92, L + 0.0008], [-0.001, h * 0.92, L + 0.0008], 0x222222); lights(b, w * 0.95, -L, L, 0.036); if (o.more) o.more(b, L, w, h);
};
const lorry = (b) => { wheels(b, [-0.19, 0.06, 0.13, 0.2], 0.062, 0.025); hull(b, 0.062, 0.022, [[-0.14, 0.168], [-0.225, 0.168], [-0.24, 0.09]], PAINT, 0.02); b.quad([0.055, 0.094, -0.2405], [-0.055, 0.094, -0.2405], [-0.053, 0.158, -0.2285], [0.053, 0.158, -0.2285], GLASS); for (const s of [-1, 1]) b.box(s > 0 ? 0.0625 : -0.0635, 0.1, -0.218, s > 0 ? 0.0635 : -0.0625, 0.15, -0.165, GLASS); b.box(-0.064, 0.05, -0.125, 0.064, 0.2, 0.24, 0xeef0f2, { top: 0xd5d9dd }); for (const s of [-1, 1]) b.box(s > 0 ? 0.0642 : -0.065, 0.095, -0.08, s > 0 ? 0.065 : -0.0642, 0.145, 0.19, PAINT); lights(b, 0.06, -0.24, 0.24, 0.04); };
const person = (bags, still) => (b) => { const K = still ? 0 : 1; for (const s of [-1, 1]) { b.leg = s * 0.013 * K; b.box(s * 0.009 - 0.0065, 0, -0.007, s * 0.009 + 0.0065, 0.032, 0.007, 0x2d3444); } b.leg = 0; b.box(-0.0185, 0.03, -0.011, 0.0185, 0.071, 0.011, PAINT); for (const s of [-1, 1]) { b.leg = -s * 0.009 * K; b.box(s * 0.023 - 0.0045, 0.034, -0.006, s * 0.023 + 0.0045, 0.068, 0.006, PAINT); } b.leg = 0; b.lathe(0, 0, [[0.006, 0.07], [0.0125, 0.082], [0.011, 0.093], [0, 0.098]], 7, 0xd9a27c); b.lathe(0, 0.002, [[0.0135, 0.087], [0.011, 0.097], [0, 0.101]], 7, 0x3a2a20); if (bags) for (const s of [-1, 1]) b.box(s * 0.031 - 0.009, 0.014, -0.012, s * 0.031 + 0.009, 0.036, 0.012, s > 0 ? 0xff2d95 : 0xf2ead6); };
const KINDS = {
  hatch: { n: 130, share: 5, f: carShape(0.215, 0.049, [[0.1075, 0.055], [0.06, 0.06], [-0.045, 0.06], [-0.1, 0.05], [-0.1075, 0.034]], [[0.1, 0.057], [0.075, 0.093], [-0.018, 0.093], [-0.058, 0.057]], [0.075, -0.018, 0.093]) },
  saloon: { n: 130, share: 5, f: carShape(0.25, 0.051, [[0.125, 0.052], [0.085, 0.059], [-0.05, 0.06], [-0.115, 0.05], [-0.125, 0.034]], [[0.088, 0.056], [0.05, 0.09], [-0.015, 0.09], [-0.06, 0.056]], [0.05, -0.015, 0.09], { posts: [0.02] }) },
  suv: { n: 110, share: 4, f: carShape(0.245, 0.055, [[0.1225, 0.066], [0.06, 0.07], [-0.055, 0.07], [-0.112, 0.062], [-0.1225, 0.04]], [[0.116, 0.066], [0.1, 0.108], [-0.02, 0.108], [-0.062, 0.066]], [0.1, -0.02, 0.108], { posts: [0.055, 0.005] }) },
  taxi: { n: 40, share: 1, f: carShape(0.235, 0.052, [[0.1175, 0.064], [0.06, 0.066], [-0.05, 0.066], [-0.108, 0.058], [-0.1175, 0.038]], [[0.112, 0.063], [0.09, 0.107], [-0.018, 0.107], [-0.05, 0.063]], [0.09, -0.018, 0.107], { col: 0x14161b, more: (b) => b.box(-0.016, 0.11, -0.012, 0.016, 0.121, 0, 0xffc62e, { glow: 1.6 }) }) },
  van: { n: 70, share: 2, f: van(0.27, 0.055, 0.135) },
  lorry: { n: 40, share: 1, f: lorry },
  coach: { n: 40, share: 0, f: (b) => { const L = 0.27, w = 0.075, h = 0.235; wheels(b, [-0.18, 0.15], w, 0.03); hull(b, w, 0.026, [[L, h], [-L + 0.015, h], [-L, h * 0.45]], PAINT, 0.02); for (const s of [-1, 1]) { const x = s * (w + 0.0008); for (let i = 0; i < 6; i++) { const z = -L + 0.035 + i * 0.084, q = [[x, 0.115, z], [x, 0.115, z + 0.074], [x * 0.985, 0.205, z + 0.074], [x * 0.985, 0.205, z]]; b.poly(s > 0 ? q.reverse() : q, GLASS, null, 0, 0); } } b.quad([0.066, 0.105, -L - 0.0008], [-0.066, 0.105, -L - 0.0008], [-0.064, 0.2, -L + 0.012], [0.064, 0.2, -L + 0.012], GLASS); b.box(-0.05, 0.207, -L + 0.006, 0.05, 0.228, -L + 0.018, 0xffc62e, { glow: 1.8 }); lights(b, w, -L, L, 0.05); b.box(-w * 0.8, h, -L * 0.6, w * 0.8, h + 0.012, L * 0.8, 0xe8eaee); } },
  parcel: { n: 60, share: 0, f: van(0.29, 0.057, 0.15, { stripe: 0xffffff }) },
  crew: { n: 40, share: 0, f: van(0.27, 0.056, 0.13, { stripe: 0xf4f4f4, more: (b, L, w, h) => { beacon(b, h, -L * 0.3); b.box(-w * 0.7, h, 0, w * 0.7, h + 0.012, L * 0.9, 0x9aa0a8); } }) },
  engine: { n: 12, share: 0, f: (b) => { wheels(b, [-0.12, 0.09], 0.062, 0.026); hull(b, 0.062, 0.022, [[0.19, 0.155], [-0.17, 0.155], [-0.19, 0.08]], 0xd01f26, 0.02); b.quad([0.055, 0.09, -0.1905], [-0.055, 0.09, -0.1905], [-0.054, 0.146, -0.176], [0.054, 0.146, -0.176], GLASS); for (const s of [-1, 1]) { b.box(s > 0 ? 0.0625 : -0.0635, 0.04, -0.06, s > 0 ? 0.0635 : -0.0625, 0.062, 0.185, 0xf6e23a); b.box(s > 0 ? 0.0625 : -0.0635, 0.07, 0, s > 0 ? 0.0635 : -0.0625, 0.13, 0.17, 0xb9bec6); b.bar([s * 0.02, 0.17, -0.1], [s * 0.02, 0.17, 0.18], 0.004, 0xdfe3e8); } for (let i = 0; i < 9; i++) b.bar([-0.02, 0.17, -0.09 + i * 0.032], [0.02, 0.17, -0.09 + i * 0.032], 0.0025, 0xdfe3e8); beacon(b, 0.156, -0.15, 0.045, 0x2f7bff); lights(b, 0.06, -0.19, 0.19, 0.04); } },
  walker: { n: 420, share: 0, f: person(false) },
  stander: { n: 260, share: 0, f: person(false, true) },
  shopper: { n: 140, share: 0, f: person(true) },
  bike: { n: 70, share: 0, f: (b) => { for (const z of [-0.042, 0.042]) { const N = 12, P = (r, a) => [0, 0.026 + Math.sin(a) * r, z + Math.cos(a) * r]; for (let i = 0; i < N; i++) b.bar(P(0.024, i / N * 6.2832), P(0.024, (i + 1) / N * 6.2832), 0.0026, 0x1b1c20); b.bar(P(0.023, 0.6), P(0.023, 0.6 + Math.PI), 0.0008, 0xaeb4bc); b.bar(P(0.023, 2.2), P(0.023, 2.2 + Math.PI), 0.0008, 0xaeb4bc); } for (const [p, q] of [[[0, 0.026, 0.042], [0, 0.06, 0.018]], [[0, 0.024, 0.002], [0, 0.066, 0.016]], [[0, 0.058, 0.016], [0, 0.058, -0.03]], [[0, 0.024, 0.002], [0, 0.058, -0.03]], [[0, 0.026, -0.042], [0, 0.074, -0.028]], [[-0.02, 0.076, -0.026], [0.02, 0.076, -0.026]]]) b.bar(p, q, 0.0028, 0xe0483c); b.box(-0.007, 0.066, 0.006, 0.007, 0.071, 0.026, 0x22242a);
    for (const s of [-1, 1]) { b.leg = s * 0.008; b.bar([s * 0.009, 0.072, 0.014], [s * 0.01, 0.052, -0.008], 0.006, 0x2d3444); b.bar([s * 0.01, 0.052, -0.008], [s * 0.01, 0.022, 0.002], 0.005, 0x2d3444); } b.leg = 0; b.bar([0, 0.07, 0.016], [0, 0.112, -0.006], 0.015, PAINT); for (const s of [-1, 1]) b.bar([s * 0.017, 0.104, -0.003], [s * 0.017, 0.078, -0.026], 0.0045, PAINT); b.lathe(0, -0.012, [[0.006, 0.112], [0.0125, 0.123], [0.0125, 0.132]], 7, 0xd9a27c); b.lathe(0, -0.011, [[0.015, 0.129], [0.013, 0.14], [0, 0.145]], 7, 0xf5f5f5); b.box(-0.004, 0.066, -0.05, 0.004, 0.072, -0.046, 0xffffff, { glow: 1.5 }); } },
  cargo: { n: 10, share: 0, f: (b) => { const L = 2.1, w = 0.4, H = PAINT, side = [[L, w * 0.8], [L * 0.86, w], [-L * 0.62, w], [-L * 0.86, w * 0.66], [-L, 0.03]], P = (i, s, y, k = 1) => [side[i][1] * s * k, y, side[i][0]]; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const q = [P(i, s, -0.05, 0.9), P(i + 1, s, -0.05, 0.9), P(i + 1, s, 0.1), P(i, s, 0.1)], u = [P(i, s, 0.1), P(i + 1, s, 0.1), P(i + 1, s, 0.3), P(i, s, 0.3)]; b.poly(s > 0 ? q : q.reverse(), 0x8a2a22); b.poly(s > 0 ? u : u.reverse(), H); } b.quad([-w * 0.72, -0.05, L], [w * 0.72, -0.05, L], [w * 0.8, 0.3, L], [-w * 0.8, 0.3, L], H); b.poly([...side.map((_, i) => P(i, 1, 0.29)), ...side.map((_, i) => P(4 - i, -1, 0.29))], 0x7a4a40); const K = [0xc8452e, 0x2f66b0, 0x2f8a5c, 0xe0a030, 0xd8dce0, 0x7a3f8f, 0xff2d95, 0x1f3f5f]; let n = 3; for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { n = (n * 7 + 5) % 31; const h = 2 + n % 3 - (i === 0 ? 1 : 0); for (let k = 0; k < h; k++) { n = (n * 11 + 3) % 37; b.box(-0.36 + j * 0.182, 0.3 + k * 0.125, -1.3 + i * 0.37, -0.19 + j * 0.182, 0.42 + k * 0.125, -0.96 + i * 0.37, K[n % 8]); } } b.box(-0.36, 0.3, 1.36, 0.36, 1.05, 1.68, 0xf4f6f8, { top: 0xd8dde2 }); b.box(-0.42, 0.93, 1.32, 0.42, 1.0, 1.35, 0x1c2732); b.box(-0.355, 0.9, 1.352, 0.355, 1.0, 1.36, 0x1c2732, { glow: 0.4 }); b.box(-0.13, 0.3, 1.75, 0.13, 1.2, 1.95, PAINT); b.bar([0, 1.05, 1.5], [0, 1.4, 1.5], 0.012, 0xdddddd); b.box(-0.02, 1.38, 1.48, 0.02, 1.42, 1.52, 0xffffff, { glow: 2.4 }); b.bar([0, 0.3, -1.9], [0, 0.6, -1.9], 0.012, 0xdddddd); } },
  liner: { n: 8, share: 0, f: (b) => { const L = 2.3, w = 0.42, side = [[L, w * 0.86], [L * 0.8, w], [-L * 0.55, w], [-L * 0.82, w * 0.62], [-L, 0.03]], P = (i, s, y, k = 1) => [side[i][1] * s * k, y, side[i][0]]; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const q = [P(i, s, -0.05, 0.9), P(i + 1, s, -0.05, 0.9), P(i + 1, s, 0.08), P(i, s, 0.08)], u = [P(i, s, 0.08), P(i + 1, s, 0.08), P(i + 1, s, 0.36), P(i, s, 0.36)]; b.poly(s > 0 ? q : q.reverse(), PAINT); b.poly(s > 0 ? u : u.reverse(), 0xf8fafb); const g = [P(i, s, 0.2, 1.003), P(i + 1, s, 0.2, 1.003), P(i + 1, s, 0.225, 1.003), P(i, s, 0.225, 1.003)]; b.poly(s > 0 ? g : g.reverse(), 0x22364a, null, 0, 0.7); } b.quad([-w * 0.78, -0.05, L], [w * 0.78, -0.05, L], [w * 0.86, 0.36, L], [-w * 0.86, 0.36, L], 0xf8fafb); b.poly([...side.map((_, i) => P(i, 1, 0.355)), ...side.map((_, i) => P(4 - i, -1, 0.355))], 0xc79f6c); for (let d = 0; d < 5; d++) { const y = 0.36 + d * 0.13, x = 0.39 - d * 0.018, z0 = -1.35 + d * 0.13, z1 = 1.95 - d * 0.16; b.box(-x, y, z0, x, y + 0.115, z1, 0xfafbfc); b.box(-x - 0.012, y + 0.115, z0 - 0.02, x + 0.012, y + 0.13, z1 + 0.02, 0xe6ebee); for (const s of [-1, 1]) for (let i = 0; i < 18; i++) { const z = z0 + 0.06 + i * (z1 - z0 - 0.1) / 18; b.box(s > 0 ? x : -x - 0.004, y + 0.025, z, s > 0 ? x + 0.004 : -x, y + 0.095, z + (z1 - z0) / 26, 0x2f4a60, { glow: 0.9 }); } } for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(s > 0 ? 0.4 : -0.47, 0.44, -0.8 + i * 0.4, s > 0 ? 0.47 : -0.4, 0.51, -0.52 + i * 0.4, 0xf07a1c); b.box(-0.4, 0.92, -0.86, 0.4, 1.02, -0.7, 0x1c2732, { glow: 0.4 }); b.box(-0.2, 1.01, 0.2, 0.2, 1.02, 0.65, 0x35b8e0, { top: 0x35b8e0, glow: 0.4 }); b.box(-0.16, 1.01, 0.8, 0.16, 1.42, 1.1, PAINT); b.box(-0.165, 1.24, 0.79, 0.165, 1.32, 1.11, 0xffffff); b.bar([0, 1.0, -0.6], [0, 1.4, -0.6], 0.015, 0xffffff); b.box(-0.02, 1.4, -0.62, 0.02, 1.44, -0.58, 0xffffff, { glow: 2.4 }); } },
  hoist: { n: 24, share: 0, f: (b) => { for (const s of [-0.06, 0.06]) b.bar([s, 0.14, 0], [s, 1, 0], 0.004, 0x222222); b.box(-0.09, 0.128, -0.17, 0.09, 0.142, 0.17, 0xf2c62e); b.box(-0.085, 0, -0.17, 0.085, 0.125, 0.17, PAINT); } },
  jet: { n: 30, share: 0, f: (b) => { plane(b, 0, 0, 0.74, PAINT, 0.125); b.box(-0.01, 0.055, -0.6, 0.01, 0.07, -0.58, 0xffffff, { glow: 2.5 }); b.box(-0.655, 0.155, 0.23, -0.635, 0.17, 0.25, 0xff2020, { glow: 2.5 }); b.box(0.635, 0.155, 0.23, 0.655, 0.17, 0.25, 0x20ff50, { glow: 2.5 }); } },
  box: { n: 60, share: 0, f: (b) => { b.box(-0.018, 0, -0.018, 0.018, 0.028, 0.018, 0xc79a63); b.box(-0.004, 0.0275, -0.018, 0.004, 0.0288, 0.018, 0xe8d9b8); } },
  cone: { n: 120, share: 0, f: (b) => { b.box(-0.014, 0, -0.014, 0.014, 0.004, 0.014, 0xff7a1a); b.lathe(0, 0, [[0.011, 0.004], [0.0075, 0.02, 0xffffff], [0.005, 0.03, 0xff7a1a], [0.0015, 0.042]], 7, 0xff7a1a); } },
};
for (const [k, f] of Object.entries(beasts)) KINDS[k] = { n: 48, share: 0, f, beast: true };
const PAINTS = [0xf4f5f7, 0xf4f5f7, 0x1a1c21, 0x1a1c21, 0x6e757e, 0x6e757e, 0xb9bfc6, 0x223a68, 0x2f66b0, 0xa8161c, 0xd2332c, 0x1f4a38, 0xc9a46a, 0x7a2f3a, 0xe0b32c, 0x4f86a8], SHIRTS = [0xd8433c, 0x3b6fc4, 0xf2f2f2, 0x2b2f38, 0x3fae5a, 0xf2b632, 0xff2d95, 0x7a5cc8, 0x5fb0d8, 0x8a5a3c], COMPANIES = [0xff2d95, 0x7a4a24, 0xd8202c, 0x2f7bff, 0x28a05c, 0xffb020];
const TYPES = Object.entries(KINDS).flatMap(([k, v]) => new Array(v.share).fill(k));

// where something is on a square it goes through: in at one side, out at another, keeping to its side
const EDGE = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
export function along(from, out, t, lane) {
  const p = EDGE[from], q = EDGE[out]; let x, z, tx, tz;
  if (from === out) { const u = t < 0.5 ? t : 1 - t; x = p[0] + (0.5 - p[0]) * u * 1.6; z = p[1] + (0.5 - p[1]) * u * 1.6; const s = t < 0.5 ? 1 : -1; tx = (0.5 - p[0]) * s; tz = (0.5 - p[1]) * s; }
  else { const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), e = t * t; x = a * p[0] + b * 0.5 + e * q[0]; z = a * p[1] + b * 0.5 + e * q[1]; tx = 2 * (1 - t) * (0.5 - p[0]) + 2 * t * (q[0] - 0.5); tz = 2 * (1 - t) * (0.5 - p[1]) + 2 * t * (q[1] - 0.5); }
  const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; return [x + tz * lane, z - tx * lane, Math.atan2(-tx, -tz), tx, tz];
}
/** the same, but going round roundabouts. R: how far out from the middle of a full one */
function glide(c, i, from, out, t, lane, R = 1.02) {
  const n = c.joined(), g = n.ring.get(i), S = c.size;
  if (g) {
    const cx = g.c % S + 0.5 - i % S, cz = (g.c / S | 0) + 0.5 - (i / S | 0), inn = n.ring.get(c.step(i, from)), on = n.ring.get(c.step(i, out)), a = inn && inn.c === g.c, b = on && on.c === g.c, at = (u) => { u = Math.max(0, Math.min(1, u)); const q = along(from, out, u, lane), x = q[0] - cx, z = q[1] - cz, r = Math.hypot(x, z) || 1, e = u * u * (3 - 2 * u), w = a && b ? 1 : a ? 1 - e : b ? e : 0; return [q[0] + (x / r * R - x) * w, q[1] + (z / r * R - z) * w]; };
    const p = at(t), q = at(t + 0.04), o = at(t - 0.04), tx = q[0] - o[0], tz = q[1] - o[1], l = Math.hypot(tx, tz) || 1; return [p[0], p[1], Math.atan2(-tx, -tz), tx / l, tz / l];
  }
  if (c.rounds.get(i) === 1 && Math.abs(lane) < 0.4) {
    const r = lane > 0.3 ? 0.35 : 0.27, A = (d) => (d - 1) * Math.PI / 2, a0 = A(from) + 0.5; let a1 = A(out) - 0.5; while (a1 < a0 + 0.02) a1 += Math.PI * 2; const p = along(from, (from + 2) & 3, 0, lane), q = along((out + 2) & 3, out, 1, lane), at = (u) => { u = Math.max(0, Math.min(1, u)); const f = Math.max(0, Math.min(1, (u - 0.25) / 0.5)), a = a0 + (a1 - a0) * f, x = 0.5 + Math.cos(a) * r, z = 0.5 + Math.sin(a) * r; if (u < 0.25) { const k = u * 4; return [p[0] + (x - p[0]) * k, p[1] + (z - p[1]) * k]; } if (u > 0.75) { const k = u * 4 - 3; return [x + (q[0] - x) * k, z + (q[1] - z) * k]; } return [x, z]; };
    const m = at(t), e = at(t + 0.05), o = at(t - 0.05), tx = e[0] - o[0], tz = e[1] - o[1], l = Math.hypot(tx, tz) || 1; return [m[0], m[1], Math.atan2(-tx, -tz), tx / l, tz / l];
  }
  return along(from, out, t, lane);
}
const road = (c, i) => i < 0 ? -1 : own.road(ZoneUtils.normalizeRoad(c.map.data[i].getValue()));
/** the ways on from here. A ramp joins the road to the motorway */
function ways(c, i, hi, ramps = true) {
  const out = []; if (hi) { const t = c.deck.get(i); if (!t) return out; for (let d = 0; d < 4; d++) { if (t.l & (1 << d)) { const j = c.step(i, d); if (c.deck.has(j)) out.push({ d, j, hi: true }); } else if (t.r === 1 && d === ((t.d + 2) & 3)) { const j = c.step(i, d); if (road(c, j) >= 0) out.push({ d, j, hi: false }); } } return out; }
  const me = road(c, i), rg = c.joined().ring, g = rg.get(i); if (me < 0) return out; for (let d = 0; d < 4; d++) { const j = c.step(i, d); if (j < 0) continue; if (g) { const q = rg.get(j); if (q && q.c === g.c && g.next !== j) continue; } if (me === 2 || me === (d & 1)) { const o = road(c, j); if (o === 2 || (o >= 0 && o === (d & 1))) { out.push({ d, j, hi: false }); continue; } } if (ramps) { const t = c.deck.get(j); if (t && t.r === 1 && t.d === d) out.push({ d, j, hi: true }); } } return out;
}
/** how high the road is at a point on this square, and how steep in the direction of travel */
function level(c, i, hi, x, z, tx, tz) {
  const br = !hi && c.bridges.get(i); if (br) { const p = br.k + (br.a ? x : z), s = (bridgeHeight(br.s, br.n, p + 0.15) - bridgeHeight(br.s, br.n, p - 0.15)) / 0.3; return [bridgeHeight(br.s, br.n, p), Math.atan(s) * (br.a ? tx : tz)]; }
  if (!hi) return [isBridge(c.map.data[i].getValue()) ? 0.062 : 0.018, 0]; const t = c.deck.get(i); if (!t || !t.r) return [DECK + 0.006, 0];
  const p = [1 - z, x, z, 1 - x][t.d], a = rampAt(t.r, p), s = (rampAt(t.r, p + 0.1) - rampAt(t.r, p - 0.1)) / 0.2; return [a + 0.012, Math.atan(s) * (tx * DX[t.d] + tz * DY[t.d])];
}

/** where vehicles park. bays: where each stands. lane: how far down the way through is */
const YARDS = {
  carpark: { bays: [[0.895, 0.33], [2.095, 0.33], [0.595, 1.86], [1.495, 1.86], [2.395, 1.86]], lane: 0.88, wait: 22, paint: PAINTS },
  multistorey: { bays: [[0.7, 1.2], [1.3, 1.2], [1.9, 1.2], [1.0, 0.8]], lane: 2.1, wait: 9, paint: PAINTS },
  busstation: { bays: [[0.79, 2.08], [1.65, 2.08], [2.51, 2.08], [3.37, 2.08], [4.23, 2.08]], lane: 3.4, wait: 20, paint: BUS_COLOURS, kind: 'coach', stops: true },
};
const SHOPS = /^(commercial|cornershop|supermarket|mall|retailpark|bank|arcade|petrol|takeaway|cinema|gym|hotel|postoffice|library|museum)$/;
/** where people spend time. at: areas they walk about in [x0, z0, x1, z1]; n: how many; stay: how long they stop */
const OUT = {
  cafe: { at: [[0.4, 1.85, 2.6, 2.85]], n: 10, stay: 25 }, restaurant: { at: [[1.8, 1.8, 2.8, 2.8]], n: 7, stay: 25 }, pub: { at: [[0.35, 1.95, 2.5, 2.75]], n: 11, stay: 22 },
  garden: { at: [[0.2, 1.3, 2.8, 1.7], [1.3, 0.2, 1.7, 2.8]], n: 9 }, playground: { at: [[0.2, 0.2, 1.8, 1.8]], n: 9, stay: 2, kids: true }, botanical: { at: [[2.32, 1.95, 2.68, 4.9], [0.35, 3.12, 4.65, 3.38]], n: 16 },
  zoo: { at: [[2.78, 0.35, 3.22, 5.9], [0.35, 2.78, 5.65, 3.22]], n: 26, stay: 9, kids: true }, themepark: { at: [[0.3, 3.1, 3.7, 3.85]], n: 22, kids: true }, pool: { at: [[0.3, 2.35, 2.7, 2.85]], n: 9, stay: 16 },
  business: { at: [[2.45, 2.45, 5.55, 3.3], [2.45, 4.7, 5.55, 5.55], [2.45, 2.45, 3.3, 5.55], [4.7, 2.45, 5.55, 5.55]], n: 26, stay: 4 }, riverside: { at: [[3.88, 1.65, 4.12, 2.8], [3.88, 5.2, 4.12, 6.35], [1.65, 3.88, 2.8, 4.12], [5.2, 3.88, 6.35, 4.12]], n: 18 },
  arena: { at: [[0.4, 5.45, 5.6, 5.9]], n: 24, stay: 4 }, stadium: { at: [[0.3, 3.6, 3.7, 3.9]], n: 16, stay: 4 }, golf: { at: [[1.0, 1.0, 1.8, 4.2], [2.4, 1.0, 5.4, 1.5], [3.0, 4.0, 4.8, 4.5]], n: 7, stay: 14 }, academy: { at: [[0.5, 3.0, 4.5, 4.6], [1.4, 1.6, 3.3, 2.5]], n: 24, stay: 1.5, kids: true }, school: { at: [[0.3, 2.1, 2.7, 2.85]], n: 10, stay: 2, kids: true },
  busstation: { at: [[0.3, 1.2, 4.7, 1.55]], n: 18, stay: 18, h: 0.05 }, station: { at: [[0.3, 1.1, 2.7, 1.35]], n: 11, stay: 18 }, cruise: { at: [[0.4, 0.4, 5.6, 0.85], [0.4, 2.45, 5.6, 2.85], [3.1, 3.9, 5.6, 4.1]], n: 26, stay: 5 }, townhall: { at: [[0.3, 2.2, 2.7, 2.85]], n: 8 }, church: { at: [[1.0, 2.55, 1.8, 2.9]], n: 6 },
  hospital: { at: [[0.4, 2.2, 2.6, 2.8]], n: 6 }, university: { at: [[0.3, 3.0, 3.7, 3.8]], n: 16 }, farm: { at: [[0.2, 1.6, 1.7, 2.85]], n: 3, stay: 10 }, estate: { at: [[1.35, 1.35, 3.65, 1.7], [1.35, 3.3, 3.65, 3.65]], n: 8, kids: true },
  palace: { at: [[2.0, 4.7, 6.0, 4.95], [3.75, 6.7, 4.25, 7.9], [0.5, 1.28, 7.5, 1.46], [3.82, 0.3, 3.88, 2.3], [2.8, 5.6, 3.4, 7.2], [4.6, 5.6, 5.2, 7.2]], n: 30, stay: 5 }, castle: { at: [[2.75, 4.0, 3.25, 5.9], [2.3, 3.0, 3.7, 3.4], [2.1, 4.0, 3.9, 4.5]], n: 20, stay: 6, h: 0.06 }, cathedral: { at: [[0.5, 3.95, 4.5, 4.9]], n: 22, stay: 6 },
  parliament: { at: [[0.4, 3.4, 5.6, 3.8], [2.7, 3.5, 3.3, 5.9]], n: 22, stay: 4 }, grandmuseum: { at: [[0.4, 3.85, 4.6, 4.0], [0.4, 4.7, 4.6, 4.92], [1.9, 3.8, 2.1, 4.9]], n: 24, stay: 5 }, ruins: { at: [[0.4, 3.02, 5.6, 3.34], [2.3, 4.3, 2.9, 5.5], [3.6, 0.5, 4.6, 2.6]], n: 18, stay: 8 }, observatory: { at: [[1.88, 3.0, 2.12, 3.9]], n: 6 }, monument: { at: [[0.8, 0.2, 2.2, 0.7], [0.2, 0.8, 0.7, 2.2], [0.8, 2.3, 2.2, 2.8], [2.3, 0.8, 2.8, 2.2]], n: 14, stay: 7 },
};
const HULLS = [0x1f3f6f, 0x7a2430, 0x1f5a3c, 0x2b2f38, 0xc8452e, 0x2f66b0], LINERS = [0x1b2f5f, 0xd8202c, 0xff2d95, 0x0f6f7a];
const AIRLINES = [0xff2d95, 0x1f4fa8, 0xd8202c, 0x28a05c, 0xf07a1c, 0x7a5cc8, 0x18a0b8], ease = (t) => t * t * (3 - 2 * t);
/** along a line of points at an even speed */
const taxi = (P) => { const d = [0]; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const all = d[d.length - 1]; return { len: all, at: (u) => { const w = ease(u) * 0.35 + u * 0.65, q = w * all; let i = 1; while (i < d.length - 1 && d[i] < q) i++; const f = (q - d[i - 1]) / Math.max(1e-6, d[i] - d[i - 1]); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, 0, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f]; } }; };
/** down: the z of the landing runway, up: of the take-off one. W: how long they are. lane: the z of the taxiway, gate: of the stands */
function field(o) {
  const cache = new Map(); return { planes: o.planes, gates: o.gates, legs: (g) => { if (cache.has(g)) return cache.get(g); const a = taxi([[o.W - 0.6, o.down], [o.W - 0.42, o.down - 0.3], [o.W - 0.42, o.lane], [g, o.lane], [g, o.gate]]), p = taxi([[g, o.gate], [g, o.lane]]), t = taxi([[g, o.lane], [0.42, o.lane], [0.42, o.up - 0.1], [0.55, o.up]]);
    const L = [
      { time: 15, wait: 9, lock: o.one ? 'run' : 'down', at: (u) => { const x = -46 + u * 47.2, h = Math.max(0, (1 - u) * 11.5), f = h < 1 ? h * h * 0.5 + h * 0.5 : h; return [x, f, o.down, u > 0.93 ? 0.09 : -0.03]; } },
      { time: 4.4, lock: o.one ? 'run' : 'down', at: (u) => [1.2 + (o.W - 1.8) * (1 - (1 - u) * (1 - u)), 0, o.down, 0.07 * Math.max(0, 1 - u * 4)] },
      { time: a.len / 0.75, at: a.at },
      { time: p.len / 0.4, wait: 16, show: true, back: true, at: p.at },
      { time: t.len / 0.75, at: t.at },
      { time: 17, wait: 2, show: true, lock: o.one ? 'run' : 'up', at: (u) => { const s = u * 17, x = 0.55 + Math.min(s, 6) ** 2 * 0.5 * (o.W / 10) * 0.42 + Math.max(0, s - 6) * 2.52 * (o.W / 10) * (1 + Math.max(0, s - 6) * 0.05), k = Math.max(0, s - 4.6); return [x, k * k * 0.105, o.up, k > 0 ? Math.min(0.27, k * 0.2) : 0]; } }]; cache.set(g, L); return L; } };
}
const BIG_FIELD = field({ W: 10, down: 8.9, up: 7.35, lane: 6.2, gate: 4.2, gates: [1.7, 3.35, 5.0, 6.65], planes: 5 }), SMALL_FIELD = field({ W: 6, one: true, down: 4.95, up: 4.95, lane: 3.95, gate: 3.0, gates: [2.4, 4.0], planes: 2 });
BIG_FIELD.planes = 4;

export class Traffic {
  constructor(scene, u) {
    const m = paint(u); this.m = {}; this.scene = scene; this.all = new Group(); scene.add(this.all); for (const [k, v] of Object.entries(KINDS)) { const q = this.m[k] = new InstancedMesh(shape(v.f, v.beast), m, v.n); q.instanceMatrix.setUsage(DynamicDrawUsage); q.frustumCulled = false; q.castShadow = !/box|cone/.test(k); q.setColorAt(0, new Color(1, 1, 1)); q.count = 0; this.all.add(q); }
    this.o = new Object3D(); this.o.rotation.order = 'YXZ'; this.c = new Color(); this.n = {}; this.reset();
  }
  reset() { this.many = this.many || { people: 1, bikes: 1, traffic: 1 }; this.zoos = []; this.herd = []; this.cars = []; this.folk = []; this.drops = []; this.jets = []; this.fields = []; this.trips = []; this.yards = []; this.ships = []; this.ports = []; this.lanes = new Map(); this.crowd = []; this.places = []; this.clock = 0; this.t = 0; this.dt2 = 0; this.roads = []; this.busy = 0; }
  put(k, x, y, z, a, pitch, col, s = 1) { const m = this.m[k], n = this.n[k] || 0; if (n >= KINDS[k].n) return; const o = this.o; o.position.set(x, y, z); o.rotation.set(pitch, a, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n, this.c.set(col)); this.n[k] = n + 1; }
  frame(dt, c, cam, quality) {
    const go = c.speed === 0 ? 0 : dt; this.n = {};
    if ((this.t -= dt) <= 0) { this.t = 2; this.survey(c); }
    this.drive(go, c); this.deliver(go, c); this.walk(go, c, cam, quality); this.mingle(go, c, cam, quality); this.teams(c); this.fly(go, c); this.comeAndGo(go, c); this.sail(go, c); this.graze(go, cam);
    for (const k in this.m) { const m = this.m[k]; m.count = this.n[k] || 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
  }
  survey(c) {
    const l = this.roads = [], d = c.map.data; let busy = 0; for (let i = 0; i < d.length; i++) { const v = d[i].getValue(); if (v >= Tile.ROADBASE && v <= Tile.LASTROAD) { l.push(i); if (v >= 80) { busy += v >= 144 ? 2 : 1; l.push(i, i); } } }
    const T = this.many.traffic; this.want = c.info.pop > 0 ? Math.floor(Math.min(430, l.length * 0.4, busy * 1.3 + c.info.pop / 150) * T) : 0; this.zoos = []; this.from = []; this.to = []; this.fields = []; this.yards = []; this.ports = []; this.places = []; let depots = 0;
    for (const z of c.zones()) { const k = z.extra || c.whatIs(z).kind; if (k === 'zoo') this.zoos.push(z); if (!z.powered && !(z.extra && EXTRAS[z.extra].noPower)) continue; if (OUT[k] || SHOPS.test(k) || z.extra && EXTRAS[z.extra].sim === 'shops') this.places.push([z, k]); if (YARDS[k]) this.yard(c, z, k); if (k === 'dock' || k === 'cruise') { this.port(c, z, k); if (k === 'dock') { depots++; this.from.push(z, z, z); } } if (/airport/.test(k)) { const s = z.size, turn = this.facing(z), w = (x, y) => { let a = x - s / 2, b = y - s / 2; for (let i = 0; i < turn; i++) [a, b] = [-b, a]; return [z.x + a + s / 2, z.y + b + s / 2]; }; this.fields.push({ k: z.cx + ',' + z.cy, w, big: k === 'intairport' }); }; const e = z.extra && EXTRAS[z.extra]; if (k === 'warehouse') { depots++; this.from.push(z, z, z, z); } else if (/industrial|port$|postoffice|farm|carfactory/.test(k) && !(z.value === Tile.INDCLR)) this.from.push(z); else if (e ? e.sim === 'shops' : k === 'commercial' && z.value !== Tile.COMCLR) this.to.push(z, z); else if (e ? e.sim === 'homes' : k === 'residential' && z.value !== Tile.FREEZ) this.to.push(z); }
    this.wantDrops = this.from.length && this.to.length ? Math.round(Math.min(34, 1 + Math.floor(this.to.length / 9) + depots * 5) * Math.min(1.3, T)) : 0;
  }
  /* cars wander where the roads go */
  drive(dt, c) {
    const L = this.cars; let tries = 0; while (L.length < this.want && tries++ < 40) { const i = pick(this.roads), w = ways(c, i, false); if (!w.length) { this.want--; continue; } const o = pick(w); L.push({ i, hi: false, from: (o.d + 2) & 3, o, t: Math.random(), s: 0.8 + Math.random() * 0.5, v: 0, k: pick(TYPES), col: pick(PAINTS), lane: 0 }); }
    if (L.length > this.want) L.length = Math.max(this.want, L.length - 2);
    // who is on each square, so nobody drives through the car in front
    const at = new Map(); for (const q of L) { const k = (q.i * 2 + (q.hi ? 1 : 0)) * 8 + q.from * 2 + q.lane, a = at.get(k); a ? a.push(q) : at.set(k, [q]); }
    for (let n = L.length - 1; n >= 0; n--) {
      const q = L[n]; let top = q.s * (q.hi ? 2.3 : 1), gap = 9; for (const o of at.get((q.i * 2 + (q.hi ? 1 : 0)) * 8 + q.from * 2 + q.lane) || []) if (o !== q && o.t > q.t) gap = Math.min(gap, o.t - q.t); if (q.o && q.t > 0.55) for (const o of at.get((q.o.j * 2 + (q.o.hi ? 1 : 0)) * 8 + ((q.o.d + 2) & 3) * 2 + q.lane) || []) if (o !== q) gap = Math.min(gap, 1 - q.t + o.t);
      if (gap < 0.62) top *= Math.max(0, (gap - 0.3) / 0.32); q.stuck = top < 0.05 ? (q.stuck || 0) + dt : 0; if (q.stuck > 3) { q.stuck = 0; top = q.s; q.t += 0.02; } q.v += (top - q.v) * Math.min(1, dt * 3); q.t += dt * q.v;
      if (q.t >= 1) { const e = q.o; q.t -= 1; q.from = (e.d + 2) & 3; q.i = e.j; if (q.hi !== e.hi) { q.hi = e.hi; q.lane = e.hi && Math.random() < 0.5 ? 1 : 0; } const w = ways(c, q.i, q.hi); if (!w.length) { L.splice(n, 1); continue; } const f = w.filter(o => o.d !== q.from); let up = f.find(o => o.hi && !q.hi); q.o = up && Math.random() < 0.55 ? up : f.length ? pick(f) : w[0]; }
      if (!q.hi ? road(c, q.i) < 0 : !c.deck.has(q.i)) { L.splice(n, 1); continue; }
      const w = q.hi ? along(q.from, q.o.d, q.t, q.lane ? 0.13 : 0.32) : glide(c, q.i, q.from, q.o.d, q.t, 0.18), [y, p] = level(c, q.i, q.hi, w[0], w[1], w[3], w[4]), S = c.size; this.put(q.k, q.i % S + w[0], y, (q.i / S | 0) + w[1], w[2], p, q.col);
    }
  }
  /* deliveries: from a warehouse, factory or port to a shop or a home, unload, and back again */
  deliver(dt, c) {
    const L = this.drops, S = c.size; this.dt2 -= dt; if (L.length > this.wantDrops) L.length = this.wantDrops;
    if (L.length < this.wantDrops && this.dt2 <= 0) { this.dt2 = 0.5; const a = pick(this.from), i = c.roadAt(a), v = { home: i, at: i, path: null, u: 0, wait: 0, big: Math.random() < 0.3, col: pick(COMPANIES), out: false }; if (i >= 0 && this.send(v, c)) L.push(v); }
    for (let n = L.length - 1; n >= 0; n--) {
      const v = L[n], P = v.path; if (v.wait > 0) { v.wait -= dt; if (v.wait <= 0 && !this.send(v, c)) { L.splice(n, 1); continue; } } else { v.u += dt * 1.1; if (v.u >= P.length - 0.5) { v.u = P.length - 0.5; v.wait = 5 + Math.random() * 4; v.out = !v.out; } }
      const Q = v.path, k = Math.min(Q.length - 1, Math.floor(v.u)), i = Q[k]; if (road(c, i) < 0) { L.splice(n, 1); continue; } const dir = (a, b) => b === a - S ? 0 : b === a + 1 ? 1 : b === a + S ? 2 : 3, o = k < Q.length - 1 ? dir(i, Q[k + 1]) : k ? dir(Q[k - 1], i) : 1, f = k ? dir(i, Q[k - 1]) : (o + 2) & 3, end = Math.min(1, Math.max(0, Math.max(1.4 - v.u, v.u - (Q.length - 1.4)))), w = glide(c, i, f, o, v.u - k, 0.18 + 0.14 * end), [y, p] = level(c, i, false, w[0], w[1], w[3], w[4]), x = i % S + w[0], z = (i / S | 0) + w[1];
      this.put(v.big ? 'lorry' : 'parcel', x, y, z, w[2], p, v.col); if (v.wait > 0 && v.out) for (let b = 0; b < 3; b++) if (v.wait < 7 - b * 1.4) this.put('box', x + w[4] * (0.13 + (b % 2) * 0.04) - w[3] * (0.05 - b * 0.05), y, z - w[3] * (0.13 + (b % 2) * 0.04) - w[4] * (0.05 - b * 0.05), b, 0, 0xffffff);
    }
  }
  send(v, c) { const to = v.out ? v.home : c.roadAt(pick(this.to)); if (to < 0 || to === v.at || road(c, v.at) < 0) return false; const p = c.drive(v.at, to); if (!p || p.length < 3 || p.length > 160) return false; v.path = p; v.at = to; v.u = 0.5; v.wait = 0; return true; }
  /* people on the pavements and on bikes, near where you are looking */
  walk(dt, c, cam, quality) {
    const L = this.folk, S = c.size, R = Math.min(26, 5 + cam.dist * 0.42), M = this.many, all = cam.dist > 58 || !(c.info.pop > 0) ? 0 : Math.min(quality > 1 ? 200 : quality ? 110 : 50, Math.round(this.roads.length * 0.6)), wantB = Math.round(all * 0.28 * M.bikes), wantP = Math.round(all * 0.72 * M.people), want = wantB + wantP; let nb = 0; for (const q of L) if (q.bike) nb++;
    for (let tries = 0; L.length < want && tries < 12; tries++) { const x = Math.floor(cam.x + (Math.random() * 2 - 1) * R), y = Math.floor(cam.z + (Math.random() * 2 - 1) * R); if (!c.map.testBounds(x, y)) continue; const i = y * S + x; if (road(c, i) < 0) continue; let near = 0; for (let d = 0; d < 4; d++) { const j = c.step(i, d); if (j >= 0 && c.map.data[j].getValue() >= Tile.RESBASE) near++; } if (!near && Math.random() < 0.85) continue; const w = ways(c, i, false, false); if (!w.length) continue; const o = pick(w), np = L.length - nb, bike = np >= wantP ? true : nb >= wantB ? false : Math.random() < wantB / want; if (bike && nb >= wantB) break; if (bike) nb++; L.push({ i, o, from: (o.d + 2) & 3, t: Math.random(), bike, s: bike ? 0.42 + Math.random() * 0.2 : 0.11 + Math.random() * 0.06, col: pick(SHIRTS), lane: bike ? 0.33 : (Math.random() < 0.5 ? -1 : 1) * (0.425 + Math.random() * 0.04), size: bike ? 1 : 0.88 + Math.random() * 0.22 }); }
    for (let n = L.length - 1; n >= 0; n--) {
      const q = L[n], x = q.i % S, y = q.i / S | 0; if (road(c, q.i) < 0 || Math.abs(x - cam.x) > R * 1.5 || Math.abs(y - cam.z) > R * 1.5 || (q.bike ? nb > wantB : L.length - nb > wantP)) { L.splice(n, 1); if (q.bike) nb--; continue; } q.t += dt * q.s;
      if (q.t >= 1) { q.t -= 1; q.from = (q.o.d + 2) & 3; q.i = q.o.j; const w = ways(c, q.i, false, false); if (!w.length) { L.splice(n, 1); continue; } const f = w.filter(o => o.d !== q.from); q.o = f.length ? pick(f) : w[0]; if (!f.length) q.lane = -q.lane; }
      const w = glide(c, q.i, q.from, q.o.d, q.t, q.lane, q.bike ? 1.2 : 1.42), [h, hp] = level(c, q.i, false, w[0], w[1], w[3], w[4]); this.put(q.bike ? 'bike' : 'walker', q.i % S + w[0], h + (q.bike ? 0 : 0.005), (q.i / S | 0) + w[1], w[2], q.bike ? hp : 0, q.col, q.size);
    }
  }
  /* ships: in from the sea, alongside the quay to unload, and away again */
  port(c, z, k) {
    const s = z.size, turn = this.facing(z), key = z.cx + ',' + z.cy + k, w = (x, y) => { let a = x - s / 2, b = y - s / 2; for (let i = 0; i < turn; i++) [a, b] = [-b, a]; return [z.x + a + s / 2, z.y + b + s / 2]; }; let way = this.lanes.get(key); if (!way || (way.old -= 2) <= 0) { way = this.seaway(c, w, s); way.old = 30 + Math.random() * 10; this.lanes.set(key, way); } this.ports.push({ key, k, w, s, turn, way });
  }
  /** the way from the quay to open water, wide enough for a ship */
  seaway(c, w, s) {
    const S = c.size, sea = (x, y) => x < 0 || y < 0 || x >= S || y >= S ? true : c.clears(y * S + x) || c.map.data[y * S + x].getValue() <= Tile.WATER_HIGH && c.map.data[y * S + x].getValue() >= Tile.WATER_LOW, wide = (i) => { const x = i % S, y = i / S | 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (!sea(x + a, y + b)) return false; return true; }, tile = ([x, y]) => Math.floor(y) * S + Math.floor(x), inside = ([x, y]) => x >= 0 && y >= 0 && x < S && y < S;
    let from = -1; for (const d of [2.5, 1.9, 3.5]) for (const q of [0, 1, -1, 2, -2, 3, -3]) { const p = w(s / 2 + q, -d); if (from < 0 && inside(p) && wide(tile(p))) from = tile(p); } if (from < 0) return { path: null };
    const prev = new Map([[from, -1]]), q = [from]; let end = -1, far = from; for (let h = 0; h < q.length; h++) { const i = q[h], x = i % S, y = i / S | 0; if (x === 0 || y === 0 || x === S - 1 || y === S - 1) { end = i; break; } for (let d = 0; d < 4; d++) { const j = c.step(i, d); if (j >= 0 && !prev.has(j) && wide(j)) { prev.set(j, i); q.push(j); } } far = i; }
    const P = []; for (let i = end >= 0 ? end : far; i >= 0; i = prev.get(i)) P.push([i % S + 0.5, (i / S | 0) + 0.5]); P.reverse(); if (P.length < 5) return { path: null }; const open = end >= 0; if (open) { const [x, y] = P[P.length - 1], d = x < 1 ? [-1, 0] : y < 1 ? [0, -1] : x > S - 1 ? [1, 0] : [0, 1]; for (let k = 1; k < 38; k++) { const a = Math.floor(x + d[0] * k), b = Math.floor(y + d[1] * k), o = c.world.off; if (!c.wetBeyond(a - o, b - o)) break; P.push([x + d[0] * k, y + d[1] * k]); } }
    return { path: P.filter((_, i) => i % 3 === 0 || i === P.length - 1), open };
  }
  course(p, side) { // the whole trip as two smooth lines: in to the quay, and out from it
    const B = p.w(p.s / 2, -0.62), A = p.w(p.s / 2 - side * 2.2, -0.75), D = p.w(p.s / 2 + side * 2.2, -0.75), E = p.w(p.s / 2 - side * 3.4, -1.9), F = p.w(p.s / 2 + side * 3.4, -1.9), sm = (P) => { for (let k = 0; k < 3; k++) { const o = [P[0]]; for (let i = 0; i < P.length - 1; i++) { const [a, b] = [P[i], P[i + 1]]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } o.push(P[P.length - 1]); P = o; } const d = [0]; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { P, d, len: d[d.length - 1] }; }, W = p.way.path; return [sm([...W.slice(1).reverse(), E, A, B]), sm([B, D, F, ...W.slice(1)])];
  }
  sail(dt, c) {
    const L = this.ships; this.clock += dt; for (const p of this.ports) { let mine = L.filter(s => s.key === p.key); for (const s of mine) s.p = p; if (!mine.length) L.push({ key: p.key, p, phase: 1, wait: 12 + Math.random() * 14, u: 0, side: 1, col: pick(p.k === 'dock' ? HULLS : LINERS), v: 0 }); }
    for (let n = L.length - 1; n >= 0; n--) {
      const s = L[n], p = s.p; if (!this.ports.includes(p)) { L.splice(n, 1); continue; } const kind = p.k === 'dock' ? 'cargo' : 'liner', bob = -0.13 + Math.sin(this.clock * 0.9 + n) * 0.008;
      if (s.phase === 1) { const [x, z] = p.w(p.s / 2, -0.62), b = p.w(p.s / 2 + s.side, -0.62); s.a = Math.atan2(x - b[0], z - b[1]); this.put(kind, x, bob, z, s.a, 0, s.col); if (p.k === 'dock') this.unload(p, n); s.wait -= dt; if (s.wait <= 0) { if (!p.way.path) s.wait = 20; else { s.phase = 2; s.line = this.course(p, s.side)[1]; s.u = 0; s.v = 0; } } continue; }
      if (s.phase === 3) { s.wait -= dt; if (s.wait <= 0) { if (!p.way.path) { s.phase = 1; s.wait = 20; continue; } s.phase = 0; if (p.way.open) { s.col = pick(p.k === 'dock' ? HULLS : LINERS); s.a = undefined; } s.line = this.course(p, s.side)[0]; s.u = 0; } else if (p.way.open) continue; else { const q = s.line.P[s.line.P.length - 1]; this.put(kind, q[0], bob, q[1], s.a, 0, s.col); continue; } }
      const l = s.line, near = s.phase === 0 ? l.len - s.u : s.u, top = Math.min(1.35, 0.14 + near * 0.17) * (p.way.open || s.phase === 0 ? 1 : Math.min(1, 0.2 + (l.len - s.u) * 0.2)); s.u += dt * top; if (s.u >= l.len) { s.u = l.len; if (s.phase === 0) { s.phase = 1; s.wait = 26 + Math.random() * 20; } else { s.phase = 3; s.wait = 6 + Math.random() * 14; } }
      const at = (u) => { u = Math.max(0, Math.min(l.len, u)); let i = 1; while (i < l.d.length - 1 && l.d[i] < u) i++; const f = (u - l.d[i - 1]) / Math.max(1e-6, l.d[i] - l.d[i - 1]); return [l.P[i - 1][0] + (l.P[i][0] - l.P[i - 1][0]) * f, l.P[i - 1][1] + (l.P[i][1] - l.P[i - 1][1]) * f]; }, m = at(s.u), f = at(s.u + 1.3), o = at(s.u - 1.3), an = Math.atan2(o[0] - f[0], o[1] - f[1]); if (s.a === undefined) s.a = an; const d = Math.atan2(Math.sin(an - s.a), Math.cos(an - s.a)); s.a += d * Math.min(1, dt * 1.1); this.put(kind, m[0], bob, m[1], s.a, 0, s.col); if (dt && top > 0.35 && this.wash) this.wash(m[0] + Math.sin(s.a) * 2.2, m[1] + Math.cos(s.a) * 2.2);
    }
  }
  /** the cranes swing boxes from the ship to the quay */
  unload(p, n) { PORT_CRANES.forEach((x, i) => { const t = (this.clock * 0.11 + i * 0.37 + n * 0.2) % 1, box = Math.floor(this.clock * 0.11 + i * 0.37 + n * 0.2), e = (v) => v * v * (3 - 2 * v), full = t < 0.5, u = full ? t * 2 : t * 2 - 1, up = u < 0.25 ? e(u * 4) : u > 0.75 ? e((1 - u) * 4) : 1, go = e(Math.max(0, Math.min(1, (u - 0.2) / 0.6))), z = full ? -0.62 + go * 1.45 : 0.83 - go * 1.45, low = z < 0.1 ? 0.62 : 0.05, y = low + up * (1.42 - low), q = p.w(x, z); this.crane(q[0], y, q[1], p.turn & 1 ? 0 : Math.PI / 2, full ? HULLS[(box + i) % HULLS.length] : 0xf2c62e, 1.75 - y); }); }
  crane(x, y, z, a, col, rope) { const m = this.m.hoist, n = this.n.hoist || 0; if (n >= KINDS.hoist.n) return; const o = this.o; o.position.set(x, y, z); o.rotation.set(0, a, 0); o.scale.set(1, 1, 1); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n, this.c.set(col)); this.n.hoist = n + 1; }
  /* car parks and bus stations: out of a bay, away down the road, and later back in to park */
  yard(c, z, k) {
    const s = z.size, turn = this.facing ? this.facing(z) : 0, S = c.size, w = (x, y) => { let a = x - s / 2, b = y - s / 2; for (let i = 0; i < turn; i++) [a, b] = [-b, a]; return [z.x + a + s / 2, z.y + b + s / 2]; }; let gate = null;
    for (const q of [...Array(s).keys()].sort((a, b) => Math.abs(a - s / 2 + 0.5) - Math.abs(b - s / 2 + 0.5))) { const [x, y] = w(q + 0.5, s + 0.5), i = Math.floor(y) * S + Math.floor(x); if (c.map.testBounds(Math.floor(x), Math.floor(y)) && road(c, i) >= 0) { gate = { q, i }; break; } } if (gate) this.yards.push({ key: z.cx + ',' + z.cy + k, k, w, s, ...gate });
  }
  comeAndGo(dt, c) {
    const T = this.trips, S = c.size; for (const y of this.yards) { const Y = YARDS[y.k]; let n = 0; for (const t of T) if (t.key === y.key) { t.y = y; n++; } if (n < Y.bays.length) T.push({ key: y.key, y, b: n, phase: 0, wait: 2 + Math.random() * Y.wait, u: 0, col: pick(Y.paint), kind: Y.kind || pick(['hatch', 'saloon', 'suv']) }); }
    for (let n = T.length - 1; n >= 0; n--) {
      const t = T[n], y = t.y, Y = YARDS[y.k]; if (!this.yards.includes(y)) { T.splice(n, 1); continue; } const [bx, bz] = Y.bays[t.b], g = y.q + 0.5, s = y.s, a = Y.lane, inn = [[g - 0.18, s + 0.45], [g - 0.18, s - 0.25], [g - 0.1, a + 0.15], [bx, a], [bx, bz]], out = [[bx, bz], [bx, a], [g + 0.1, a + 0.1], [g + 0.18, s - 0.25], [g + 0.18, s + 0.45]];
      if (t.wait > 0) { t.wait -= dt; if (t.wait <= 0 && t.phase === 0 || t.wait <= 0 && t.phase === 3) { let to = -1; if (t.phase === 0) { const l = Y.stops && c.stops.size ? [...c.stops] : this.roads; for (let i = 0; i < 6 && to < 0; i++) { const j = pick(l), d = Math.hypot(j % S - y.i % S, (j / S | 0) - (y.i / S | 0)); if (d > 7 && d < 60) { const p = c.drive(y.i, j); if (p) { t.path = p; to = j; } } } if (to < 0) t.wait = 4; } else { t.path = c.drive(t.path[t.path.length - 1], y.i); if (!t.path) { T.splice(n, 1); continue; } } if (t.wait <= 0) { t.phase++; t.u = 0; } } }
      else if (t.phase === 1 || t.phase === 5) { const P = t.phase === 1 ? out : inn; t.u += dt * 0.55; let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (t.u >= L) { t.u = 0.5; t.phase = t.phase === 1 ? 2 : 0; if (!t.phase) { t.wait = Y.wait * (0.5 + Math.random()); t.sa = undefined; } } }
      else { t.u += dt * 1.05; if (t.u >= t.path.length - 0.5) { t.u = t.path.length - 0.5; if (t.phase === 2) { t.phase = 3; t.wait = Y.stops ? 3 : 6; } else { t.phase = 5; t.u = 0; } } }
      if (t.phase === 3 && !Y.stops) continue; // a car that has got where it was going
      let x, z, an, h = 0.018, p = 0;
      if (t.phase === 0 || t.phase === 1 || t.phase === 5) { const P = t.phase === 1 ? out : t.phase === 5 ? inn : null; if (P) { let q = t.u, i = 1; for (; i < P.length - 1; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (q <= l) break; q -= l; } const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) || 1, f = Math.min(1, q / l), A = y.w(...P[i - 1]), B = y.w(...P[i]); x = A[0] + (B[0] - A[0]) * f; z = A[1] + (B[1] - A[1]) * f; an = Math.atan2(A[0] - B[0], A[1] - B[1]) + (t.phase === 1 && i === 1 ? Math.PI : 0); } else { [x, z] = y.w(bx, bz); const o = y.w(bx, a); an = Math.atan2(o[0] - x, o[1] - z); } }
      else { const Q = t.path, k = Math.min(Q.length - 1, Math.floor(t.u)), i = Q[k]; if (road(c, i) < 0) { T.splice(n, 1); continue; } const dir = (a, b) => b === a - S ? 0 : b === a + 1 ? 1 : b === a + S ? 2 : 3, o = k < Q.length - 1 ? dir(i, Q[k + 1]) : k ? dir(Q[k - 1], i) : 1, f = k ? dir(i, Q[k - 1]) : (o + 2) & 3, w = glide(c, i, f, o, t.u - k, 0.18); x = i % S + w[0]; z = (i / S | 0) + w[1]; an = w[2]; [h, p] = level(c, i, false, w[0], w[1], w[3], w[4]); }
      if (t.sa === undefined) t.sa = an; const d = Math.atan2(Math.sin(an - t.sa), Math.cos(an - t.sa)); t.sa += d * Math.min(1, dt * 6); this.put(t.kind, x, h, z, t.sa, p, t.col);
    }
  }
  /* flights: down out of the sky, along the runway, to a gate, and later off again */
  fly(dt, c) {
    const J = this.jets; for (const f of this.fields) { const A = f.big ? BIG_FIELD : SMALL_FIELD, mine = J.filter(j => j.k === f.k); for (const j of mine) { j.f = f; } for (let g = mine.length; g < A.planes; g++) { const at = [...A.gates.keys()].find(n => !mine.some(j => j.g === n)) ?? 0, j = { k: f.k, f, A, g: at, leg: 0, u: 0, wait: 2 + g * 6 + Math.random() * 4, col: pick(AIRLINES), v: 0 }; if (g % 2) { j.leg = 3; j.wait = 5 + g * 7; } J.push(j); mine.push(j); } }
    for (let n = J.length - 1; n >= 0; n--) {
      const j = J[n], A = j.A; if (!this.fields.some(f => f.k === j.k)) { J.splice(n, 1); continue; } const L = A.legs(A.gates[j.g]), l = L[j.leg];
      if (j.wait > 0) { j.wait -= dt; if (j.wait <= 0 && l.lock && J.some(o => o !== j && o.k === j.k && !(o.wait > 0) && L[o.leg].lock === l.lock)) j.wait = 1; if (!l.show && j.wait > 0) continue; } else j.u += dt / l.time;
      if (j.u >= 1) { j.u = 0; j.leg = (j.leg + 1) % L.length; const m = L[j.leg]; j.wait = m.wait ? m.wait * (0.7 + Math.random() * 0.6) : 0; if (m.lock && m.lock !== l.lock) j.wait = Math.max(j.wait, 0.05); if (j.leg === 0) j.col = pick(AIRLINES); n++; continue; }
      const R = (p) => { const [x, z] = j.f.w(p[0], p[2]); return [x, p[1], z, p[3]]; }, p = R(l.at(j.u)), q = R(l.at(Math.min(1, j.u + 0.01))), e = R(l.at(Math.max(0, j.u - 0.01))), dx = q[0] - e[0], dz = q[2] - e[2]; if (Math.hypot(dx, dz) > 1e-4) j.a = Math.atan2(-dx, -dz) + (l.back ? Math.PI : 0); if (j.sa === undefined || j.leg === 0) j.sa = j.a; const d = Math.atan2(Math.sin(j.a - j.sa), Math.cos(j.a - j.sa)); j.sa += d * Math.min(1, dt * 2.6); this.put('jet', p[0], 0.02 + p[1], p[2], j.sa, p[3] || 0, j.col);
    }
  }
  /* the zoo: each animal strolls about its own pen, stops for a while, and strolls on */
  graze(dt, cam) {
    const H = this.herd, keep = new Set(this.zoos.map(z => z.cx + ',' + z.cy)); for (let n = H.length - 1; n >= 0; n--) if (!keep.has(H[n].key)) H.splice(n, 1);
    for (const z of this.zoos) { const key = z.cx + ',' + z.cy; if (H.some(a => a.key === key)) continue; const turn = this.facing(z), s = z.size; for (const [kind, n, size, x0, z0, x1, z1, speed, no] of PENS) for (let i = 0; i < n; i++) { const a = { key, z, turn, s, kind, box: [x0, z0, x1, z1], no, speed: speed * (0.8 + Math.random() * 0.4), size: size * (i === n - 1 && n > 1 && kind !== 'penguin' ? 0.62 : 0.92 + Math.random() * 0.14), wait: Math.random() * 6, step: Math.random() * 6, amp: 0, a: Math.random() * 6.28 }; [a.x, a.y] = this.pen(a); a.goal = this.pen(a); H.push(a); } }
    const c = this.c; for (const q of H) {
      if (Math.abs(q.z.cx - cam.x) > 45 || Math.abs(q.z.cy - cam.z) > 45) continue; const dx = q.goal[0] - q.x, dy = q.goal[1] - q.y, d = Math.hypot(dx, dy); let go = 0;
      if (q.wait > 0) q.wait -= dt; else if (d < 0.05) { q.goal = this.pen(q); q.wait = Math.random() < 0.7 ? 2 + Math.random() * 8 : 0; } else { const want = Math.atan2(-dx, -dy), t = Math.atan2(Math.sin(want - q.a), Math.cos(want - q.a)); q.a += t * Math.min(1, dt * 1.6); go = Math.abs(t) < 1 ? 1 : 0.25; const m = Math.min(d, dt * q.speed * go), nx = q.x - Math.sin(q.a) * m, ny = q.y - Math.cos(q.a) * m, [bx, by, br] = q.no || [0, 0, 0]; if (nx < q.box[0] || nx > q.box[2] || ny < q.box[1] || ny > q.box[3] || br && Math.hypot(nx - bx, ny - by) < br) { q.x += dx / d * m * 0.4; q.y += dy / d * m * 0.4; q.goal = this.pen(q); } else { q.x = nx; q.y = ny; } q.step += m / q.size * (q.kind === 'penguin' ? 90 : q.kind === 'elephant' ? 26 : q.kind === 'giraffe' ? 20 : 34); }
      q.amp += ((go > 0 ? 1 : 0) - q.amp) * Math.min(1, dt * 5); let a = q.x - q.s / 2, b = q.y - q.s / 2; for (let i = 0; i < q.turn; i++) [a, b] = [-b, a]; this.put(q.kind, q.z.x + a + q.s / 2, 0.017, q.z.y + b + q.s / 2, q.a - q.turn * Math.PI / 2, q.kind === 'penguin' ? Math.sin(q.step) * 0.02 : 0, 0xffffff, q.size); const n = this.n[q.kind] - 1; if (n >= 0) this.m[q.kind].setColorAt(n, c.setRGB(q.amp, q.step % 6.2832, 0));
    }
  }
  pen(q) { const [x0, z0, x1, z1] = q.box; for (let i = 0; i < 12; i++) { const p = [x0 + Math.random() * (x1 - x0), z0 + Math.random() * (z1 - z0)]; if (!q.no || Math.hypot(p[0] - q.no[0], p[1] - q.no[1]) > q.no[2] + 0.08) return p; } return [x0, z0]; }
  /* people off the street: in and out of shops with their bags, round parks and gardens, waiting for buses and trains */
  mingle(dt, c, cam, quality) {
    const L = this.crowd, S = c.size, R = Math.min(24, 5 + cam.dist * 0.45), P1 = this.many.people, want = cam.dist > 55 || !(c.info.pop > 0) ? 0 : Math.round((quality > 1 ? 230 : quality ? 120 : 50) * P1), near = (z) => Math.abs(z.cx - cam.x) < R && Math.abs(z.cy - cam.z) < R;
    if (L.length < want && (this.places.length || c.stops.size)) for (let t = 0; t < 14 && L.length < want; t++) {
      if (c.stops.size && Math.random() < 0.18) { const i = pick([...c.stops]), x = i % S, y = i / S | 0; if (Math.abs(x - cam.x) > R || Math.abs(y - cam.z) > R || L.filter(p => p.stop === i).length > 4 * P1) continue; const w = ways(c, i, false, false), ud = w.some(o => !(o.d & 1)), a = 0.94 + Math.random() * 0.05, b = 0.3 + Math.random() * 0.4; L.push({ stop: i, z: { cx: x, cy: y }, x: x + (ud ? a : b), y: y + (ud ? b : 1 - a), h: 0.03, a: ud ? Math.PI / 2 : Math.PI, wait: 8 + Math.random() * 20, once: true, col: pick(SHIRTS), size: 0.9 + Math.random() * 0.2, goal: null }); continue; }
      const p = pick(this.places); if (!p || !near(p[0])) continue; const [z, k] = p, O = OUT[k], n = L.filter(q => q.z.cx === z.cx && q.z.cy === z.cy).length; if (n >= (O ? O.n : 7) * P1) continue;
      const s = z.size, turn = this.facing(z), w = (x, y) => { let a = x - s / 2, b = y - s / 2; for (let i = 0; i < turn; i++) [a, b] = [-b, a]; return [z.x + a + s / 2, z.y + b + s / 2]; }, q = { z, k, w, s, O, col: pick(SHIRTS), size: O && O.kids && Math.random() < 0.65 ? 0.62 : 0.88 + Math.random() * 0.22, sp: 0.1 + Math.random() * 0.07, h: O && O.h || 0.02, wait: 0, bag: false };
      if (O) { const g = this.spot(O); [q.x, q.y] = w(...g); q.goal = w(...this.spot(O, g)); q.wait = Math.random() * 6; } else { q.shop = 0; q.side = Math.random(); [q.x, q.y] = w(q.side * s, s + 0.06); q.goal = w(s * (0.3 + Math.random() * 0.4), k === 'commercial' ? s - 0.12 : s * 0.6); } L.push(q);
    }
    for (let n = L.length - 1; n >= 0; n--) {
      const q = L[n]; if (Math.abs(q.z.cx - cam.x) > R * 1.5 || Math.abs(q.z.cy - cam.z) > R * 1.5 || L.length > want || (q.k ? c.map.data[q.z.cy * S + q.z.cx].getValue() !== q.z.value : !c.stops.has(q.stop))) { L.splice(n, 1); continue; }
      if (q.wait > 0) { q.wait -= dt; if (q.wait <= 0 && q.once) { L.splice(n, 1); continue; } if (!q.inside) this.put('stander', q.x, q.h, q.y, q.a || 0, 0, q.col, q.size); else if (q.wait <= 0) q.inside = false; continue; }
      const dx = q.goal[0] - q.x, dy = q.goal[1] - q.y, d = Math.hypot(dx, dy), m = dt * q.sp; if (d > 0.01) q.a = Math.atan2(-dx, -dy);
      if (d <= m || d < 0.01) { [q.x, q.y] = q.goal; if (q.O) { q.at = this.spot(q.O, q.at); q.goal = q.w(...q.at); q.wait = Math.random() < 0.6 ? 1 + Math.random() * (q.O.stay || 6) : 0; } else if (q.shop === 0) { q.shop = 1; q.inside = true; q.wait = 3 + Math.random() * 6; q.bag = Math.random() < 0.75; q.goal = q.w(Math.random() * q.s, q.s + 0.06); } else { L.splice(n, 1); continue; } } else { q.x += dx / d * m; q.y += dy / d * m; }
      if (!q.inside) this.put(q.bag ? 'shopper' : 'walker', q.x, q.h, q.y, q.a || 0, 0, q.col, q.size);
    }
  }
  /** somewhere to stand in one of a place's walking areas; the next one is in the same area, or one that crosses it */
  spot(O, from) { const l = O.at, a = from && l.length > 1 && Math.random() < 0.7 ? l.filter(r => from[0] >= r[0] - 0.05 && from[0] <= r[2] + 0.05 && from[1] >= r[1] - 0.05 && from[1] <= r[3] + 0.05) : l.length > 1 && from ? l.filter(r => from[0] >= r[0] && from[0] <= r[2] && from[1] >= r[1] && from[1] <= r[3]) : l, r = pick(a.length ? a : l); return [r[0] + Math.random() * (r[2] - r[0]), r[1] + Math.random() * (r[3] - r[1])]; }
  teams(c) { for (const q of c.crews) { const i = Math.round(q.y) * c.size + Math.round(q.x), h = c.map.data[i] ? level(c, i, false, 0.5, 0.5, 0, 0)[0] : 0.02, x = q.x + 0.5 - Math.cos(q.a) * 0.18, z = q.y + 0.5 + Math.sin(q.a) * 0.18; if (q.sx === undefined || Math.hypot(q.sx - x, q.sz - z) > 4) { q.sx = x; q.sz = z; q.sa = q.a; } q.sx += (x - q.sx) * 0.2; q.sz += (z - q.sz) * 0.2; const d = Math.atan2(Math.sin(q.a - q.sa), Math.cos(q.a - q.sa)); q.sa += d * 0.15; this.put(q.t === 'fire' ? 'engine' : 'crew', q.sx, h, q.sz, q.sa, 0, CREWS[q.t].colour); if (q.busy && q.t !== 'fire') for (let k = 0; k < 6; k++) this.put('cone', q.x + 0.5 + Math.cos(k * 1.047) * 0.42, h, q.y + 0.5 + Math.sin(k * 1.047) * 0.42, 0, 0, 0xffffff); } }
}

/** buses drive the loop of their route and wait at its stops */
export class Buses {
  constructor(group, mat, toGeometry) { this.g = group; this.geo = BUS_COLOURS.map(c => { const b = new Builder(); bus(b, 0, 0, c); return toGeometry(b); }); this.mat = mat; this.list = []; this.t = 0; }
  reset() { for (const v of this.list) this.g.remove(v.mesh); this.list = []; this.k = ''; this.t = 0; }
  frame(dt, city) {
    if ((this.t -= dt) <= 0) { this.t = 1; const k = city.routes.map(r => r.id + ':' + r.colour + ':' + (r.path ? r.path.length + ',' + city.busCount(r) : 0) + ':' + r.stops.join()).join('|'); if (k !== this.k) { this.reset(); this.t = 1; this.k = k; for (const r of city.routes) if (r.path) { const n = city.busCount(r); for (let i = 0; i < n; i++) { const m = new Mesh(this.geo[r.colour], this.mat); m.castShadow = true; this.g.add(m); this.list.push({ mesh: m, r, at: i / n * r.path.length, wait: 0 }); } } } }
    if (city.speed === 0) dt = 0;
    for (const b of this.list) {
      const P = b.r.path; if (!P) { b.mesh.visible = false; continue; } b.mesh.visible = true; const N = P.length; if (b.at >= N) b.at %= N;
      if (b.wait > 0) b.wait -= dt; else { const was = b.at, i = Math.floor(was); b.at += dt * 1.15; if (P[i].stop && was - i < 0.5 && b.at - i >= 0.5) { b.at = i + 0.5; b.wait = 1.6; } if (b.at >= N) b.at -= N; }
      const i = Math.floor(b.at), c = P[i], a = P[(i + N - 1) % N], e = P[(i + 1) % N], dir = (p) => p.y < c.y ? 0 : p.x > c.x ? 1 : p.y > c.y ? 2 : 3, w = glide(city, c.y * city.size + c.x, dir(a), dir(e), b.at - i, 0.2);
      const [h, hp] = level(city, c.y * city.size + c.x, false, w[0], w[1], w[3], w[4]); b.mesh.position.set(c.x + w[0], h - 0.013, c.y + w[1]); b.mesh.rotation.order = 'YXZ'; b.mesh.rotation.set(hp, w[2], 0);
    }
  }
}

/** what is under the streets: tunnels, stations and trains. Only seen while you are working on the metro */
export class Underground {
  constructor(scene) { this.pipes = new Group(); this.pipes.visible = false; scene.add(this.pipes); this.g = new Group(); this.g.visible = false; scene.add(this.g); this.mat = new MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }); this.v = -1; this.trains = []; }
  build(c) {
    this.v = c.layerVersion; for (const m of [...this.g.children]) { m.geometry.dispose(); this.g.remove(m); } const b = new Builder(), S = c.size, on = c.joined().on, Y = 0.05;
    for (const pass of [[0.3, 0x0b2a3a], [0.24, 0x1fb6d8], [0.13, 0x0a1c2c]]) for (const [i, l] of c.tubes) { const x = i % S, y = i / S | 0, h = pass[0]; b.at(x, y); b.lathe(0.5, 0.5, [[h, Y], [h, Y + 0.001]], 14, pass[1], { top: pass[1] }); for (let d = 0; d < 4; d++) if (l & (1 << d)) { const e = [[0.5 - h, 0, 0.5 + h, 0.5], [0.5, 0.5 - h, 1, 0.5 + h], [0.5 - h, 0.5, 0.5 + h, 1], [0, 0.5 - h, 0.5, 0.5 + h]][d]; b.flat(...e, Y, pass[1]); } }
    for (const i of c.metros) { b.at(i % S, i / S | 0); const ok = on.has(i); b.lathe(0.5, 0.5, [[0.52, Y], [0.52, Y]], 24, 0xffffff, { top: 0xffffff }); b.lathe(0.5, 0.5, [[0.42, Y], [0.42, Y]], 24, 0, { top: ok ? 0xff2d95 : 0x8a86a0 }); for (const [x0, x1] of [[0.27, 0.37], [0.63, 0.73]]) b.flat(x0, 0.27, x1, 0.73, Y, 0xffffff); b.quad([0.27, Y, 0.27], [0.45, Y, 0.62], [0.55, Y, 0.62], [0.4, Y, 0.27], 0xffffff); b.quad([0.6, Y, 0.27], [0.45, Y, 0.62], [0.55, Y, 0.62], [0.73, Y, 0.27], 0xffffff); }
    if (b.p.length) { const g = new BufferGeometry(), col = new Float32Array(b.c.length), k = new Color(); for (let i = 0; i < b.c.length; i += 3) { k.setRGB(b.c[i] / 255, b.c[i + 1] / 255, b.c[i + 2] / 255, 'srgb'); col.set([k.r, k.g, k.b], i); } g.setAttribute('position', new BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('color', new BufferAttribute(col, 3)); const m = new Mesh(g, this.mat); m.renderOrder = 10; m.frustumCulled = false; this.g.add(m); }
    this.trains = []; for (const n of c.joined().lines) if (n.ends.length > 1) for (let k = 0; k < Math.min(6, Math.ceil(n.tiles.length / 14)); k++) { const m = new Mesh(trainShape(), this.mat); m.renderOrder = 11; m.frustumCulled = false; this.g.add(m); const i = pick(n.ends); this.trains.push({ m, i, from: 0, d: 0, t: 0.5, wait: Math.random() * 2, new: true }); }
  }
  /** water pipes: bright where water runs, dull where it doesn't, and the pumps and towers that feed them */
  plumb(c) {
    this.pv = c.layerVersion + ':' + c.waterVersion + ':' + c.waterInfo.wet.size; for (const m of [...this.pipes.children]) { m.geometry.dispose(); this.pipes.remove(m); } const b = new Builder(), S = c.size, Y = 0.05, wet = c.waterInfo.wet;
    for (const z of c.zones()) { if (z.extra && EXTRAS[z.extra].water) { b.at(z.x, z.y); b.lathe(z.size / 2, z.size / 2, [[z.size * 0.42, Y], [z.size * 0.42, Y]], 22, 0, { top: 0xffffff }); b.lathe(z.size / 2, z.size / 2, [[z.size * 0.36, Y], [z.size * 0.36, Y]], 22, 0, { top: z.powered || EXTRAS[z.extra].noPower ? 0x2f9bff : 0x8a86a0 }); } else if (c.needsWater(z)) { b.at(z.x, z.y); b.flat(0.1, 0.1, z.size - 0.1, z.size - 0.1, Y, c.isDry(z.cx, z.cy) ? 0xb0284a : 0x1d5f9a); } }
    for (const pass of [[0.2, 0x06263f, 0x2c2a3a], [0.14, 0x3aa8ff, 0x77738c]]) for (const [i, l] of c.pipes) { const x = i % S, y = i / S | 0, h = pass[0], col = wet.has(i) ? pass[1] : pass[2]; b.at(x, y); b.lathe(0.5, 0.5, [[h * 1.25, Y], [h * 1.25, Y]], 12, col, { top: col }); for (let d = 0; d < 4; d++) if (l & (1 << d)) b.flat(...[[0.5 - h, 0, 0.5 + h, 0.5], [0.5, 0.5 - h, 1, 0.5 + h], [0.5 - h, 0.5, 0.5 + h, 1], [0, 0.5 - h, 0.5, 0.5 + h]][d], Y, col); }
    if (!b.p.length) return; const g = new BufferGeometry(), col = new Float32Array(b.c.length), k = new Color(); for (let i = 0; i < b.c.length; i += 3) { k.setRGB(b.c[i] / 255, b.c[i + 1] / 255, b.c[i + 2] / 255, 'srgb'); col.set([k.r, k.g, k.b], i); } g.setAttribute('position', new BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('color', new BufferAttribute(col, 3)); const m = new Mesh(g, this.mat); m.renderOrder = 10; m.frustumCulled = false; this.pipes.add(m);
  }
  frame(dt, c, show, kind) {
    const water = show && kind === 'pipe'; this.pipes.visible = water; this.g.visible = show = show && !water; if (water) { if (this.pv !== c.layerVersion + ':' + c.waterVersion + ':' + c.waterInfo.wet.size) this.plumb(c); return; } if (!show) return; if (this.v !== c.layerVersion) this.build(c); if (c.speed === 0) dt = 0;
    for (const q of this.trains) {
      const next = () => { const l = c.tubes.get(q.i) || 0, w = [0, 1, 2, 3].filter(d => l & (1 << d)); if (!w.length) return false; const f = w.filter(d => d !== q.from || q.new); q.d = f.length ? pick(f) : w[0]; if (q.new) { q.from = (q.d + 2) & 3; q.new = false; } return true; }; if (q.new && !next()) continue;
      if (q.wait > 0) q.wait -= dt; else { const was = q.t; q.t += dt * 2.4; if (c.metros.has(q.i) && was < 0.5 && q.t >= 0.5) { q.t = 0.5; q.wait = 1.4; } if (q.t >= 1) { const j = c.step(q.i, q.d); if (!c.tubes.has(j)) { q.new = true; continue; } q.t -= 1; q.i = j; q.from = (q.d + 2) & 3; if (!next()) continue; } }
      const w = along(q.from, q.d, q.t, 0); q.m.position.set(q.i % c.size + w[0], 0.06, (q.i / c.size | 0) + w[1]); q.m.rotation.y = w[2];
    }
  }
}
let tr; function trainShape() { if (tr) return tr.clone(); const b = new Builder(); b.flat(-0.09, -0.42, 0.09, 0.42, 0, 0xffffff); for (let i = 0; i < 3; i++) b.flat(-0.07, -0.38 + i * 0.27, 0.07, -0.16 + i * 0.27, 0.001, 0xffd34a); const g = new BufferGeometry(), col = new Float32Array(b.c.length); for (let i = 0; i < col.length; i++) col[i] = Math.pow(b.c[i] / 255, 2.2); g.setAttribute('position', new BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('color', new BufferAttribute(col, 3)); tr = g; return g.clone(); }
