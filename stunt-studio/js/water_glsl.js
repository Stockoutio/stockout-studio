// Stunt Studio, made by Stockout Studio
// water_glsl.js: the shaders of the live water (water.js). Everything here lives in the water's own frame: metres, origin in the middle of the
// box on the calm sea, x along the way the car came, z up. Only the drawing goes from there to the eye.
import { LIGHT, SEA } from './gfx_glsl.js';

// ---------------------------------------------------------------- the box of cells, laid out in one picture, slice beside slice
export const GRID = `
uniform ivec4 uN; uniform vec2 uAp; uniform vec3 uLo; uniform float uH, uDt, uT; uniform int uPW, uTick;      // cells, slices in a row; 1 / atlas; corner; cell; step; clock
#define GRAV 9.81
ivec2 at(ivec3 c) { return ivec2(c.x + uN.x * (c.z % uN.w), c.y + uN.y * (c.z / uN.w)); }
ivec3 cellOf(vec2 f) { ivec2 t = ivec2(f), q = t / uN.xy; return ivec3(t - q * uN.xy, q.y * uN.w + q.x); }
vec4 slab(sampler2D t, vec2 p, int k) { k = clamp(k, 0, uN.z - 1); return textureLod(t, (vec2(uN.x * (k % uN.w), uN.y * (k / uN.w)) + clamp(p, vec2(.5), vec2(uN.xy) - .5)) * uAp, 0.); }
vec4 samp(sampler2D t, vec3 p) { float z = p.z - .5, k = floor(z); return mix(slab(t, p.xy, int(k)), slab(t, p.xy, int(k) + 1), z - k); }
vec3 face(sampler2D t, vec3 p) { return vec3(samp(t, p + vec3(.5, 0, 0)).x, samp(t, p + vec3(0, .5, 0)).y, samp(t, p + vec3(0, 0, .5)).z); }
uvec3 mixu(uvec3 v) { v = v * 1664525U + 1013904223U; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16U; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd3(int a, int b, int c) { return vec3(mixu(uvec3(a, b, c)) >> 8U) / 16777216.; }
`;
/** the car as a rounded box; place in metres of the water's frame */
export const CAR = `
uniform vec3 uCc, uCh, uCv, uCw, uCe; uniform mat3 uCr; uniform float uCo, uCt;      // middle, half size (its edge is round by a quarter metre), speed, turning; water's frame -> car; there at all. Ce, Ct: the end that goes first (1 at its tip) is narrower by this share, as water flows round a car's nose
float carD(vec3 x) {
  if (uCo <= 0.) return 99.;
  vec3 p = uCr * (x - uCc); float l = max(0., dot(p, uCe)); vec3 e = uCe * uCh, q = abs(p) - uCh * (1. - uCt * l * l * (1. - e * e)) + .25;
  q.y += max(0., p.z) * .35; q.z += max(0., p.x * .16);
  return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - .25;
}
vec3 carV(vec3 x) { return uCv + cross(uCw, x - uCc); }
vec3 carN(vec3 x) { const vec2 e = vec2(.06, 0); float d = carD(x); return normalize(vec3(carD(x + e.xyy), carD(x + e.yxy), carD(x + e.yyx)) - d + 1e-6); }
`;
// waves (h, foam, slopes) over a square of uBox.w metres; the box's own surface (height, foam, speed)
export const FIELD = `
uniform sampler2D uWv, uHb; uniform vec4 uBox;      // box: half x, half y, how much it counts, side of the waves' square
vec4 waveAt(vec2 p) { return textureLod(uWv, p / uBox.w + .5, 0.); }
float boxM(vec2 p, float a, float b) { vec2 d = uBox.xy - abs(p); return uBox.z * smoothstep(a, b, min(d.x, d.y)); }
vec2 boxUV(vec2 p) { return p / uBox.xy * .5 + .5; }
/** height and foam of the one surface */
vec2 surf(vec2 p) { vec2 w = waveAt(p).xy; float m = boxM(p, .5, 2.8); if (m > 0.) w = vec2(mix(w.x, textureLod(uHb, boxUV(p), 0.).x, m), w.y); return w; }
`;

