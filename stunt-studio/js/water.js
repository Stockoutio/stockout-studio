// Stunt Studio, made by Stockout Studio
// water.js: real water where the car falls into the sea. Nobody draws a crown or a column here: a body pushes water about, and what flies up is what
// the water does. Two parts that are one water:
//   the box   lumps of water in a grid of cells (FLIP: speeds from lumps to cells, a pressure that keeps the water as much as it is, speeds back),
//             the car as a moving body in it, the open sea behind its walls and its floor;
//   the waves a square of sea round it in which every wave runs at its own pace (deep water, solved exactly by a Fourier transform). The box's
//             surface drives them, and whatever falls back into them gives them its volume and its push.
// It sleeps until a car is about to hit the sea, then it runs 120 steps a second for about ten seconds, the same way at every picture rate.
//   const w = addWater(g)  puts it into the picture (gfx.js, g.add): it finds the hit in the frame by itself and follows the car. That is all a game needs.
// or by hand:  const w = createWater(gl, {quality: 0..4});  w.hit({at, vel, size}); w.body(pose, vel); w.step(dt); w.draw(o).
// Axes: metres, X forward, Y right, Z up; the sea lies at z = 0 (option sea).
import { HEAD, TRI } from './gfx_gl.js';
import * as G from './water_glsl.js';

/** the steps: size of a cell, lumps (a texture of w x h), balls drawn for a lump, fine drops, cells of the waves, rounds of the pressure, steps a tick when the car is fast, size of the skin's picture, strips of the mesh, slow: 1 = 60 steps a second instead of 120;
 *  fat: how much wider and thicker the cells take the car, so that the water gets the energy the car brings (9.8 MJ at 114 m/s) and no more, tear: how wide the speeds of the torn water are spread (both measured against a detailed simulation) */
const STEPS = [
  { h: .667, lumps: [192, 160], deep: [20, 20, 13, 17], flat: [40, 18, 5, 9], balls: 4, fine: [128, 96], waves: 128, rounds: 12, apart: 6, fast: 2, skin: 1, mesh: 110, px: 6, slow: 1, fat: 1.3, tear: .8 },
  { h: .6, lumps: [256, 192], deep: [22, 22, 14, 20], flat: [46, 20, 5.4, 10], balls: 4, fine: [128, 128], waves: 256, rounds: 14, apart: 6, fast: 2, skin: 1, mesh: 140, px: 8, fat: 1.3, tear: .85 },
  { h: .571, lumps: [288, 256], balls: 4, fine: [256, 192], waves: 256, rounds: 18, apart: 8, fast: 2, skin: 1, mesh: 180, px: 9, fat: 1.31, tear: 1 },
  { h: .5, lumps: [352, 352], balls: 3, fine: [256, 384], waves: 256, rounds: 24, apart: 8, fast: 2, skin: 1, mesh: 220, px: 11, fat: 1.29, tear: 1 },
  { h: .4, lumps: [512, 512], balls: 4, fine: [512, 512], waves: 512, rounds: 30, apart: 10, fast: 2, skin: 1, mesh: 260, px: 14, fat: 1.31, tear: 1 },
];
/** the two boxes: long, wide, how deep, how high; a steep hit and a flat one */
const BOXES = { deep: [24, 24, 16, 24], flat: [56, 24, 6, 11] };
const TICK = 1 / 120, LONG = 9.5, SQUARE = 150;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const turn = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };

