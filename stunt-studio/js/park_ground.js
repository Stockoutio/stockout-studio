// park_ground.js: a small corner of the Stunt Park. ONE ground for the picture and for the wheels, worked out from formulas while the page loads: no data file.
// metres, X forward, Y right, Z up, sea at 0. No DOM, no GL. groundOf() -> { V, N, T, U, piece, names, start, things, floor }
// every height is rounded to 1/1024 m and every normal to 1/16384, so all browsers get the same bits.
const rad = Math.PI / 180, G = 9.81, S = 0.5, TC = 128;                                          // the finest cell; cells in a tile of 64 m
const FAN = 18.5 * rad, q14 = (v) => Math.round(v * 16384) / 16384;                                  // one starts looking 18.5 degrees to the right of the big ramp: gas alone goes straight at the hollow wall
export const PARK = {
  x0: -144, x1: 176, y0: -84, y1: 108, deck: 4.5,
  terrace: { x: -111, y0: -44, y1: 20, h: 7, R: 90, R2: 60, a: 15 },      // low and gentle: nobody is thrown into the air at its edge (label drive, 16:21)
  ramp: { x0: -43, x1: -16, y: -14, half: 8, R: 50, a: 12, side: 32, crest: 5 },
  pool: { a: [-1, -16, 9], b: [13, -17, 9.5], k: 6, bank: 38, bottom: -3, ring: 1.2, ringAt: 10, ringW: 10 },
  hill: { x: 34, h: 3.6, fall: 4, y0: -30, y1: -3, left: 20, right: 26, near: 38 },
  wall: { y: -82, from: -46, r: 45, nx: q14(Math.cos(FAN)), ny: q14(Math.sin(FAN)), far: 135.6, end: 110, H: 34.5, cope: 1.4, low: -4 },
  start: { p: [-116, -14, 11.5], f: [q14(Math.cos(FAN)), q14(Math.sin(FAN)), 0], u: [0, 0, 1], yaw: FAN },
  // everything one can knock over stands on a straight line from the start: degrees from the ramp's line, metres from the start
  pickups: { turn: 30.5, at: 112, step: 2.9, n: 6 }, bricks: { turn: 24.5, at: 175, wide: 14, high: 3.2 }, pins: { turn: -17.5, at: 155, step: 2.05, rows: 4 },
};
const P = PARK, W = P.wall;
W.cy = W.y + W.r; W.cx = Math.round((W.far - W.r - W.cy * W.ny) / W.nx * 1024) / 1024;                 // the middle of the round corner
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = k - Math.abs(a - b); return Math.min(a, b) - (h > 0 ? h * h / (4 * k) : 0); };
const smax = (a, b, k) => k > 1e-6 ? -smin(-a, -b, k) : Math.max(a, b);
const bend = (q, w) => q <= 0 ? 0 : q < w ? q * q / (2 * w) : q - w / 2;                         // a slope that begins softly
const r1024 = (z) => Math.round(z * 1024) / 1024;