// ---------------------------------------------------------------- the step of the water
export const V_P2G = GRID + `
uniform highp sampler2D uPA, uPB; flat out vec3 vX; flat out vec4 vV; flat out float vF; flat out ivec3 vB;
void main() {
  int id = gl_VertexID / 3; ivec2 t = ivec2(id % uPW, id / uPW); vec4 a = texelFetch(uPA, t, 0);
  gl_Position = vec4(9, 9, 9, 1); gl_PointSize = 1.; if (a.w <= 0.) return;
  vec3 x = (a.xyz - uLo) / uH; ivec3 b = ivec3(floor(x)); if (any(lessThan(b, ivec3(0))) || any(greaterThanEqual(b, uN.xyz))) return;
  b.z += gl_VertexID % 3 - 1; if (b.z < 0 || b.z >= uN.z) return;
  vec4 v = texelFetch(uPB, t, 0); vX = x; vV = vec4(v.xyz, a.w); vF = v.w; vB = b;
  gl_PointSize = 3.; gl_Position = vec4((vec2(at(b)) + .5) * uAp * 2. - 1., 0., 1.);
}`;
export const F_P2G = GRID + `
flat in vec3 vX; flat in vec4 vV; flat in float vF; flat in ivec3 vB; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void main() {
  ivec2 d = ivec2(gl_FragCoord.xy) - at(vB); ivec3 c = vB + ivec3(d, 0);
  if (any(lessThan(c.xy, ivec2(0))) || any(greaterThanEqual(c.xy, uN.xy))) discard;
  vec3 f = max(1. - abs(vX - vec3(c)), 0.), m = max(1. - abs(vX - vec3(c) - .5), 0.);
  vec4 w = vec4(f.x * m.y * m.z, m.x * f.y * m.z, m.x * m.y * f.z, m.x * m.y * m.z) * vV.w;
  o0 = vec4(w.xyz * vV.xyz, w.w * vF); o1 = w;
}`;
/** sums -> speeds on the faces (with gravity), fill */
export const F_NORM = GRID + `
uniform highp sampler2D uG0, uG1; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(uG0, t, 0), w = texelFetch(uG1, t, 0);
  vec3 k = step(vec3(1e-3), w.xyz), u = a.xyz / max(w.xyz, 1e-3) * k; u.z -= GRAV * uDt;
  o0 = vec4(u, w.w); o1 = vec4(w.w > 1e-3 ? a.w / w.w : 0.);
}`;
/** what every cell takes from its six neighbours, and what is wrong with it now */
export const F_COEF = GRID + CAR + FIELD + `
uniform highp sampler2D uU; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2;      // o2: how much too full (or, deep inside, too empty) the cell is
vec4 U(ivec3 c) { return texelFetch(uU, at(c), 0); }
float open(vec3 x) { return 1. - uCo * clamp(.5 - carD(uLo + x * uH) / uH, 0., 1.); }
void main() {
  ivec3 c = cellOf(gl_FragCoord.xy); if (c.z >= uN.z) discard;
  o0 = vec4(0); o1 = vec4(0); o2 = vec4(0); vec3 x = vec3(c) + .5, p = uLo + x * uH; const ivec3 X = ivec3(1, 0, 0), Y = ivec3(0, 1, 0), Z = ivec3(0, 0, 1);
  // the open sea behind the walls and the floor of the box: calm water with its weight
  if (c.x == 0 || c.y == 0 || c.z == 0 || c.x == uN.x - 1 || c.y == uN.y - 1) { o1.w = max(0., clamp(waveAt(p.xy).x, -2., 2.) * exp(min(p.z, 0.) * .4) * (c.z == 0 ? 0. : 1.) + .5 * uH - p.z) * GRAV * uDt / uH; return; }      // (a wave is felt less and less deeper down)
  if (c.z == uN.z - 1) return;
  vec4 u = U(c), xa = U(c - X), xb = U(c + X), ya = U(c - Y), yb = U(c + Y), za = U(c - Z), zb = U(c + Z);
  float nb = (xa.w + xb.w + ya.w + yb.w + za.w + zb.w) / 6., lo = min(min(min(xa.w, xb.w), min(ya.w, yb.w)), min(za.w, zb.w));
  if (!(u.w > .35 || (nb > .5 && u.w > .02))) return;
  float s = carD(p); if (s < -.7 * uH && uCo > .95) return;
  vec4 a = vec4(1); vec2 b = vec2(1); float div;
  if (s < 1.6 * uH) {
    a = vec4(open(x - vec3(.5, 0, 0)), open(x + vec3(.5, 0, 0)), open(x - vec3(0, .5, 0)), open(x + vec3(0, .5, 0))); b = vec2(open(x - vec3(0, 0, .5)), open(x + vec3(0, 0, .5)));
    vec3 v0 = carV(p - .5 * uH), v1 = carV(p + .5 * uH);
    div = mix(v1.x, xb.x, a.y) - mix(v0.x, u.x, a.x) + mix(v1.y, yb.y, a.w) - mix(v0.y, u.y, a.z) + mix(v1.z, zb.z, b.y) - mix(v0.z, u.z, b.x);
  } else { div = xb.x - u.x + yb.y - u.y + zb.z - u.z; if (lo > .5) o2.x = clamp(u.w - 1., -.4, 0.); }
  if (u.w > 1.) o2.x = min(u.w - 1., .8);
  float k = dot(a, vec4(1)) + b.x + b.y; if (k < .02) return;
  o0 = a / k; o1 = vec4(b / k, 1., -div / k); o2.x /= k;
}`;
export const F_ITER = GRID + `
uniform highp sampler2D uP, uQ, uC0, uC1; uniform float uOm; out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy); vec4 b = texelFetch(uC1, t, 0); if (b.z < .5) { o = vec4(b.w); return; }
  vec4 a = texelFetch(uC0, t, 0); ivec3 c = cellOf(gl_FragCoord.xy);
  float p = b.w + dot(a, vec4(texelFetch(uP, t - ivec2(1, 0), 0).r, texelFetch(uP, t + ivec2(1, 0), 0).r, texelFetch(uP, t - ivec2(0, 1), 0).r, texelFetch(uP, t + ivec2(0, 1), 0).r))
    + b.x * texelFetch(uP, at(c - ivec3(0, 0, 1)), 0).r + b.y * texelFetch(uP, at(c + ivec3(0, 0, 1)), 0).r;
  float q = texelFetch(uQ, t, 0).r; o = vec4(max(q + uOm * (p - q), 0.));
}`;
/** the second pressure: it does not change a speed, it only moves the lumps apart until no cell holds more water than fits in */
export const F_ITER2 = GRID + `
uniform highp sampler2D uP, uQ, uC0, uC1, uC2; uniform float uOm; out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy); vec4 b = texelFetch(uC1, t, 0); if (b.z < .5) { o = vec4(0); return; } vec4 a = texelFetch(uC0, t, 0); ivec3 c = cellOf(gl_FragCoord.xy);
  float p = texelFetch(uC2, t, 0).r + dot(a, vec4(texelFetch(uP, t - ivec2(1, 0), 0).r, texelFetch(uP, t + ivec2(1, 0), 0).r, texelFetch(uP, t - ivec2(0, 1), 0).r, texelFetch(uP, t + ivec2(0, 1), 0).r))
    + b.x * texelFetch(uP, at(c - ivec3(0, 0, 1)), 0).r + b.y * texelFetch(uP, at(c + ivec3(0, 0, 1)), 0).r;
  float q = texelFetch(uQ, t, 0).r; o = vec4(q + uOm * (p - q));
}`;
export const F_APART = GRID + `
uniform highp sampler2D uP; out vec4 o;
void main() { ivec2 t = ivec2(gl_FragCoord.xy); ivec3 c = cellOf(gl_FragCoord.xy); if (c.z >= uN.z) discard; float p = texelFetch(uP, t, 0).r; o = vec4(clamp(vec3(texelFetch(uP, c.x > 0 ? t - ivec2(1, 0) : t, 0).r, texelFetch(uP, c.y > 0 ? t - ivec2(0, 1) : t, 0).r, texelFetch(uP, c.z > 0 ? at(c - ivec3(0, 0, 1)) : t, 0).r) - p, -.5, .5), 0.); }`;
export const F_PROJ = GRID + CAR + `
uniform highp sampler2D uU, uP, uC1, uFo; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
float open(vec3 x) { return 1. - uCo * clamp(.5 - carD(uLo + x * uH) / uH, 0., 1.); }
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy); ivec3 c = cellOf(gl_FragCoord.xy); if (c.z >= uN.z) discard;
  vec4 u = texelFetch(uU, t, 0); ivec2 a = c.x > 0 ? t - ivec2(1, 0) : t, b = c.y > 0 ? t - ivec2(0, 1) : t, d = c.z > 0 ? at(c - ivec3(0, 0, 1)) : t;
  float p = texelFetch(uP, t, 0).r, w = texelFetch(uC1, t, 0).z;
  vec3 q = vec3(texelFetch(uP, a, 0).r, texelFetch(uP, b, 0).r, texelFetch(uP, d, 0).r), k = max(vec3(w), vec3(texelFetch(uC1, a, 0).z, texelFetch(uC1, b, 0).z, texelFetch(uC1, d, 0).z));
  vec3 n = u.xyz - (p - q) * k, x = uLo + (vec3(c) + .5) * uH;
  if (carD(x) < 1.6 * uH) { vec3 y = vec3(c), al = vec3(open(y + vec3(0, .5, .5)), open(y + vec3(.5, 0, .5)), open(y + vec3(.5, .5, 0))); vec3 N = carN(x); n += N * dot(carV(x - .5 * uH) - n, N) * (1. - al); }      // water slides along the car: it takes only the push square to it
  n = clamp(n, -160., 160.); o0 = vec4(n, u.w); o1 = vec4(n - u.xyz, texelFetch(uFo, t, 0).r);
}`;
/** the lumps take their new speed from the cells and move on. A.w = share of a cell it fills, below 0: resting; B.w = air in it (resting: when it fell into the sea) */
export const F_MOVE = GRID + CAR + FIELD + `
uniform highp sampler2D uPA, uPB; uniform sampler2D uUN, uD, uDx; uniform vec4 uMv; uniform vec3 uSh; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;      // Mv: share of the cells' own speed, drag, weight of a new one, how fast lumps are moved apart. Sh: how wide the speeds of torn water are spread, over how much air, the fastest share
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(uPA, t, 0), b = texelFetch(uPB, t, 0); int id = t.y * uPW + t.x; vec3 x = a.xyz, v = b.xyz; float m = a.w, f = b.w; o0 = a; o1 = b;
  if (m <= 0.) {      // resting: water that flows in through the walls and the floor takes one up again
    if (uT - f < .06) return;
    vec3 r = rnd3(id, uTick, 7), q = rnd3(id, uTick, 19); int kz = int((.4 - uLo.z) / uH), nx = uN.x - 2, ny = uN.y - 2; float side = float(2 * (nx + ny) * kz), pick = r.x * (side + float(nx * ny));
    ivec3 c = ivec3(1 + int(q.x * float(nx)), 1 + int(q.y * float(ny)), 1 + int(q.z * float(kz)));
    if (pick >= side) c.z = 1; else { float s = pick / side * float(nx + ny) * 2.; if (s < float(ny * 2)) c.x = s < float(ny) ? 1 : nx; else c.y = s < float(2 * ny + nx) ? 1 : ny; }
    vec3 y = vec3(c) + rnd3(id, uTick, 31), w = uLo + y * uH; vec4 u = texelFetch(uUN, at(c), 0);
    if (u.w > .62 || w.z > waveAt(w.xy).x - .1 * uH || carD(w) < uH) return;
    o0 = vec4(w, uMv.z); o1 = vec4(face(uUN, y), 0.); return;
  }
  vec3 c = (x - uLo) / uH; bool in0 = all(greaterThan(c, vec3(1))) && all(lessThan(c, vec3(uN.xyz) - 1.)); float wet = 0.; vec3 un = v;
  if (in0) {
    float fill = samp(uUN, c).w; wet = smoothstep(.12, .5, fill); un = face(uUN, c); v += face(uD, c); float sh = length(v - un); v = mix(v, un, uMv.x * wet);
    float up = smoothstep(.95, .5, fill), sp = length(v);
    float tear = min(uDt * up * smoothstep(3., 14., sp) * 16., max(uSh.y - f, 0.)) * smoothstep(-1.5, 0., x.z) * step(0., v.z);
    // what the cells average away: in the detailed run the speeds of the water that leaves the sea at one place are spread like exp(-v / mean). Each lump gets its share of that spread while it tears off, the mean stays the same
    if (tear > 0. && uSh.x > 0.) { float e = min(-log(1. - fract(float(id) * .7548777)), uSh.z), k = pow(max(1. + uSh.x * (e - 1.), .15), tear / uSh.y); k = mix(k, min(k, 1.), smoothstep(17., 27., v.z)); v *= vec3(mix(1., k, .5), mix(1., k, .5), k); }
    f += uDt * (up * smoothstep(4., 18., sp) * 16. + smoothstep(.2, 1.2, x.z) * smoothstep(4., 12., sp) * 5. + smoothstep(2.5, 12., sh) * 7. * smoothstep(.98, .8, fill) + smoothstep(1.02, .9, fill) * smoothstep(3., 10., sp) * 2.5); f = mix(f, samp(uD, c).w, 1.2 * uDt * wet);
  }
  if (x.z < .5) { vec2 w = uBox.xy - abs(x.xy); v *= 1. - uDt * 3. * smoothstep(3., .5, min(min(w.x, w.y), x.z - uLo.z)); }      // the sea outside takes the push out of the water at the walls
  v.z -= GRAV * uDt; float sp = length(v), big = fract(float(id) * .61803);
  v /= 1. + uDt * (1. - wet) * uMv.y * mix(.4, 3., big * big) * sp; f = clamp(f * exp(-uDt * mix(.03, .10, wet)), 0., 1.);
  vec3 go = mix(v, un, wet); if (wet > 0.) x += face(uDx, c) * (uH * uMv.w * wet); if (wet > .5 && f > .3 && x.z < -.4) go.z += .9 * f; x += go * uDt;
  float d = carD(x); if (d < .08) { vec3 n = carN(x); x += n * (.08 - d) * uCo; float k = dot(v - carV(x), n); if (k < 0.) v -= n * k * uCo; }
  c = (x - uLo) / uH; bool in1 = all(greaterThan(c.xy, vec2(1))) && all(lessThan(c.xy, vec2(uN.xy) - 1.)); float sea = waveAt(x.xy).x;
  if (!in1 && x.z < sea) { o0 = vec4(x, -m); o1 = vec4(v, !in0 || v.z < -3. ? uT : -9.); return; }      // fell into the sea outside, or flowed out below
  if (c.z < 1. || any(greaterThan(abs(x), vec3(400)))) { o0 = vec4(x, -m); o1 = vec4(v, -9.); return; }
  o0 = vec4(x, m); o1 = vec4(v, f);
}`;
export const F_SEED = GRID + `
uniform highp sampler2D uSeed; uniform vec4 uLean; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void main() { vec4 a = texelFetch(uSeed, ivec2(gl_FragCoord.xy), 0); vec2 lo = uLo.xy + uH, sz = -2. * lo; if (a.w > 0.) a.xy = mod(a.xy + uLean.xy * a.z + uLean.zw - lo, sz) + lo; o0 = a; o1 = vec4(0, 0, 0, a.w > 0. ? 0. : -9.); }`;