export function createWater(gl, { quality = 3, sea = 0 } = {}) {
  const S = STEPS[Math.max(0, Math.min(STEPS.length - 1, quality))], big = gl.getExtension('EXT_color_buffer_float'), blend32 = big && gl.getExtension('EXT_float_blend'), lin32 = gl.getExtension('OES_texture_float_linear'); if (!big && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const F16 = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], F32 = big ? [gl.RGBA32F, gl.RGBA, gl.FLOAT] : F16, R32 = big ? [gl.R32F, gl.RED, gl.FLOAT] : [gl.R16F, gl.RED, gl.HALF_FLOAT], C32 = big ? [gl.RG32F, gl.RG, gl.FLOAT] : [gl.RG16F, gl.RG, gl.HALF_FLOAT], SUM = blend32 ? F32 : F16, R16 = [gl.R16F, gl.RED, gl.HALF_FLOAT];

  // ---------------------------------------------------------------- small helpers: one bag of values, every program takes from it what it knows
  const U = {}, P = {}, none = gl.createVertexArray(), mine = new Set(), fbs = new Set();
  const TWO = (w, h, fmt, filter = gl.NEAREST, data = null) => { const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt[0], w, h); if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, fmt[1], fmt[2], data); for (const [k, v] of [[gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); mine.add(tex); return { tex, target: gl.TEXTURE_2D, w, h }; };
  const INTO = (cols, z) => { const fb = gl.createFramebuffer(); fbs.add(fb); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); cols.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.tex, 0)); if (z) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); gl.drawBuffers(cols.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return { fb, w: cols[0].w, h: cols[0].h }; };
  const make = (name, vs, fs) => { const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([k, src]) => { const s = gl.createShader(k); gl.shaderSource(s, HEAD + src); gl.compileShader(s); gl.attachShader(p, s); return s; }); gl.linkProgram(p); P[name] = { p, sh, name, list: null }; };
  function ready(pr) {
    if (pr.list) return; if (!gl.getProgramParameter(pr.p, gl.LINK_STATUS)) throw new Error('water shader ' + pr.name + ': ' + pr.sh.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(pr.p));
    pr.list = []; let unit = 0; gl.useProgram(pr.p); const n = gl.getProgramParameter(pr.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(pr.p, i), loc = gl.getUniformLocation(pr.p, a.name), name = a.name.replace(/\[0\]$/, ''), tx = a.type === gl.SAMPLER_2D; if (name === 'ONE') { gl.uniform1i(loc, 1); continue; } if (tx) gl.uniform1i(loc, unit); pr.list.push({ name, loc, type: a.type, unit: tx ? unit++ : -1 }); }
  }
  function use(pr) {
    ready(pr); gl.useProgram(pr.p);
    for (const e of pr.list) {
      const v = U[e.name]; if (v === undefined || v === null) continue;
      switch (e.type) {
        case gl.FLOAT: gl.uniform1f(e.loc, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(e.loc, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(e.loc, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(e.loc, v); break;
        case gl.INT: gl.uniform1i(e.loc, v); break; case gl.INT_VEC2: gl.uniform2iv(e.loc, v); break; case gl.INT_VEC4: gl.uniform4iv(e.loc, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(e.loc, false, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(e.loc, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + e.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex);
      }
    }
  }
  const go = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, w || t.w, h || t.h); }, tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const pass = (pr, t, w, h) => { go(t, w, h); use(pr); tri(); };

  for (const [n, v, f] of [['p2g', G.V_P2G, G.F_P2G], ['norm', TRI, G.F_NORM], ['coef', TRI, G.F_COEF], ['iter', TRI, G.F_ITER], ['iter2', TRI, G.F_ITER2], ['apart', TRI, G.F_APART], ['proj', TRI, G.F_PROJ], ['move', TRI, G.F_MOVE], ['seed', TRI, G.F_SEED], ['fine', TRI, G.F_FINE], ['top', TRI, G.F_TOP], ['drop', G.V_DROP, G.F_DROP], ['couple', TRI, G.F_COUPLE], ['fft', TRI, G.F_FFT], ['prop', TRI, G.F_PROP], ['wave', TRI, G.F_WAVE],
    ['mesh', G.V_MESH, G.F_MESH], ['ball', G.V_BALL, G.F_BALL], ['thick', G.V_BALL, G.F_THICK], ['smooth', TRI, G.F_SMOOTH], ['waterz', TRI, G.F_WATERZ], ['skin', TRI, G.F_SKIN], ['fined', G.V_FINE, G.F_FINED], ['spray', G.V_SPRAY, G.F_SPRAY], ['feel', TRI, G.F_FEEL]]) make(n, v, f);

  // ---------------------------------------------------------------- the two boxes: cells, how they lie in the picture, and the calm water in them
  const [PW, PH] = S.lumps, NL = PW * PH, [FW, FH] = S.fine, NW = S.waves;
  function shape([lx, ly, down, up]) {
    const h = S.h, n = [Math.round(lx / h), Math.round(ly / h), Math.round((down + up) / h)], lo = [-n[0] * h / 2, -n[1] * h / 2, -Math.round(down / h) * h], row = Math.max(1, Math.round(Math.sqrt(n[2] * n[1] / n[0]))), rows = Math.ceil(n[2] / row);
    return { n, lo, row, w: n[0] * row, h: n[1] * rows, half: [lx / 2, ly / 2], seed: null };
  }
  const B = { deep: shape(S.deep || BOXES.deep), flat: shape(S.flat || BOXES.flat) }, AW = Math.max(B.deep.w, B.flat.w), AH = Math.max(B.deep.h, B.flat.h);
  /** calm water: many small lumps where the car will come and near the surface, one to a cell far away; together exactly full */
  function calm(b, flat) {
    const [nx, ny, nz] = b.n, h = S.h, [lx, ly, lz] = b.lo, d = new Float32Array(NL * 4), kz = Math.round(-lz / h), near = new Uint8Array(nx * ny * kz); let s = 12345, a = 0, c = 0, o = 0; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let k = 1; k < kz; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const x = lx + (i + .5) * h, y = ly + (j + .5) * h, z = lz + (k + .5) * h, q = x * x + y * y, n = flat ? Math.abs(y) < 4.6 && z > -3.4 : q < 21 || (z > -1.1 && q < 81); near[(k * ny + j) * nx + i] = n ? 1 : 0; n ? a++ : c++; }
    const room = NL * .9, far = Math.min(1, room * .8 / c), many = Math.max(1, Math.min(8, Math.floor((room - c * far) / a)));
    for (let k = 1; k < kz; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const n = near[(k * ny + j) * nx + i], m = n ? many : 1, w = 1 / m / (n ? 1 : far), sp = n ? .96 : .5; if (!n && far < 1 && r() > far) continue; const u = r(), v = r(), t = r();
      for (let q = 0; q < m && o < NL; q++, o++) { d[o * 4] = lx + (i + .5 + ((u + q * .8191725) % 1 - .5) * sp) * h; d[o * 4 + 1] = ly + (j + .5 + ((v + q * .6710436) % 1 - .5) * sp) * h; d[o * 4 + 2] = lz + (k + .5 + ((t + q * .5497005) % 1 - .5) * sp) * h; d[o * 4 + 3] = w; } }
    return d;
  }
  const seeds = (k) => { const b = B[k]; if (!b.tex) b.tex = TWO(PW, PH, [gl.RGBA32F, gl.RGBA, gl.FLOAT], gl.NEAREST, calm(b, k === 'flat')); return b.tex; }, idle = window.requestIdleCallback || ((f) => setTimeout(f, 50)); let gone = false; for (const k of ['deep', 'flat']) idle(() => { if (!gone) seeds(k); });      // made in quiet moments, one after the other

  const pair = (w, h, fmts, filter) => [0, 1].map(() => { const t = fmts.map((f) => TWO(w, h, f, filter)); return { t, f: INTO(t) }; });
  const LU = pair(PW, PH, [F32, F32]), FI = pair(FW, FH, [F32, F32]);
  const g0 = TWO(AW, AH, SUM), g1 = TWO(AW, AH, SUM), gf = INTO([g0, g1]), us = TWO(AW, AH, F32), fo = TWO(AW, AH, F16), uf = INTO([us, fo]), c0 = TWO(AW, AH, F32), c1 = TWO(AW, AH, F32), c2 = TWO(AW, AH, F16), cf = INTO([c0, c1, c2]), dx = TWO(AW, AH, F16, gl.LINEAR), xf = INTO([dx]), un = TWO(AW, AH, F16, gl.LINEAR), dl = TWO(AW, AH, F16, gl.LINEAR), nf = INTO([un, dl]);
  const pr = [0, 1, 2].map(() => { const t = TWO(AW, AH, R32); return { t, f: INTO([t]) }; }), pr2 = [0, 1, 2].map(() => { const t = TWO(AW, AH, R16); return { t, f: INTO([t]) }; }), TW = S.h > .7 ? 64 : 112, top = TWO(TW, TW, F16, gl.LINEAR), tf = INTO([top]);
  const st = [0, 1].map(() => { const t = TWO(NW, NW, C32); return { t, f: INTO([t]) }; }), wv = [0, 1].map(() => { const t = TWO(NW, NW, F16, gl.LINEAR); return { t, f: INTO([t]) }; }), dep = TWO(NW, NW, F16), df = INTO([dep]);
  const clear = (t, v = [0, 0, 0, 0], n = 1) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); for (let i = 0; i < n; i++) gl.clearBufferfv(gl.COLOR, i, v); };

  // ---------------------------------------------------------------- what is going on
  const W = { on: false, live: false, t: 0, age: 0, tick: 0, O: [0, 0, 0], c: 1, s: 0, b: B.deep, kind: 'deep', lu: 0, fi: 0, st: 0, wv: 0, p: 0, dt0: TICK, left: 0, fresh: 0, dropT: 0, shown: 0, last: 0, grip: 1, nose: .95, fat: [1, 1, 1], light: .3, tear: S.tear, T: S.slow ? 2 * TICK : TICK, steady: false };      // grip: how much of the car's push the water takes; nose: how much narrower the end is that goes first; T: seconds of a tick
  const car = { there: false, a: { p: [0, 0, 0], q: [0, 0, 0, 1] }, b: { p: [0, 0, 0], q: [0, 0, 0, 1] }, v: [0, 0, 0], w: [0, 0, 0], o: [0, 0, 0], half: [2.28, .98, .5], seat: [0, 0, .6], box: null };
  const toL = (p) => { const x = p[0] - W.O[0], y = p[1] - W.O[1]; return [W.c * x + W.s * y, W.c * y - W.s * x, p[2] - W.O[2]]; }, dirL = (v) => [W.c * v[0] + W.s * v[1], W.c * v[1] - W.s * v[0], v[2]];
  U.uAp = [1 / AW, 1 / AH]; U.uH = S.h; U.uPW = PW; U.uFW = FW; U.uMv = [.02, .012, .5, .3]; U.uSh = [0, .5, 4]; U.uLean = [0, 0, 0, 0]; U.uFk = [.05, 1, 0, 0]; U.uDr = [0, 0, SQUARE / NW, 0]; U.uPr = [NW, SQUARE, 0, 0]; U.uF = [NW, 1, 0, -1]; U.uBox = [12, 12, 1, SQUARE]; U.uN = [1, 1, 1, 1]; U.uCo = 0; U.uCh = car.half; U.uCc = [0, 0, 0]; U.uCv = [0, 0, 0]; U.uCw = [0, 0, 0]; U.uCe = [0, 0, 0]; U.uCt = 0; U.uCr = new Float32Array(9); U.uJoin = 1; U.uTick = 0;
  U.uSm = [0, 0, 0, 0]; U.uDir = [1, 0]; U.uMs = [S.mesh, 13, 0, 0]; U.uBl = [S.balls, 1, Math.max(1, Math.round(NL / 32768)), 0]; U.uL = new Float32Array(16); U.uZr = [0, 0, 0, 0]; U.uScr = [1, 0, 0, 0]; U.uSk = [0, 0, 0, 0]; U.uZ2 = [0, 0, 0, 0]; U.uSig = [.5, .17, .13]; U.uLi = new Float32Array(9); U.uEl = [0, 0, 0]; U.uWo = [0, 0, 1, 0]; U.uRes2 = [1, 1];

  /** the box round the place of the hit, full of calm water */
  function hit({ at, vel, size }) {
    const v = Math.hypot(...vel) || 1, flatV = Math.hypot(vel[0], vel[1]), kind = -vel[2] / v < .42 ? 'flat' : 'deep', b = B[kind], dir = flatV > .5 ? [vel[0] / flatV, vel[1] / flatV] : [1, 0], tan = flatV / Math.max(-vel[2], .1), far = kind === 'flat' ? b.half[0] - 9 : Math.min(tan * 5, 6);
    W.kind = kind; W.b = b; W.O = [at[0] + dir[0] * far, at[1] + dir[1] * far, sea]; W.c = dir[0]; W.s = dir[1]; W.on = W.live = true; W.t = 1; W.age = 0; W.tick = 0; W.left = 0; W.fresh = 1; W.dropT = 1; W.shown = 0; if (size) for (let i = 0; i < 3; i++) car.half[i] = size[i] / 2; car.there = false;
    W.fat = kind === 'flat' ? [1, 1, 1] : [1, S.fat, S.fat]; U.uSh[0] = W.tear * Math.max(.25, Math.min(1, (v - 25) / 75)); U.uN = [...b.n, b.row]; U.uLo = b.lo; U.uBox[0] = b.half[0]; U.uBox[1] = b.half[1]; U.uBox[2] = 1; U.uLean[0] = kind === 'flat' ? 0 : -Math.min(tan, 1.2); U.uLean[2] = kind === 'flat' ? 0 : -far; U.uFk[1] = NL; U.uSeed = seeds(kind); U.uWo = [W.O[0], W.O[1], W.c, W.s];
    begin(); pass(P.seed, LU[W.lu].f); clear(FI[W.fi].f, [0, 0, 0, -1], 2); for (const s of st) clear(s.f); for (const s of wv) clear(s.f); clear(df); for (const p of pr) clear(p.f); clear(tf); end();
  }
  /** where the car is at the end of the next tick (world: place of its foot, attitude; speed) */
  function body(pose, vel) {
    if (!W.on) return; const q = [pose[3], pose[4], pose[5], pose[6]], up = turn(q, car.seat), p = toL([pose[0] + up[0], pose[1] + up[1], pose[2] + up[2]]), a = car.a, b = car.b;
    if (!car.there) { b.p = p; b.q = q; } a.p = b.p; a.q = b.q; b.p = p; b.q = q; if (dot4(a.q, b.q) < 0) b.q = b.q.map((x) => -x);
    // turning speed from two attitudes: 2 dq / dt * conj(q), then into the water's frame
    const d = [0, 1, 2, 3].map((i) => (b.q[i] - a.q[i]) / W.T * 2), [x, y, z, w] = a.q; const o = [-d[3] * x + d[0] * w - d[1] * z + d[2] * y, -d[3] * y + d[0] * z + d[1] * w - d[2] * x, -d[3] * z - d[0] * y + d[1] * x + d[2] * w];
    car.o = o; car.w = dirL(o).map((k) => Math.max(-20, Math.min(20, k))); car.v = car.there ? [0, 1, 2].map((i) => (b.p[i] - a.p[i]) / W.T) : dirL(vel || [0, 0, 0]); const s = Math.hypot(...car.v); if (s > 170) car.v = dirL(vel || [0, 0, 0]); car.there = true;
  }
  /** which car it is: [[least x, y, z], [greatest x, y, z]] from the car's own file; mirrors and round corners do not push */
  function size(box) { if (!box || box === car.box) return; car.box = box; for (let i = 0; i < 3; i++) { car.half[i] = (box[1][i] - box[0][i]) / 2 * [.97, .88, .96][i]; car.seat[i] = (box[1][i] + box[0][i]) / 2; } }
  const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  function place(k) {      // the car a part k of the tick after its last place
    const a = car.a, b = car.b; U.uCo = car.there ? W.grip : 0; for (let i = 0; i < 3; i++) U.uCc[i] = a.p[i] + (b.p[i] - a.p[i]) * k; const q = [0, 1, 2, 3].map((i) => a.q[i] + (b.q[i] - a.q[i]) * k), l = Math.hypot(...q) || 1; for (let i = 0; i < 4; i++) q[i] /= l;
    for (let c = 0; c < 3; c++) { const e = dirL(turn(q, c === 0 ? [1, 0, 0] : c === 1 ? [0, 1, 0] : [0, 0, 1])); U.uCr[c] = e[0]; U.uCr[3 + c] = e[1]; U.uCr[6 + c] = e[2]; }
    // a car that skips: its core rides on the water with a spring, deeper than a real one. The water feels it as high as in the detailed run (else it takes six times the energy the car loses)
    const lt = W.kind === 'flat' ? W.light * Math.max(0, Math.min(1, (Math.hypot(...car.v) - 12) / 30)) : 0, low = U.uCc[2] - [0, 1, 2].reduce((s, i) => s + Math.abs(U.uCr[6 + i]) * car.half[i], 0), up = low < 0 && lt > 0 ? lt : 0; U.uCc[2] -= low * up;
    const m = U.uCr, v = car.v, s = Math.hypot(...v); U.uCt = W.nose * Math.min(1, s / 12); for (let i = 0; i < 3; i++) U.uCe[i] = s > .5 ? (m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2]) / s : 0; const F = W.fat, reach = Math.abs(U.uCe[0]) * car.half[0] * F[0] + Math.abs(U.uCe[1]) * car.half[1] * F[1] + Math.abs(U.uCe[2]) * car.half[2] * F[2] || 1; for (let i = 0; i < 3; i++) U.uCe[i] /= reach;
    U.uCv = up ? [car.v[0], car.v[1], car.v[2] * (1 - up)] : car.v; U.uCw = car.w; U.uCh = car.half.map((x, i) => x * W.fat[i]);
  }
  function begin() { gl.bindVertexArray(none); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.depthMask(false); }
  function end() { gl.depthMask(true); }

  /** the pressure: rounds after Chebyshev, each one takes from the last two */
  function press(prog, pr, a, n, rho) { let w = 1; for (let i = 0; i < n; i++) { const b = (a + 1) % 3, q = (a + 2) % 3; w = i === 0 ? 1 : i === 1 ? 1 / (1 - rho * rho / 2) : 1 / (1 - rho * rho * w / 4); U.uP = pr[a].t; U.uQ = i === 0 ? pr[a].t : pr[q].t; U.uOm = w; go(pr[b].f, W.b.w, W.b.h); if (i < 1) use(prog); else light(prog); tri(); a = b; } return a; }
  function light(p) { for (const e of p.list) { if (e.name === 'uP' || e.name === 'uQ') { gl.activeTexture(gl.TEXTURE0 + e.unit); gl.bindTexture(gl.TEXTURE_2D, U[e.name].tex); } else if (e.name === 'uOm') gl.uniform1f(e.loc, U.uOm); } }

  function sub(dt, k) {
    const b = W.b, L = LU[W.lu], M = LU[1 - W.lu]; W.t += dt; U.uDt = dt; U.uT = W.t; U.uTick = ++W.tick; place(k); U.uWv = wv[W.wv].t; U.uHb = top; U.uMv[0] = W.pic != null ? W.pic : W.age < 3 ? .015 : .04;
    U.uPA = L.t[0]; U.uPB = L.t[1]; clear(gf, [0, 0, 0, 0], 2); go(gf, AW, AH); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(P.p2g); gl.drawArrays(gl.POINTS, 0, NL * 3); gl.disable(gl.BLEND);
    U.uG0 = g0; U.uG1 = g1; pass(P.norm, uf, b.w, b.h); U.uU = us; pass(P.coef, cf, b.w, b.h); U.uC0 = c0; U.uC1 = c1; W.p = press(P.iter, pr, W.p, W.age < 1.6 && (S.slow || W.T === TICK) ? S.rounds : Math.ceil(S.rounds * .7), .99);
    U.uC2 = c2; clear(pr2[0].f); U.uP = pr2[press(P.iter2, pr2, 0, S.apart, .9)].t; pass(P.apart, xf, b.w, b.h); U.uDx = dx;
    U.uP = pr[W.p].t; U.uFo = fo; pass(P.proj, nf, b.w, b.h); U.uUN = un; U.uD = dl; pass(P.move, M.f); W.lu = 1 - W.lu;
  }
  function tick() {
    const T = W.T; if (W.live) { const v = car.there ? Math.hypot(...car.v) : 0, n = v > 25 && W.age < 1.2 ? Math.round(S.fast * T / TICK) : 1; for (let i = 0; i < n; i++) sub(T / n, (i + 1) / n); drops(T); }
    else { W.t += T; W.tick++; } W.age += T; W.fresh += T; if (car.there && W.live) { car.a.p = car.b.p; car.a.q = car.b.q; }
  }
  function drops(dt) { U.uDt = dt; U.uT = W.t; U.uTick = W.tick; const a = FI[W.fi], b = FI[1 - W.fi]; U.uFA = a.t[0]; U.uFB = a.t[1]; U.uPA = LU[W.lu].t[0]; U.uPB = LU[W.lu].t[1]; U.uUN = un; U.uHb = top; U.uFk[3] = Math.min(900, FW * FH * .04); U.uFk[0] = W.age < .4 ? .12 : .05; U.uFk[2] = W.age < .5 ? 1.2 : 1.1; pass(P.fine, b.f); W.fi = 1 - W.fi; }

  /** once a picture: the box's surface, what fell back, the waves */
  function waves(dt) {
    U.uDt = dt; U.uT = W.t; U.uWv = wv[W.wv].t; U.uUN = un; U.uD = dl; U.uHb = top; if (W.live) pass(P.top, tf);
    clear(df); if (W.live) { U.uPA = LU[W.lu].t[0]; U.uPB = LU[W.lu].t[1]; U.uDr[0] = W.dropT; U.uDr[1] = W.t; go(df); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(P.drop); gl.drawArrays(gl.POINTS, 0, NL); gl.disable(gl.BLEND); } W.dropT = W.t;
    U.uSt = st[W.st].t; U.uDep = dep; U.uJoin = W.live ? 1 - Math.exp(-dt * 40) : 0; place(1); pass(P.couple, st[1 - W.st].f); W.st = 1 - W.st;
    const all = (sgn) => { U.uF[3] = sgn; for (let d = 0; d < 2; d++) for (let s = 1; s < NW; s *= 2) { U.uF[1] = s; U.uF[2] = d; U.uSt = st[W.st].t; pass(P.fft, st[1 - W.st].f); W.st = 1 - W.st; } };
    all(-1); U.uPr[2] = dt; U.uSt = st[W.st].t; pass(P.prop, st[1 - W.st].f); W.st = 1 - W.st; all(1);
    U.uSt = st[W.st].t; pass(P.wave, wv[1 - W.wv].f); W.wv = 1 - W.wv; U.uWv = wv[W.wv].t;
  }
  /** by hand: dt seconds on (call body() before, once for every 1/120 s, or once a picture) */
  function step(dt, poseAt) {
    if (!W.on) return 0; W.left += Math.min(dt, .1); let n = 0; begin();
    const T = W.T; while (W.left >= T - 1e-7 && n < 8) { W.left -= T; if (poseAt) poseAt(W.left); tick(); n++; } if (n === 8) W.left = 0;
    if (n) { waves(n * T); feel(); if (W.live && W.age > LONG - 1.2) { U.uBox[2] = Math.max(0, 1 - (W.age - LONG + 1.2) / 1.2); if (W.age > LONG) { W.live = false; clear(FI[W.fi].f, [0, 0, 0, -1], 2); } } if (W.age > 45) W.on = false; } end(); return n;
  }

  // ---------------------------------------------------------------- one call a picture for gfx: finds the hit in the frame, steps with the car's own record
  // Time is the record's own (f.water[0].age), which runs slower than the pictures while the game shows the hit in slow motion.
  const row = new Float32Array(7), hv = [0, 0, 0], pace = { t: 0, ms: 16, n: 0 }; let seen = null, clock = 0, dive = null, own = 0, hist = row;      // own: 0 not known yet, 1 the game's car, 2 the water's own
  function follow(f, shot = false) {
    if (f.back) { if (W.on) stop(); return false; } // time runs backwards: water that has been thrown up cannot be counted back, the sea lies still again
    const h = hist = f.hist, e = f.water && f.water[0], vz = h[9], z = h[2] - sea; let dt = Math.min(f.dt, .1); clock += dt; if (clock < 0) clock = 0;
    if (warm === 1) { if (portion < 3 && !e) { begin(); if (portion === 1) tick(); else waves(TICK); end(); portion++; W.fresh = -9; return false; } warm = 2; stop(); } const same = e && seen && Math.hypot(e.at[0] - seen.at[0], e.at[1] - seen.at[1]) < 30 && (seen.age == null ? clock - seen.t < .5 : e.age > seen.age - .02);
    if (same) { if (seen.age != null) dt = Math.max(0, Math.min(.1, e.age - seen.age)); seen.age = e.age; }
    else if (e && e.age < .5) { start(e.at, e.vel || [h[7], h[8], h[9]]); seen.age = e.age; W.left = Math.min(e.age, .05); }
    else if (!e && vz < -12 && z > 1 && z / -vz < .09 && !(W.on && seen && seen.age == null)) start([h[0] + h[7] * z / -vz, h[1] + h[8] * z / -vz, sea], [h[7], h[8], h[9]]);
    else if (W.on && !e && z > 60) stop();      // a new try has begun
    if (!W.on && !shot && warm < 2) rehearse(h);
    if (W.on && dt > 0 && warm !== 1) { if (!shot && !W.steady) ease(); step(dt, bodyAt); }
    if (own === 2 && dive.t > .9) W.grip = Math.max(0, W.grip - dt * 3);      // nobody sees this car: it must not come up
    if (warm === 1 && W.fresh < 0) return false; return W.on;
  }
  // so that the first hit does not halt: while it sleeps the programs are taken over one a picture, then one unseen drop far away runs everything once
  let warm = 0, portion = 0; const names = Object.keys(P), pk = gl.getExtension('KHR_parallel_shader_compile');
  function rehearse(h) {
    const n = names.find((k) => !P[k].list); if (n) { if (!pk || gl.getProgramParameter(P[n].p, pk.COMPLETION_STATUS_KHR)) ready(P[n]); return; }
    if (!B.deep.tex || !B.flat.tex || h[2] - sea < 60 || (h[2] - sea) / Math.max(1, -h[9]) < 2.5) return; warm = 1; portion = 1; hit({ at: [h[0] + 2000, h[1], sea], vel: [0, 0, -50] }); W.fresh = -9;
  }
  function bodyAt(left) {
    const x = Math.max(0, Math.min(238, left * 120)), i = Math.floor(x), k = x - i, a = i * 12, b = a + 12, h = hist; for (let c = 0; c < 7; c++) row[c] = h[a + c] + (h[b + c] - h[a + c]) * k; for (let c = 0; c < 3; c++) hv[c] = h[a + 7 + c];
    // a game's car that is braked like a real one pushes the water itself; one that shoots down 40 m would throw up half the sea: then the water gets a car of its own
    if (W.kind === 'deep' && own !== 1) {
      if (!dive && row[2] - sea < 2.6) dive = createDive({ pose: row, vel: hv, sea, omega: car.there ? car.o : undefined }); if (dive) { dive.step(W.T); if (!own && dive.t > .06) own = Math.hypot(...hv) < 1.3 * Math.hypot(...dive.vel) + 8 ? 1 : 2; if (own !== 1) { body(dive.pose, dive.vel); return; } }
    } body(row, hv);
  }
  function start(at, vel) { seen = { at: [...at], t: clock, age: null }; dive = null; own = 0; W.grip = 1; hit({ at, vel }); }
  function stop() { W.on = W.live = false; seen = null; dive = null; own = 0; }
  /** a slow machine: two ticks become one and the pressure gets fewer rounds. Better a coarser wave than a halting picture */
  function ease() { const t = performance.now(), d = t - pace.t; pace.t = t; if (d > 300 || !W.live) return; pace.ms += (d - pace.ms) * .15; pace.n++; if (pace.n > 8 && pace.ms > 26 && W.T === TICK) W.T = 2 * TICK; }

  // ---------------------------------------------------------------- drawing
  let R = null; function sizes(w, h) {
    if (R && R.w === w && R.h === h) return; if (R) { for (const t of R.all) { gl.deleteTexture(t.tex); mine.delete(t.tex); } for (const f of R.fbs) { gl.deleteFramebuffer(f.fb); fbs.delete(f.fb); } gl.deleteRenderbuffer(R.z); }
    const sw = Math.max(2, Math.round(w * S.skin)), sh = Math.max(2, Math.round(h * S.skin)), z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, sw, sh);
    const col = TWO(w, h, F16, gl.LINEAR), a = TWO(sw, sh, F32), b = TWO(sw, sh, F32), th = TWO(Math.max(2, Math.round(sw / 3)), Math.max(2, Math.round(sh / 3)), F16, gl.LINEAR); R = { w, h, sw, sh, z, col, a, b, th, cf: INTO([col]), af: INTO([a], z), bf: INTO([b]), hf: INTO([th]) }; R.all = [col, a, b, th]; R.fbs = [R.cf, R.af, R.bf, R.hf];
  }
  /** a depth texture of somebody else, to write our depth into */
  const zfb = new Map(); function depthOnly(tex) { let f = zfb.get(tex); if (!f) { if (zfb.size > 3) { for (const x of zfb.values()) gl.deleteFramebuffer(x); zfb.clear(); } f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); zfb.set(tex, f); } return f; }
  /** o: what gfx hands to a layer (see gfx/out/WATER_PLACE.txt): depth, target, w, h, cam, eye, dt, light, back (what its sea gets) */
  function draw(o) {
    if (!W.on) return; const { w, h, cam } = o, E = o.eye; sizes(w, h); const fade = W.fresh < 0 ? 1e-4 : Math.min(1, W.fresh / .12) * Math.min(1, Math.max(0, (45 - W.age) / 4)); if (fade <= 0) return;
    for (const k in o.light) U[k] = o.light[k]; for (const k in o.back) U[k] = o.back[k]; const px = 2 * cam.ty / R.sh, X = [W.O[0] - E[0], W.O[1] - E[1], W.O[2] - E[2]];
    U.uL.set([W.c, W.s, 0, 0, -W.s, W.c, 0, 0, 0, 0, 1, 0, X[0], X[1], X[2], 1]); U.uLi.set([W.c, -W.s, 0, W.s, W.c, 0, 0, 0, 1]); U.uEl = toL(E); U.uVP = cam.vp; U.uRay = cam.ray; U.uZr = [cam.A, cam.B, px, R.sh]; U.uScr[0] = w / h; U.uSk = [2 * cam.ty / h, fade, 0, 0]; U.uZ2 = [cam.B, cam.A, w / h, 0]; U.uCamR = [...cam.R, 0]; U.uCamU = [...cam.U, 0];
    U.uWv = wv[W.wv].t; U.uHb = top; U.uPA = LU[W.lu].t[0]; U.uPB = LU[W.lu].t[1]; U.uUN = un; U.uDepth = o.depth; U.uCol = R.col; gl.bindVertexArray(none); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, o.target.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.cf.fb); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // the skin: the sea as a cloth, the lumps on it, smoothed together
    go(R.af); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearBufferfv(gl.COLOR, 0, FAR0); gl.clearBufferfv(gl.DEPTH, 0, ONE0); use(P.mesh); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (S.mesh + 1), S.mesh);
    if (W.live) { use(P.ball); gl.drawArrays(gl.POINTS, 0, NL * S.balls); } gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    clear(R.hf); if (W.live) { const s = U.uZr[2]; U.uZr[2] = s * R.sh / R.hf.h; U.uZr[3] = R.hf.h; U.uRes2 = [R.hf.w, R.hf.h]; go(R.hf); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(P.thick); gl.drawArrays(gl.POINTS, 0, NL * S.balls); gl.disable(gl.BLEND); U.uZr[2] = s; U.uZr[3] = R.sh; }
    if (W.live) for (let i = 0; i < 2; i++) { U.uSm = [i ? .22 : .5, px, i ? S.px * .5 : S.px, S.h * .5]; U.uSkin = R.a; U.uDir[0] = 1; U.uDir[1] = 0; pass(P.smooth, R.bf); U.uSkin = R.b; U.uDir[0] = 0; U.uDir[1] = 1; gl.bindFramebuffer(gl.FRAMEBUFFER, R.af.fb); pass(P.smooth, R.af); }
    U.uSkin = R.a; U.uTh = R.th; gl.bindFramebuffer(gl.FRAMEBUFFER, o.target.fb); gl.viewport(0, 0, w, h); use(P.skin); tri();
    if (W.live) { U.uFA = FI[W.fi].t[0]; U.uFB = FI[W.fi].t[1]; const s = U.uZr[2]; U.uZr[2] = 2 * cam.ty / h; U.uZr[3] = h; gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); U.uT0 = W.age; use(P.spray); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.floor(NL / U.uBl[2])); use(P.fined); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, FW * FH); gl.disable(gl.BLEND); U.uZr[2] = s; }
    // the depth of the water, for clouds and lens
    gl.bindFramebuffer(gl.FRAMEBUFFER, depthOnly(o.depth.tex)); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); use(P.waterz); tri(); gl.disable(gl.DEPTH_TEST);
  }
  const FAR0 = new Float32Array([1e6, 0, 0, 0]), ONE0 = new Float32Array([1]);

  // the height of the solved waves for the game (a floating body, a ring): read back without waiting, one or two pictures old
  const FH0 = 64, feelT = TWO(FH0, FH0, F16), feelF = INTO([feelT]), hb = new Float32Array(FH0 * FH0 * 4), pbo = gl.createBuffer(); let fence = null, felt = false; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, hb.byteLength, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  function feel() {
    if (!W.asked) return; if (fence) { const r = gl.clientWaitSync(fence, 0, 0); if (r === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(fence); fence = null; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, hb); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); felt = true; return; }
    pass(P.feel, feelF); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.readPixels(0, 0, FH0, FH0, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }
  /** metres above the calm sea at a place in the world (without the wind's waves) */
  function heightAt(x, y) { W.asked = true; if (!W.on || !felt) return sea; const p = toL([x, y, 0]), u = (p[0] / 60 + .5) * FH0 - .5, v = (p[1] / 60 + .5) * FH0 - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i > FH0 - 2 || j > FH0 - 2) return sea; const a = u - i, b = v - j, g = (m, n) => hb[((j + n) * FH0 + i + m) * 4]; return sea + (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b; }

  /** the numbers of this moment, slowly read back (for tests only) */
  function probe() {
    const n = NL * 4, a = new Float32Array(n), b = new Float32Array(n); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, LU[W.lu].f.fb); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, PW, PH, gl.RGBA, gl.FLOAT, a); gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, PW, PH, gl.RGBA, gl.FLOAT, b); gl.readBuffer(gl.COLOR_ATTACHMENT0);
    const t = new Float32Array(TW * TW * 4); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, tf.fb); gl.readPixels(0, 0, TW, TW, gl.RGBA, gl.FLOAT, t); const w = new Float32Array(NW * NW * 4); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, wv[W.wv].f.fb); gl.readPixels(0, 0, NW, NW, gl.RGBA, gl.FLOAT, w);
    let vol = 0, alive = 0, bad = 0, air = 0, fast = 0, E = 0; const zs = [], zi = []; for (let i = 0; i < NL; i++) { const m = a[i * 4 + 3], z = a[i * 4 + 2]; if (!(Math.abs(z) < 1e6)) bad++; if (m <= 0) continue; alive++; vol += m; const s = Math.hypot(b[i * 4], b[i * 4 + 1], b[i * 4 + 2]); fast = Math.max(fast, s); E += m * s * s / 2; if (z > .8) { zs.push([z, m]); air += m; if (Math.hypot(a[i * 4], a[i * 4 + 1]) < 2.5) zi.push([z, m]); } }
    const over = [.8, 2, 4, 6, 8, 10, 13, 16, 19, 22, 25, 30].map((h) => +(zs.reduce((q, x) => q + (x[0] > h ? x[1] : 0), 0) * S.h ** 3).toFixed(2)); const height = (l, part) => { l.sort((x, y) => y[0] - x[0]); let s = 0; const T = part * V; for (const x of l) { s += x[1]; if (s >= T) return x[0]; } return 0; }, V = 1 / S.h ** 3; let deep = 0, hi = 0; for (let i = 0; i < TW * TW; i++) { deep = Math.min(deep, t[i * 4]); hi = Math.max(hi, t[i * 4]); } let fm = 0, fa = 0; for (let i = 0; i < NW * NW; i++) { fm = Math.max(fm, w[i * 4 + 1]); fa += w[i * 4 + 1] > .3 ? SQUARE * SQUARE / NW / NW : 0; } let ff = 0; for (let i = 0; i < TW * TW; i++) ff = Math.max(ff, t[i * 4 + 1]);
    let wl = 0, wh = 0, ws = 0; for (let i = 0; i < NW * NW; i++) { wl = Math.min(wl, w[i * 4]); wh = Math.max(wh, w[i * 4]); ws += w[i * 4]; } const c3 = S.h ** 3;
    let pe = 0; for (let i = 0; i < NL; i++) if (a[i * 4 + 3] > 0 && a[i * 4 + 2] > 0) pe += a[i * 4 + 3] * a[i * 4 + 2] * c3 * .00981; for (let i = 0; i < TW * TW; i++) { const z = Math.min(0, t[i * 4]); pe += z * z / 2 * .00981 * 4 * W.b.half[0] * W.b.half[1] / TW / TW; }
    return { over, foam: [+ff.toFixed(2), +fm.toFixed(2), Math.round(fa)], t: +W.age.toFixed(3), PE: +pe.toFixed(2), alive, bad, vol: +(vol * c3).toFixed(1), air: +(air * c3).toFixed(1), crown: +height(zs, .25).toFixed(1), top: +(zs.length ? zs[0][0] : 0).toFixed(1), mid: +height(zi, .1).toFixed(1), cavity: +deep.toFixed(1), rise: +hi.toFixed(1), fast: +fast.toFixed(0), MJ: +(E * c3 / 1000).toFixed(2), waves: [+wl.toFixed(2), +wh.toFixed(2), +(ws / NW / NW).toFixed(4)], car: car.there ? car.b.p.map((x) => +x.toFixed(1)) : null };
  }
  const layer = { splash: true, before(api) { follow(api.f, api.shot); }, draw, where: () => seen && seen.at };      // where: the place of the hit, known some hundredths of a second before it
  /** how evenly the cells are filled well below the surface (tests) */
  function fill() { const b = W.b, a = new Float32Array(AW * AH * 4); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, nf.fb); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, AW, AH, gl.RGBA, gl.FLOAT, a); const r = [0, 0, 0, 0, 0], h = [0, 0, 0, 0, 0, 0, 0, 0], d = [0, 0]; const at = (i, j, k) => ((j + b.n[1] * Math.floor(k / b.row)) * AW + i + b.n[0] * (k % b.row)) * 4;
    for (let k = 2; k < Math.round((-b.lo[2] - 2) / S.h); k++) for (let j = 2; j < b.n[1] - 2; j++) for (let i = 2; i < b.n[0] - 2; i++) { const o = at(i, j, k), w = a[o + 3]; r[0]++; r[1] += w; r[2] += w * w; r[3] = Math.max(r[3], w); h[Math.min(7, Math.floor(w * 4))]++; const q = a[at(i + 1, j, k)] - a[o] + a[at(i, j + 1, k) + 1] - a[o + 1] + a[at(i, j, k + 1) + 2] - a[o + 2]; d[0] += q; d[1] += Math.abs(q); } const m = r[1] / r[0]; return { mean: +m.toFixed(3), spread: +Math.sqrt(r[2] / r[0] - m * m).toFixed(3), most: +r[3].toFixed(2), share: h.map((x) => +(x / r[0]).toFixed(3)), div: d.map((x) => +(x / r[0]).toFixed(4)) }; }
  return { layer, fill, size, hit, body, step, follow, draw, probe, state: W, S, B, seaZ: sea,
    busy: () => W.on && W.live, on: () => W.on,
    heightAt,
    todo() { const x = gl.getExtension('KHR_parallel_shader_compile'); return Object.keys(P).filter((k) => !P[k].list && x && !gl.getProgramParameter(P[k].p, x.COMPLETION_STATUS_KHR)); },
    /** all programs compiled side by side; true when they are done */
    ready() { const x = gl.getExtension('KHR_parallel_shader_compile'); if (x) for (const k in P) if (!gl.getProgramParameter(P[k].p, x.COMPLETION_STATUS_KHR)) return false; for (const k in P) ready(P[k]); return true; },
    /** too much for this machine even with coarse ticks: make one a step lower */
    warm: () => warm, heavy: () => pace.n > 30 && W.T > TICK && pace.ms > 34,
    free() { gone = true; stop(); for (const t of mine) gl.deleteTexture(t); for (const f of [...fbs, ...zfb.values()]) gl.deleteFramebuffer(f); for (const k in P) gl.deleteProgram(P[k].p); if (R) gl.deleteRenderbuffer(R.z); gl.deleteBuffer(pbo); gl.deleteVertexArray(none); },
    stop };
}