// ---- the wall in section, as the big park has it (its sec.py): the bend fades to a small even one over the last metres, so that everybody comes down on the wall again
let SEC = null;
function section() {
  if (SEC) return SEC;
  const H = W.H, top = 12.8, Rt = 71, ang = 90.48 * rad, ein = 0.12, fade = 0.128, NQ = 3000, NC = 45, even = 0.35, q = (i) => i / NQ, I = new Float64Array(NQ + 1), D = new Float64Array(NQ + 1), Z = new Float64Array(NQ + 1), B = new Float64Array(NQ + 1);
  let L = 1.3 * H, bm = 0;
  const turn = (m, t) => { let s = 0, p = 0; for (let i = 0; i <= NQ; i++) { const x = q(i), b = x < t ? Math.min(x / ein, 1) * (m + (1 - m) * clamp((t - x) / fade, 0, 1)) : m; B[i] = b; if (i) s += (b + p) / 2; I[i] = s / NQ; p = b; } };
  for (let r = 0; r < 12; r++) {
    const t = Math.max(1 - top / L, 0.3); let lo = 0, hi = 1, m = 0;
    for (let i = 0; i < 34; i++) { m = (lo + hi) / 2; turn(m, t); if (m * ang / I[NQ] / L > 1 / Rt) hi = m; else lo = m; }
    let d = 0, z = 0, c0 = 1, s0 = 0; for (let i = 1; i <= NQ; i++) { const a = I[i] / I[NQ] * ang, c = Math.cos(a), s = Math.sin(a); d += (c + c0) / 2; z += (s + s0) / 2; D[i] = d / NQ; Z[i] = z / NQ; c0 = c; s0 = s; }
    L = H / Z[NQ];
  }
  for (let i = 0; i <= NQ; i++) bm += B[i] / (NQ + 1);
  const w = new Float64Array(NQ + 1); for (let i = 1; i <= NQ; i++) w[i] = w[i - 1] + (1 - even) * (B[i] + B[i - 1]) / 2 / bm + even;
  const o = { n: NC, d: [], z: [], a: [], t: [], L }; let k = 0;
  for (let j = 0; j < NC; j++) { const g = w[NQ] * j / (NC - 1); while (k < NQ - 1 && w[k + 1] < g) k++; const f = clamp((g - w[k]) / Math.max(w[k + 1] - w[k], 1e-9), 0, 1), at = (A) => A[k] + (A[k + 1] - A[k]) * f; o.d.push(r1024(at(D) * L)); o.z.push(r1024(at(Z) * L)); o.a.push(Math.round(at(I) / I[NQ] * ang * 65536) / 65536); o.t.push((k + f) / NQ * L); }
  return (SEC = o);
}
// ---- the landing hill: every speed meets it as if it had fallen `fall` metres (Hubbard's rule, the big park's own)
let HILL = null;
function hill() {
  if (HILL) return HILL;
  const r = P.ramp, a = r.a * rad, zl = rampZ(r.x1), h = P.hill, o = []; let x = h.x - r.x1, z = h.h, sl = 0, v = 0;
  while (z > -2 && o.length < 1200) {
    if (z > 0.35) { const k = x * Math.tan(a) - (z - zl), v2 = G * x * x / (2 * Math.cos(a) ** 2 * k), vx = Math.sqrt(v2) * Math.cos(a), vy = Math.sqrt(v2) * Math.sin(a) - G * x / vx; v = Math.sqrt(v2); sl = Math.tan(Math.atan2(vy, vx) + Math.asin(Math.min(1, Math.sqrt(2 * G * h.fall) / Math.hypot(vx, vy)))); }
    o.push([r1024(z), v]); x += 0.25; z += 0.25 * sl;
  }
  return (HILL = { x0: h.x, z: o.map((q) => q[0]), v: o.map((q) => q[1]), s0: (o[1][0] - o[0][0]) / 0.25, x1: h.x + 0.25 * (o.length - 1) });
}
function hillX(x) {                                                                              // its height over the deck along the middle; far behind it goes below the deck
  const h = hill(), u = (x - h.x0) / 0.25;
  if (u <= 0) return smin(h.z[0] + h.s0 * (x - h.x0), Math.tan(P.hill.near * rad) * (x - h.x0 + 3.8) + h.z[0], 3);
  const i = Math.min(Math.floor(u), h.z.length - 2), top = h.z[i] + (h.z[i + 1] - h.z[i]) * Math.min(u - i, 1);
  return smin(top, Math.tan(P.hill.near * rad) * (x - h.x0 + 3.8) + h.z[0], 3);
}
function rampZ(x) { const r = P.ramp, u = x - r.x0, a = r.a * rad, s = r.R * Math.sin(a); return u <= 0 ? 0 : u < s ? r.R - Math.sqrt(r.R * r.R - u * u) : r.R * (1 - Math.cos(a)) + (u - s) * Math.tan(a); }
export function poolD(x, y) { const q = P.pool; return smin(Math.hypot(x - q.a[0], y - q.a[1]) - q.a[2], Math.hypot(x - q.b[0], y - q.b[1]) - q.b[2], q.k); }   // the way to the water's edge, below 0 in the water
const TT = (() => { const t = P.terrace, a = t.a * rad, d1 = t.R * Math.sin(a), h1 = t.R * (1 - Math.cos(a)), d2 = t.R2 * Math.sin(a), h2 = t.R2 * (1 - Math.cos(a)), L = (t.h - h1 - h2) / Math.tan(a); return { a, d1, h1, L, all: d1 + L + d2 }; })();
function terrace(x, y) {
  const t = P.terrace, d = Math.hypot(Math.max(0, x - t.x), Math.max(0, t.y0 - y, y - t.y1)); if (d >= TT.all) return 0;
  if (d < TT.d1) return t.h - t.R + Math.sqrt(t.R * t.R - d * d); if (d < TT.d1 + TT.L) return t.h - TT.h1 - (d - TT.d1) * Math.tan(TT.a);
  const e = TT.all - d; return t.R2 - Math.sqrt(t.R2 * t.R2 - e * e);
}
// the ground without the ramp
export function baseZ(x, y) {
  if (x < P.terrace.x + TT.all) return P.deck + terrace(x, y);
  let h = 0; const q = P.hill;
  if (x > 20 && x < hill().x1 + 2 && y > -62 && y < 22) { const w = q.right, a = Math.tan(w * rad), b = Math.tan(q.left * rad); h = Math.max(0, smax(hillX(x) - a * bend(y - q.y1, a * 12) - b * bend(q.y0 - y, b * 16), 0, 1.3)); }
  const D = x < 46 ? poolD(x, y) : 99; if (D > 21) return P.deck + h;
  const p = P.pool, ring = p.ring * (1 - ss((D - p.ringAt) / p.ringW)), top = P.deck + h + ring * (1 - ss(h / 2)), b = D * Math.tan(p.bank * rad);
  return smin(smax(b, p.bottom, 2.5), top, 3);
}
// ... and with it (left of the lip)
export function rampedZ(x, y) {
  const g = baseZ(x, y), r = P.ramp; if (x <= r.x0) return g;
  const z = rampZ(x), q = Math.abs(y - r.y) - r.half, a = Math.tan(r.side * rad), k = ss(q / 3) * ss(z / 0.8), v = Math.max(0, smax(z - a * bend(q, a * r.crest), 0, k)), b = g - P.deck;
  return v <= 0 ? g : P.deck + smax(b, v, 0.6 * ss(Math.min(b, v) / 0.3));
}
export const heightAt = (x, y) => x < P.ramp.x1 ? rampedZ(x, y) : baseZ(x, y);
// how far a place lies behind the wall's foot (below 0: on the floor)
export function behind(x, y) { const a = x - W.cx, b = y - W.cy; if (a > 0 && b * W.nx - a * W.ny < 0) return Math.hypot(a, b) - W.r; return Math.max(a * W.nx + b * W.ny - W.r, x >= W.from ? W.y - y : -99); }
/** how much of the open sea's swell there is at a place: none over the deck, the pool and the hollow wall, all of it from 12 m beside them */
export function openSea(x, y) { const b = behind(x, y), w = x < W.from ? W.y - y : b; return ss(Math.max(y - P.y1, Math.min(Math.max(P.x0 - x, x - P.x1, P.y0 - y, b), Math.max(w - 28, -w, W.from - x))) / 12); }

