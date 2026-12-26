// Stunt Studio, made by Stockout Studio
// gfx.js: the picture. One call a frame:  g.frame(f).
// The way of a picture: a piece of the next sky - waves - the car's shadow - the car mirrored under the road - the scene (car, road, then sky and
// sea where nothing stands before them) - water and air - glow - lens. It measures itself all the time and takes a step up or down.
import { TRI, program, use, set, texture, target } from './gfx_gl.js';
import { createSky } from './gfx_sky.js';
import { buildCourse, uploadCourse } from './gfx_mesh.js';
import { readCar, uploadCar, carBones, carSlots, carSwing, BONES, SLOTS, DENTS } from './car.js';
import { createWater, above } from './water.js';
import { createPark, V_PARK, F_PARK } from './gfx_park.js';
import { poolD, openSea } from './park_ground.js';
import { createThings, V_THING, V_THINGZ, F_THING } from './gfx_things.js';
import { createRing, F_RING } from './gfx_ring.js';
import { F_AMBC, F_WAVES, F_SEA, F_SKY, V_ROAD, F_ROAD, V_CAR, F_CAR, V_CARZ, F_NONE, V_WHEELPIC, F_WHEELPIC, F_WHEELRING, V_DISC, F_DISC, V_WATER, F_WATER, F_DOWN, F_UP, F_EXPO, F_LENS, F_LOW, F_LAY, V_LENS } from './gfx_glsl.js';

const D = Math.PI / 180, NEAR = .12, FAR = 9000, HIST = 240;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const turn = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const frameM = (X, Y, Z, P) => [...X, 0, ...Y, 0, ...Z, 0, ...P, 1];      // columns
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const inv = m => { const X = [m[0], m[1], m[2]], Y = [m[4], m[5], m[6]], Z = [m[8], m[9], m[10]], P = [m[12], m[13], m[14]]; return [X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, -dot(X, P), -dot(Y, P), -dot(Z, P), 1]; };      // of a rigid frame
const dirOf = (az, el) => [Math.cos(el * D) * Math.cos(az * D), Math.cos(el * D) * Math.sin(az * D), Math.sin(el * D)];

/** what changes with the time of day besides the sky itself (1 = white): key = the sun as it falls on things (height, colour), sea = light out of the water */
const LOOKS = {
  last_light: { key: 7, sun: [3.1, 1.22, .42], sea: [.026, .054, .112], foam: [.34, .23, .27], low: [1.5, .8, 0, 0], rim: [.24, .17, .26], skirt: .09, glint: .5, haze: [1 / 19000, 1300], disc: [70, .5, .12, .8], discC: [1, .52, .17], halo: [.75, 1.5, .1, 9], stars: [.5, .5, .3, 28], edge: [2.1, 1.25, .62], line: [.5, .47, .45], lamp: [1, .8, .35], expo: [.22, .75, 2.1, .42], lens: [.09, 1.2, 1.03, .3],
    wet: [.02, .021, .026], dry: [.6, .585, .56], keyC: [3.35, 2.4, 1.62], keyAz: 34, keyEl: 17, mark: [.62, .07, .035] },
  sunset: { key: 9, sun: [4.2, 1.9, .62], sea: [.03, .054, .094], foam: [.5, .38, .34], low: [1.3, .8, 0, 0], rim: [.16, .11, .12], skirt: .05, glint: .55, haze: [1 / 28000, 1300], disc: [80, .5, .1, .35], discC: [1, .7, .34], halo: [.8, 1.6, .12, 10], stars: [0, 0, 0, 30], edge: [2.1, 1.3, .7], line: [.5, .47, .45], lamp: [1, .7, .3], expo: [.24, .7, 1.5, .4], lens: [.09, 1.2, 1.02, .3], wet: [.02, .021, .026], dry: [.6, .585, .56], keyC: [3.7, 2.75, 1.9], keyAz: 34, keyEl: 20, mark: [.62, .07, .035] },
  night: { key: 18, sun: [.34, .44, .66], sea: [.0042, .0092, .021], foam: [.05, .064, .09], low: [1.6, 1, 0, 0], rim: [.03, .042, .066], skirt: .03, glint: .8, haze: [1 / 30000, 1300], disc: [14, .42, .05, 0], discC: [.92, .97, 1.1], halo: [.1, 1.1, .02, 8], stars: [2.6, .8, .4, 6], edge: [1.2, 1.5, 1.9], line: [.42, .46, .52], lamp: [1.2, 1.6, .7], expo: [.1, .9, 2.4, .35], lens: [.1, 1.18, 1, .34], wet: [.018, .02, .026], dry: [.55, .55, .56], keyC: [.36, .46, .66], keyAz: 34, keyEl: 26, mark: [.5, .07, .05] },
  day: { key: 48, sun: [3.3, 3.05, 2.7], sea: [.012, .062, .092], foam: [.9, .94, .98], low: [1.6, 1, 0, 0], rim: [.1, .11, .13], skirt: .02, glint: .5, haze: [1 / 42000, 1400], disc: [90, .45, .08, 0], discC: [1, .95, .86], halo: [.5, 1.6, .06, 10], stars: [0, 0, 0, 30], edge: [1, 1, 1], line: [.82, .82, .8], lamp: [.8, .4, .25], expo: [.4, .6, 1.2, .5], lens: [.05, 1.12, 1.04, .2], wet: [.34, .028, .022], dry: [.62, .61, .58], keyC: [3.4, 3.1, 2.7], keyAz: 10, keyEl: 44, mark: [.66, .06, .03] },
};
/** the steps, from a small phone to a good card: sky, share of the screen's points, most points, finer samples, mirror, shadow, water, blur */
const STEPS = [
  { sky: [1024, 256], scale: .55, max: .55e6, out: 1.1e6, msaa: 0, mirror: .3, cloud: .24, march: 14, shadow: 512, parts: .25, blur: 0, glow: 4, tiles: .25, every: 2 },
  { sky: [2048, 512], scale: .7, max: .85e6, out: 1.5e6, msaa: 0, mirror: .4, cloud: .28, march: 18, shadow: 512, parts: .4, blur: 4, glow: 5, tiles: .25, every: 2 },
  { sky: [2048, 512], scale: .85, max: 1.3e6, out: 2.1e6, msaa: 4, mirror: .5, cloud: .34, march: 24, shadow: 1024, parts: .6, blur: 6, glow: 5, tiles: .25, every: 1 },
  { sky: [4096, 1024], scale: 1, max: 2.1e6, out: 2.4e6, msaa: 4, mirror: .5, cloud: .4, march: 30, shadow: 1024, parts: 1, blur: 8, glow: 6, tiles: .25, every: 1 },
  { sky: [4096, 1024], scale: 1, max: 4.2e6, out: 4.2e6, msaa: 4, mirror: .6, cloud: .44, march: 36, shadow: 2048, parts: 1, blur: 12, glow: 6, tiles: .5, every: 1 },
];
const FARTRI = `out vec2 vUV; void main() { vUV = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUV * 2. - 1., 1., 1.); }`;
/** eight small clouds, thin and torn, in units of their own; sky.place puts them somewhere */
const LOWS = [901, 902, 903, 904, 905, 906, 907, 908].map((seed, i) => ({ type: 3, at: [0, 0, -1e5], k: .05, w: 5, d: 3.6, base: 0, top: [1900, 1500, 2100, 1600, 1900, 1500, 1800, 2000][i], sig: .0042, sq: 1, wisp: 2.1, bump: 1.25, soft: 260, fall: .3, peak: .1 - .2 * (i % 2), lean: .15, seed }));
const PARK_SKY = 109, PARK_KEY = 17;      // the park: the whole sky is turned so far that the sun stands to the right behind the start; how high its light falls
const EYE_LIGHT = .7;      // how strong the soft light on the car is, 0 = none
const DEF = `#define BONES ${BONES}\n#define SLOTS ${SLOTS}\n#define DENTS ${DENTS}\n`;