// ---------------------------------------------------------------- fine drops and mist, torn off where the water is torn
export const F_FINE = GRID + FIELD + `
uniform highp sampler2D uFA, uFB, uPA, uPB, uUN; uniform vec4 uFk; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;      // A: place, size (below .3 m a drop, above mist); B: speed, age. Fk: chance, lumps there are, how far thin sheets run ahead, puffs of mist (the first ones)
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(uFA, t, 0), b = texelFetch(uFB, t, 0); int id = t.y * textureSize(uFA, 0).x + t.x; o0 = a; o1 = b;
  if (b.w < 0.) {
    if (rnd3(id, uTick, 41).x > uFk.x) return; vec4 p, v; float sp = 0.; bool ok = false;
    for (int i = 0; i < 12 * ONE; i++) {
      vec3 r = rnd3(id, uTick, 61 + i); int k = int(r.y * uFk.y); ivec2 q = ivec2(k % uPW, k / uPW); p = texelFetch(uPA, q, 0); if (p.w <= 0. || p.z < -14.) continue; v = texelFetch(uPB, q, 0); sp = length(v.xyz); if (sp < 3. + 14. * r.z * r.z) continue;
      vec3 c = (p.xyz - uLo) / uH; float fill = 0.; if (all(greaterThan(c, vec3(.5))) && all(lessThan(c, vec3(uN.xyz) - .5))) fill = samp(uUN, c).w; if (fill > .8 || p.z < surf(p.xy).x - .1) continue; ok = true; break;
    }
    if (!ok) return;
    vec3 g = rnd3(id, uTick, 43) - .5, h = rnd3(id, uTick, 47) - .5, s = rnd3(id, uTick, 53); bool mist = float(id) < uFk.w; float y2 = s.y * s.y;
    o0 = vec4(p.xyz + g * uH * 1.5, mist ? mix(.45, 1.1, s.y) : .004 + .034 * y2 * y2 * y2); o1 = vec4(v.xyz * mix(.8, mist ? 1. : uFk.z, s.z * s.z) + h * (.10 + .2 * s.y) * sp, 0.); return;
  }
  bool mist = a.w > .3; float sp = length(b.xyz), k = mist ? .35 : clamp(.0075 / (a.w + .01), .1, .7) * .22;
  vec3 v = b.xyz / (1. + uDt * k * sp + (mist ? uDt * .9 : 0.)); v.z -= uDt * (mist ? .5 : GRAV); vec3 x = a.xyz + v * uDt; float age = b.w + uDt; if (mist) a.w += uDt * (.35 + .05 * sp);
  bool gone = x.z < surf(x.xy).x - .05 || age > (mist ? 2.6 + 1.6 * fract(float(id) * .618) : 12.); o0 = vec4(x, a.w); o1 = vec4(v, gone ? -1. : age);
}`;

