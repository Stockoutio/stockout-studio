// Stunt Studio, made by Stockout Studio
// gfx_sky.js: the sky. Air (Rayleigh, haze, ozone, light scattered many times), clouds as real bodies (towers of puffs on puffs with
// billows down to 30 m, a storm's anvil, a broken burning sheet, high streaks), painted into one panorama in small tiles, again and again,
// so that it costs little and lives. Metres; x ahead, y right, z up. Sun = 1; the grade at the end brings it to the picture's units.
import { TRI, NOISE, PANO, program, use, texture, target } from './gfx_gl.js';

const rng = s => { let a = Math.imul(s + 1, 2654435761) >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const RG = 6360000, D = Math.PI / 180;

// ---------------------------------------------------------------- where the clouds stand: azimuth, km away, top (m), width and depth (km)
const mass = (az, km, top, w, d, seed, o = {}) => ({ type: 3, az, km, top, w, d, seed, base: 800, sig: .045, sq: 1, wisp: .6, bump: 1, soft: 55, fall: .2, peak: 0, lean: .1, ...o });
const anvil = (az, km, base, top, w, d, seed, o = {}) => ({ type: 2, az, km, base, top, w, d, seed, sig: .007, sq: 1, wisp: 1, bump: .6, soft: 260, fall: 0, peak: 0, lean: 0, ...o });
const bank = (az, km, base, top, w, d, seed, sq = .16) => ({ type: 1, az, km, base, top, w, d, seed, sig: .02, sq, wisp: 1.2, bump: .7, soft: 90, fall: 0, peak: 0, lean: 0 });

function heroes() {      // a gate of towers round the sun; the first ones get the finest grid
  return [mass(-14, 31, 10600, 21, 9, 11, { bump: 1.1, peak: .17, base: 650, hero: 1 }), mass(43, 42, 10400, 27, 12, 21, { bump: 1.1, peak: -.17, base: 700, hero: 1 }), anvil(44, 43, 9300, 11600, 62, 34, 22, { hero: 1 }),
    mass(-41, 45, 6900, 20, 8, 12, { base: 700, peak: -.1 }), mass(3.5, 66, 3900, 11, 6, 13), mass(29, 74, 4000, 13, 7, 24)];
}
function ring() {
  const r = rng(5), c = [[78, 50, 7600, 30, 9, -.12], [104, 37, 4200, 22, 7, -.3], [127, 56, 9400, 40, 12, .2], [150, 42, 4700, 24, 8, .1], [175, 53, 10200, 44, 12, -.1], [203, 39, 5200, 26, 8, .25], [227, 60, 9200, 46, 12, 0],
    [252, 40, 4600, 24, 8, -.2], [274, 50, 8800, 36, 11, .15], [297, 36, 4100, 20, 7, .1], [311, 58, 7800, 30, 10, -.2]].map(([a, k, t, w, d, p], i) => mass(a, k, t, w, d, 60 + i, { peak: p, wisp: .4 + .4 * r(), lean: .03 + .13 * r() }));
  // a low broken deck far out that ties the feet together, not under the sun
  for (let i = 0; i < 12; i++) { const a = 34 + i * 27.5 + 8 * (r() - .5); c.push(mass(a, 64 + 26 * r(), 1500 + 1300 * r(), 30 + 14 * r(), 8, 600 + i, { wisp: .8, peak: .8 * (r() - .5), base: 780 })); }
  return c;
}
const bars = () => [bank(10, 74, 1500, 1900, 26, 9, 400, .12), bank(24, 82, 1900, 2250, 30, 9, 401, .12), bank(-14, 27, 420, 900, 20, 8, 501), bank(44, 36, 430, 950, 22, 8, 503)];
const EVENING = { acb: [[22, 36, 52, 21, .72], [110, 30, 50, 19, .6], [-85, 28, 45, 18, .6], [190, 34, 55, 20, .55]], ci: [9800, .34], cib: [[-22, 30, 34, 15, .62], [-75, 44, 50, 14, .6], [150, 24, 50, 14, .6], [62, 22, 30, 9, .5]] };

/** the four times of day. Colours: air, sunlit cloud, the cloud's own shade, the sheets; fire = the furnace of the lowest air round the sun */
export const SKIES = {
  last_light: { az: 16, el: .25, mie: .95, mieH: 1300, mieG: .76, strat: .25, ozone: 1.9, ac: [4600, 4960, .015, 700], ...EVENING,
    gain: 26, sat: 1.12, tint: [1, .95, 1.05], air: 1, airSat: 1.15, airT: [1, 1, 1.12], dirT: [1.35, 1.2, 1.1], ambT: [.42, .46, .7], shtT: [1, .72, 1.15], fire: [.7, 2.4, 26, .04], fireT: [1, .4, .055], fireIn: [1, .52, .12], gold: 1, rays: .55, clouds: () => [...heroes(), ...ring(), ...bars()] },
  sunset: { az: 16, el: 5, mie: 1.5, mieH: 1300, mieG: .76, strat: .3, ozone: 1.9, ac: [4600, 5150, .011, 760], ...EVENING,
    gain: 7.8, sat: 1.2, tint: [1, .96, 1], air: 1.25, airSat: 1.1, airT: [1, .92, .97], dirT: [1.28, .68, .3], ambT: [.36, .34, .6], shtT: [1.22, .55, .25], fire: [.65, 3.8, 30, .05], fireT: [1, .38, .1], fireIn: [1, .54, .22], gold: 1, rays: .6, clouds: () => [...heroes(), ...ring(), ...bars()] },
  night: { az: 18, el: 18, mie: .7, mieH: 1300, mieG: .76, strat: 0, ozone: 1.6, ac: [4500, 4800, .0055, 560], acb: [[24, 32, 52, 19, .6], [-120, 34, 60, 20, .42], [130, 40, 50, 18, .4]], ci: [9800, .1], cib: [[60, 30, 60, 14, .5]],
    gain: 3.4, sat: .9, tint: [.66, .84, 1.16], air: .55, airSat: 1, airT: [.8, .95, 1.2], dirT: [1.07, 1.2, 1.45], ambT: [.55, .55, .55], shtT: [.42, .42, .42], fire: [0, 1, 1, 0], fireT: [0, 0, 0], fireIn: [0, 0, 0], gold: 0, rays: .4, clouds: () => [...heroes().filter((c, i) => i !== 2), ...ring()] },
  day: { az: 40, el: 48, mie: .55, mieH: 1300, mieG: .76, strat: 0, ozone: 1, ac: [4600, 5000, .004, 700], acb: [], ci: [9800, .22], cib: [[-20, 45, 70, 20, .7], [150, 40, 70, 20, .7]],
    gain: 8, sat: 1.1, tint: [1, 1, 1], air: 1.3, airSat: 1, airT: [.75, 1, 1.15], dirT: [1.25, 1.19, 1.1], ambT: [.9, 1, 1.15], shtT: [1, 1, 1], fire: [0, 1, 1, 0], fireT: [0, 0, 0], fireIn: [0, 0, 0], gold: 0, rays: 0, clouds: () => [...heroes().filter((c, i) => i !== 2), ...ring()] },
};

// ---------------------------------------------------------------- the clouds' bodies: puffs on puffs
function puffs(c) {
  const R = rng(c.seed), r = (a, b) => a + (b - a) * R(), n = () => r(-1, 1) + r(-1, 1), out = [], W = c.w * 1000, Dp = c.d * 1000, H = c.top - c.base;
  const dir = lo => { for (;;) { const d = [r(-1, 1), r(-1, 1), r(lo, 1)], q = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; if (q < 1 && q > .1) { const k = 1 / Math.sqrt(q); return [d[0] * k, d[1] * k, d[2] * k]; } } };
  const tower = (x, y, h, r0, kids, gk) => {
    let z = .35 * r0; const an = r(0, 6.283), dx = Math.cos(an), dy = Math.sin(an);
    while (z < h - .3 * r0) {
      const u = z / h; let q = r0 * (1 - .5 * u ** 1.6) * r(.82, 1.18) * (1 + .22 * Math.exp(-(((u - .86) / .13) ** 2)));
      q = Math.min(q, (h - z) * 1.05 + .1 * r0); out.push(x, y, c.base + z, q);
      for (let k = 0; k < kids; k++) {
        const d = dir(-.55), rc = q * r(.26, .56), s = q * r(.7, .98), cx = x + d[0] * s, cy = y + d[1] * s, cz = c.base + z + d[2] * s; out.push(cx, cy, cz, rc);
        for (let g = 0; g < gk; g++) { const e = dir(-.5); if (e[0] * d[0] + e[1] * d[1] + e[2] * d[2] < -.1) continue; const m = rc * r(.75, 1); out.push(cx + e[0] * m, cy + e[1] * m, cz + e[2] * m, rc * r(.26, .55)); }
      }
      const dz = q * r(.5, .8); z += dz; x += dx * n() * .16 * q + c.lean * dz; y += dy * n() * .16 * q;
    }
  };
  if (c.type === 3) {
    const pw = r(.9, 2.4), pk = [[c.peak * W, 0, H, .42 * Dp]], np = Math.max(2, Math.round(W / (1.15 * Dp))), kids = c.hero ? 13 : 9, gk = c.hero ? 7 : 3;
    if (H > 5500) for (let t = 0; t < 3; t++) pk.push([c.peak * W + (t & 1 ? -1 : 1) * Dp * r(.22, .62), r(-.2, .2) * Dp, H * r(.6, .9), Dp * r(.26, .42)]);
    for (let t = 1; t < np * 2; t++) pk.push([r(-.46, .46) * W, r(-.2, .2) * Dp, H * r(.3, .74), Dp * r(.24, .55)]);
    const r0 = Math.min(.17 * Dp, .36 * H), m = Math.min(90, Math.round(7 * W / Dp));
    for (const k of pk) tower(k[1], k[0], k[2], Math.min(r0 * r(.95, 1.25), .4 * k[2]), kids, gk);
    for (let t = 0; t < m; t++) {
      const y = r(-.5, .5), x = r(-.42, .42); let h = .12 * H * r(.6, 1.9); const ed = 1 - Math.abs(2 * y) ** 4;
      for (const k of pk) { const dy = (y * W - k[0]) / k[3], dx = (x * Dp - k[1]) / (.42 * Dp); h = Math.max(h, k[2] * Math.exp(-(Math.abs(dy) ** pw) - dx * dx) * r(.6, 1)); }
      h *= .45 + .55 * ed; tower(x * Dp, y * W, h, Math.min(r0 * r(.55, 1), .62 * h), kids, gk);
    }
  } else if (c.type === 1) {
    const q = .5 * H / c.sq, m = Math.min(300, Math.round(6 + 1.6 * W * Dp / (q * q)));
    for (let t = 0; t < m; t++) {
      const y = r(-.5, .5) * W, k = r(.35, 1) * (1 - .55 * Math.abs(2 * y / W) ** 3), x = n() * .27 * Dp, z = c.base + .25 * q * k; out.push(x, y, z, q * k);
      for (let g = 0; g < 7; g++) { const d = dir(-.4); out.push(x + d[0] * q * k * .85, y + d[1] * q * k * .85, z + d[2] * q * k * .85, q * k * r(.25, .55)); }
    }
  }
  const P = 420; let lo, hi;
  if (c.type === 2) { lo = [-.5 * Dp - 1500, -.5 * W - 1500, c.base - 900]; hi = [.5 * Dp + 1500, .5 * W + 1500, c.top + 700]; } else {
    lo = [1e9, 1e9, c.base - 160]; hi = [-1e9, -1e9, 0];
    for (let i = 0; i < out.length; i += 4) { const q = out[i + 3]; lo[0] = Math.min(lo[0], out[i] - q); lo[1] = Math.min(lo[1], out[i + 1] - q); hi[0] = Math.max(hi[0], out[i] + q); hi[1] = Math.max(hi[1], out[i + 1] + q); hi[2] = Math.max(hi[2], c.base + (out[i + 2] + q - c.base) * c.sq); }
    lo[0] -= P; lo[1] -= P; hi[0] += P; hi[1] += P; hi[2] += P;
  }
  return { puffs: new Float32Array(out), lo, hi };
}

// ---------------------------------------------------------------- shaders: the air
const AIR = `
#define RG 6360000.
#define RT 6460000.
#define DEG 57.29578
uniform vec4 uAir; uniform vec4 uAir2;      // haze: amount, height, forward; ozone | high dust, the eye's height
uniform vec3 uSun; uniform vec4 uAirG;      // the grade of the air: colour, saturation
uniform sampler2D uTL, uML;
const vec3 bR = vec3(5.802e-6, 13.558e-6, 33.1e-6), bO0 = vec3(.65e-6, 1.881e-6, .085e-6);
vec3 bO() { return bO0 * uAir.w; } float bMs() { return 3.996e-6 * uAir.x; } float bMa() { return .44e-6 * uAir.x; } float bSt() { return 1e-6 * uAir2.x; }
float dMie(float h) { return exp(-h / uAir.y); } float dStr(float h) { float q = (h - 19000.) / 4000.; return exp(-q * q); } float dOz(float h) { return max(0., 1. - abs(h - 25000.) / 15000.); }
vec3 ext(float h) { return bR * exp(-h / 8000.) + (bMs() + bMa()) * dMie(h) + bO() * dOz(h) + bSt() * dStr(h); }
float horEl(float h) { h = max(h, 0.); return -atan(sqrt(h * (2. * RG + h)), RG) * DEG; }
vec3 Tsun(float h, float sinel) {           // the sun (a disc, soft rim) seen from height h
  h = clamp(h, 0., 59900.); float e = asin(clamp(sinel, -1., 1.)) * DEG, he = horEl(h), vis = smoothstep(-.3, .3, e - he);
  vec2 q = vec2(sqrt(sat((e - he) / (90. - he))), sqrt(h / 60000.)); return textureLod(uTL, (q * vec2(255., 63.) + .5) / vec2(256., 64.), 0.).rgb * vis; }
vec3 Msun(float h, float sinel) {           // light scattered many times
  float e = asin(clamp(sinel, -1., 1.)) * DEG, x = e < 0. ? -sqrt(min(1., -e / 20.)) : sqrt(e / 90.);
  return textureLod(uML, (vec2(x * .5 + .5, sqrt(clamp(h, 0., 59900.) / 60000.)) * vec2(31., 15.) + .5) / vec2(32., 16.), 0.).rgb; }
float HG(float c, float g) { float d = 1. + g * g - 2. * g * c; return (1. - g * g) / (4. * PI * d * sqrt(d)); }
float phM(float c) { return .8 * HG(c, uAir.z) + .12 * HG(c, .93) + .08 * HG(c, .1); }
float altOf(vec3 p) { return p.z + dot(p.xy, p.xy) / (2. * (RG + p.z)); }
float sinSun(vec3 p, float al) { return (dot(p, uSun) + RG * uSun.z) / (RG + al); }
`;
const F_TL = AIR + `in vec2 vUV; out vec4 o; void main() {
  vec2 q = floor(gl_FragCoord.xy) / vec2(255., 63.); float h = 60000. * q.y * q.y, he = horEl(h), el = (he + q.x * q.x * (90. - he)) / DEG, r = RG + h, mu = sin(el), b = r * mu, L = -b + sqrt(max(0., b * b + (RT - r) * (RT + r))), prev = 0.; vec3 od = vec3(0);
  for (int i = 0; i < 120 * ONE; i++) { float t1 = L * pow((float(i) + 1.) / 120., 1.6), t = .5 * (prev + t1), k = t * t + 2. * r * t * mu, al = h + k / (sqrt(r * r + k) + r); od += ext(max(0., al)) * (t1 - prev); prev = t1; }
  o = vec4(exp(-od), 1.); }`;
const F_ML = AIR + `in vec2 vUV; out vec4 o; void main() {
  vec2 q = floor(gl_FragCoord.xy) / vec2(31., 15.); float x = q.x * 2. - 1., e = x < 0. ? -20. * x * x : 90. * x * x, h = 60000. * q.y * q.y + 1.; vec3 S = vec3(cos(e / DEG), 0., sin(e / DEG)), L2 = vec3(0), fm = vec3(0); float r0 = RG + h;
  for (int a = 0; a < 8 * ONE; a++) for (int b = 0; b < 8 * ONE; b++) {
    float th = acos(1. - 2. * (float(a) + .5) / 8.), ph = TAU * (float(b) + .5) / 8.; vec3 d = vec3(sin(th) * cos(ph), sin(th) * sin(ph), cos(th));
    float bq = r0 * d.z, dg = bq * bq - h * (r0 + RG), L = -bq + sqrt(max(0., bq * bq + (RT - r0) * (RT + r0))); bool gnd = d.z < 0. && dg > 0.; if (gnd) L = -bq - sqrt(dg);
    vec3 T = vec3(1); float prev = 0.;
    for (int k = 0; k < 24 * ONE; k++) {
      float t1 = L * pow((float(k) + 1.) / 24., 2.), t = .5 * (prev + t1), dt = t1 - prev; prev = t1; float al = max(0., h + t * d.z + t * t * (1. - d.z * d.z) / (2. * r0)), ss = (dot(d * t, S) + r0 * S.z) / (RG + al);
      vec3 sR = bR * exp(-al / 8000.) + bMs() * dMie(al) + bSt() * dStr(al), ex = ext(al), st = exp(-ex * dt), in1 = (1. - st) / max(ex, vec3(1e-12)); L2 += T * sR * in1 * Tsun(al, ss) / (4. * PI); fm += T * sR * in1; T *= st; }
    if (gnd) { float m = (dot(d * L, S) + r0 * S.z) / RG; L2 += T * Tsun(0., m) * max(m, 0.) * .06 / PI; } }
  L2 /= 64.; fm /= 64.; o = vec4(L2 / (1. - fm), 1.); }`;
// the clear air as seen from here: the first 40 km, the first 90 km, all of it; alpha = how much gets through (green)
const F_AIR = AIR + PANO + `in vec2 vUV; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2;
vec3 grade(vec3 c) { float y = dot(c, vec3(.3, .55, .15)); return max(y + (c - y) * uAirG.w, 0.) * uAirG.rgb; }
void main() {
  vec3 d = skyDir(vUV); if (d.z < 0.) d = normalize(vec3(d.xy, 0.));
  float hc = uAir2.y, r0 = RG + hc, bq = r0 * d.z, L = -bq + sqrt(max(0., bq * bq + (RT - r0) * (RT + r0))), cs = dot(d, uSun), pr = 3. / (16. * PI) * (1. + cs * cs), pm = phM(cs), prev = 0.; vec3 T = vec3(1), I = vec3(0); o0 = o1 = vec4(0, 0, 0, 1);
  for (int i = 0; i < 64 * ONE; i++) {
    float t1 = i < 16 ? 40000. * (float(i) + 1.) / 16. : i < 28 ? 40000. + 50000. * (float(i) - 15.) / 12. : 90000. + (L - 90000.) * pow((float(i) - 27.) / 36., 1.8), dt = t1 - prev;
    if (dt > 0.) { float t = prev + dt * .5, al = max(0., hc + t * d.z + t * t * (1. - d.z * d.z) / (2. * r0)), ss = sinSun(d * t + vec3(0, 0, hc), al); vec3 sR = bR * exp(-al / 8000.); float sM = bMs() * dMie(al) + bSt() * dStr(al);
      vec3 ex = ext(al), Ms = Msun(al, ss), S = Tsun(al, ss) * (sR * pr + sM * pm) + Ms * (sR + sM), st = exp(-ex * dt); I += T * S * (1. - st) / max(ex, vec3(1e-12)); T *= st; prev = t1; }
    if (i == 15) o0 = vec4(grade(I), T.g); if (i == 27) o1 = vec4(grade(I), T.g); }
  o2 = vec4(grade(I), T.g); }`;
// the sky's own light from four sides: toward the sun, away from it, overhead, all together
const F_AMB = PANO + `uniform sampler2D uAirT; out vec4 o; void main() { int k = int(gl_FragCoord.x); vec3 s = vec3(0); float w = 0.;
  for (int i = 0; i < 24 * ONE; i++) for (int j = 0; j < 6 * ONE; j++) { float a = (float(i) + .5) / 24. * TAU, e = (float(j) + .5) / 6. * 1.4 + .03, c = cos(e) * cos(a), q = cos(e); q *= k == 0 ? pow(max(c, 0.), 2.) : k == 1 ? pow(max(-c, 0.), 2.) : k == 2 ? pow(sin(e), 3.) : 1.;
    s += q * textureLod(uAirT, skyUV(vec3(cos(e) * cos(a + uSunAz), cos(e) * sin(a + uSunAz), sin(e))), 0.).rgb; w += q; } o = vec4(s / w, 1.); }`;

// ---------------------------------------------------------------- shaders: the clouds
// noise in a cube, 8 cells a side: billows, three smooth ones
const F_NOISE = NOISE + `uniform float uZ; uniform float uN; out vec4 o;
vec3 g3(ivec3 i, uint s) { i &= 7; return normalize(hash3(uint(i.x + i.y * 8 + i.z * 64) + s) * 2. - 1. + 1e-4); }
float per(vec3 p, uint s) { ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float r[8];
  for (int k = 0; k < 8; k++) { ivec3 c = ivec3(k & 1, (k >> 1) & 1, k >> 2); r[k] = dot(g3(i + c, s), f - vec3(c)); }
  return 1.75 * mix(mix(mix(r[0], r[1], u.x), mix(r[2], r[3], u.x), u.y), mix(mix(r[4], r[5], u.x), mix(r[6], r[7], u.x), u.y), u.z); }
void main() { vec3 p = vec3(gl_FragCoord.xy, uZ + .5) * 8. / uN; ivec3 i = ivec3(floor(p)); float b = 9.;
  for (int k = 0; k < 27 * ONE; k++) { ivec3 c = i + ivec3(k % 3, (k / 3) % 3, k / 9) - 1, m = c & 7; vec3 q = vec3(c) + hash3(uint(m.x + m.y * 8 + m.z * 64) + 9000U) - p; b = min(b, dot(q, q)); }
  o = vec4(sqrt(max(0., 1. - b / 1.05)), .5 + .5 * per(p, 1000U), .5 + .5 * per(p, 3000U), .5 + .5 * per(p, 5000U)); }`;

// the bodies, coarse: the distance to the nearest puff, slice by slice; every puff is a square laid over the slice (blending keeps the smaller one)
const V_PUFF = `layout(location = 0) in vec4 aP; uniform vec3 uLo, uHi; uniform vec4 uPos; uniform vec2 uBS; out vec3 vP; flat out vec4 vC;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float x = mix(uLo.x, uHi.x, uPos.x), R = aP.w + uBS.x, off = step(R, abs(x - aP.x)), cz = uPos.y + (aP.z - uPos.y) * uBS.y, y = aP.y + q.x * R, z = cz + q.y * (aP.w * uBS.y + uBS.x);
  vP = vec3(x, y, z); vC = aP; vec2 u = (vec2(y, z) - uLo.yz) / (uHi.yz - uLo.yz) * 2. - 1.; gl_Position = vec4(off > .5 ? vec2(9.) : u, 0., 1.); }`;
const F_PUFF = `in vec3 vP; flat in vec4 vC; uniform vec4 uPos; uniform vec2 uBS; out vec4 o; void main() { vec3 q = vec3(vP.xy - vC.xy, uPos.y + (vP.z - uPos.y) / uBS.y - vC.z);
  float g = length(q) - vC.w; if (uBS.y < 1.) g *= mix(1., uBS.y, abs(q.z) / (dot(abs(q), vec3(1)) + 1.)); o = vec4(min(g, uBS.x)); }`;
const NOISE3 = `uniform sampler3D uNoise;
#define OFF vec3(1., 1.7, 2.3)
float bil(vec3 p, float cell, float o) { return textureLod(uNoise, p / (8. * cell) + o * OFF, 0.).r - .8386; }
float per(vec3 p, float cell, float o) { return textureLod(uNoise, p / (8. * cell) + o * OFF, 0.).g * 2. - 1.; }
vec3 per3(vec3 p, float cell, float o) { return textureLod(uNoise, p / (8. * cell) + o * OFF, 0.).gba * 2. - 1.; }
`;
export const CLOUD = NOISE3 + `
uniform sampler3D uBody, uTau; uniform sampler2D uInst; uniform vec3 uAtlas;
struct Cloud { vec3 C, E1, E2, UP, lo, hi; float type, base, top, sig, bump, wisp, soft, fall, off, band; vec3 tile; float sc; };
Cloud getCloud(int i) {
  Cloud c; vec4 a = texelFetch(uInst, ivec2(0, i), 0), b = texelFetch(uInst, ivec2(1, i), 0), d = texelFetch(uInst, ivec2(2, i), 0), e = texelFetch(uInst, ivec2(3, i), 0), f = texelFetch(uInst, ivec2(4, i), 0), g = texelFetch(uInst, ivec2(5, i), 0), h = texelFetch(uInst, ivec2(6, i), 0);
  c.C = a.xyz; c.type = a.w; c.E1 = vec3(b.z * b.x, b.z * b.y, -b.w); c.E2 = vec3(-b.y, b.x, 0.); c.UP = vec3(b.w * b.x, b.w * b.y, b.z); c.lo = d.xyz; c.base = d.w; c.hi = e.xyz; c.top = e.w;
  c.sig = f.x; c.bump = f.y; c.wisp = f.z; c.soft = f.w; c.fall = g.x; c.off = g.y; c.band = g.z; c.tile = h.xyz; c.sc = h.w; return c; }
vec3 lookup(const Cloud c, vec3 p, vec3 dims, vec3 atlas) { vec3 n = dims * c.sc, u = clamp((p - c.lo).yzx / (c.hi - c.lo).yzx * n, vec3(.5), n - .5); return (c.tile * dims + u) / atlas; }
float body(const Cloud c, vec3 p) { return textureLod(uBody, lookup(c, p, vec3(192, 96, 64), uAtlas), 0.).r; }
vec4 lightAt(const Cloud c, vec3 p) { return textureLod(uTau, lookup(c, p, vec3(96, 48, 32), uAtlas * .5), 0.); }
// the cloud's true surface: the smooth distance, warped, with billows on billows, torn at the lower sides; fp = the smallest detail that matters (m)
float surf(const Cloud c, vec3 p, float fp, float d0) {
  float h = (p.z - c.base) / (c.top - c.base), d = d0, o = c.off;
  if (c.type > 1.5 && c.type < 2.5) {      // the anvil: long fibres along the wind, thin rims
    vec3 q = p * vec3(.22, 1., 1.6); float n = .55 * per(q, 900., o) + .3 * per(q, 380., o + .3) + (fp < 220. ? .18 * per(q, 160., o + .6) : 0.) + (fp < 90. ? .1 * per(q, 70., o + .1) : 0.),
      k = .35 * bil(p, 900., o) + .18 * bil(p, 420., o + .4) + (fp < 200. ? .09 * bil(p, 190., o + .2) : 0.); return d - 520. * n * c.wisp - 420. * k * c.bump; }
  float up = sat(h * 2.2), a = c.bump * (.45 + .55 * up); vec3 q = p + vec3(170., 170., 110.) * per3(p, 850., o + .37); vec3 A = sat((vec3(290., 135., 64.) / fp - .9) / 1.1) * vec3(209., 97., 46.); vec2 B = sat((vec2(30., 14.) / fp - .9) / 1.1) * vec2(21.6, 10.);
  float s = 384. * bil(q, 620., o) + A.x * bil(q, 290., o + .19); if (d - a * s < 560. && A.y > 0.) { s += A.y * bil(q, 135., o + .38); if (A.z > 0.) s += A.z * bil(q, 64., o + .57); if (B.x > 0.) s += B.x * bil(q, 30., o + .76) + B.y * bil(q, 14., o + .95); }
  d -= a * s; float ws = c.wisp * (1. - .75 * up);
  if (ws > .01 && d < 420.) { float t = .5 * per(q, 480., o) + .3 * per(q, 200., o + .5) + (fp < 130. ? .2 * per(q, 90., o + .8) : 0.) + (fp < 60. ? .12 * per(q, 42., o + .2) : 0.); d += ws * (260. * t + 40.); }
  float bz = c.base + 110. * per(vec3(p.xy, 0.), 2300., o) + 70. * per(vec3(p.xy, 0.), 900., o); return max(d, bz - p.z); }
float dens(const Cloud c, vec3 p, float d) { if (d >= 0.) return 0.; float h = (p.z - c.base) / (c.top - c.base), w = c.soft * (h < .12 ? 2.6 - 13. * max(h, 0.) : 1.), r = sat(-d / w); return r * r * (3. - 2. * r) * (1. - c.fall * sat(1. - h * 3.)); }
vec3 toL(const Cloud c, vec3 v) { return vec3(dot(v, c.E1), dot(v, c.E2), dot(v, c.UP)); }
bool boxHit(vec3 a, vec3 b, vec3 lo, vec3 hi, out vec2 t) { vec3 ib = 1. / (b + vec3(lessThan(abs(b), vec3(1e-7))) * 1e-7), u = (lo - a) * ib, v = (hi - a) * ib, n = min(u, v), f = max(u, v); t = vec2(max(max(n.x, n.y), max(n.z, 0.)), min(f.x, min(f.y, f.z))); return t.y > t.x; }
`;
const F_ANVIL = CLOUD + `in vec2 vUV; uniform int uI; uniform float uX; out vec4 o; void main() { Cloud c = getCloud(uI); vec3 p = mix(c.lo, c.hi, vec3(uX, vUV)); float H = c.top - c.base; vec2 hs = (c.hi.xy - 1500.);
  float sh = 1. + .18 * per(vec3(p.xy, 0.), 5200., c.off) + .1 * per(vec3(p.xy, 0.), 2300., c.off + .4), rr = length(p.xy / hs) / sh, hf = .5 * H * pow(max(0., 1. - rr * rr), .55), mid = c.top - .42 * H * (1. - .35 * rr), dv = abs(p.z - mid) - hf;
  if (rr > 1.) dv = max(dv, (rr - 1.) * min(hs.x, hs.y)); o = vec4(min(dv, c.band)); }`;
// the light inside every cloud: how much cloud lies toward the sun (its own and its neighbours'), how open it is to the sky toward the sun, away, upwards
const F_TAU = CLOUD + `in vec2 vUV; uniform int uI, uNum; uniform float uX; uniform vec3 uSun; out vec4 o;
void main() {
  Cloud c = getCloud(uI); vec3 p = mix(c.lo, c.hi, vec3(uX, vUV)); o = vec4(0, 1, 1, 1); if (body(c, p) > c.band * .97) return; vec3 S = toL(c, uSun); float lv = (c.hi.y - c.lo.y) / (96. * c.sc), ds = lv * .7, t = 0.; vec3 q = p + S * ds * .5;
  for (int i = 0; i < 90 * ONE; i++) { if (any(lessThan(q, c.lo)) || any(greaterThan(q, c.hi)) || t > 60.) break; float d = body(c, q); if (d > 400.) { q += S * d * .7; continue; } d = surf(c, q, lv * .8, d); t += dens(c, q, d) * c.sig * ds; q += S * ds; }
  vec3 w = c.C + c.E1 * p.x + c.E2 * p.y + c.UP * p.z;
  for (int j = 0; j < uNum; j++) if (j != uI) { Cloud e = getCloud(j); vec3 a = toL(e, w - e.C), b = toL(e, uSun); vec2 h; if (!boxHit(a, b, e.lo, e.hi, h)) continue; float n = (h.y - h.x) / 10.; for (int i = 0; i < 10 * ONE; i++) t += sat((40. - body(e, a + b * (h.x + (float(i) + .5) * n))) / 160.) * e.sig * n; }
  vec3 A[3] = vec3[3](normalize(vec3(normalize(uSun.xy), .22)), normalize(vec3(-normalize(uSun.xy), .25)), vec3(0, 0, 1)); vec3 v;
  for (int k = 0; k < 3 * ONE; k++) { vec3 d = toL(c, A[k]); float m = 0., s = 0., n = lv * .7; for (int i = 0; i < 10 * ONE; i++) { vec3 r = p + d * (s + n * .5); if (r.z < c.base || r.z > c.hi.z) break; m += c.sig * sat((30. - body(c, r)) / 120.) * n; s += n; n *= 1.35; } v[k] = .75 * exp(-.1 * m) + .25 * exp(-.02 * m); }
  o = vec4(t, v); }`;
// one tile of the panorama: the clouds on their way to the eye, in three goes from near to far (three short shaders are ready sooner than a long one):
// the broken sheet, the great bodies, the high streaks. rgb = their light with the air before them, a = what they let through; each lays itself behind the last
const TILE = AIR + PANO + NOISE + `
in vec2 vUV; out vec4 o; uniform float uFP, uT, uSeed; uniform sampler2D uAir0, uAir1, uAirT, uAmb; uniform vec3 uAmbT;
vec4 PH, I0, I1, I2; vec3 PH2, d, O; float cs, el, az;
float msLight(float tau) { return dot(PH, exp(-tau * vec4(1., .45, .2025, .0911))) + dot(PH2, exp(-tau * vec3(.041, .01845, .0083))); }
float phase(float b, float g) { return b * (.68 * HG(cs, .8 * g) + .32 * HG(cs, -.18 * g)); }
void begin() {
  d = skyDir(vUV); if (d.z < -.004) d = normalize(vec3(d.xy, -.004)); O = vec3(0, 0, uAir2.y); cs = dot(d, uSun); el = asin(d.z) * DEG; az = atan(d.y, d.x) * DEG;
  PH = vec4(.72 * HG(cs, .86) + .28 * HG(cs, -.15), phase(.68, .62), phase(.4624, .3844), phase(.3144, .2383)); PH2 = vec3(phase(.2138, .1478), phase(.1454, .0916), phase(.0989, .0568));
  I0 = textureLod(uAir0, vUV, 0.); I1 = textureLod(uAir1, vUV, 0.); I2 = textureLod(uAirT, vUV, 0.); }
vec4 airTo(float t) { return t < 40000. ? mix(vec4(0, 0, 0, 1), I0, t / 40000.) : t < 90000. ? mix(I0, I1, (t - 40000.) / 50000.) : mix(I1, I2, 1. - exp(-(t - 90000.) / 90000.)); }
vec3 amb(int i) { return texelFetch(uAmb, ivec2(i, 0), 0).rgb; }
float gateOf(vec4 B[4], vec4 K) { float g = 0.; for (int i = 0; i < 4; i++) { float da = mod(az - B[i].x + 540., 360.) - 180., q = da * da / (B[i].z * B[i].z) + (el - B[i].y) * (el - B[i].y) / (B[i].w * B[i].w); g += K[i] * exp(-q); } return g; }
float tAlt(float h0, float s, float H) { float c2 = max(1e-6, 1. - s * s); return RG / c2 * (-s + sqrt(s * s + 2. * c2 * (H - h0) / RG)); }
`;
const F_SHEET = TILE + NOISE3 + `uniform vec4 uAC, uACB[4], uACk; uniform vec3 uShtT;
const vec2 WD = vec2(.883, .469);
float acCover(vec3 p, float g) { float a = dot(p.xy, WD), b = dot(p.xy, vec2(-WD.y, WD.x)); return g + .55 * per(vec3(a * .6, b, 0.), 17000., .47) + .3 * per(vec3(a * .5, b, 0.), 7000., .2) + .18 * per(vec3(a, b, 0.), 3200., .7); }
float acDens(vec3 p, float cov, float fp) {
  float al = altOf(p), u = (al - uAC.x) / (uAC.y - uAC.x); if (u <= 0. || u >= 1.) return 0.; float a = dot(p.xy, WD), b = dot(p.xy, vec2(-WD.y, WD.x)); vec3 w = vec3(a, b, al) + vec3(260., 260., 0.) * per3(vec3(a, b, al), 1400., .1); w *= vec3(.62, 1., 1.3); float c = uAC.w;
  float n = bil(w, c, 0.) + .55 * bil(w, c * .47, .13) + .3025 * bil(w, c * .2209, .26) * step(fp * .8, c * .2209) + (fp < 60. ? .1664 * bil(w, c * .1038, .39) : 0.), pf = 1. - (2. * u - .8) * (2. * u - .8) * .9; return smoothstep(0., .42, n * 1.35 + (cov - .66) * 1.5 + .35 * (pf - 1.)); }
void main() {
  begin(); o = vec4(0, 0, 0, 1); if (d.z <= .1) return; float g = gateOf(uACB, uACk); if (g <= .02) return; float j0 = fract(ign(gl_FragCoord.xy) + uSeed), Tc = 1.; vec3 sum = vec3(0), aM = amb(3);
  float t0 = tAlt(O.z, d.z, uAC.x), t1 = tAlt(O.z, d.z, uAC.y), fp = t0 * uFP; vec3 wind = vec3(WD, 0.) * uT * 55.; float cov = acCover(O + d * .5 * (t0 + t1) - wind, g) - .8 * (1. - smoothstep(.02, .25, g)), dt = (t1 - t0) / 20.; if (cov <= .02) return;
  // one loop for the way to the eye and, from every point that holds cloud, five steps toward the sun
  int i = 0, k = -1; float r = 0., tau = 0., s = 0., t = 0.; vec3 p = vec3(0);
  for (int n = 0; n < 124 * ONE && i < 20; n++) {
    float f = fp; vec3 q; float s1 = 0.; if (k < 0) { t = t0 + (float(i) + j0) * dt; p = O + d * t; q = p - wind; } else { s1 = 60. * pow(2.6, float(k)); q = p - wind + uSun * (s + (s1 - s) * .5); f = max(fp, (s1 - s) * .3); }
    float v = acDens(q, cov, f); if (k < 0) { if (v < .004) { i++; continue; } r = v; tau = s = 0.; k = 0; continue; }
    tau += v * uAC.z * (s1 - s) * .8; s = s1; k++; if (k < 5) continue;
    float al = altOf(p), a = 1. - exp(-r * uAC.z * dt); vec4 Ai = airTo(t); sum += Tc * a * (Ai.a * (Tsun(al, sinSun(p, al)) * msLight(tau) * uShtT + aM * .8 * uAmbT) + Ai.rgb); Tc *= 1. - a; if (Tc < .01) break; k = -1; i++; }
  o = vec4(sum, Tc); }`;
const F_BODIES = TILE + CLOUD + `uniform int uCand[24]; uniform int uNC; uniform float uCoarse; uniform vec3 uDirT;
void main() {
  begin(); vec3 sum = vec3(0), aS = amb(0), aA = amb(1), aU = amb(2), aM = amb(3); float Tc = 1., j0 = fract(ign(gl_FragCoord.xy) + uSeed);
  for (int n = 0; n < uNC && Tc > .01; n++) {
    Cloud c = getCloud(uCand[n]); vec3 a = toL(c, O - c.C), b = toL(c, d); vec2 h; if (!boxHit(a, b, c.lo, c.hi, h)) continue;
    bool anv = c.type > 1.5 && c.type < 2.5; vec3 S = toL(c, uSun); float fp = max(h.x, 2000.) * uFP, st = clamp(fp * uCoarse, 14., 90.) * (anv ? 3. : 1.), t = h.x + j0 * st, md = anv ? 700. : 330. * c.bump + 120. * c.wisp + 60., lf = (c.hi.y - c.lo.y) / (96. * c.sc) * 1.3;
    // one loop for the way to the eye and, from every point that holds cloud, four short steps toward the sun
    int k = -1; float al = 0., tau = 0., s = 0., dd = 0., d1 = 0.; vec3 p = a;
    for (int i = 0; i < 420 * ONE && t < h.y; i++) {
      float s1 = 0., dl = 0., f = fp * .8; vec3 q; if (k < 0) q = p = a + b * t; else { s1 = lf * pow((float(k) + 1.) / 4., 1.7); dl = s1 - s; q = p + S * (s + dl * .5); f = max(f, dl * .4); }
      float d0 = body(c, q), ds = d0 > md ? d0 : surf(c, q, f, d0);
      if (k < 0) { if (d0 > md) { t += max((d0 - md) * .8, st); continue; } if (ds > 0.) { t += max(st, ds * .45); continue; } al = 1. - exp(-dens(c, p, ds) * c.sig * st); if (al < .001) { t += st; continue; } dd = d0; d1 = ds; tau = s = 0.; k = 0; continue; }
      tau += dens(c, q, ds) * c.sig * dl; s = s1; k++; if (k < 4) continue; k = -1;
      tau += lightAt(c, p + S * lf).x; vec3 w = O + d * t; float hh = altOf(w); vec4 v = lightAt(c, p), Ai = airTo(t); float cre = (.55 + .45 * smoothstep(-60., 40., dd - d1)) * mix(1., .8, sat(-d1 / 90.));
      vec3 am = (aS * v.y * .3 + aA * v.z * .24 + aU * v.w * .22 + aM * .24 * vec3(.35, .28, .28)) * cre * 1.1, dir = Tsun(hh, sinSun(w, hh)) * msLight(tau) * uDirT;
      sum += Tc * al * (Ai.a * (dir + am * uAmbT) + Ai.rgb); Tc *= 1. - al; if (Tc < .01) break; t += st * (.85 + .3 * fract(j0 + float(i) * .618)); } }
  o = vec4(sum, Tc); }`;
const F_STREAKS = TILE + NOISE3 + `uniform vec4 uCIB[4], uCIk; uniform vec2 uCI; uniform vec3 uShtT;
float ciOd(vec3 p, float g, float fp) {
  float a = dot(p.xy, vec2(.8, .6)), b = dot(p.xy, vec2(-.6, .8)), cov = sat(g + .62 * per(vec3(a * .5, b, 0.), 24000., .4) + .36 * per(vec3(a * .7, b, 0.), 8000., .9)); if (cov <= 0.) return 0.;
  float wx = a + 3000. * per(vec3(a * .5, b, 0.), 11000., .15), wy = b + 2600. * per(vec3(a * .35, b, 10.), 13000., .55) + 160. * per(vec3(a * .4, b, 0.), 2600., .35), n = 0., am = .5, c = 2600., tot = 0.;
  for (int i = 0; i < 8 * ONE; i++) { if (c < fp) break; float v = per(vec3(wx * (.1 + .03 * float(i)), wy, 300. * float(i)), c, .21 * float(i)); n += am * (.5 + .5 * v - (i > 2 ? .3 * abs(v) : 0.)); tot += am; am *= .68; c *= .55; }
  if (tot <= 0.) return .1 * cov; float pt = sat(.55 + 1.1 * per(vec3(a * .6, b, 5.), 5200., .63)), r = sat((n / tot - .5 + .62 * (cov * (.45 + .55 * pt) - .36)) * 3.); return r * r * (3. - 2. * r) * cov; }
void main() {
  begin(); o = vec4(0, 0, 0, 1); if (d.z <= .004 || uCI.y <= 0.) return; float g = gateOf(uCIB, uCIk), t = tAlt(O.z, d.z, uCI.x); if (g <= .02 || t > 420000.) return; g = g - .7 * (1. - smoothstep(.02, .3, g));
  vec3 p = O + d * t; float sl = min(12., 1. / (d.z + .05)), od = uCI.y * ciOd(p - vec3(.8, .6, 0.) * uT * 40., g, t * uFP * min(4., 1. / max(d.z, .05)) * .5) * sqrt(sl) * smoothstep(420000., 200000., t);
  float al = altOf(p), a = 1. - exp(-od); vec4 Ai = airTo(t); o = vec4(a * (Ai.a * (Tsun(al, sinSun(p, al)) * msLight(od * .25) * .9 * uShtT + amb(3) * .8 * uAmbT) + Ai.rgb), 1. - a); }`;
// air, shafts, furnace and the grade
const F_FINISH = PANO + NOISE + `in vec2 vUV; out vec4 o; uniform sampler2D uClouds, uAirT; uniform vec3 uTint, uFireT, uFireIn; uniform vec4 uFire, uG; uniform float uSunEl, uGold;      // uG: gain, saturation, shafts
void main() {
  vec2 a = skyAng(vUV); vec4 c = textureLod(uClouds, vUV, 0.); vec3 air = textureLod(uAirT, vUV, 0.).rgb; float el = max(a.y, 0.) * 57.29578, da = a.x * 57.29578, ang = length(vec2(da * cos(a.y), el - uSunEl * 57.29578));
  float j = ign(gl_FragCoord.xy);
  if (uG.z > 0.) {      // shafts: how free the way to the sun is, seen along the sky
    float s = 0., w = 0.; vec3 su = vec3(cos(uSunEl), 0., sin(uSunEl)), d = vec3(cos(a.y) * cos(a.x), cos(a.y) * sin(a.x), sin(a.y));
    for (int i = 0; i < 20 * ONE; i++) { float k = (float(i) + j) / 20.; vec3 q = normalize(mix(d, su, k * .98)); float az = atan(q.y, q.x); vec2 u = vec2((az + SKY_K * sin(az)) / TAU + .5, pow(sat((asin(q.z) - SKY_E0) / (PI * .5 - SKY_E0)), SKY_P)); float m = .3 + k; s += m * textureLod(uClouds, u, 0.).a; w += m; }
    s /= w; air *= mix(1., .35 + 1.15 * s * s, uG.z * exp(-ang / 26.) * smoothstep(0., 3., ang)); }
  vec3 col = air * c.a + c.rgb; float see = uFire.w + (1. - uFire.w) * c.a, w1 = exp(-el / uFire.y) / pow(1. + da * da / (uFire.z * uFire.z), 1.5), w2 = exp(-length(vec2(da, el * 1.3)) / (.45 * uFire.z)); col += uFire.x / uG.x * see * (w1 * uFireT + w2 * uFireIn);
  col *= uG.x * uTint; float y = dot(col, vec3(.3, .55, .15)); col = max(y + (col - y) * uG.y, 0.);
  if (uGold > 0.) { y = dot(col, vec3(.3, .55, .15)); col = mix(col, y * vec3(1.36, .9, .52), clamp(uGold * (y - .45) / (y + 1.3), 0., .85)); }
  o = vec4(min(col * (1. + (j - .5) * .004), vec3(60.)), c.a); }`;

const TX = 16, TY = 8, N = TX * TY + TX;       // a panorama = 128 tiles of cloud and 16 strips of finish

/** the painter. o: {hdr: the panorama's format, noise: size of the noise cube, coarse: step of the march} */
export function createSky(gl, o) {
  const F16 = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], R16 = [gl.R16F, gl.RED, gl.HALF_FLOAT], R8 = [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], NN = o.noise || 128;
  const P = {}; for (const [k, f, v] of [['tl', F_TL], ['ml', F_ML], ['air', F_AIR], ['amb', F_AMB], ['noise', F_NOISE], ['puff', F_PUFF, V_PUFF], ['anvil', F_ANVIL], ['tau', F_TAU], ['sheet', F_SHEET], ['bodies', F_BODIES], ['streaks', F_STREAKS], ['finish', F_FINISH]]) P[k] = program(gl, v || TRI, f, 'sky ' + k);
  const TL = texture(gl, { w: 256, h: 64, fmt: F16 }), ML = texture(gl, { w: 32, h: 16, fmt: F16 }), A = [0, 1, 2].map(() => texture(gl, { w: 256, h: 192, fmt: F16, wrapS: gl.REPEAT })), AMB = texture(gl, { w: 4, h: 1, fmt: F16, filter: gl.NEAREST });
  const fTL = target(gl, [TL]), fML = target(gl, [ML]), fA = target(gl, A), fAMB = target(gl, [AMB]), vfb = gl.createFramebuffer(), vao = gl.createVertexArray(), pvao = gl.createVertexArray(), pbuf = gl.createBuffer();
  const noise = texture(gl, { w: NN, h: NN, d: NN, fmt: R8, wrapS: gl.REPEAT, wrapT: gl.REPEAT, wrapR: gl.REPEAT });
  const tri = () => { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }, plain = () => { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); };
  const layer = (t, z) => { gl.bindFramebuffer(gl.FRAMEBUFFER, vfb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.tex, 0, z); };
  let noiseDone = 0, body = null, tau = null, inst = null, list = [], S = null, sun = null, jobs = [], pw = 0, ph = 0, raw = null, fraw = null, pan = [], fpan = [], cur = 0, painted = 0, tiles = [], epoch = 0, tPaint = 0, valid = false, old = null, lows = [];
  const times = [0, 0, 0];
  const lowSun = [], spots = [], instRow = c => [...c.at, c.type, 1, 0, 1, 0, ...c.lo, c.base, ...c.hi, c.top, c.sig, c.bump, c.wisp, c.soft, c.fall, c.off, c.band, c.k, ...c.tile, c.sc];
  /** puts the near clouds: [[x, y, z, width in m], ...] in the order of their shapes */
  function place(p) { spots.splice(0, spots.length, ...p); let n = 0; list.forEach((c, i) => { if (!c.at) return; const q = p[n++]; if (q) { c.at = q.slice(0, 3); c.k = q[3] / (c.w * 1000); } c.on = !!q; if (inst) { gl.bindTexture(gl.TEXTURE_2D, inst.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, i, 8, 1, gl.RGBA, gl.FLOAT, new Float32Array([...instRow(c), 0, 0, 0, 0])); } }); }
  const airU = () => ({ uAir: [S.mie, S.mieH, S.mieG, S.ozone], uAir2: [S.strat, 300, 0, 0], uAirG: [...S.airT.map(v => v * S.air), S.airSat], uSun: sun, uTL: TL, uML: ML, uSunAz: S.az * D });
  const cloudU = () => ({ uNoise: noise, uBody: body, uTau: tau, uInst: inst, uAtlas: [192, 96, body.d] });

  function size(w, h) {
    if (w === pw && h === ph) return; pw = w; ph = h; if (valid && !old) { old = pan[cur]; pan.splice(cur, 1); } for (const t of [raw, fraw, ...pan, ...fpan]) if (t) t.free();
    raw = texture(gl, { w, h, fmt: o.hdr, wrapS: gl.REPEAT }); fraw = target(gl, [raw]); pan = [0, 1, 2].map(() => texture(gl, { w, h, fmt: o.hdr, wrapS: gl.REPEAT, mip: true })); fpan = pan.map(p => target(gl, [p])); painted = 0; tiles = []; valid = false; cur = 0;
  }
  /** a new time of day: a list of small jobs, so that no picture waits long for one of them */
  function look(name, low = lows) {
    lows = low; S = SKIES[name]; sun = [Math.cos(S.el * D) * Math.cos(S.az * D), Math.cos(S.el * D) * Math.sin(S.az * D), Math.sin(S.el * D)]; jobs = []; { const e = Math.max(S.el, 9) * D; lowSun.splice(0, 3, Math.cos(e) * Math.cos(S.az * D), Math.cos(e) * Math.sin(S.az * D), Math.sin(e)); }
    const job = (f, cost = 1, name = '') => jobs.push({ f, cost, name });
    job(() => { for (const [p, f, u] of [['tl', fTL], ['ml', fML], ['air', fA], ['amb', fAMB, { uAirT: A[2] }]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.viewport(0, 0, f.w, f.h); use(gl, P[p], { ...airU(), ...u }); tri(); } });
    for (let z = noiseDone; z < NN; z += 16) job(() => { gl.viewport(0, 0, NN, NN); use(gl, P.noise, { uN: NN }); for (let k = z; k < z + 16; k++) { layer(noise, k); use(gl, P.noise, { uZ: k }); tri(); } noiseDone = z + 16; }, 1, 'noise');
    // tiles in the atlas: the great ones a whole block, the others an eighth
    list = [...S.clouds(), ...lows].map(c => ({ ...c, ...puffs(c) })); const big = list.length - lows.length; let blk = 0, small = 8, at = 0;
    for (const c of list) if (c.hero) { c.tile = [0, 0, blk++]; c.sc = 1; }
    for (const c of list) if (!c.hero) { if (small === 8) { small = 0; at = blk++; } c.tile = [(small & 1) * .5, (small >> 1 & 1) * .5, at + (small >> 2) * .5]; c.sc = .5; small++; }
    const data = new Float32Array(list.length * 32);
    list.forEach((c, i) => {
      if (c.at) { c.band = Math.max(300, 5 * (c.hi[1] - c.lo[1]) / 96); c.off = rng(c.seed + 77)(); data.set(instRow(c), i * 32); return; }
      const a = c.az * D, th = c.km * 1000 / RG, vox = (c.hi[1] - c.lo[1]) / (192 * c.sc); c.band = c.type === 2 ? 900 : Math.max(500, 5 * vox); c.x = RG * Math.sin(th) * Math.cos(a); c.y = RG * Math.sin(th) * Math.sin(a);
      data.set([c.x, c.y, -RG * 2 * Math.sin(th / 2) ** 2, c.type, Math.cos(a), Math.sin(a), Math.cos(th), Math.sin(th), ...c.lo, c.base, ...c.hi, c.top, c.sig, c.bump, c.wisp, c.soft, c.fall, rng(c.seed + 77)(), c.band, 0, ...c.tile, c.sc], i * 32);
    });
    if (body) { body.free(); tau.free(); inst.free(); }
    body = texture(gl, { w: 192, h: 96, d: 64 * blk, fmt: R16 }); tau = texture(gl, { w: 96, h: 48, d: 32 * blk, fmt: F16 }); inst = texture(gl, { w: 8, h: list.length, fmt: [gl.RGBA32F, gl.RGBA, gl.FLOAT], filter: gl.NEAREST, data }); place([...spots]);
    list.forEach((c, i) => job(() => {
      const w = 192 * c.sc, h = 96 * c.sc, n = 64 * c.sc, x0 = c.tile[0] * 192, y0 = c.tile[1] * 96, z0 = c.tile[2] * 64; gl.viewport(x0, y0, w, h);
      if (c.type === 2) { use(gl, P.anvil, { ...cloudU(), uI: i }); for (let k = 0; k < n; k++) { layer(body, z0 + k); use(gl, P.anvil, { uX: (k + .5) / n }); tri(); } return; }
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, w, h); use(gl, P.puff, { uLo: c.lo, uHi: c.hi, uBS: [c.band, c.sq] });
      gl.bindVertexArray(pvao); gl.bindBuffer(gl.ARRAY_BUFFER, pbuf); gl.bufferData(gl.ARRAY_BUFFER, c.puffs, gl.STREAM_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1); gl.enable(gl.BLEND); gl.blendEquation(gl.MIN);
      for (let k = 0; k < n; k++) { layer(body, z0 + k); gl.clearBufferfv(gl.COLOR, 0, [c.band, 0, 0, 0]); use(gl, P.puff, { uPos: [(k + .5) / n, c.base, 0, 0] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.puffs.length / 4); }
      gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.SCISSOR_TEST);
    }, 1, 'body'));
    list.forEach((c, i) => job(() => {
      const w = 96 * c.sc, h = 48 * c.sc, n = 32 * c.sc, z0 = c.tile[2] * 32; gl.viewport(c.tile[0] * 96, c.tile[1] * 48, w, h); use(gl, P.tau, { ...cloudU(), uTau: null, uI: i, uNum: c.at ? 0 : big, uSun: c.at ? lowSun : sun });
      for (let k = 0; k < n; k++) { layer(tau, z0 + k); use(gl, P.tau, { uX: (k + .5) / n }); tri(); }
    }, c.hero ? 4 : 1, 'light'));
    painted = 0; tiles = [];
  }
  const azOf = u => { const x = (u - .5) * 2 * Math.PI; let th = x; for (let i = 0; i < 30; i++) th -= (th + .5 * Math.sin(th) - x) / (1 + .5 * Math.cos(th)) * .8; return th + S.az * D; };
  /** one tile of the clouds, in pixels */
  function clouds(x0, y0, w, h, t) {
    const a0 = azOf(x0 / pw), a1 = azOf((x0 + w) / pw), am = (a0 + a1) / 2, ah = (a1 - a0) / 2, el0 = -.0262 + (Math.PI / 2 + .0262) * (y0 / ph) ** (1 / .62), cand = [];
    list.forEach((c, i) => {
      if (c.at) return; const r = Math.hypot(c.hi[0] - c.lo[0], c.hi[1] - c.lo[1]) * .5, dist = Math.hypot(c.x, c.y); let da = Math.atan2(c.y, c.x) - am; da -= 2 * Math.PI * Math.round(da / (2 * Math.PI));
      if (Math.abs(da) < Math.asin(Math.min(1, r / dist)) + ah + .01 && Math.atan2(c.hi[2], Math.max(1000, dist - r)) > el0) cand.push([dist - (c.hi[0] - c.lo[0]) * .5, i]);
    });
    cand.sort((a, b) => a[0] - b[0]); const id = new Int32Array(24); cand.slice(0, 24).forEach((c, i) => { id[i] = c[1]; });
    const four = b => [0, 1, 2, 3].flatMap(i => b[i] ? b[i].slice(0, 4) : [0, 0, 1, 1]), k4 = b => [0, 1, 2, 3].map(i => b[i] ? b[i][4] : 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fraw.fb); gl.viewport(0, 0, pw, ph); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, w, h);
    const u = { ...airU(), ...cloudU(), uAir0: A[0], uAir1: A[1], uAirT: A[2], uAmb: AMB, uFP: 2 * Math.PI / pw / 1.4, uT: t, uSeed: epoch * .618 % 1, uAmbT: S.ambT, uShtT: S.shtT, uDirT: S.dirT };
    use(gl, P.sheet, { ...u, uAC: S.ac, uACB: four(S.acb), uACk: k4(S.acb) }); tri(); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE, gl.ZERO, gl.SRC_ALPHA);
    if (cand.length) { use(gl, P.bodies, { ...u, uCand: id, uNC: Math.min(24, cand.length), uCoarse: o.coarse || .8 }); tri(); }
    use(gl, P.streaks, { ...u, uCIB: four(S.cib), uCIk: k4(S.cib), uCI: S.ci }); tri(); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
  }
  function finish(k, x0, w) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fpan[k].fb); gl.viewport(0, 0, pw, ph); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, 0, w, ph);
    use(gl, P.finish, { uClouds: raw, uAirT: A[2], uSunAz: S.az * D, uSunEl: S.el * D, uTint: S.tint, uFire: S.fire, uFireT: S.fireT, uFireIn: S.fireIn, uG: [S.gain, S.sat, S.rays, 0], uGold: S.gold }); tri(); gl.disable(gl.SCISSOR_TEST);
  }
  /** works off jobs and tiles; true when there is a sky to show */
  function step(budget, t) {
    let done = 0; plain(); while (jobs.length && done < budget) { const j = jobs.shift(); j.f(); done += j.cost; } if (jobs.length) return painted > 0;
    if (!tiles.length) { tPaint = t; const tw = Math.ceil(pw / TX), th = Math.ceil(ph / TY); for (let y = 0; y < TY; y++) for (let x = 0; x < TX; x++) tiles.push([x * tw, y * th, tw, th]); for (let x = 0; x < TX; x++) tiles.push([x * tw, tw]); }
    while (tiles.length && done < budget) {
      const q = tiles.shift(), k = valid ? (cur + 1) % 3 : 0; done += .25; if (q.length === 4) clouds(...q, tPaint); else finish(k, ...q);
      if (!tiles.length) { gl.bindTexture(gl.TEXTURE_2D, pan[k].tex); gl.generateMipmap(gl.TEXTURE_2D); cur = k; times[k] = tPaint; painted++; epoch++; valid = true; if (old) { old.free(); old = null; } return true; }
    }
    return painted > 0;
  }
  return { size, look, step, place, programs: P, jobs: () => jobs, amb: AMB, volumes: () => cloudU(), lowSun, lows: () => list.map((c, i) => c.at && c.on ? { i, at: c.at, k: c.k, r: c.k * Math.hypot(c.hi[0] - c.lo[0], c.hi[1] - c.lo[1], c.hi[2] - c.lo[2]) / 2, mid: [0, 1, 2].map(a => c.at[a] + c.k * (c.lo[a] + c.hi[a]) / 2) } : null).filter(Boolean), sunAz: () => S.az * D, sunDir: () => sun, def: () => S, get painted() { return painted; }, get busy() { return jobs.length; },
    /** the two skies between which the picture stands and how far it is on the way */
    now() { if (!painted) { const p = old || pan[cur]; return { a: p, b: p, mix: 1, ta: times[cur], tb: times[cur] }; } const a = painted > 1 ? (cur + 2) % 3 : cur; return { a: pan[a], b: pan[cur], mix: painted > 1 ? 1 - tiles.length / N : 1, ta: times[a], tb: times[cur] }; } };
}