/** the water as a layer of the picture. Make it when the first picture stands; its programs are built side by side meanwhile */
export function addWater(g, o = {}) { const w = createWater(g.gl, { quality: g.stats().step, ...o }); if (w) g.add(w.layer); return w; }

/** the eye stays above the water: a camera low over the sea rides over the swell like an eye in a boat (up to 7 m high, one time in a hundred more than 4). c = {at, ...}, waves = gfx's own fields {L, list}, t = f.t.
 *  The sea mixes two turned copies of every field, so the higher one of the two is what can stand there at most; the crown's own rings are in the .9 m. much: how much of the swell reaches this place (0: a pool) */
export function above(c, waves, t, sea = 0, much = 1) {
  const [x, y, z] = c.at; if (z - sea > 12) return c; const soft = (a, b, k) => (a + b + Math.sqrt((a - b) * (a - b) + k)) / 2;
  const h = (w, X, Y, cs, sn) => { const u = (X * cs + Y * sn) / w.L * 6.283185, v = (Y * cs - X * sn) / w.L * 6.283185; let r = 0; for (const a of w.list) r += a[2] * Math.sin(a[0] * u + a[1] * v + a[3] - a[4] * t); return r * w.L / 6.283185; };
  const top = soft(h(waves[0], x, y, 1, 0), h(waves[0], x * .83 + 311, y * .83 + 311, .9455, .3256), .05) + soft(h(waves[1], x * .71 + 57, y * .71 + 57, .8, .6), h(waves[1], x, y, .978, -.208), .05);
  return { ...c, at: [x, y, soft(z, sea + (much < 1 ? top * much + .2 * (1 - much) : top) + .9, .2)] };
}