// ---------------------------------------------------------------- the box's surface and the waves round it
/** from the calm level up or down to where the water ends; thin sheets do not count (the cells are blurred sideways first) */
export const F_TOP = GRID + FIELD + `
uniform sampler2D uUN, uD; in vec2 vUV; out vec4 o;
float F(vec2 p, int k) { float e = .62 / uH; return .15 * (slab(uUN, p + vec2(e, e), k).w + slab(uUN, p + vec2(-e, e), k).w + slab(uUN, p + vec2(e, -e), k).w + slab(uUN, p - e, k).w) + .1 * (slab(uUN, p + vec2(1.5 * e, 0), k).w + slab(uUN, p - vec2(1.5 * e, 0), k).w + slab(uUN, p + vec2(0, 1.5 * e), k).w + slab(uUN, p - vec2(0, 1.5 * e), k).w); }
void main() {
  vec2 p = clamp(vUV * vec2(uN.xy), vec2(2) + .93 / uH, vec2(uN.xy - 2) - .93 / uH); float ref = clamp(waveAt((vUV * 2. - 1.) * uBox.xy).x, -2., 2.); int k = int(floor((ref - .5 * uH - uLo.z) / uH)), n = 0; float a = F(p, k), b;
  if (a >= .5) { b = F(p, k + 1); while (b >= .5 && float(n * ONE) * uH < 2.2) { k++; a = b; b = F(p, k + 1); n++; } if (b >= .5) b = 0.; }
  else { b = a; while (k > 0 && n < 90 * ONE) { k--; a = F(p, k); if (a >= .5) break; b = a; n++; } }
  float z = uLo.z + (float(k) + .5 + clamp((a - .5) / max(a - b, .05), 0., 1.)) * uH, f = max(slab(uD, p, k).w, slab(uD, p, k - 1).w * .8); o = vec4(z, f, slab(uUN, p, k).xy);
}`;
/** what fell back: every lump gives the waves its volume and its push */
export const V_DROP = GRID + FIELD + `
uniform highp sampler2D uPA, uPB; uniform vec4 uDr; flat out vec3 vI;
void main() {
  ivec2 t = ivec2(gl_VertexID % uPW, gl_VertexID / uPW); vec4 a = texelFetch(uPA, t, 0); gl_Position = vec4(9, 9, 9, 1); gl_PointSize = 1.; if (a.w >= 0.) return;
  vec4 b = texelFetch(uPB, t, 0); if (b.w <= uDr.x || b.w > uDr.y) return;
  float V = -a.w * uH * uH * uH / (uDr.z * uDr.z); vI = vec3(V, -V * min(abs(b.z), 25.) * .8, .9); gl_PointSize = 7.; gl_Position = vec4(a.xy / uBox.w * 2., 0., 1.);
}`;
export const F_DROP = `flat in vec3 vI; out vec4 o; void main() { vec2 q = (gl_PointCoord - .5) * 7.; float g = exp(-dot(q, q) * .55) * .175; o = vec4(vI.xy * g, vI.z * g * 1.6, 0.); }`;
export const F_COUPLE = GRID + CAR + FIELD + `
uniform highp sampler2D uSt, uDep; uniform float uJoin; in vec2 vUV; out vec4 o;
void main() {
  vec2 p = (vUV - .5) * uBox.w, c = texelFetch(uSt, ivec2(gl_FragCoord.xy), 0).xy + texelFetch(uDep, ivec2(gl_FragCoord.xy), 0).xy; float m = boxM(p, 1.2, 3.6) * uJoin;
  if (m > 0.) { c.x = mix(c.x, clamp(textureLod(uHb, boxUV(p), 0.).x, -3.2, 2.6), m); c.y *= 1. - m * min(1., uDt * 1.6); }
  else if (uCo > 0. && uCc.z < 2.5) { float z = 9.; for (int i = 0; i < 8 * ONE; i++) { float h = 1.4 - float(i) * .3; if (carD(vec3(p, h)) < .15) z = h; } if (z < c.x) c.x = mix(c.x, max(z, -1.2), .6); }
  vec2 e = abs(vUV - .5) * 2.; float r = max(e.x, e.y); c *= 1. - smoothstep(.72, 1., r) * min(1., uDt * 5.); o = vec4(c, 0, 0);
}`;
/** one doubling of the transform, along rows or columns */
export const F_FFT = `
uniform highp sampler2D uSt; uniform ivec4 uF; out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy); int n = uF.x, s = uF.y, x = uF.z == 0 ? t.x : t.y, q = x / (2 * s), r = x - q * 2 * s, k = r % s, j = q * s + k;
  ivec2 a = uF.z == 0 ? ivec2(j, t.y) : ivec2(t.x, j), b = uF.z == 0 ? ivec2(j + n / 2, t.y) : ivec2(t.x, j + n / 2); vec2 u = texelFetch(uSt, a, 0).xy, v = texelFetch(uSt, b, 0).xy;
  float w = float(uF.w) * PI * float(r) / float(s); vec2 c = vec2(cos(w), sin(w)); o = vec4(u + vec2(v.x * c.x - v.y * c.y, v.x * c.y + v.y * c.x), 0, 0);
}`;
/** deep water: every wave runs at its own pace, w = sqrt(g k); the state is height + i times potential */
export const F_PROP = `
uniform highp sampler2D uSt; uniform vec4 uPr; out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy); int n = int(uPr.x); ivec2 m = (ivec2(n) - t) % n; vec2 a = texelFetch(uSt, t, 0).xy, b = texelFetch(uSt, m, 0).xy; b.y = -b.y; vec2 H = .5 * (a + b), Q = .5 * (a - b);
  vec2 q = vec2(t - (t / (n / 2)) * n) * TAU / uPr.y; float k = length(q), dt = uPr.z;
  if (k > 0.) { float w = sqrt(9.81 * k), c = cos(w * dt), s = sin(w * dt), e = exp(-dt * (.05 + .0016 * k * k * k)); vec2 P = vec2(Q.y, -Q.x), h = (H * c + P * (s * k / w)) * e; P = (P * c - H * (s * 9.81 / w)) * e; H = h; Q = vec2(-P.y, P.x); }
  o = vec4((H + Q) / float(n * n), 0, 0);
}`;
/** what the picture reads: height, foam (drifting with the water, fading), slopes */
export const F_WAVE = GRID + FIELD + `
uniform highp sampler2D uSt, uDep; in vec2 vUV; out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy), n = textureSize(uSt, 0) - 1; vec2 c = texelFetch(uSt, t, 0).xy, l = texelFetch(uSt, max(t - ivec2(1, 0), 0), 0).xy, r = texelFetch(uSt, min(t + ivec2(1, 0), n), 0).xy, d = texelFetch(uSt, max(t - ivec2(0, 1), 0), 0).xy, u = texelFetch(uSt, min(t + ivec2(0, 1), n), 0).xy;
  float e = 2. * uBox.w / float(n.x + 1); vec2 p = (vUV - .5) * uBox.w, v = vec2(r.y - l.y, u.y - d.y) / e, s = vec2(r.x - l.x, u.x - d.x) / e; float m = boxM(p, .5, 2.8); vec4 b = textureLod(uHb, boxUV(p), 0.);
  v = mix(clamp(v, -6., 6.), b.zw * .5, m); float f = waveAt(p - normalize(p + 1e-4) * .25 * uDt - v * uDt).y;
  f = f * exp(-uDt / 11.) + texelFetch(uDep, t, 0).z; f = max(f, sat(b.y * 1.8) * m); f += smoothstep(.35, .8, length(s)) * uDt * 1.5 + m * smoothstep(3., 9., length(b.zw)) * uDt * 2.; o = vec4(c.x, clamp(f, 0., 1.), s);
}`;