// ---- triangles as large as the shape allows, without a gap anywhere (right-angled triangles halved where the middle of the long side is off by more than `tol`)
function halves(h, nx, ny, w, tol, force, emit) {
  const T = TC, E = new Float32Array(h.length), num = T * T * 2 - 2, par = num - T * T, at = (tx, ty, x, y) => (ty * T + y) * w + tx * T + x;
  for (const i of force) E[i] = 1e9;
  for (let i = num - 1; i >= 0; i--) {
    let id = i + 2, ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0; if (id & 1) bx = by = cx = T; else ax = ay = cy = T;
    while ((id >>= 1) > 1) { const mx = (ax + bx) >> 1, my = (ay + by) >> 1; if (id & 1) { bx = ax; by = ay; ax = cx; ay = cy; } else { ax = bx; ay = by; bx = cx; by = cy; } cx = mx; cy = my; }
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
    for (let ty = 0; ty < ny; ty++) for (let tx = 0; tx < nx; tx++) {
      const m = at(tx, ty, mx, my); let e = Math.max(E[m], Math.abs((h[at(tx, ty, ax, ay)] + h[at(tx, ty, bx, by)]) / 2 - h[m]));
      if (i < par) e = Math.max(e, E[at(tx, ty, (ax + cx) >> 1, (ay + cy) >> 1)], E[at(tx, ty, (bx + cx) >> 1, (by + cy) >> 1)]);
      E[m] = e;
    }
  }
  const go = (o, ax, ay, bx, by, cx, cy) => { const mx = (ax + bx) >> 1, my = (ay + by) >> 1; if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && E[o + my * w + mx] > tol) { go(o, cx, cy, ax, ay, mx, my); go(o, bx, by, cx, cy, mx, my); } else emit(o + ay * w + ax, o + cy * w + cx, o + by * w + bx); };
  for (let ty = 0; ty < ny; ty++) for (let tx = 0; tx < nx; tx++) { const o = at(tx, ty, 0, 0); go(o, 0, 0, T, T, T, 0); go(o, T, T, 0, 0, 0, T); }
}
/** the wall's section, the line of its foot [x, y, outward x, y, way along it], the lengths of its three parts, the hill, the things */
let INFO = null;
export function groundInfo() {
  if (INFO) return INFO; const rn = (a) => Math.round(a * 16384) / 16384;
  const C = section(), foot = [], turn = Math.PI / 2 + FAN, arc = W.r * turn, sx0 = W.cx + W.r * W.nx, sy0 = W.cy + W.r * W.ny, len = [W.cx - W.from, arc, (W.end - sy0) / W.nx], n0 = Math.ceil(len[0] / 8), n1 = 72, n2 = Math.ceil(len[2] / 8);
  for (let i = 0; i < n0; i++) foot.push([W.from + len[0] * i / n0, W.y, 0, -1, len[0] * i / n0]);
  for (let i = 0; i < n1; i++) { const a = -Math.PI / 2 + turn * i / n1, c = i ? rn(Math.cos(a)) : 0, s = i ? rn(Math.sin(a)) : -1; foot.push([r1024(W.cx + W.r * c), r1024(W.cy + W.r * s), c, s, len[0] + arc * i / n1]); }
  for (let i = 0; i <= n2; i++) { const l = len[2] * i / n2; foot.push([r1024(sx0 - l * W.ny), r1024(sy0 + l * W.nx), W.nx, W.ny, len[0] + arc + l]); }
  const p = P.start.p, d = (sx0 - p[0]) * W.nx + (sy0 - p[1]) * W.ny, x = p[0] + d * W.nx, y = p[1] + d * W.ny;      // where the start's straight line meets the wall
  return (INFO = { section: C, foot, len, hill: hill(), things: things(), ahead: len[0] + arc + (y - sy0) * W.nx - (x - sx0) * W.ny });
}
export function groundOf(tol = 0.0035) {
  const V = [], N = [], U = [], T = [], piece = [], names = ["ground", "ramp back", "wall", "coping", "outside", "ends"], rn = (a) => Math.round(a * 16384) / 16384;
  const add = (x, y, z, nx, ny, nz, u, v) => { V.push(x, y, z); N.push(nx, ny, nz); U.push(u, v); return V.length / 3 - 1; };
  const tri = (a, b, c, k) => {                                                                  // whichever way it is wound, its front looks where its normals look
    const ax = V[3 * a], ay = V[3 * a + 1], az = V[3 * a + 2], ux = V[3 * b] - ax, uy = V[3 * b + 1] - ay, uz = V[3 * b + 2] - az, vx = V[3 * c] - ax, vy = V[3 * c + 1] - ay, vz = V[3 * c + 2] - az, cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-14) return; const s = cx * (N[3 * a] + N[3 * b] + N[3 * c]) + cy * (N[3 * a + 1] + N[3 * b + 1] + N[3 * c + 1]) + cz * (N[3 * a + 2] + N[3 * b + 2] + N[3 * c + 2]); if (s >= 0) T.push(a, b, c); else T.push(a, c, b); piece.push(k);
  };
  // ---- the floor in two halves: the lip is a real edge
  const edge = { left: [], right: [], back: [], lipA: [], lipB: [] };
  const half = (x0, x1, f, lip) => {
    const nx = (x1 - x0) / S / TC, ny = (P.y1 - P.y0) / S / TC, w = nx * TC + 1, n = ny * TC + 1, h = new Float64Array(w * n), force = [], id = new Map();
    for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) { h[j * w + i] = r1024(f(x0 + i * S, P.y0 + j * S)); if ((i % 16 === 0 && j % 16 === 0) || i === lip) force.push(j * w + i); }
    const pt = (k) => {
      let a = id.get(k); if (a !== undefined) return a; const i = k % w, j = (k - i) / w, x = x0 + i * S, y = P.y0 + j * S, e = 0.05, gx = (f(x + e, y) - f(x - e, y)) / (2 * e), gy = (f(x, y + e) - f(x, y - e)) / (2 * e), l = Math.hypot(gx, gy, 1);
      a = add(x, y, h[k], rn(-gx / l), rn(-gy / l), rn(1 / l), x, y); id.set(k, a); if (j === 0) edge.left.push(a); if (j === n - 1) edge.right.push(a); if (x === P.x0) edge.back.push(a); if (i === lip) (x0 === P.x0 ? edge.lipA : edge.lipB).push(a); return a;
    };
    const far = (k) => { const i = k % w, j = (k - i) / w; return behind(x0 + i * S, P.y0 + j * S) > 1; };
    halves(h, nx, ny, w, tol, force, (a, b, c) => { if (far(a) && far(b) && far(c)) return; tri(pt(a), pt(b), pt(c), 0); });
  };
  half(P.x0, P.ramp.x1, rampedZ, (P.ramp.x1 - P.x0) / S); half(P.ramp.x1, P.x1, baseZ, 0);
  const by = (k) => (a, b) => V[3 * a + k] - V[3 * b + k]; for (const k of ["back", "lipA", "lipB"]) edge[k].sort(by(1)); for (const k of ["left", "right"]) edge[k].sort(by(0));
  // ---- the ramp's back
  for (let i = 0; i + 1 < edge.lipA.length; i++) { const q = [edge.lipA[i], edge.lipA[i + 1], edge.lipB[i + 1], edge.lipB[i]]; if (V[3 * q[0] + 2] - V[3 * q[3] + 2] < 1e-3 && V[3 * q[1] + 2] - V[3 * q[2] + 2] < 1e-3) continue; const p = q.map((a) => add(V[3 * a], V[3 * a + 1], V[3 * a + 2], 1, 0, 0, V[3 * a + 1], V[3 * a + 2])); tri(p[0], p[1], p[2], 1); tri(p[0], p[2], p[3], 1); }
  // ---- the outsides down into the sea
  const skirt = (list, nx, ny, k) => { let a = -1, b = -1; for (const v of list) { const x = V[3 * v], y = V[3 * v + 1], u = nx ? y : x, c = add(x, y, V[3 * v + 2], nx, ny, 0, u, V[3 * v + 2]), d = add(x, y, W.low, nx, ny, 0, u, W.low); if (a >= 0) { tri(a, c, d, 5); tri(a, d, b, 5); } a = c; b = d; } };
  skirt(edge.right, 0, 1); skirt(edge.left, 0, -1); skirt(edge.back, -1, 0);
  // ---- the hollow wall: its foot runs along the left side, round the corner and along the far side
  const { section: C, foot } = groundInfo();
  const rows = foot.map((f) => C.d.map((d, j) => add(r1024(f[0] + f[2] * d), r1024(f[1] + f[3] * d), P.deck + C.z[j], rn(-Math.sin(C.a[j]) * f[2]), rn(-Math.sin(C.a[j]) * f[3]), rn(Math.cos(C.a[j])), f[4], C.t[j])));
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < C.n; j++) { const a = rows[i][j], b = rows[i + 1][j], c = rows[i + 1][j + 1], d = rows[i][j + 1]; tri(a, b, c, 2); tri(a, c, d, 2); }
  // its top, 1.4 m wide, its outside down into the sea, its two ends
  const D = C.d[C.n - 1], Z = P.deck + C.z[C.n - 1], O = Math.max(...C.d) + W.cope, L = C.L, band = (f0, f1, q) => { for (let i = 0; i + 1 < foot.length; i++) { const p = [foot[i], foot[i + 1]], v = []; for (const f of p) for (const [d, z, u] of [f0, f1]) v.push(add(r1024(f[0] + f[2] * d), r1024(f[1] + f[3] * d), z, q === 3 ? 0 : f[2], q === 3 ? 0 : f[3], q === 3 ? 1 : 0, f[4], u)); tri(v[0], v[2], v[3], q); tri(v[0], v[3], v[1], q); } };
  band([D, Z, L], [O, Z, L + W.cope], 3); band([O, Z, L + W.cope], [O, W.low, L + W.cope + Z - W.low], 4);
  const last = foot[foot.length - 1];
  for (const [f, nx, ny] of [[foot[0], -1, 0], [last, -W.ny, W.nx]]) { let a = -1, b = -1; const q = C.d.map((d, j) => [d, P.deck + C.z[j]]); q.push([O, Z]); for (const [d, z] of q) { const x = r1024(f[0] + f[2] * d), y = r1024(f[1] + f[3] * d), c = add(x, y, z, nx, ny, 0, d, z), e = add(x, y, W.low, nx, ny, 0, d, W.low); if (a >= 0) { tri(a, c, e, 5); tri(a, e, b, 5); } a = c; b = e; } }
  { const l = (W.end - P.y1 + 0.5) / W.nx, x = last[0] + l * W.ny, y = last[1] - l * W.nx, v = [[last[0], last[1], P.deck], [x, y, P.deck], [x, y, W.low], [last[0], last[1], W.low]].map((c) => add(c[0], c[1], c[2], -W.nx, -W.ny, 0, c[1], c[2])); tri(v[0], v[1], v[2], 5); tri(v[0], v[2], v[3], 5); }   // the little piece of the foot that looks out over the deck's edge
  return { V: Float64Array.from(V), N: Float32Array.from(N), U: Float32Array.from(U), T: Uint32Array.from(T), piece: Uint8Array.from(piece), names, start: P.start, things: things(), info: groundInfo() };
}
// ---- where the things stand: [x, y, z, yaw]
export function things() {
  const pins = [], bricks = [], cars = [], S0 = P.start.p, ray = (t, d, l) => { const a = t * rad, c = Math.cos(a), s = Math.sin(a); return [r1024(S0[0] + d * c - l * s), r1024(S0[1] + d * s + l * c), P.deck, a]; }, p = P.pins, b = P.bricks, c = P.pickups;
  for (let r = 0; r < p.rows; r++) for (let j = 0; j <= r; j++) pins.push(ray(p.turn, p.at + r * p.step * Math.sqrt(3) / 2, (j - r / 2) * p.step));
  const nr = Math.floor(b.high / 0.301), nc = Math.floor(b.wide / 0.606); for (let r = 0; r < nr; r++) { const n = nc + (r & 1); for (let i = 0; i < n; i++) { const q = ray(b.turn, b.at, (i - (n - 1) / 2) * 0.606); q[2] = r1024(P.deck + 0.1505 + r * 0.301); bricks.push(q); } }
  for (let i = 0; i < c.n; i++) { const q = ray(c.turn, c.at + (i - (c.n - 1) / 2) * c.step, 0); q[3] += Math.PI / 2; cars.push(q); }
  return { pins, bricks, cars };
}
