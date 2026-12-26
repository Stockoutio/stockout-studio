// park_paint.js: what is painted on the corner of the Stunt Park, with the big park's own colours and drawings. Worked out while the page loads: no picture file.
// Every colour is kept as the distance to its edge (half a map point = the edge, 1.2 m inside = full), so an edge stays sharp however near one comes.
import { PARK, groundInfo, behind, heightAt, poolD } from './park_ground.js';
export const NAVY = 0, TEAL = 1, AQUA = 2, CORAL = 3, ORANGE = 4, YELLOW = 5, CREAM = 6, PINK = 7;
/** the big park's palette, linear */
export const PALETTE = [[.011, .0176, .0513], [.0038, .1073, .1393], [.0984, .4377, .3925], [.6672, .082, .0402], [.7494, .2186, .0306], [.7926, .4428, .0482], [.7853, .7076, .5543], [.7636, .3323, .3023]];
/** the map: 1536 x 1024 points, 4 to a metre. The floor (x -132..156, y -84..108) lies in its corner, the wall's skin (s along its foot, t up) above it */
export const MAP = { w: 1536, h: 1024, k: 4, floor: [132, 84], wall: [2, 198] };
const A2 = Math.PI * 2, rad = Math.PI / 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x;

/** a smooth line through the points, in even steps (centripetal Catmull-Rom) */
function bez(p, step = .5) {
  const q = [[2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]], ...p, [2 * p[p.length - 1][0] - p[p.length - 2][0], 2 * p[p.length - 1][1] - p[p.length - 2][1]]], o = [];
  for (let i = 1; i < q.length - 2; i++) {
    const [a, b, c, d] = q.slice(i - 1, i + 3), g = (u, v) => Math.max(Math.sqrt(Math.hypot(u[0] - v[0], u[1] - v[1])), 1e-6), t1 = g(a, b), t2 = t1 + g(b, c), t3 = t2 + g(c, d), n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < n + (i === q.length - 3 ? 1 : 0); j++) { const t = t1 + (t2 - t1) * j / n, m = (u, v, ta, tb) => [0, 1].map((k) => ((tb - t) * u[k] + (t - ta) * v[k]) / (tb - ta)), A = m(a, b, 0, t1), B = m(b, c, t1, t2), C = m(c, d, t2, t3), D = m(A, B, 0, t2), E = m(B, C, t1, t3); o.push(m(D, E, t1, t2)); }
  }
  return o;
}
const arcp = (c, r, a0, a1, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; });
const rot = (p, a, c) => { const s = Math.sin(a), k = Math.cos(a); return p.map(([x, y]) => [c[0] + x * k - y * s, c[1] + x * s + y * k]); };