/** the surface over 60 metres, for the game to read */
export const F_FEEL = FIELD + `in vec2 vUV; out vec4 o; void main() { o = vec4(surf((vUV - .5) * 60.), 0., 0.); }`;

// ---------------------------------------------------------------- drawing
/** the wind's own waves, the same pieces as gfx's sea: place in the world */
const CUT = SEA.slice(SEA.indexOf('#define L0'), SEA.indexOf('/** colour of the sea'));
const RING0 = SEA.indexOf('  // the target floats'), RING1 = SEA.indexOf('  // foam: crests', RING0), RING = RING0 > 0 && RING1 > 0 ? SEA.slice(RING0, RING1) : '';      // gfx's floating target: here it rides on our waves
export const WIND = `
uniform sampler2D uW0, uW1, uW2; uniform vec4 uSeaP; uniform vec3 uFoamC; uniform vec4 uWo;      // Wo: middle of the box in the world, cos and sin of its x axis
` + CUT + `
vec2 dirW(vec2 p) { return vec2(p.x * uWo.z - p.y * uWo.w, p.x * uWo.w + p.y * uWo.z); }
vec2 toW(vec2 p) { return uWo.xy + dirW(p); }
float windH(vec2 P) {
  float pk = smoothstep(.38, .62, vnoise(P / 900. + 31.)); vec2 e = vec2(.4, 0);
  float a = mix(wv(uW0, P, L0, e, e.yx, vec2(1, 0)).w, wv(uW0, P * .83 + 311., L0, e, e.yx, vec2(.9455, .3256)).w, pk), b = mix(wv(uW1, P * .71 + 57., L1, e, e.yx, vec2(.8, .6)).w, wv(uW1, P, L1, e, e.yx, vec2(.978, -.208)).w, pk); return (a + b) * uSeaP.y;
}
`;
const EYE = `
uniform mat4 uL, uVP; uniform vec4 uZr, uScr;      // L: water's frame -> metres from the eye; Zr: A, B of the depth, size of a point at 1 m, height of the picture in points; Scr: width / height
float zOf(float w) { return .5 * (uZr.x - uZr.y / w) + .5; }
`;
export const V_MESH = LIGHT + FIELD + WIND + EYE + `
uniform vec4 uMs; float ax(float u) { return sign(u) * (uMs.y * abs(u) + (uBox.w * .5 - uMs.y) * pow(abs(u), 3.2)); }      // Ms: strips, how fine the middle is
void main() {
  int n = int(uMs.x); vec2 g = (vec2(gl_VertexID >> 1, gl_InstanceID + (gl_VertexID & 1)) / float(n)) * 2. - 1.; vec2 p = vec2(ax(g.x), ax(g.y));
  float e = 1. - smoothstep(.8, .98, max(abs(p.x), abs(p.y)) / uBox.w * 2.); gl_Position = uVP * vec4((uL * vec4(p, surf(p).x * e + windH(toW(p)), 1.)).xyz, 1.);
}`;
export const F_MESH = `out vec4 o; void main() { o = vec4(1. / gl_FragCoord.w, 0., 0., 1.); }`;
/** lumps of water: a ball where it is thick, drawn long along its way where it is torn */
export const V_BALL = LIGHT + GRID + FIELD + WIND + EYE + `
uniform highp sampler2D uPA, uPB; uniform sampler2D uUN; uniform vec4 uBl; out vec4 vC; flat out vec4 vS;      // Bl: balls for a lump, radius, -, -
void main() {
  int nb = int(uBl.x), id = gl_VertexID / nb, k = gl_VertexID % nb; ivec2 t = ivec2(id % uPW, id / uPW); vec4 a = texelFetch(uPA, t, 0); gl_Position = vec4(9, 9, 9, 1); gl_PointSize = 1.; if (a.w <= 0.) return;
  vec3 c = (a.xyz - uLo) / uH; float fill = 0.; if (all(greaterThan(c, vec3(.5))) && all(lessThan(c, vec3(uN.xyz) - .5))) fill = samp(uUN, c).w; float top = surf(a.xy).x;
  if (a.z < top + .08 + .3 * smoothstep(.75, 1., fill)) return;
  vec4 b = texelFetch(uPB, t, 0); float loose = 1. - smoothstep(.1, .6, fill); vec3 j = rnd3(id, k, 3) - .5, p = a.xyz + j * uH * mix(1.1, 2.6, loose) * (k > 0 ? 1. : .4);
  float r = pow(a.w * uH * uH * uH / float(nb) * .2387, .3333) * uBl.y * mix(1.25, mix(.22, .85, pow(rnd3(id, k, 5).x, 2.5)), loose);
  p.z += windH(toW(p.xy)); vec3 e = (uL * vec4(p, 1.)).xyz; vec4 q = uVP * vec4(e, 1.); if (q.w < 2.) return;
  vec3 v = mat3(uL) * b.xyz; vec4 q2 = uVP * vec4(e + v * .02, 1.); vec2 d = (q2.xy / q2.w - q.xy / q.w) * vec2(uScr.x, 1.); float l = length(d) * q.w * uZr.w * uZr.z * .5, st = 1. + min(mix(.25, 1., loose) * l * .55 / r, 3.);
  vS = vec4(l > 1e-4 ? normalize(d) : vec2(1, 0), st, r); vC = vec4(q.w, b.w, a.z - top, loose); gl_PointSize = clamp(2. * r * pow(st, .8) / (q.w * uZr.z), 1.5, 80.); gl_Position = q;
}`;
const BALL = `vec2 q = (gl_PointCoord * 2. - 1.) * vec2(1, -1), u = vec2(dot(q, vS.xy), dot(q, vec2(-vS.y, vS.x)) * vS.z); float sd = fract(vS.w * 977.) * 97., rr = dot(u, u) + mix(.55, 1.3, vC.w) * (textureLod(uRnd, u * .011 + sd * .037, 0.).r * .6 + textureLod(uRnd, u * .023 + sd * .071, 0.).g * .4); if (rr > 1.) discard; float h = sqrt(1. - rr) * vS.w / sqrt(vS.z);`;
export const F_BALL = EYE + `uniform sampler2D uRnd; in vec4 vC; flat in vec4 vS; out vec4 o; void main() { ${BALL} float w = vC.x - h; o = vec4(w, vC.y, smoothstep(.05, .45, vC.z), 1.); gl_FragDepth = zOf(w); }`;
export const F_THICK = EYE + `uniform sampler2D uRnd; in vec4 vC; flat in vec4 vS; uniform highp sampler2D uDepth; uniform vec2 uRes2; out vec4 o; void main() { ${BALL} float zb = textureLod(uDepth, gl_FragCoord.xy / uRes2, 0.).r; if (zOf(vC.x) > zb) discard; h *= 2.; float s = smoothstep(0., .3, vC.z); o = vec4(h * s, h * vC.y * s, h * vC.w * s, s * .25); }`;
/** the skin over the balls: smoothed in rows, then in columns; a step in depth larger than a ball stays a step */
export const F_SMOOTH = `
uniform highp sampler2D uSkin; uniform vec4 uSm; uniform ivec2 uDir; out vec4 o;      // Sm: radius in metres, size of a point at 1 m, most points, step in depth that counts as an edge
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy), n = textureSize(uSkin, 0) - 1; vec4 c = texelFetch(uSkin, t, 0); o = c; if (c.x > 1e5 || c.z < .02) return;
  float full = uSm.x / (c.x * uSm.y), k0 = max(1., floor(full / uSm.z + .5)), px = min(full / k0, uSm.z), d = uSm.w, w = 1.; int N = int(ceil(px)), go = int(min(k0, 4.)); if (N < 1) return; vec4 s = c;
  for (int i = 1; i <= N; i++) { float g = exp(-2. * float(i * i) / (px * px)); for (int k = -1; k <= 1; k += 2) { vec4 v = texelFetch(uSkin, clamp(t + uDir * i * k * go, ivec2(0), n), 0); if (v.x > c.x + d * 2.) continue; s += vec4(max(v.x, c.x - d), v.yzw) * g; w += g; } }
  o = s / w;
}`;
export const F_WATERZ = EYE + `uniform highp sampler2D uSkin; in vec2 vUV; out vec4 o; void main() { vec4 c = textureLod(uSkin, vUV, 0.); if (c.x > 1e5) discard; o = vec4(0); gl_FragDepth = zOf(c.x); }`;