/** the eye in the park. The open sea's swell does not reach the deck and the pool; and where the eye has to come up, out of the pool's water or over a wave beside the park,
 *  it turns with it: the car P stays where it was in the picture */
export function parkEye(c, P, waves, t) {
  const to = above(c, waves, t, 0, openSea(c.at[0], c.at[1])), a = unit(sub(P, c.at)), b = unit(sub(P, to.at)), r = [...cross(a, b), 1 + dot(a, b)], n = Math.hypot(...r) || 1, [x, y, z, u] = r.map(v => v / n), [X, Y, Z, W] = c.q;
  return { ...to, q: [u * X + x * W + y * Z - z * Y, u * Y - x * Z + y * W + z * X, u * Z + x * Y - y * X + z * W, u * W - x * X - y * Y - z * Z] };
}

export async function createGfx(canvas, { quality = 'auto', anyway = false } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');
  gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('KHR_parallel_shader_compile');
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), info = gl.getExtension('WEBGL_debug_renderer_info'), card = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '', small = Math.min(screen.width, screen.height) < 600 || /Mobi|Android|iPhone/.test(navigator.userAgent);
  const F16 = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], Z24 = [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES), maxS = samples && samples.length ? samples[0] : 0;
  if (!anyway && /SwiftShader|llvmpipe|Basic Render|software/i.test(card)) throw new Error('slow card: ' + card); // drawn by the processor: the page says so kindly
  let thrift = 1; // on the lowest step a very weak card gets fewer and fewer points
  let step = typeof quality === 'number' ? quality : small ? 1 : /RTX|RX [5-9]\d{3}|Apple M\d|Arc/.test(card) ? 4 : 2;
  const P = {}; let auto = quality === 'auto';
  // the sky's long shaders go to the compiler first; what the very first picture does not need comes after it
  const sky = createSky(gl, { hdr: F16, noise: small ? 64 : 128, coarse: small ? 1.1 : .8 }), vao = gl.createVertexArray(), make = l => { for (const [k, v, f] of l) P[k] = program(gl, v, f, k, DEF); };
  make([
    ['waves', TRI, F_WAVES],
    ['sea', FARTRI, F_SEA],
    ['sky', FARTRI, F_SKY],
    ['road', V_ROAD, F_ROAD],
    ['car', V_CAR, F_CAR],
    ['carz', V_CARZ, F_NONE],
    ['roadz', V_ROAD, F_NONE],
    ['down', TRI, F_DOWN],
    ['up', TRI, F_UP],
    ['expo', TRI, F_EXPO],
    ['lens', V_LENS, F_LENS],
    ['ambc', TRI, F_AMBC],
    ['low', TRI, F_LOW],
    ['lay', TRI, F_LAY]]);
  const LATE = [['pic', V_WHEELPIC, F_WHEELPIC], ['gauge', TRI, F_RING],
    ['ring', TRI, F_WHEELRING],
    ['disc', V_DISC, F_DISC],
    ['water', V_WATER, F_WATER]];
  const rnd = texture(gl, { w: 256, h: 256, fmt: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], wrapS: gl.REPEAT, wrapT: gl.REPEAT, data: (() => { const a = new Uint8Array(262144); let s = 1234567; for (let i = 0; i < a.length; i++) { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; a[i] = s >>> 13; } return a; })() });
  const ambT = texture(gl, { w: 8, h: 1, fmt: F16, filter: gl.NEAREST }), ambF = target(gl, [ambT]);
  const tri = () => { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const into = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, w || t.w, h || t.h); };

  // waves: 36 to a field, drawn from the spectrum of a fresh wind, each with whole periods on its square
  const WAVES = [[620, 2, 13, .0024, .5], [97, 1, 13, .0085, .75], [13.3, 1, 15, .012, 1.1]].map(([L, n0, n1, v, spread], k) => {
    let s = 91 + k * 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, list = [], tex = texture(gl, { w: 256, h: 256, fmt: F16, wrapS: gl.REPEAT, wrapT: gl.REPEAT, mip: true }), an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    while (list.length < 36) { const m = n0 * (n1 / n0) ** r(), a = .42 + spread * (r() + r() + r() - 1.5) * 1.2 - [0, .21, -.38][k], x = Math.round(m * Math.cos(a)), y = Math.round(m * Math.sin(a)); if (!x && !y) continue; const n = Math.hypot(x, y), kk = 2 * Math.PI * n / L, sl = Math.sqrt(2 * v / 36) * (.5 + r()); list.push([x, y, sl / n, r() * 6.283, Math.sqrt(9.81 * kk)]); }
    return { L, tex, fb: target(gl, [tex]), list, u: new Float32Array(144) };
  });

  let W = 1280, H = 720, cw = 0, ch = 0, rw = 0, rh = 0, T = null, S = STEPS[step], L = LOOKS.last_light, lookName = 'last_light', course = null, cm = null, car = null, cmesh = null, slots = null, ring = null, discs = null, shotSize = null, last = null, prev = null, clock = 0, count = 0, expoI = 0, quick = true, lastF = null, msaaOn = false;
  const bones = new Float32Array(16 * BONES), histTex = texture(gl, { w: 3, h: HIST, fmt: [gl.RGBA32F, gl.RGBA, gl.FLOAT], filter: gl.NEAREST }), hbuf = new Float32Array(HIST * 12), shT = {}, expoPair = () => [0, 1].map(() => { const t = texture(gl, { w: 1, h: 1, fmt: F16, filter: gl.NEAREST }), f = target(gl, [t]); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); return { t, f }; });
  let expo = expoPair();
  const shadowMap = n => shT[n] || (shT[n] = (() => { const t = texture(gl, { w: n, h: n, fmt: Z24, filter: gl.LINEAR }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); const f = target(gl, [], t); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { t, f, n }; })());

  // two eyes: the window's and the saved clip's, each with its own buffers, brightness and memory of the picture before
  const eyes = {}; let eyeNow = 'window';
  function eye(k) { if (k === eyeNow) return; eyes[eyeNow] = { T, cw, ch, rw, rh, msaaOn, prev, expo, expoI }; const v = eyes[k]; eyeNow = k; if (v) ({ T, cw, ch, rw, rh, msaaOn, prev, expo, expoI } = v); else { T = null; cw = ch = rw = rh = 0; prev = null; expo = expoPair(); expoI = 0; } }
  const drop = t => { if (!t) return; for (const x of t.all) x.free(); for (const r of t.rb) gl.deleteRenderbuffer(r); if (t.ms) gl.deleteFramebuffer(t.ms.fb); };
  let paper = null;      // the clip's picture: a target to draw into and a canvas to give away
  function targets(w, h, s) {
    drop(T);
    rw = w; rh = h; const all = [], rb = [], tx = o => { const t = texture(gl, o); all.push(t); return t; }, tg = (c, z) => { const f = target(gl, c, z); all.push(f); return f; };
    T = { all, rb }; T.c = tx({ w, h, fmt: F16 }); T.z = tx({ w, h, fmt: Z24, filter: gl.NEAREST }); T.f = tg([T.c], T.z); T.fc = tg([T.c]);
    const n = Math.min(s.msaa, maxS); msaaOn = n > 1; T.ms = null;
    if (msaaOn) { const fb = gl.createFramebuffer(), c = gl.createRenderbuffer(), z = gl.createRenderbuffer(); rb.push(c, z); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.deleteFramebuffer(fb); msaaOn = false; } else T.ms = { fb, w, h }; }
    const mw = Math.max(64, Math.round(w * s.mirror)), mh = Math.max(64, Math.round(h * s.mirror)); T.m = tx({ w: mw, h: mh, fmt: F16, mip: true }); T.mz = tx({ w: mw, h: mh, fmt: Z24, filter: gl.NEAREST }); T.mf = tg([T.m], T.mz);
    // the clouds' own, smaller picture: finer in the saved clip
    const cl = shotSize ? Math.max(.62, s.cloud) : s.cloud; T.a = tx({ w: Math.max(2, Math.round(w * cl)), h: Math.max(2, Math.round(h * cl)), fmt: F16 }); T.fa = tg([T.a]); T.g = []; let a = w, b = h; for (let i = 0; i < s.glow + 1; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); const t = tx({ w: a, h: b, fmt: F16 }); T.g.push({ t, f: tg([t]) }); }
  }
  /** picks the sizes for the window (or the clip) and the step */
  function fit() {
    S = STEPS[step]; const [w, h] = shotSize || [W, H], s = shotSize ? STEPS[Math.max(step, 2)] : S, k = shotSize ? 1 : Math.min(1, Math.sqrt(s.out / (w * h))), ow = Math.max(2, Math.round(w * k)), oh = Math.max(2, Math.round(h * k)), q = shotSize ? 1 : Math.min(s.scale, Math.sqrt(s.max / (ow * oh))) * (step === 0 ? thrift : 1), a = Math.max(16, Math.round(ow * q)), b = Math.max(16, Math.round(oh * q));
    if (!shotSize && (canvas.width !== ow || canvas.height !== oh)) { canvas.width = ow; canvas.height = oh; } cw = ow; ch = oh; if (!T || a !== rw || b !== rh || T.step !== s) { targets(a, b, s); T.step = s; }
  }

  // ---------------------------------------------------------------- the measuring: card time where one can ask for it, else the pace of the pictures
  const meter = { q: [], ms: 0, n: 0, over: 0, under: 0, wait: performance.now() + 2500, top: 99, fell: 0, last: 0, pace: 16.7, busy: null };
  function measureBegin() { if (timer && !meter.busy && meter.q.length < 4) { meter.busy = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, meter.busy); } }
  function measureEnd() {
    if (meter.busy) { gl.endQuery(timer.TIME_ELAPSED_EXT); meter.q.push(meter.busy); meter.busy = null; } const now = performance.now(), gap = now - meter.last; meter.last = now; if (gap < 1500) meter.pace += (Math.min(gap, 200) - meter.pace) * .06;
    while (meter.q.length && gl.getQueryParameter(meter.q[0], gl.QUERY_RESULT_AVAILABLE)) { const q = meter.q.shift(), bad = gl.getParameter(timer.GPU_DISJOINT_EXT); if (!bad) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; meter.ms = meter.ms ? meter.ms + (ms - meter.ms) * .1 : ms; } gl.deleteQuery(q); }
    if (!auto || shotSize || quick) return; if (now < meter.wait) { meter.over = meter.under = 0; return; } const g1 = Math.min(gap, 400), t = timer && meter.ms;
    const slow = t ? (meter.ms > 13 && meter.pace > 18.2) || (meter.pace > 21 && meter.ms > 9) : meter.pace > 20.5, much = slow && (t ? meter.ms > 26 : meter.pace > 40), easy = t && meter.ms < 5.2 || meter.pace < 17.2 && now - meter.wait > 12000;
    meter.over = slow ? meter.over + g1 : Math.max(0, meter.over - 2 * g1); meter.under = easy ? meter.under + g1 : 0;
    const to = meter.over > (much ? 400 : 1000) && step > 0 ? Math.max(0, step - (much ? 2 : 1)) : meter.under > 7000 && step < Math.min(STEPS.length - 1, meter.top) ? step + 1 : step;
    if (step === 0 && meter.over > 700 && thrift > .6) { thrift *= .85; meter.over = 0; meter.wait = now + 1200; meter.ms = 0; meter.pace = 16.7; fit(); return; }
    if (to !== step) { if (to < step && ++meter.fell > 1) meter.top = to; step = to; meter.over = meter.under = 0; meter.wait = now + 1200; meter.ms = 0; meter.pace = 16.7; fit(); sky.size(...S.sky); }
  }

  // ---- the corner of the Stunt Park: its own shader, its own shadow for what is far off, the sky turned round
  let parkS = null, things = null, inPool = false; const gauge = createRing(), dents = new Float32Array(DENTS * 8);
  function parkShadow(sa, sb, kd, draw) {      // once: the sun does not move
    const n = small ? 1024 : 2048, t = texture(gl, { w: n, h: n, fmt: Z24, filter: gl.LINEAR }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); const f = target(gl, [], t); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of course.pieces) for (let i = 0; i < 3; i++) { const v = dot([sa, sb, kd][i], p.mid); lo[i] = Math.min(lo[i], v - p.rad); hi[i] = Math.max(hi[i], v + p.rad); }
    const h = [0, 1, 2].map(i => (hi[i] - lo[i]) / 2), m = [0, 1, 2].map(i => (hi[i] + lo[i]) / 2), M = [sa[0] / h[0], sb[0] / h[1], -kd[0] / h[2], 0, sa[1] / h[0], sb[1] / h[1], -kd[1] / h[2], 0, sa[2] / h[0], sb[2] / h[1], -kd[2] / h[2], 0, -m[0] / h[0], -m[1] / h[1], m[2] / h[2], 1];
    into(f); gl.clear(gl.DEPTH_BUFFER_BIT); use(gl, P.roadz, { uVP: M, uEyeW: [0, 0, 0] }); gl.bindVertexArray(cm.vao); for (const p of course.pieces) gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_INT, p.first * 4);
    return { t, f, u: mul([.5, 0, 0, 0, 0, .5, 0, 0, 0, 0, .5, 0, .5, .5, .5, 1], M), look: lookName, free() { t.free(); f.free(); } };
  }

  const layers = [];
  // the live water: made some seconds after the first picture, when the machine has shown what it can; a step lower the next time if a splash made the pictures halt
  let water = null, waterQ = -1; function waterCare(now) {
    if (water && car) water.size(car.box);
    if (water && water.on()) meter.wait = Math.max(meter.wait, performance.now() + 1500);      // no change of step in the middle of a splash: the water spares the machine itself
    if (shotSize || waterQ === -2 || (!water && layers.some(l => l.splash))) return; if (water ? !water.heavy() || water.on() || waterQ < 1 : now === undefined && (clock < 1.2 || (sky.painted < 1 && clock < 2.2))) return;
    waterQ = water ? waterQ - 1 : now !== undefined ? now : Math.max(0, step - (meter.ms > 6.5 ? 1 : 0)); if (water) { layers.splice(layers.indexOf(water.layer), 1); water.free(); } try { water = createWater(gl, { quality: waterQ }); } catch (e) { water = null; console.warn(e.message); } if (water) layers.push(water.layer); else waterQ = -2;
  }
  const g = {
    gl, canvas, get inner() { return { T, sky, P, WAVES, meter }; },
    course(buffer) { if (cm) cm.free(); if (parkS) { parkS.free(); parkS = null; } course = buildCourse(buffer); cm = uploadCourse(gl, course); prev = null; course.high = Math.max(...course.pieces.map(p => p.mid[2])) > 600; sky.place(lowClouds(course)); return course; },
    /** the corner of the Stunt Park in place of a course (nothing to load: worked out here, about a second) */
    park(o) { if (cm) cm.free(); if (parkS) { parkS.free(); parkS = null; } if (!P.park) make([['park', V_PARK, F_PARK], ['thing', V_THING, F_THING], ['thingz', V_THINGZ, F_NONE]]); course = cm = createPark(gl, { k: small ? 2 : 4, ...o }); if (!things) things = createThings(gl, { parked: o && o.parked, small }); prev = null; sky.place([]); return course; },
    car(buffer, { paint } = {}) {
      if (cmesh) cmesh.free(); car = readCar(buffer, { step: small ? 1 : 0 }); cmesh = uploadCar(gl, car); slots = carSlots(car, paint && !paint.length ? paint : paint ? { paint } : {}); { const i = car.meta.slots.findIndex(s => s[0] === 'lamp_tail') * 12 + 8; slots[i] = 1.15; slots[i + 1] = .004; slots[i + 2] = .022; } discs = null;
    },
    look(name) { lookName = LOOKS[name] ? name : 'last_light'; L = LOOKS[lookName]; quick = true; sky.look(lookName, LOWS); },
    size(w, h, scale = 1) { W = Math.max(2, Math.round(w * scale)); H = Math.max(2, Math.round(h * scale)); fit(); },
    /** compiles everything and paints the first sky, so that the first picture comes at once */
    warm(name) { make(LATE.splice(0)); for (const k in P) P[k].ready(); if (name) g.look(name); firstSky(); },
    frame, stats: () => ({ ms: meter.ms || meter.pace, w: rw, h: rh, step, thrift, pace: meter.pace, card, msaa: msaaOn }),
    step(n) { step = Math.max(0, Math.min(STEPS.length - 1, n)); fit(); sky.size(...S.sky); },
    /** the frame f (or the last one) as a picture of w x h points in a canvas of its own; the window keeps what it shows. shot(0, 0) frees the buffers */
    shot(w, h, f) {
      if (!w || !h) { if (eyes.clip) { drop(eyes.clip.T); for (const e of eyes.clip.expo) { e.t.free(); e.f.free(); } delete eyes.clip; } if (paper) { paper.t.free(); paper.f.free(); paper = null; } return canvas; }
      eye('clip'); shotSize = [w, h]; fit();
      if (!paper || paper.w !== w || paper.h !== h) { if (paper) { paper.t.free(); paper.f.free(); } const t = texture(gl, { w, h, fmt: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE] }), c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); paper = { w, h, t, f: target(gl, [t]), c, pen: c.getContext('2d', { alpha: false }), data: new ImageData(w, h) }; }
      frame(f || lastF); gl.bindFramebuffer(gl.FRAMEBUFFER, paper.f.fb); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(paper.data.data.buffer)); paper.pen.putImageData(paper.data, 0, 0); shotSize = null; eye('window'); return paper.c;
    },
    /** a look at one step: 'high' | 'mid' | 'low' | 'auto' */
    quality(q) { auto = q === 'auto'; const n = { high: 3, mid: 2, low: 0 }[q]; if (n !== undefined) g.step(n); },
    /** a place for other makers' layers (water.js): {before(api), draw(api), sea(): {tex, at: [x, y], half} | null, splash: true = I draw the splash myself}. See gfx/out/WATER_PLACE.txt */
    get water() { return water; }, waterNow(q) { waterCare(q); return water; },
    add(layer) { layers.push(layer); return () => { const i = layers.indexOf(layer); if (i >= 0) layers.splice(i, 1); }; },
    skyDone(max = 4000) { firstSky(); let n = 0; while (sky.painted < 1 && n++ < max) sky.step(4, clock); return sky.painted; },
  };

  /** where the near clouds stand: x, y, z, width in m. Where one falls from high up they line the way down, else they float out over the sea; none stands over the place where the jet rises */
  function lowClouds(c) { return Math.max(...c.pieces.map(p => p.mid[2])) > 600 ? [[300, -150, 1010, 210], [420, 170, 830, 300], [330, -230, 640, 380], [560, 260, 560, 420], [760, -420, 420, 560], [900, 640, 640, 480], [1500, -600, 380, 700], [330, 150, 330, 230]]
    : [[3000, -1700, 560, 900], [2600, 2300, 640, 900], [-1400, 1200, 560, 900], [-1800, -1500, 620, 1000], [700, -1900, 560, 850]]; }
  function wheelDisc() {      // the wheel smeared round its axle, and where its disc stands
    ring = ring || (() => { const t = texture(gl, { w: 256, h: 256, fmt: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE] }), z = texture(gl, { w: 256, h: 256, fmt: Z24, filter: gl.NEAREST }), r = texture(gl, { w: 128, h: 1, fmt: F16 }); return { t, r, f: target(gl, [t], z), fr: target(gl, [r]) }; })();
    const R = car.radius[0]; gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); into(ring.f); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); use(gl, P.pic, { uR: R, uBone: 1, uSlot: slots }); gl.bindVertexArray(cmesh.vao); gl.drawElements(gl.TRIANGLES, cmesh.count, cmesh.type, 0); gl.disable(gl.DEPTH_TEST); into(ring.fr); use(gl, P.ring, { uPic: ring.t }); tri();
    // how far out the rim stands: the outermost point of the wheel's metal
    let out = 0; const n = car.points, F = new Float32Array(car.data), B = new Uint8Array(car.data); for (let i = 0; i < n; i++) if (B[i * 20 + 18] === 1 && B[i * 20 + 16] !== 6) out = Math.max(out, -F[i * 5 + 1]);
    discs = []; for (let i = 0; i < 4; i++) discs.push(car.radius[i] * .79, (i & 1 ? 1 : -1) * out * .93, 0, 0);
  }
  function firstSky() { if (!quick) return; quick = false; const s = S.sky[0] > 1024 ? [1024, 256] : S.sky; sky.size(...s); let n = 0; while (!sky.painted && n++ < 3000) sky.step(8, clock); sky.size(...S.sky); }

  function camera(c, aspect) { const F = turn(c.q, [1, 0, 0]), R = turn(c.q, [0, 1, 0]), U = turn(c.q, [0, 0, 1]), ty = Math.tan(c.fov_deg * D / 2), tx = ty * aspect, A = (FAR + NEAR) / (FAR - NEAR), B = 2 * FAR * NEAR / (FAR - NEAR);
    return { at: [...c.at], F, R, U, tx, ty, A, B, vp: [R[0] / tx, U[0] / ty, F[0] * A, F[0], R[1] / tx, U[1] / ty, F[1] * A, F[1], R[2] / tx, U[2] / ty, F[2] * A, F[2], 0, 0, -B, 0], ray: [...F, ...R.map(v => v * tx), ...U.map(v => v * ty)] }; }

  /** the folds of this picture: f.dents = [{at, dir, deep, wide}], deepest first */
  function folds(f) { const l = f.dents || [], n = Math.min(step === 0 ? 4 : DENTS, l.length); for (let i = 0; i < n; i++) { const d = l[i]; dents.set([d.at[0], d.at[1], d.at[2], d.deep, d.dir[0], d.dir[1], d.dir[2], Math.max(.05, d.wide)], i * 8); } return { uDent: dents, uDentN: n }; }
  function frame(f) {
    if (!f || !f.cam || !car) return; lastF = f; const dt = Math.min(.1, Math.max(0, f.dt)); clock += dt; count++; if (!T) fit(); firstSky(); if (LATE.length && sky.painted && count > 2) make(LATE.splice(0)); if (!discs && P.disc && ['pic', 'ring', 'disc'].every(k => P[k].done())) wheelDisc(); const wetReady = P.water && P.water.done(); measureBegin();
    if (count % S.every === 0 && !shotSize) sky.step(S.tiles, clock); const N = sky.now(), def = sky.def(), park = !!(course && course.park), way = park ? PARK_SKY * D : 0, sunAz = sky.sunAz() + way, sun = dirOf(sunAz / D, L.key), round = v => [v[0] * Math.cos(way) - v[1] * Math.sin(way), v[0] * Math.sin(way) + v[1] * Math.cos(way), v[2]];
    const cam = camera(park ? parkEye(f.cam, f.pose, WAVES, f.t) : above(f.cam, WAVES, f.t), cw / ch), E = cam.at, px = 2 * cam.ty / rh, pose = f.pose, cX = turn(pose.subarray ? [pose[3], pose[4], pose[5], pose[6]] : pose.slice(3), [1, 0, 0]), q = [pose[3], pose[4], pose[5], pose[6]], cY = turn(q, [0, 1, 0]), cZ = turn(q, [0, 0, 1]), cP = [pose[0] - E[0], pose[1] - E[1], pose[2] - E[2]], carM = frameM(cX, cY, cZ, cP), carI = inv(carM);
    const road = course ? course.under([pose[0], pose[1], pose[2]]) : { n: [0, 0, 1], p: [0, 0, -1e3], w: 0, dist: 1e3 }, rp = sub(road.p, E), pl = [...road.n, -dot(road.n, rp)], near = road.w > .01;
    const sw = car.meta.swing, hang = sw && !(f.loose && f.loose[sw.name]) ? carSwing(sw, f.hist) : null; carBones(car, f.wheels, bones, hang ? { ...f.loose, [sw.name]: hang } : f.loose); const fold = folds(f), broken = f.broken || {}; const spin = Math.min(1, Math.max(0, (Math.abs(f.speed) - 9) / 14));
    const light = { uRnd: rnd, uAmbC: ambT, uWind: round([.883, .469, 0]).slice(0, 2), uSunAz: sunAz, uSkyA: N.a, uSkyB: N.b, uSkyT: [N.mix, clock - N.ta, clock - N.tb, Math.max(0, Math.log2(px * S.sky[0] / 9))], uSun: sun, uSunC: L.sun, uSeaB: L.sea, uEyeW: E, uHaze: [L.haze[0], L.haze[1], 0, L.glint] };
    const high = course && course.high, kd = dirOf(sunAz / D + (high ? L.keyAz : 0), park ? Math.max(L.key, PARK_KEY) : high ? L.keyEl : L.key), looks = {};
    // what a piece is made of: black glass in the rain, damp concrete, light concrete in the sun
    const stuff = n => looks[n] || (looks[n] = (dry => { const rain = n === 'rain', wetness = dry ? .22 : rain ? .8 : 1, roadC = dry ? L.dry : rain ? L.dry.map((v, i) => v * .06 + L.wet[i] * .9) : L.wet; return { dry, wetness, roadC, u: { uKeyC: dry ? L.keyC : L.sun, uBodyC: dry ? L.dry.map(v => v * .34) : [.05, .052, .062], uRoad: [wetness, dry ? .8 : .5, dry ? .55 : .35, 1], uRoadC: [...roadC, dry ? .5 : .75], uLineC: dry ? L.mark : L.line, uEdgeL: dry ? L.edge.map(v => v * .12) : L.edge, uRung: rain ? 1 : 0 } }; })(n === 'dry'));
    const here = stuff(road.look || (course ? course.look : 'wet')), wetness = here.wetness, roadC = here.roadC, dry = here.dry, kc = here.u.uKeyC;

    // light from six sides
    into(ambF); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); use(gl, P.ambc, { ...light, uAmbC: null }); tri();

    const own = !layers.some(l => l.splash), pool = layers.map(l => l.sea && l.sea(f)).find(Boolean), api = { gl, f, t: f.t, dt, cam, eye: E, depth: null, target: null, w: 0, h: 0, light, draw: tri, use: (p, u) => use(gl, p, u), shot: !!shotSize }; for (const l of layers) if (l.before) l.before(api);

    // the waves
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
    WAVES.forEach((w, k) => { if (k === 2 && E[2] > 700 && count > 3) return; w.list.forEach((a, i) => { w.u[i * 4] = a[0]; w.u[i * 4 + 1] = a[1]; w.u[i * 4 + 2] = a[2]; w.u[i * 4 + 3] = (a[3] - a[4] * f.t) % 6.283185; }); into(w.fb); use(gl, P.waves, { uW: w.u, uLen: w.L }); tri(); gl.bindTexture(gl.TEXTURE_2D, w.tex.tex); gl.generateMipmap(gl.TEXTURE_2D); });

    // the car's shadow
    const sm = shadowMap(S.shadow), tall = car.box[1][2], mid = [0, 1, 2].map(i => cP[i] + cZ[i] * (tall > 2.2 ? tall * .47 : .55)), sa = unit(cross(kd, [0, 0, 1])), sb = cross(sa, kd), hs = tall > 2.2 ? 4.4 : 3.1, sr = tall > 2.2 ? 6 : 4; const lm = [sa[0] / hs, sb[0] / hs, -kd[0] / sr, 0, sa[1] / hs, sb[1] / hs, -kd[1] / sr, 0, sa[2] / hs, sb[2] / hs, -kd[2] / sr, 0, -dot(sa, mid) / hs, -dot(sb, mid) / hs, dot(kd, mid) / sr, 1];
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); into(sm.f); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); use(gl, P.carz, { uCar: carM, uVP: lm, u_bone: bones, ...fold }); gl.bindVertexArray(cmesh.vao); gl.drawElements(gl.TRIANGLES, cmesh.count, cmesh.type, 0); gl.disable(gl.POLYGON_OFFSET_FILL);
    const shadow = { uShadow: sm.t, uShM: mul([.5, 0, 0, 0, 0, .5, 0, 0, 0, 0, .5, 0, .5, .5, .5, 1], lm), uShP: [1, .0016, .0016, 2 * sr] };
    if (course) {      // the course's shadow on itself, a wide map
      const wm = shadowMap(S.shadow < 1024 ? 1025 : 2048), hw = 80, dr = 700, c = [0, 1, 2].map(i => cP[i] + cam.F[i] * 48), t = 2 * hw / wm.n, k1 = dot(sa, [E[0] + c[0], E[1] + c[1], E[2] + c[2]]), k2 = dot(sb, [E[0] + c[0], E[1] + c[1], E[2] + c[2]]), o1 = k1 - Math.round(k1 / t) * t, o2 = k2 - Math.round(k2 / t) * t, wl = [sa[0] / hw, sb[0] / hw, -kd[0] / dr, 0, sa[1] / hw, sb[1] / hw, -kd[1] / dr, 0, sa[2] / hw, sb[2] / hw, -kd[2] / dr, 0, -(dot(sa, c) - o1) / hw, -(dot(sb, c) - o2) / hw, dot(kd, c) / dr, 1];
      into(wm.f); gl.clear(gl.DEPTH_BUFFER_BIT); use(gl, P.roadz, { uVP: wl, uEyeW: E }); gl.bindVertexArray(cm.vao); for (const p of course.pieces) { const m = sub(sub(p.mid, E), c), a = dot(sa, m), b = dot(sb, m); if (Math.abs(a) < hw + p.rad && Math.abs(b) < hw + p.rad) gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_INT, p.first * 4); }
      if (park && things) { things.set(f.things, course.ground.things); use(gl, P.thingz, { uVP: wl, uEyeW: E }); things.each(u => set(gl, P.thingz, u)); }
      shadow.uShadowW = wm.t; shadow.uShW = mul([.5, 0, 0, 0, 0, .5, 0, 0, 0, 0, .5, 0, .5, .5, .5, 1], wl); shadow.uShOn = 1;
    } else { shadow.uShadowW = sm.t; shadow.uShOn = 0; }
    const bulb = car.meta.bulb, bi = bulb ? car.names.indexOf(bulb.bone) : -1, bb = bi > 0 ? bones.subarray(16 * bi, 16 * bi + 16) : null, bp = bb ? [0, 1, 2].map(k => bb[k] * bulb.at[0] + bb[4 + k] * bulb.at[1] + bb[8 + k] * bulb.at[2] + bb[12 + k]) : bulb ? bulb.at : null;      // the floor lamp's light goes where the lamp goes
    const carU = { ...light, ...shadow, ...fold, uBroken: [broken.lamp ? 1 : 0, broken.glass ? 1 : 0, ...car.glass], uBulb: bp && !broken.lamp ? [...[0, 1, 2].map(i => cP[i] + cX[i] * bp[0] + cY[i] * bp[1] + cZ[i] * bp[2]), bulb.power * (L.warm || 1)] : [0, 0, 0, 0], uKeyD: kd, uKeyC: kc, uCar: carM, uVP: cam.vp, u_bone: bones, uSlot: slots, uSpin: spin, uPlane: near ? pl : [0, 0, 1, -99], uPlaneN2: [...road.n, near ? road.w : 0], uRoadC: [...roadC, 1], uRoad: [wetness, 0, 0, 0], uLampK: L.lamp, uRim: L.rim, uEyeL: [1, .9, .8].map(v => v * EYE_LIGHT * (.75 + .25 * (f.near || 0))), uAirK: 1 - Math.min(1, road.w * 1.5) };
    const drawCar = u => { use(gl, P.car, { ...carU, ...u }); gl.bindVertexArray(cmesh.vao); gl.drawElements(gl.TRIANGLES, cmesh.count, cmesh.type, 0);
      if (spin > .4 && discs) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE); use(gl, P.disc, { ...light, uCar: carM, uVP: cam.vp, u_bone: bones, uDiscs: discs, uRing: ring.r, uSpin: spin, uFlip: [0, 0, 0, 0], uEyeP: [0, 0, 0], ...u }); gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 4); gl.depthMask(true); gl.disable(gl.BLEND); } };

    // the car once more, mirrored in the road under it
    const mirrored = near && !dry && dot(pl, [0, 0, 0]) + pl[3] > .02;
    if (mirrored) { into(T.mf); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); const h = pl[3]; drawCar({ uFlip: pl, uEyeP: road.n.map(v => -2 * h * v), uFlat: 1, uLampK: L.lamp.map(v => v * 3) }); gl.disable(gl.CULL_FACE); gl.bindTexture(gl.TEXTURE_2D, T.m.tex); gl.generateMipmap(gl.TEXTURE_2D); }

    // the scene
    const scene = msaaOn ? T.ms : T.f; into(scene); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CW); drawCar({ uFlip: [0, 0, 0, 0], uEyeP: [0, 0, 0], uFlat: 0 }); gl.disable(gl.CULL_FACE);
    if (park) { if (parkS && parkS.look !== lookName) { parkS.free(); parkS = null; } if (!parkS) { parkS = parkShadow(sa, sb, kd); into(scene); gl.enable(gl.DEPTH_TEST); } const w = car.hubs.map(h => h.map(Math.abs)), b = car.box, u = { ...light, ...shadow, ...course.u, uKeyD: kd, uKeyC: kc, uVP: cam.vp, uFilm: WAVES[2].tex, uFoamC: L.foam, uPool: pool ? pool.tex : rnd, uPoolP: pool ? [pool.at[0], pool.at[1], pool.half, 1] : [0, 0, 1, 0], uCarBox: [(b[1][0] - b[0][0]) / 2, (b[1][1] - b[0][1]) / 2, tall > 2.2 ? 1 : 0, near ? 1 : 0], uCarWh: [w[0][0], w[0][1], tall > 2.2 ? .5 : .26, tall > 2.2 ? .42 : .19], uCarInv: carI, uPx: px, uShadowS: parkS.t, uShS: parkS.u, uTail: [...[0, 1, 2].map(i => cP[i] + cX[i] * (b[0][0] - .5) + cZ[i] * (tall > 2.2 ? car.lamps.rear[0][2] : .35)), near ? .09 * L.lamp[0] : 0] };
      if (things) { use(gl, P.thing, { ...light, ...shadow, uKeyD: kd, uKeyC: kc, uVP: cam.vp, uPx: px }); things.each(u => set(gl, P.thing, u)); }
      use(gl, P.park, u); gl.bindVertexArray(cm.vao); for (const p of course.pieces) { const m = sub(p.mid, E); if (dot(m, cam.F) < -p.rad) continue; gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_INT, p.first * 4); }
    } else if (course) { const lamps = car.lamps || {}, tail = lamps.rear || lamps.tail, tm = [(tail ? tail[0][0] : car.box[0][0]) - .5, 0, .35]; use(gl, P.road, { ...light, ...shadow, uKeyD: kd, uVP: cam.vp, uMirror: T.m, uFilm: WAVES[2].tex, uMir: [0, 0, 0, mirrored ? road.w : 0], uCarBox: [2.36, .98, 1.1, near ? 1 : 0], uCarInv: carI, uRes: [rw, rh], uPx: px, uTail: [...[0, 1, 2].map(i => cP[i] + cX[i] * tm[0] + cZ[i] * tm[2]), near ? .16 * L.lamp[0] : 0] });
      gl.bindVertexArray(cm.vao); let was = ''; for (const p of course.pieces) { const m = sub(p.mid, E); if (dot(m, cam.F) < -p.rad) continue; if (p.look !== was) set(gl, P.road, stuff(was = p.look).u); gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_INT, p.first * 4); } }
    const sp = new Float32Array(16); (own ? f.water || [] : []).slice(0, 4).forEach((w, i) => sp.set([w.at[0], w.at[1], w.age, Math.max(.05, w.force || 1)], i * 4)); const tg = course && course.target;
    gl.depthMask(false); const back = { ...light, uRay: cam.ray, uPx: px, uW0: WAVES[0].tex, uW1: WAVES[1].tex, uW2: WAVES[2].tex, uSeaP: [f.t, 1, 1, L.skirt], uSplash: sp, uPool: pool ? pool.tex : rnd, uPoolP: pool ? [pool.at[0], pool.at[1], pool.half, 1] : [0, 0, 1, 0], uFoamC: L.foam, uKeyT: L.keyC, uTarget: tg ? [tg[0], tg[1], 0, tg[2]] : [0, 0, 0, 0], uDisc: L.disc, uDiscC: L.discC, uHalo: L.halo, uStars: L.stars, uSunTrue: round(sky.sunDir()) }; use(gl, P.sea, back); tri(); use(gl, P.sky, back); tri(); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
    if (msaaOn) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.f.fb); gl.blitFramebuffer(0, 0, rw, rh, 0, 0, rw, rh, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }

    // the clouds beside the way, in half size, laid over the picture
    const lc = sky.painted || !quick ? sky.lows() : []; if (lc.length) { const v = lc.map(c => ({ ...c, m: sub(c.mid, E) })).filter(c => dot(c.m, cam.F) > -c.r && Math.hypot(...c.m) < 9000).sort((a, b) => Math.hypot(...a.m) - a.r - Math.hypot(...b.m) + b.r).slice(0, 10);
      if (v.length) { const ids = new Int32Array(10); v.forEach((c, i) => { ids[i] = c.i; }); gl.disable(gl.BLEND); into(T.fa); use(gl, P.low, { ...light, ...sky.volumes(), uDepth: T.z, uRay: cam.ray, uZ: [cam.B, cam.A], uSrc: [rw, rh], uIds: ids, uN: v.length, uPx: px * rw / T.a.w, uSteps: s0(S).march, uKey: sky.lowSun, uKeyC: L.keyC.map((v, i) => v * .45 + L.sun[i] * .55), uK2: L.low }); tri();
        into(T.fc); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); use(gl, P.lay, { uT: T.a, uPxl: [1 / T.a.w, 1 / T.a.h] }); tri(); gl.disable(gl.BLEND); } }

    // water and air
    if (layers.length) { const hit = layers.map(l => l.where && l.where()).find(Boolean) || f.water && f.water[0] && f.water[0].at; if (hit) inPool = !!course.park && poolD(hit[0], hit[1]) < 4; api.back = inPool && course.park ? { ...back, uSeaP: [f.t, .05, 1, 0], uSeaB: [.020, .082, .088] } : back; api.depth = T.z; api.color = T.c; api.target = T.fc; api.w = rw; api.h = rh; for (const l of layers) if (l.draw) { into(T.fc); l.draw(api); } gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.depthMask(true); }
    if (wetReady) air(f, cam, E, light, carI, px, dry);

    // glow and how bright the picture is
    gl.disable(gl.BLEND); T.g.forEach((b, i) => { into(b.f); const s = i ? T.g[i - 1].t : T.c; use(gl, P.down, { uT: s, uPxl: [1 / s.w, 1 / s.h], uFirst: i ? 0 : 1 }); tri(); }); const top = T.g[T.g.length - 1];
    const e0 = expo[expoI], e1 = expo[1 - expoI]; expoI = 1 - expoI; into(e1.f); use(gl, P.expo, { uT: T.g[Math.min(3, T.g.length - 1)].t, uOld: e0.t, uE: L.expo, uAd: prev ? 1 - Math.exp(-dt / .45) : 1 }); tri();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.g.length - 1; i > 1; i--) { into(T.g[i - 1].f); const s = T.g[i].t; use(gl, P.up, { uT: s, uPxl: [1 / s.w, 1 / s.h], uW: [.75, .8, .85, .9, .95, 1][i - 1] || 1 }); tri(); } gl.disable(gl.BLEND);

    // the lens: from where a point stands now to where it stood a picture ago
    const cut = !prev || Math.hypot(...sub(E, prev.at)) > 40 || dt <= 0; let p0 = cam.vp, p1 = cam.vp;
    if (!cut) { const o = sub(E, prev.at), mv = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...o, 1]; p0 = mul(prev.vp, mv); p1 = mul(prev.vp, mul(prev.car, carI)); }
    if (shotSize) into(paper.f); else into(null, cw, ch); const blur = !cut && s0(S).blur ? Math.min(1.4, .5 / 60 / Math.max(dt, 1 / 240)) : 0, gl0 = L.lens, levels = T.g.length;
    use(gl, P.lens, { uUp: shotSize ? -1 : 1, uT: T.c, uB: T.g[1].t, uX: e1.t, uDepth: T.z, uP0: p0, uP1: p1, uRay: cam.ray, uM: [blur, .035, cw / ch, blur ? s0(S).blur : (rw < cw ? -1 : 0)], uL: [gl0[0] / levels * 2.2, gl0[1], gl0[2], gl0[3]], uZ: [cam.B, cam.A], uSrc: [rw, rh], uEyeZ: E[2], uSeed: count % 64, uFx: msaaOn ? 0 : 1 }); tri();
    if (!shotSize) { const r = gauge.step(dt, f.nitro); if (r.alpha > 0 && P.gauge) { const u = Math.min(ch, cw * .75) / 1080, k = 40 * u + 2; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(cw / 2 - k), Math.floor(ch / 2 - k), Math.ceil(2 * k), Math.ceil(2 * k)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use(gl, P.gauge, { uM: [cw / 2, ch / 2, u], uL: [r.level, r.alpha] }); tri(); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); } }      // the ring of the nitrous: only in the window, never in a clip; nothing to tell = nothing drawn
    prev = { at: E, vp: cam.vp, car: carM }; measureEnd(); waterCare();
  }
  const s0 = s => (shotSize ? STEPS[Math.max(step, 3)] : s);

  function air(f, cam, E, light, carI, px, dryNow) {
    const h = f.hist, gas = f.nitro && f.nitro.hist; for (let i = 0; i < HIST; i++) { const o = i * 12; hbuf[o] = h[o] - E[0]; hbuf[o + 1] = h[o + 1] - E[1]; hbuf[o + 2] = h[o + 2] - E[2]; for (let k = 3; k < 12; k++) hbuf[o + k] = h[o + k]; if (gas) hbuf[o + 11] += 4 * Math.round(8 * Math.min(1, gas[i])); }
    gl.bindTexture(gl.TEXTURE_2D, histTex.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 3, HIST, gl.RGBA, gl.FLOAT, hbuf);
    into(T.fc); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.bindVertexArray(vao);
    const u = { ...light, uVP: cam.vp, uCamR: [...cam.R, 0], uCamU: [...cam.U, 0], uScr: [rw / rh, px], uDepth: T.z, uZ: [cam.B, cam.A], uRes: [rw, rh], uHist: histTex, uCarInv: carI, uDT: 1 / 120, uT: f.t }, k = s0(S).parts;
    const drops = (n, o) => {  use(gl, P.water, { ...u, ...o }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(n * k)); };
    if (!layers.some(l => l.splash)) for (const w of (f.water || []).slice(0, 3)) if (w.age < 8) { const hard = Math.min(1, (Math.hypot(...(w.vel || [0, 0, -60])) / 50) ** 2); drops(Math.round(5200 * Math.max(.3, Math.sqrt(hard))), { uAt: [w.at[0] - E[0], w.at[1] - E[1], w.at[2] - E[2], w.age], uVel: [...(w.vel || [0, 0, 0]), Math.min(1.6, Math.max(.1, w.force || 1)) * Math.max(.12, hard)], uK: [0, 5200, 1, 1] }); }
    const wet = dryNow ? .45 : 1; for (const t of (f.touches || []).slice(0, 8)) if (t.age < .8 && t.force > .04) { const v = [h[7], h[8], h[9]]; drops(140, { uAt: [t.at[0] - E[0], t.at[1] - E[1], t.at[2] - E[2], t.age], uVel: [...v, Math.min(1.3, .35 + t.force)], uK: [1, 140, 1, wet] }); }
    if (f.speed > 6 && car) drops(1100, { uAt: [0, 0, 0, 0], uVel: [h[7], h[8], h[9], 1], uK: [2, 1100, 1, wet * (dryNow ? .25 : 1)], uHub: car.hubs.flat() });
    if (f.speed > 14) { const b = car.box, n = Math.round(720 * Math.max(.4, k)); use(gl, P.water, { ...u, uAt: [0, 0, 0, 0], uVel: [h[7], h[8], h[9], 1], uK: [3, n, 1, 720 / n], uHub: [b[0][0] + .1, b[1][1] * .8, .8, 0, 0, 0, 0, 0, 0, 0, 0, 0] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    if (gas && gas.some(v => v > 0)) { const b = car.jets || car.meta.jets || [car.hubs[1][0] - car.radius[0] * 1.25, car.box[1][1] * .97, car.hubs[1][2] * 1.75], n = Math.round(420 * Math.max(.4, k)), big = car.box[1][2] > 2.2 ? 1.5 : 1; use(gl, P.water, { ...u, uAt: [0, 0, 0, 0], uVel: [h[7], h[8], h[9], 1], uK: [4, n, big, 420 / n], uHub: [...b, 0, 0, 0, 0, 0, 0, 0, 0, 0] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    gl.disable(gl.BLEND);
  }
  return g;
}