/** what happens to the car itself: braked by the water it throws aside, ten metres down, there it hangs for a moment, then its own air brings it up and it floats. The numbers are
 *  fitted to the car's way in three cases of the detailed simulation (P1, P3, P4: 114, 66 and 20 m/s). For the water of a game whose car sinks otherwise.
 *  const d = createDive({pose, vel, omega}); d.step(1 / 120) -> {pose: Float32Array(7), vel} */
export function createDive({ pose, vel, omega = [0, 0, 0], size = [4.5, 2, 1.2], mass = 1500, sea = 0 }) {
  const p = Float32Array.from(pose), v = [...vel], w = [...omega];
  const d = { pose: p, vel: v, omega: w, t: 0,
    step(dt) {
      d.t += dt; const q = [p[3], p[4], p[5], p[6]], X = turn(q, [1, 0, 0]), Y = turn(q, [0, 1, 0]), Z = turn(q, [0, 0, 1]), half = Math.abs(X[2]) * size[0] / 2 + Math.abs(Y[2]) * size[1] / 2 + Math.abs(Z[2]) * size[2] / 2, c = p[2] - sea + Z[2] * .6, under = Math.max(0, Math.min(1, (half - c) / (2 * half)));
      const s = Math.hypot(...v) || 1, area = (Math.abs(dot(v, X)) * size[1] * size[2] + Math.abs(dot(v, Y)) * size[0] * size[2] + Math.abs(dot(v, Z)) * size[0] * size[1]) / s, k = under * 1000 * area * .287 / (2 * mass), up = 1.54 + 2.2 * Math.max(0, Math.min(1, (d.t - 1.62) / .83));
      for (let i = 0; i < 3; i++) v[i] /= 1 + dt * (k * s + under * .385); v[2] += (under * up - 1) * 9.81 * dt;
      const lift = [Z[1], -Z[0], 0], r = 1 / (1 + dt * under * 1.45); for (let i = 0; i < 3; i++) w[i] = (w[i] + lift[i] * .97 * under * dt) * r;      // the heavy underside turns down
      for (let i = 0; i < 3; i++) p[i] += v[i] * dt; const a = w[0] * dt / 2, b = w[1] * dt / 2, f = w[2] * dt / 2, [x, y, z, u] = q, n = [x + a * u + b * z - f * y, y + b * u + f * x - a * z, z + f * u + a * y - b * x, u - a * x - b * y - f * z], l = Math.hypot(...n); for (let i = 0; i < 4; i++) p[3 + i] = n[i] / l; return d;
    } };
  return d;
}