export const F_SKIN = LIGHT + FIELD + WIND + `
in vec2 vUV; out vec4 o; uniform highp sampler2D uSkin, uTh, uDepth; uniform sampler2D uCol; uniform mat3 uRay, uLi; uniform vec4 uSk, uZ2; uniform vec3 uSig, uEl, uKeyT; uniform vec4 uTarget;      // Sk: point size, fade in; Z2: B, A, aspect; Li: world -> water's frame (turn only); El: eye in the water's frame
vec3 whiteSun() { return mix(uSunC, vec3(dot(uSunC, vec3(.3, .5, .2))) * vec3(1.12, 1., .86), .5); }
float sw(vec2 u) { float d = textureLod(uDepth, u, 0.).r; return d >= 1. ? 1e6 : uZ2.x / (uZ2.y - (d * 2. - 1.)); }
vec3 ray(vec2 u) { return uRay * vec3(1., u * 2. - 1.); }
void main() {
  vec4 g = texelFetch(uSkin, ivec2(vUV * vec2(textureSize(uSkin, 0))), 0); if (g.x > 1e5) discard; float w = g.x, zs = sw(vUV); if (zs < w) discard;
  vec3 rr = ray(vUV), p = rr * w, d = normalize(rr), v = -d; float dist = length(p); vec3 lp = uLi * p + uEl; vec2 P = uEyeW.xy + p.xy; float e = 1. - smoothstep(.8, .98, max(abs(lp.x), abs(lp.y)) / uBox.w * 2.), ball = sat(g.z);
  // the wind's waves on it, as on the sea all round
  vec2 al = normalize(d.xy + 1e-6), ac = vec2(-al.y, al.x); float f0 = dist * uSk.x, f1 = f0 / max(abs(d.z), .003); vec2 dx = ac * f0, dy = al * f1; float fm = sqrt(f0 * min(f1, f0 * 16.));
  float g1 = vnoise(P / 2300. + uSeaP.x * .002), g2 = vnoise(P.yx / 640. + 17. - uSeaP.x * .004), gust = sat(.6 * g1 + .4 * g2), ro = mix(.55, 1.35, smoothstep(.2, .8, gust)), pk = smoothstep(.38, .62, vnoise(P / 900. + 31.));
  vec4 a = mix(wv(uW0, P, L0, dx, dy, vec2(1, 0)), wv(uW0, P * .83 + 311., L0, dx, dy, vec2(.9455, .3256)), pk), b = mix(wv(uW1, P * .71 + 57., L1, dx, dy, vec2(.8, .6)), wv(uW1, P, L1, dx, dy, vec2(.978, -.208)), pk), c = fm < 14. ? wv(uW2, P, L2, dx, dy, vec2(.927, .375)) : vec4(0, 0, .012, 0);
  float ga = uSeaP.y * mix(1., ro, .4), gb = uSeaP.y * ro; { float ka = 1. / (1. + fm * fm / 500.), kb = 1. / (1. + fm * fm / 40.); a.xy *= ka; b.xy *= kb; c.xy *= 1. / (1. + 5. * fm * fm); }
  vec2 s = a.xy * ga + b.xy * gb + c.xy * gb; float var = .006 * ro * ro + max(a.z - dot(a.xy, a.xy), 0.) * ga * ga + max(b.z - dot(b.xy, b.xy), 0.) * gb * gb + max(c.z - dot(c.xy, c.xy), 0.) * gb * gb;
  // its own: slopes of box and waves; where lumps lie on it, the skin's own direction
  float q = max(.16, f0 * 1.5); vec2 sf = surf(lp.xy), sl = vec2(surf(lp.xy + vec2(q, 0)).x - surf(lp.xy - vec2(q, 0)).x, surf(lp.xy + vec2(0, q)).x - surf(lp.xy - vec2(0, q)).x) / (2. * q) * e; float foam = sf.y * e;
  { vec2 k = lp.xy * 2.3; float ch = sat((length(sl) + foam) * 1.2); sl += (vec2(vnoise(k + uSeaP.x), vnoise(k.yx * 1.1 - uSeaP.x + 40.)) - .5) * .5 * ch * sat(1.5 - fm) + (vec2(vnoise(k * 3.1 - uSeaP.x * 2.), vnoise(k.yx * 3.4 + uSeaP.x * 2. + 9.)) - .5) * .35 * ch * sat(1. - fm * 3.); }
  float lean = dot(s, -normalize(uSun.xy)); s += dirW(sl); lean += .35 * clamp(dot(dirW(sl), -normalize(uSun.xy)), -.5, .5); vec3 n = normalize(vec3(-s, 1.)); float th = 0., tf = 0.;
  if (ball > .01) {
    vec2 px = 1. / vec2(textureSize(uSkin, 0)), u0 = (floor(vUV / px) + .5) * px, ex = vec2(px.x, 0), ey = vec2(0, px.y); float wl = textureLod(uSkin, u0 - ex, 0.).x, wr = textureLod(uSkin, u0 + ex, 0.).x, wd = textureLod(uSkin, u0 - ey, 0.).x, wu = textureLod(uSkin, u0 + ey, 0.).x;
    vec3 p0 = ray(u0) * w, tx = abs(wl - w) < abs(wr - w) ? p0 - ray(u0 - ex) * wl : ray(u0 + ex) * wr - p0, ty = abs(wd - w) < abs(wu - w) ? p0 - ray(u0 - ey) * wd : ray(u0 + ey) * wu - p0, m = normalize(cross(tx, ty) + 1e-9); if (dot(m, d) > 0.) m = -m;
    vec4 T = textureLod(uTh, vUV, 0.); th = T.x; tf = T.y / max(T.x, 1e-4); m = normalize(m + (vec3(vnoise(P * 3. + lp.z * 2.), vnoise(P.yx * 3. + lp.z * 2.5 + 50.), vnoise(P * 2.7 - lp.z * 3. + 90.)) - .5) * .5); n = normalize(mix(n, m, ball)); foam = mix(foam, max(tf, g.y), ball);
  }
  float cv0 = dot(n, v), cv = min(sqrt(cv0 * cv0 + .001 + .9 * max(-cv0, 0.)), 1.), sg = sqrt(var), F = .02 + .98 * pow(1. - cv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5)); F = mix(F, .02 + .98 * pow(1. - min(abs(cv0), 1.), 5.), ball * .7);
  vec3 r = reflect(d, n); r.z = mix(abs(r.z) + .95 * sg * (1. - cv), r.z, ball); r = normalize(r); vec3 refl = mix(skyL(r, clamp(log2(1. + sg * 90.), 0., 7.)), envL(r, .12, 3.), ball);
  // what comes through: the car under water, the evening behind a sheet
  float crest = sat((a.w * .16 + b.w * .7) * uSeaP.y * .8 + .15); vec3 body = uSeaB * (.75 + .5 * gust) * (1. + 3.4 * clamp(lean, -.28, .4)) + uSeaB * vec3(1.3, 2.2, 1.5) * crest * crest * (.5 + 2. * pow(sat(dot(d, uSun)), 3.));
  body = mix(body, uSeaB * vec3(.9, 1.25, 1.1) * (.7 + .5 * sat(n.z)), ball); vec3 nv = transpose(uRay) * n; vec2 off = nv.yz * vec2(1. / uZ2.z, 1.) * -.035 * min(1., ball > .3 ? th : 1.5) / max(.15, w * .06), u1 = clamp(vUV + off, vec2(.002), vec2(.998)); float zb = sw(u1); if (zb < w) { u1 = vUV; zb = zs; }
  vec3 back = dec(textureLod(uCol, u1, 0.).rgb); if (uSeaP.y < .1) body *= mix(mix(.25, 1., smoothstep(0., .05, dot(back, vec3(.3, .5, .2)))), 1., ball); float L = zb > 9e5 ? 60. : (zb - w) * length(rr); L = mix(L, th * .8, ball); vec3 tr = exp(-uSig * L);
  float sunT = pow(sat(dot(d, uSun)), 6.); vec3 glow = uSunC * (.10 + .9 * sunT) * exp(-uSig * (L * .8 + .2)) * (1. - exp(-L * 2.5)) * vec3(.75, .95, .62) * ball * .3;
  vec3 col = refl * F + (back * tr + body * (1. - tr) + glow) * (1. - F);
  { vec3 h = normalize(uSun + v); vec2 sh = -h.xy / h.z - s; float w2 = var + .0009 + .02 * sat(foam), pp = exp(-dot(sh, sh) / w2) / (PI * w2), nz = max(v.z, .05), Fs = .02 + .98 * pow(1. - sat(dot(h, v)), 5.), gl = Fs * pp / (4. * nz * h.z * h.z * h.z * h.z), tw = fm < 6. ? mix(1., 3. * step(.72, h21(floor(P / max(fm * 2., .02)) + floor(uSeaP.x * 9.))), .55 * sat(1.4 - fm / 4.)) : 1., w3 = .16 + var;
    col += (uSunC * uHaze.w * min(gl, 24.) * tw * smoothstep(.0, .02, uSun.z + .03) + uSunC * uHaze.w * uSeaP.w * exp(-dot(sh, sh) / w3) * (.55 + 2.6 * clamp(lean + .1, 0., .5))) * (1. - ball); col += sunSpec(n, v, .16, vec3(.02)) * ball * .5; }
  if (ball < .5) { float z = max(uEyeW.z, .3);
${RING}
  }
  // torn water full of air is white: on the sea as lace, in the air as cloud
  { vec2 lq = lp.xy; float cov = foam, nr = sat(1.3 - fm / 1.8), lit = sat(.55 + 1.2 * lean); if (ball < .9 && foam > .01) { float q1 = fbm(lq / 2.7 + 7.) * .6 + fbm(lq.yx / .9 + 3.) * .4; cov = sat(foam * mix(mix(.25, 1.3, smoothstep(.30, .68, q1)), 1., ball)); }      // foam is torn, never an even coat of paint
    float la = fm > 2.4 ? .5 : mix(.5, .3 * fbm(lq / 3.1) + .7 * lace(lq / 1.25 + vnoise(lq * .7) * 1.4), sat(2. - fm / 1.2)), l2 = fm > .5 ? .5 : mix(.5, lace(lq / .37 + s * .5), sat(1.6 - fm / .3)); la = mix(la, l2, .35);
    float cut = sat((la - (1. - cov * 1.12)) / mix(.75, .28, nr) + .14 * nr * cov); cut = 1. - (1. - cut) * (1. - cut); cut = mix(cut, 1. - exp(-th * 26. * smoothstep(.03, .6, foam)), ball);
    vec3 wn = normalize(mix(vec3(-s * .5, 1.), n, ball)); float nl = dot(wn, uSun), fw = pow(sat(.5 + .5 * dot(d, uSun)), 6.), side = sat(1. - abs(dot(d, uSun)));
    vec3 wc = mix(mix(uFoamC, vec3(dot(uFoamC, vec3(.3, .5, .2))) * vec3(.94, 1., 1.1), .6) * (.7 + .75 * lit), ambL(wn, 3.) * 1.05 + whiteSun() * (.34 * sat(nl * .65 + .35) * (1. - .55 * fw) + fw * (.62 * exp(-th * 1.6) + .16 / (1. + 1.2 * th))), ball); col = mix(col, wc, sat(cut) * .95); }
  col = mix(col, hazeC(d), hazeA(dist, uEyeW.z, 0.)); float A = uSk.y * mix(e, smoothstep(.0, .06, th), ball); o = vec4(enc(mix(dec(texelFetch(uCol, ivec2(gl_FragCoord.xy), 0).rgb), col, A)), 0.);
}`;