class Brush {
  constructor(k) { this.k = k; this.w = MAP.w * k / 4; this.h = MAP.h * k / 4; this.a = new Uint8Array(this.w * this.h * 4); this.b = new Uint8Array(this.w * this.h * 4); this.on('floor'); }
  on(zone) { [this.ox, this.oy] = MAP[zone]; this.lo = zone === 'wall' ? 784 / 4 * this.k : 0; this.hi = zone === 'wall' ? this.h : 768 / 4 * this.k; return this; }
  /** colour c wherever f(x, y) > 0; f = metres to the shape's edge */
  put(x0, y0, x1, y1, f, c) {
    const { k, w } = this, i0 = Math.max(0, Math.floor((x0 - 1.2 + this.ox) * k)), i1 = Math.min(w, Math.ceil((x1 + 1.2 + this.ox) * k)), j0 = Math.max(this.lo, Math.floor((y0 - 1.2 + this.oy) * k)), j1 = Math.min(this.hi, Math.ceil((y1 + 1.2 + this.oy) * k)), A = c < 4 ? this.a : this.b, m = c & 3;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      let d = f((i + .5) / k - this.ox, (j + .5) / k - this.oy); if (d <= -1.2) continue; const o = (j * w + i) * 4, out = clamp((.5 - d / 2.4) * 255, 0, 255); let under = false;
      for (let q = c + 1; q < 8; q++) { const B = q < 4 ? this.a : this.b, e = o + (q & 3); if (B[e] > 127) under = true; if (B[e] > out) B[e] = out; }      // whatever would lie over it is cut away
      if (under) d += .35; const v = clamp((.5 + d / 2.4) * 255, 0, 255); if (v > A[o + m]) A[o + m] = v;
    }
  }
  disc(c, r, col) { this.put(c[0] - r, c[1] - r, c[0] + r, c[1] + r, (x, y) => r - Math.hypot(x - c[0], y - c[1]), col); }
  ring(c, r, w, col) { this.put(c[0] - r - w, c[1] - r - w, c[0] + r + w, c[1] + r + w, (x, y) => w - Math.abs(Math.hypot(x - c[0], y - c[1]) - r), col); }
  sector(c, r0, r1, a0, a1, col) { const m = (a0 + a1) / 2, half = (a1 - a0) / 2; this.put(c[0] - r1, c[1] - r1, c[0] + r1, c[1] + r1, (x, y) => { const r = Math.hypot(x - c[0], y - c[1]); let a = Math.atan2(y - c[1], x - c[0]) - m; a -= A2 * Math.round(a / A2); return Math.min(r1 - r, r - r0, (half - Math.abs(a)) * r); }, col); }
  /** any polygon */
  poly(p, col) {
    const n = p.length, X = p.map((q) => q[0]), Y = p.map((q) => q[1]);
    this.put(Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y), (x, y) => {
      let d = 1e9, s = -1; for (let i = 0, j = n - 1; i < n; j = i++) { const ex = X[j] - X[i], ey = Y[j] - Y[i], wx = x - X[i], wy = y - Y[i], l = ex * ex + ey * ey, t = l ? clamp((wx * ex + wy * ey) / l, 0, 1) : 0, bx = wx - ex * t, by = wy - ey * t; d = Math.min(d, bx * bx + by * by); const a = y >= Y[i], b = y < Y[j], c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s; }
      return s * Math.sqrt(d); }, col);
  }
  /** a line, w = half its width: a number or [begin, end] */
  line(p, w, col) {
    const W = Array.isArray(w) ? (i) => w[0] + (w[1] - w[0]) * i / (p.length - 1) : () => w;
    for (let i = 0; i + 1 < p.length; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1], ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey || 1, w0 = W(i), w1 = W(i + 1), m = Math.max(w0, w1); this.put(Math.min(ax, bx) - m, Math.min(ay, by) - m, Math.max(ax, bx) + m, Math.max(ay, by) + m, (x, y) => { const t = clamp(((x - ax) * ex + (y - ay) * ey) / l, 0, 1); return w0 + (w1 - w0) * t - Math.hypot(x - ax - ex * t, y - ay - ey * t); }, col); }
  }
  /** straight pieces with square ends and sharp corners */
  bar(a, b, w, col, ext = 0) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1] * w, d[0] * w], e = [d[0] * ext, d[1] * ext]; this.poly([[a[0] + n[0] - e[0], a[1] + n[1] - e[1]], [b[0] + n[0] + e[0], b[1] + n[1] + e[1]], [b[0] - n[0] + e[0], b[1] - n[1] + e[1]], [a[0] - n[0] - e[0], a[1] - n[1] - e[1]]], col); }
  dashes(p, w, col, on, off) { let s = 0; for (let i = 0; i + 1 < p.length; i++) { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); if (s % (on + off) < on) this.bar(p[i], p[i + 1], w, col); s += l; } }
  /** our own letters: strokes of one width; turn = where their feet-to-head line leads, minus a quarter */
  text(s, at, h, col, w = h * .1, turn = 0, space = .28, flip = 1) {
    const L = [...s].map((c) => GL[c] || GL[' ']), adv = L.map((g) => (g[0] + space) * h); let x = -(adv.reduce((a, b) => a + b, 0) - space * h) / 2;
    L.forEach((g, i) => { for (const st of g[1]) { const p = rot(st.map(([u, v]) => [x + u * h, (v - .5) * h * flip]), turn, at); for (let j = 0; j + 1 < p.length; j++) this.bar(p[j], p[j + 1], w, col, w * .75); } x += adv[i]; });
  }
}
// height 1, up; the lines of each letter (the big park's own alphabet)
const O_ = [[.16, .06], [.44, .06], [.54, .16], [.54, .84], [.44, .94], [.16, .94], [.06, .84], [.06, .16], [.16, .06]];
const GL = { 0: [.56, [[[.14, .06], [.42, .06], [.5, .14], [.5, .86], [.42, .94], [.14, .94], [.06, .86], [.06, .14], [.14, .06]]]], 1: [.34, [[[.04, .76], [.2, .94], [.2, .06]]]], 2: [.56, [[[.06, .8], [.14, .94], [.42, .94], [.5, .86], [.5, .62], [.06, .16], [.06, .06], [.5, .06]]]],
  3: [.56, [[[.06, .94], [.5, .94], [.5, .86], [.28, .56], [.42, .52], [.5, .42], [.5, .14], [.42, .06], [.14, .06], [.06, .16]]]], 4: [.6, [[[.4, .06], [.4, .94], [.05, .3], [.56, .3]]]], 6: [.56, [[[.46, .94], [.14, .94], [.06, .8], [.06, .14], [.14, .06], [.42, .06], [.5, .14], [.5, .44], [.42, .52], [.06, .52]]]],
  A: [.62, [[[.04, .06], [.26, .94], [.36, .94], [.58, .06]], [[.12, .32], [.5, .32]]]], K: [.58, [[[.08, .06], [.08, .94]], [[.52, .94], [.1, .48], [.54, .06]]]], N: [.6, [[[.08, .06], [.08, .94], [.52, .06], [.52, .94]]]], P: [.56, [[[.08, .06], [.08, .94], [.42, .94], [.51, .85], [.51, .54], [.42, .44], [.08, .44]]]], O: [.6, [O_]],
  R: [.58, [[[.08, .06], [.08, .94], [.42, .94], [.51, .85], [.51, .58], [.42, .48], [.08, .48]], [[.3, .48], [.53, .06]]]], S: [.56, [[[.5, .84], [.42, .94], [.14, .94], [.06, .85], [.06, .62], [.14, .53], [.42, .47], [.5, .38], [.5, .15], [.42, .06], [.14, .06], [.06, .16]]]], T: [.54, [[[.03, .94], [.51, .94]], [[.27, .94], [.27, .06]]]], U: [.58, [[[.07, .94], [.07, .16], [.17, .06], [.41, .06], [.51, .16], [.51, .94]]]], ' ': [.3, []] };