export const V_FINE = LIGHT + GRID + FIELD + WIND + EYE + `
uniform highp sampler2D uFA, uFB; uniform vec4 uCamR, uCamU; uniform int uFW; out vec2 vQ; out vec4 vC; flat out vec3 vM;
void main() {
  int id = gl_InstanceID; ivec2 t = ivec2(id % uFW, id / uFW); vec4 b = texelFetch(uFB, t, 0); gl_Position = vec4(9, 9, 9, 1); if (b.w < 0.) return;
  vec4 a = texelFetch(uFA, t, 0); vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; bool mist = a.w > .3; vec3 p = a.xyz; p.z += windH(toW(p.xy));
  vec3 e = (uL * vec4(p, 1.)).xyz, v = mat3(uL) * b.xyz, R = uCamR.xyz, U = uCamU.xyz, fw = normalize(e), h = hash3(uint(id)); float d = length(e), sz = a.w, al; vM = vec3(mist ? 1. : 0., h.xy); vQ = q;
  if (mist) { float k = h.z * 6.283; q = mat2(cos(k), sin(k), -sin(k), cos(k)) * q; al = .095 * smoothstep(0., .12, b.w) * pow(sat(1. - b.w / 3.4), 1.6) * smoothstep(1.5, 6., d) * smoothstep(.4, .2, sz / d); }      // (never a puff that fills the picture)
  else {
    vec2 s = vec2(dot(v, R), dot(v, U)); float l = length(s); vec2 u = l > .01 ? s / l : vec2(1, 0); R = uCamR.xyz * u.x + uCamU.xyz * u.y; U = uCamU.xyz * u.x - uCamR.xyz * u.y;
    float st = min(l * .009, .9), s0 = max(sz, d * uZr.z * .6); al = min(1., pow(sz / s0, 1.35) * 1.05) * .9 * smoothstep(.6, 2.5, d); sz = s0; e += R * q.x * st * .5; }
  if (al < .003) return; e += (R * q.x + U * q.y) * sz; float f = pow(sat(dot(fw, uSun)), 5.);
  vec3 sunW = mix(uSunC, vec3(dot(uSunC, vec3(.3, .5, .2))) * vec3(1.12, 1., .86), .5), amb = texelFetch(uAmbC, ivec2(7, 0), 0).rgb, base = mix(amb, vec3(dot(amb, vec3(.3, .5, .2))) * vec3(.96, 1., 1.08), .55) + sunW * (.05 + .55 * f);
  vC = vec4(mist ? base * .75 : base * mix(.35, .85, h.y) + sunW * (.06 + .8 * f) * pow(h.x, 3.), al); gl_Position = uVP * vec4(e, 1.);
}`;
export const F_FINED = LIGHT + `
in vec2 vQ; in vec4 vC; flat in vec3 vM; uniform highp sampler2D uDepth, uSkin; uniform sampler2D uTh; uniform vec4 uZ2; out vec4 o;
void main() {
  float z = 1. / gl_FragCoord.w, zb = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r, s = zb >= 1. ? 1e6 : uZ2.x / (uZ2.y - (zb * 2. - 1.)); s = min(s, textureLod(uSkin, gl_FragCoord.xy / vec2(textureSize(uDepth, 0)), 0.).x); float r = dot(vQ, vQ), a;
  if (vM.x > .5) { float n = vnoise(vQ * 1.7 + vM.y * 50.) * .55 + vnoise(vQ * 4.3 + vM.z * 90.) * .3 + vnoise(vQ * 9. + vM.y * 70.) * .15; a = smoothstep(.95, 0., r * .9 + (.62 - n) * 1.7) * sat((s - z) * .8 + .2); }
  else { if (z > s + .1) discard; a = smoothstep(1., .35, r); }
  a *= vC.a; if (a < .002) discard; o = vec4(enc(vC.rgb / (1. + .7 * textureLod(uTh, gl_FragCoord.xy / vec2(textureSize(uDepth, 0)), 0.).x)) * a, a);
}`;