/** -> { a, b: Uint8Array RGBA (the eight colours' distances), w, h }.  k = 4 points a metre, 2 on phones */
export function paintOf(k = 4) {
  const p = new Brush(k), I = groundInfo(), S0 = PARK.start.p, ray = (t, d, l = 0) => { const a = t * rad, c = Math.cos(a), s = Math.sin(a); return [S0[0] + d * c - l * s, S0[1] + d * s + l * c]; }; let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const { pins, bricks, pickups, ramp, hill, wall } = PARK, G0 = PARK.start.yaw / rad;
  // ================ the floor
  // ---- the wall's foot: a line one sees early
  { const f = I.foot.map((q) => [q[0] - q[2] * 11, q[1] - q[3] * 11]), l = []; for (let i = 0; i + 1 < f.length; i++) { const n = Math.max(1, Math.round(Math.hypot(f[i + 1][0] - f[i][0], f[i + 1][1] - f[i][1]))); for (let j = 0; j < n; j++) l.push([f[i][0] + (f[i + 1][0] - f[i][0]) * j / n, f[i][1] + (f[i + 1][1] - f[i][1]) * j / n]); } p.dashes(l, .35, CREAM, 6, 6); }
  // ---- the sea on the floor: five waves along the open side
  for (let i = 0; i < 5; i++) { const q = .46, x0 = -13 + 46 * q * (i - 2), y0 = 86; p.put(x0 - 11, y0 - 19, x0 + 11, y0 + 19, (x, y) => { const v = (y - y0) / q, e = clamp((40 - Math.abs(v)) / 24, 0, 1) ** .55, u = (x - x0) / q + 1.2 * Math.sin(v * .42 + i); return (17.5 * e - Math.abs(u)) * q; }, TEAL);
    p.put(x0 - 8, y0 - 19, x0 + 8, y0 + 19, (x, y) => { const v = (y - y0) / q, e = clamp((40 - Math.abs(v)) / 24, 0, 1) ** .55, u = (x - x0) / q + 1.2 * Math.sin(v * .42 + i); return (10.5 * e - Math.abs(u)) * q; }, AQUA);
    p.put(x0 - 3, y0 - 19, x0 + 4, y0 + 19, (x, y) => { const v = (y - y0) / q, e = clamp((40 - Math.abs(v)) / 24, 0, 1) ** .55, u = (x - x0) / q + 1.2 * Math.sin(v * .42 + i), w = 3.1 + 1.15 * Math.abs(Math.sin(v * .36 + i * 1.7)); return Math.min(u + 2.2 * e, w * e - u) * q; }, CREAM); }
  // ---- five ribbons run down from the terrace, side by side, and then each to its own toy
  const way = (t, d1, i, col) => { const l = (i - 2) * 2.7, b = bez([ray(G0, -7.5, l), ray(G0, 8, l), ray(G0, 26, l), ray(G0 + (t - G0) * .72, 54, l * .42), ray(t, 80, 0), ray(t, Math.max(86, d1 * .75), 0), ray(t, d1, 0)], 1.2); p.line(b, 1.12, col); let s = 0; for (let j = 1; j + 2 < b.length; j++) { const d = Math.hypot(b[j][0] - b[j - 1][0], b[j][1] - b[j - 1][1]); if (Math.floor((s + d) / 17) > Math.floor(s / 17) && s > 8) { const a = Math.atan2(b[j + 1][1] - b[j][1], b[j + 1][0] - b[j][0]); p.poly(rot([[-1.5, -.8], [-.5, -.8], [.9, 0], [-.5, .8], [-1.5, .8], [-.1, 0]], a, b[j]), col === CREAM ? CORAL : CREAM); } s += d; } };
  way(pins.turn, 88, 0, CORAL); way(0, 73, 1, YELLOW); way(G0, 228, 2, CREAM); way(bricks.turn, bricks.at - 11, 3, TEAL); way(pickups.turn, pickups.at - 14, 4, ORANGE);
  // ---- where one starts: three rings, and the park's name in front of the car
  [CORAL, YELLOW, TEAL].forEach((c, j) => p.ring([S0[0], S0[1]], 11.6 - 1.9 * j, .62, c)); { const a = G0 * rad + Math.PI / 2; p.text('STUNT', ray(G0, 18.6, -19), 5.6, CORAL, .7, a, .24, -1); p.text('PARK', ray(G0, 18.6, 16.6), 5.6, CORAL, .7, a, .24, -1); }
  // ---- the big ramp: red edges, arrows, checks at the lip
  for (const s of [-1, 1]) p.bar([ramp.x0 + 4, ramp.y + s * (ramp.half - .8)], [ramp.x1, ramp.y + s * (ramp.half - .8)], .55, CORAL);
  [CREAM, CREAM, YELLOW, YELLOW, CORAL].forEach((c, i) => { const u = ramp.x0 + 6.4 + 3.7 * i, h = 5; p.poly([[u - 1.6, ramp.y - h], [u, ramp.y - h], [u + 2.7, ramp.y], [u, ramp.y + h], [u - 1.6, ramp.y + h], [u + 1.1, ramp.y]], c); });
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) p.poly([[-18.1 + j, ramp.y - 8 + i], [-17.1 + j, ramp.y - 8 + i], [-17.1 + j, ramp.y - 7 + i], [-18.1 + j, ramp.y - 7 + i]], (i + j) & 1 ? NAVY : YELLOW);
  // ---- the landing hill: red all over, a dark runway on it that says how fast one was
  p.put(32, -44, 116, 8, (x, y) => Math.min(x - 34.6, 113 - x, y + 41.5, 5 - y), CORAL);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const u = 42 + 10 * i, y = -16.5 + s * 16; p.poly([[u - 1.7, y - 3.6], [u, y - 3.6], [u + 2.8, y], [u, y + 3.6], [u - 1.7, y + 3.6], [u + 1.1, y]], CREAM); }
  p.put(32, -27, 117, -6, (x, y) => Math.min(x - 34.6, 115 - x, 9.6 - Math.abs(y + 16.5)), NAVY); for (const s of [-1, 1]) p.bar([34.6, -16.5 + s * 8.7], [115, -16.5 + s * 8.7], .4, CREAM); p.bar([35.3, -26.1], [35.3, -6.9], .7, CREAM);
  for (const v of [140, 160, 180]) { const h = I.hill; let i = 0; while (i < h.v.length - 1 && h.v[i] * 3.6 < v - .5) i++; const x = Math.min(h.x0 + i * .25, 104); for (let m = -3; m <= 3; m++) if (m) p.poly([[x - 2.6, -16.5 + m * 2.3 - .5], [x + 2.6, -16.5 + m * 2.3 - .5], [x + 2.6, -16.5 + m * 2.3 + .5], [x - 2.6, -16.5 + m * 2.3 + .5]], Math.abs(m) < 3 ? CREAM : YELLOW); p.text(String(v), [x + 7.2, -16.5], 5.6, CREAM, .52, -Math.PI / 2 + Math.PI, .28, -1); }
  // ---- the pool: a stone round its edge, tiles down its outer slope, parasols and towels
  { const B = [-24, -48, 38, 14], f = (g, c) => p.put(...B, (x, y) => x < -16 && Math.abs(y - ramp.y) < 15 ? -9 : Math.min(g(poolD(x, y), x, y), 34.2 - x), c), seg = (x, y, o) => { const a = (Math.atan2(y + 16.5, x - 6) / A2 + .5) * 46 + o, u = a - 2 * Math.floor(a / 2); return (.5 - Math.abs(u - .5)) * 4.2; };
    f((d) => Math.min(d - 9, 19.4 - d), AQUA); f((d, x, y) => Math.min(d - 13.2, 15 - d, seg(x, y, 0)), CREAM); f((d, x, y) => Math.min(d - 15, 16.8 - d, seg(x, y, 1)), TEAL); f((d) => .45 - Math.abs(d - 19.2), CREAM); f((d) => 1.3 - Math.abs(d - 10.4), CREAM); }
  for (const [x, y, r, a, b, t] of [[-17, -59, 5.2, CORAL, CREAM, .2], [27, 12, 4.4, YELLOW, CREAM, .5], [28, -45, 4.6, AQUA, CREAM, .1], [-30, 21, 0, CORAL, CREAM, 0]]) { for (let i = 0; i < 12 && r; i++) p.sector([x, y], 0, r, t + A2 * i / 12, t + A2 * (i + 1) / 12, i & 1 ? a : b); if (r) p.disc([x, y], .5, NAVY); }
  for (const [x, y, t, a, b] of [[-7, -58, .3, TEAL, YELLOW], [4, -63, -.25, CORAL, PINK], [34, 10, .5, TEAL, CREAM]]) { p.poly(rot([[-3.4, -1.7], [3.4, -1.7], [3.4, 1.7], [-3.4, 1.7]], t, [x, y]), a); for (const q of [-2.6, -1.5, 1.5, 2.6]) p.poly(rot([[q - .27, -1.7], [q + .27, -1.7], [q + .27, 1.7], [q - .27, 1.7]], t, [x, y]), b); }
  // ---- the bowling lane, the parking places, the target behind the bricks
  { const t = pins.turn, a = 88, b = pins.at + 7.6; p.bar(ray(t, a), ray(t, b), 4.1, CORAL); p.bar(ray(t, a), ray(t, b), 3.5, CREAM); for (let i = -2; i <= 2; i++) { const u = a + 27 - Math.abs(i) * 3, l = i * 1.25; p.poly([ray(t, u, l - .42), ray(t, u + 2.6, l), ray(t, u, l + .42)], CORAL); } for (let i = -3; i <= 3; i++) if (i) p.disc(ray(t, a + 9, i * .85), .24, NAVY); p.bar(ray(t, a + 1.2, -3.5), ray(t, a + 1.2, 3.5), .32, NAVY); for (const q of I.things.pins) p.disc(q, .5, TEAL); }
  { const t = pickups.turn, n = pickups.n, s = pickups.step; for (let i = 0; i <= n; i++) { const u = pickups.at + (i - n / 2) * s; p.bar(ray(t, u, -3.4), ray(t, u, 3.4), .13, CREAM); } p.bar(ray(t, pickups.at - n / 2 * s - .13, 3.4), ray(t, pickups.at + n / 2 * s + .13, 3.4), .13, CREAM); }
  { const c = ray(bricks.turn, bricks.at); [CORAL, CREAM, CORAL, CREAM].forEach((q, i) => p.disc(c, 10.4 - 2.5 * i, q)); }
  // ---- slices of fruit, and a record that asks for doughnuts
  for (const [x, y, q, a, c, t] of [[-32, -68, 9, ORANGE, CREAM, .3], [-78, 88, 8, CORAL, PINK, .9], [116, 14, 8, AQUA, CREAM, .1], [-62, -68, 7.5, YELLOW, CREAM, .2]]) { p.disc([x, y], q, a); p.disc([x, y], q * .9, c); for (let m = 0; m < 9; m++) { const b0 = t + A2 * (m + .08) / 9, b1 = t + A2 * (m + .92) / 9, mid = (b0 + b1) / 2; p.sector([x + q * .13 * Math.cos(mid), y + q * .13 * Math.sin(mid)], 0, q * .70, mid - (b1 - b0) * .5, mid + (b1 - b0) * .5, a); } }
  { const c = [90, 71]; p.disc(c, 17.6, CREAM); p.disc(c, 17.1, NAVY); for (let r = 8.1; r < 16.6; r += 1.05) p.ring(c, r, .12, TEAL); for (const t0 of [.55, .55 + Math.PI]) for (const r of [9.5, 11.4, 13.3, 15.2]) p.line(arcp(c, r - .4, t0 - .3, t0 + .3, 14), .44, TEAL); p.disc(c, 6.9, CREAM); p.disc(c, 6.4, CORAL); p.ring(c, 5.4, .24, YELLOW); p.disc(c, 1.1, CREAM); p.disc(c, .5, NAVY); for (let i = 0; i < 4; i++) { const t0 = i * A2 / 4 + .2, q = arcp(c, 19.4, t0, t0 + .62, 14), e = q[14], a = t0 + .62 + Math.PI / 2; p.line(q, .42, YELLOW); p.poly(rot([[1.9, 0], [-.2, 1.15], [-.2, -1.15]], a, e), YELLOW); } }
  // ================ the wall: s along its foot, t up its skin
  p.on('wall'); const top = I.section.L, L = I.foot[I.foot.length - 1][4], c0 = I.len[0], c1 = I.len[0] + I.len[1], mid = (c0 + c1) / 2, hAt = (h) => { const C = I.section; let j = 0; while (j < C.n - 2 && C.z[j + 1] < h) j++; return C.t[j] + (C.t[j + 1] - C.t[j]) * (h - C.z[j]) / (C.z[j + 1] - C.z[j]); };
  const stripes = (s0, s1, f) => [CORAL, YELLOW, AQUA].forEach((c, j) => { const l = []; for (let s = s0; s <= s1; s += 4) l.push([s, f(s) + (1 - j) * 3.5]); p.line(l, 1.35, c); }), ruler = (s, col) => { for (let h = 5; h <= 30; h += 5) { const t = hAt(h), l = h % 10 ? 3.6 : 7; p.bar([s, t], [s + l, t], .22, col); if (h % 10 === 0) p.text(String(h), [s + l + 4.4, t], 4.6, col, .5); } };
  stripes(-4, 124, (s) => 33 + 7.5 * Math.sin((s - 40) / 200 * A2)); stripes(270, 301, (s) => 34 + 4 * Math.sin((s - 262) / 60 * A2)); stripes(364, L + 4, (s) => 31 + 5 * Math.sin((s - 350) / 80 * A2)); for (const s of [14, 82, 282]) ruler(s, NAVY);
  { // the round corner: the sun comes up
    const c = [mid, 2], z = .74, n = 26; for (let i = 0; i < n; i++) { const a0 = Math.PI * (i + .1) / n, a1 = Math.PI * (i + .9) / n, m = (a0 + a1) / 2, r = (93 - 7 * (i % 2)) * z, col = [CORAL, YELLOW, ORANGE][i % 3]; p.sector(c, (33 + (i % 2) * 5) * z, r, a0, a1, col); p.disc([c[0] + r * Math.cos(m), c[1] + r * Math.sin(m)], r * (a1 - a0) / 2, col); }
    p.disc(c, 29.5 * z, CREAM); p.disc(c, 27.5 * z, YELLOW); p.disc(c, 21 * z, ORANGE); p.disc(c, 14 * z, CORAL);
    for (const [dx, y, r] of [[-44, 9, .8], [45, 12, .95], [-57, 18, .6]]) { const x = c[0] + dx; for (const [u, v, q] of [[-13, 0, 5], [-6, 3, 6.5], [3, 4.5, 7.5], [11, 1.5, 6], [17, -1, 4]]) p.disc([x + u * r, y + v * r], q * r, CREAM); p.poly([[x - 18 * r, y - 5 * r], [x + 21 * r, y - 5 * r], [x + 21 * r, y], [x - 18 * r, y]], CREAM); }
  }
  { // straight ahead of the start: a bird on one leg
    const c = I.ahead, z = .62, O = (q) => q.map(([x, y]) => [c + x * z, y * z + .5]), l = (q, w, col) => p.line(bez(O(q), .8), Array.isArray(w) ? w.map((v) => v * z) : w * z, col);
    for (const [x, y, r] of [[-36, 30, 9], [33, 60, 6.5], [38, 24, 7.5]]) { for (let q = 0; q < 5; q++) { const a = A2 * q / 5 + .5; p.poly(bez(O([[x, y], [x + r * Math.cos(a - .35), y + r * Math.sin(a - .35)], [x + 1.35 * r * Math.cos(a), y + 1.35 * r * Math.sin(a)], [x + r * Math.cos(a + .35), y + r * Math.sin(a + .35)], [x, y]]), .8), x > 0 ? AQUA : TEAL); } p.disc(O([[x, y]])[0], r * .28 * z, YELLOW); }
    l([[6, 0], [6.5, 14], [5, 27]], .85, CORAL); l([[-1, 27], [-9, 20], [-4, 13], [4, 16]], .8, CORAL); l([[6, .8], [1, .5]], .8, CORAL); l([[6, .8], [11, .5]], .8, CORAL);
    p.poly(bez(O([[-17, 38], [-9, 47], [3, 48.5], [14, 44], [24, 45], [17, 36], [7, 28], [-6, 27.5], [-15, 32], [-17, 38]]), .8), PINK); for (let j = 0; j < 4; j++) l([[-4 + 5 * j, 40 - 1.2 * j], [4 + 5 * j, 37 - 1.6 * j], [10 + 4.4 * j, 38.5 - j]], .8, CORAL);
    l([[-12, 39], [-20, 47], [-17, 57], [-9, 62], [-8, 69], [-14, 73]], [4.4, 2.5], PINK); p.disc(O([[-14, 72.4]])[0], 3.7 * z, PINK); p.poly(bez(O([[-16.4, 74.4], [-22, 73.2], [-24.6, 68], [-23.4, 65.2], [-20.6, 68.4], [-16, 69.6]]), .6), CREAM); p.poly(bez(O([[-23.2, 71.2], [-24.6, 68], [-23.4, 65.2], [-21.6, 67.4]]), .5), NAVY); p.disc(O([[-14.3, 73.2]])[0], .95 * z, CREAM); p.disc(O([[-14.4, 73.2]])[0], .55 * z, NAVY);
  }
  return { a: p.a, b: p.b, w: p.w, h: p.h };
}

/** tyres' black (r), where everybody drives (g), what the wind brings (b), how open the sky is (a): the same map, half as fine */
export function wearOf(k = 2) {
  const w = MAP.w * k / 4, h = MAP.h * k / 4, o = new Uint8Array(w * h * 4), I = groundInfo(), S0 = PARK.start.p, ray = (t, d, l = 0) => { const a = t * rad, c = Math.cos(a), s = Math.sin(a); return [S0[0] + d * c - l * s, S0[1] + d * s + l * c]; }; const WAYS = [0, PARK.start.yaw / rad, PARK.bricks.turn, PARK.pickups.turn, PARK.pins.turn]; let seed = 91; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // how much of the sky one sees from the floor: sixteen ways round, on a grid of 4 m
  const X0 = -MAP.floor[0], Y0 = -MAP.floor[1], g = 4, nx = 73, ny = 49, H = new Float32Array(nx * ny), C = I.section, wallH = (d) => { let j = 0; while (j < C.n - 2 && C.d[j + 1] < d) j++; return d > I.section.d[C.n - 1] - .5 ? C.z[C.n - 1] : C.z[j] + (C.z[j + 1] - C.z[j]) * clamp((d - C.d[j]) / Math.max(C.d[j + 1] - C.d[j], 1e-6), 0, 1); }, hgt = (x, y) => { const b = behind(x, y); return b > 0 ? PARK.deck + (b < 40 ? wallH(b) : -9) : x < PARK.x0 || y > PARK.y1 || y < PARK.y0 ? 0 : heightAt(x, y); }, O = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = X0 + i * g, y = Y0 + j * g, z = Math.max(behind(x, y) > 0 ? PARK.deck : hgt(x, y), 0) + .3; let s = 0; for (let a = 0; a < 16; a++) { const c = Math.cos(a * A2 / 16), q = Math.sin(a * A2 / 16); let m = 0; for (const d of [2.5, 5, 9, 14, 20, 28, 38, 52]) m = Math.max(m, (hgt(x + c * d, y + q * d) - z) / d); s += 1 / (1 + m * m); } O[j * nx + i] = s / 16; }
  const rub = new Float32Array(w * h), pol = new Float32Array(w * h), mark = (p, r, v, F = rub, oy = MAP.floor[1], ox = MAP.floor[0]) => { for (let q = 0; q + 1 < p.length; q++) { const [ax, ay] = p[q], [bx, by] = p[q + 1], ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey || 1, m = r * 2.6 + .5; for (let j = Math.max(0, Math.floor((Math.min(ay, by) - m + oy) * k)); j < Math.min(h, (Math.max(ay, by) + m + oy) * k); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - m + ox) * k)); i < Math.min(w, (Math.max(ax, bx) + m + ox) * k); i++) { const x = (i + .5) / k - ox, y = (j + .5) / k - oy, t = clamp(((x - ax) * ex + (y - ay) * ey) / l, 0, 1), d = Math.hypot(x - ax - ex * t, y - ay - ey * t) / r, a = v * Math.exp(-d * d); const e = j * w + i; F[e] = 1 - (1 - F[e]) * (1 - a / Math.max(1, Math.sqrt(l) * k * .5)) ** 1; if (F[e] < a) F[e] = a; } } };
  const two = (p, v) => { for (const s of [-.75, .75]) mark(p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / l * s, q[1] + (b[0] - a[0]) / l * s]; }), .34, v); };
  for (const t of WAYS) for (let i = 0; i < 3; i++) { const l = (R() - .5) * 5, a = 1 + 6 * R(); two([ray(WAYS[1], a, l), ray(WAYS[1], a + 12 + 20 * R(), l)], .75); two(bez([ray(t, 80 + 30 * R(), l), ray(t + (R() - .5) * 3, 130, l), ray(t + (R() - .5) * 9, 170 + 30 * R(), l)], 2), .42); }
  for (const [x, y, r, n] of [[90, 71, 10, 3.2], [90, 71, 13.5, 1.6], [112, -40, 12, 1.2], [20, 40, 9, 1.4], [-54, 54, 7, 1.3], [-40, -52, 9, 1.3], [118, 30, 14, .8], [70, 22, 16, .7], [-120, 6, 7, 1.6]]) two(Array.from({ length: Math.ceil(n * 26) }, (_, i) => { const a = i / 26 * A2 + x, q = r * (1 + .05 * Math.sin(a * .7)); return [x + q * Math.cos(a) + i * .02, y + q * Math.sin(a) - i * .015]; }), .8);
  for (let i = 0; i < 16; i++) { const x = -30 + 150 * R(), y = -60 + 150 * R(), a = R() * 7, b = a + (R() - .5) * 1.6, l = 14 + 22 * R(); if (behind(x, y) > -16) continue; two(bez([[x, y], [x + l * .5 * Math.cos(a), y + l * .5 * Math.sin(a)], [x + l * .5 * (Math.cos(a) + Math.cos(b)), y + l * .5 * (Math.sin(a) + Math.sin(b))]], 2), .3 + .4 * R()); }
  for (const t of WAYS) mark([ray(t, 18), ray(t, 200)], 3.4, .5, pol); for (let i = 0; i < 26; i++) { const s = 8 + 358 * R(), t = 26 + 20 * R(), d = (R() - .5) * 14; for (const q of [-.75, .75]) mark([[s + q, 1], [s + q + d * .4, t * .55], [s + q + d, t]], .3, .2 + .45 * R(), rub, MAP.wall[1], MAP.wall[0]); }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const e = j * w + i, x = (i + .5) / k + X0, y = (j + .5) / k + Y0, q = 4 * e; let a = 1; if (y < Y0 + 192 && x < X0 + 288) { const u = clamp((x - X0) / g, 0, nx - 1.001), v = clamp((y - Y0) / g, 0, ny - 1.001), i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0, r = j0 * nx + i0; a = (O[r] * (1 - fu) + O[r + 1] * fu) * (1 - fv) + (O[r + nx] * (1 - fu) + O[r + nx + 1] * fu) * fv; } o[q] = 255 * rub[e]; o[q + 1] = 255 * pol[e]; o[q + 2] = 255 * clamp((1 - a) * 1.5, 0, 1); o[q + 3] = 255 * a; }
  return { o, w, h };
}