/** thrown water, as white as it is thick: every lump that flies stands for many drops of some centimetres; how much of the sky they hide follows from its litres (1.5 V / (area x drop)) */
export const V_SPRAY = LIGHT + GRID + FIELD + WIND + EYE + `
uniform highp sampler2D uPA, uPB; uniform sampler2D uUN; uniform vec4 uCamR, uCamU, uBl; uniform float uT0; out vec2 vQ; out vec4 vC; flat out vec4 vM;      // Bl.z: one square for so many lumps; T0: seconds since the hit
void main() {
  int n = int(uBl.z), id = gl_InstanceID * n; ivec2 t = ivec2(id % uPW, id / uPW); vec4 a = texelFetch(uPA, t, 0); gl_Position = vec4(9, 9, 9, 1); if (a.w <= 0.) return;
  vec3 c = (a.xyz - uLo) / uH; float fill = 0.; if (all(greaterThan(c, vec3(.5))) && all(lessThan(c, vec3(uN.xyz) - .5))) fill = samp(uUN, c).w;
  float loose = (1. - smoothstep(.10, .55, fill)) * smoothstep(.1, .9, a.z - surf(a.xy).x); if (loose < .02) return;
  // alone or among others: what flies alone has long torn into single drops, wide apart
  float D = 0.; for (int i = 0; i < 6 * ONE; i++) { vec3 k = c + vec3(i == 0 ? 1.7 : i == 1 ? -1.7 : 0., i == 2 ? 1.7 : i == 3 ? -1.7 : 0., i == 4 ? 1.7 : i == 5 ? -1.7 : 0.); if (all(greaterThan(k, vec3(.5))) && all(lessThan(k, vec3(uN.xyz) - .5))) D += samp(uUN, k).w; } D = smoothstep(.01, .18, D);
  vec4 b = texelFetch(uPB, t, 0); vec3 h = hash3(uint(id) + 77u), p = a.xyz, v = mat3(uL) * b.xyz; p.z += windH(toW(p.xy)); float R = (.40 + .70 * b.w) * mix(.7, 1.25, h.x) * (1. + (1. - D) * min(uT0, 2.5) * .8), V = a.w * uH * uH * uH * float(n), al = loose * (1. - exp(-1.5 * V / (PI * R * R * .035)));
  vec3 e = (uL * vec4(p, 1.)).xyz, fw = normalize(e), U = uCamU.xyz, S = uCamR.xyz; float d = length(e), l; vec2 s = vec2(dot(v, S), dot(v, U)); l = length(s); vec2 u = l > .5 ? s / l : vec2(0, 1); S = uCamR.xyz * u.x + uCamU.xyz * u.y; U = uCamU.xyz * u.x - uCamR.xyz * u.y;
  vQ = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vM = vec4(h.xy, R, D); al *= smoothstep(2., 9., d); if (al < .004) return;
  e += (S * vQ.x * (1. + min(l * .035, 1.1)) + U * vQ.y) * R; float f = pow(sat(dot(fw, uSun)), 5.); vec3 lum = vec3(.3, .5, .2), sunW = mix(uSunC, vec3(dot(uSunC, lum)) * vec3(1.12, 1., .86), .5), amb = texelFetch(uAmbC, ivec2(7, 0), 0).rgb;
  vec3 base = mix(amb, vec3(dot(amb, lum)) * vec3(.96, 1., 1.06), .75) * mix(.85, 1.15, h.z) + sunW * (.07 + .42 * f); vC = vec4(base, al); gl_Position = uVP * vec4(e, 1.);
}`;
export const F_SPRAY = LIGHT + `
in vec2 vQ; in vec4 vC; flat in vec4 vM; uniform highp sampler2D uDepth, uSkin; uniform vec4 uZ2; out vec4 o;
void main() {
  float r = dot(vQ, vQ); if (r > 1.) discard; vec2 k = vQ * vM.z, o1 = vM.xy * 61.; float n = vnoise(k * 2.6 + o1) * .5 + vnoise(k * vec2(5., 8.) + o1.yx) * .3 + vnoise(k * vec2(11., 19.) - o1) * .2, g = vnoise(k * vec2(19., 34.) + o1 * 1.7);
  float w = r + (.52 - n) * 1.9, a = vC.a * mix(smoothstep(1.05, .1, w) * smoothstep(.62, .86, g) * 1.3, smoothstep(1., .25, w) * (.45 + 1.1 * smoothstep(.40, .85, g)), vM.w); if (a < .004) discard;
  float z = 1. / gl_FragCoord.w, zb = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r, s = zb >= 1. ? 1e6 : uZ2.x / (uZ2.y - (zb * 2. - 1.)); s = min(s, textureLod(uSkin, gl_FragCoord.xy / vec2(textureSize(uDepth, 0)), 0.).x);
  a = min(a, 1.) * sat((s - z) * 1.2 + .5); o = vec4(enc(vC.rgb * mix(.80, 1.12, n)) * a, a);
}`;
