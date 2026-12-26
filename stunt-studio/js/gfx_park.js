// gfx_park.js: the corner of the Stunt Park as one sees it: concrete slabs, the big park's paint, tyre marks, the pool with its tiles and its water.
//   const park = createPark(gl, { k: 4 });  -> what gfx.js calls a course: { pieces, vao, under, look, u (its textures and numbers), ground, free }
// The shape comes from park_ground.js (the wheels drive on the same corners), the colours from park_paint.js. No file is loaded.
import { texture } from './gfx_gl.js';
import { LIGHT, SHADOW } from './gfx_glsl.js';
import { PARK, groundOf, behind, heightAt, poolD } from './park_ground.js';
import { paintOf, wearOf, PALETTE, MAP } from './park_paint.js';

export const V_PARK = `layout(location = 0) in vec3 aP; layout(location = 1) in vec4 aN; layout(location = 2) in vec4 aU; uniform mat4 uVP; uniform vec3 uEyeW; out vec3 vP, vN; out vec2 vU; flat out int vK;
void main() { vP = aP - uEyeW; vN = aN.xyz; vK = int(aN.w * 8. + .5); vU = aU.xy; gl_Position = uVP * vec4(vP, 1.); }`;

/** what the park's ground looks like at a place; the wall behind the floor is cut away, the pool shows its tiles through the water */
export const F_PARK = LIGHT + SHADOW + `in vec3 vP, vN; in vec2 vU; flat in int vK; out vec4 o; uniform vec3 uKeyD, uKeyC, uFoamC; uniform vec4 uCarBox, uCarWh; uniform mat4 uCarInv; uniform float uPx, uFine;
uniform sampler2D uPaA, uPaB, uWear, uConc, uFilm, uPool; uniform vec4 uPoolP; uniform vec3 uPal[8]; uniform vec4 uWallC, uWallN, uPondA, uPondB; uniform vec4 uTail; uniform highp sampler2DShadow uShadowS; uniform mat4 uShS;
float grl(float x, float s) { return (fract(x / s + .5) - .5) * s; }
float n2(vec2 p) { return .64 * vnoise(p) + .36 * vnoise(p * 2.07 + 7.3); }
float n3(vec2 p) { return .54 * vnoise(p) + .29 * vnoise(p * 2.07 + 7.3) + .17 * vnoise(p * 4.31 + 3.1); }
float pondD(vec2 p) { float a = length(p - uPondA.xy) - uPondA.z, b = length(p - uPondB.xy) - uPondB.z, h = uPondA.w - abs(a - b); return min(a, b) - (h > 0. ? h * h / (4. * uPondA.w) : 0.); }
float cutF(vec2 p) { vec2 a = p - uWallC.xy; return a.x > 0. && a.y * uWallN.x - a.x * uWallN.y < 0. ? length(a) - uWallC.z : max(dot(a, uWallN.xy) - uWallC.z, p.x >= uWallC.w ? uWallN.z - p.y : -99.); }
// the car darkens the ground under it
float carShade(vec3 p) { if (uCarBox.w <= 0.) return 1.; vec3 q = (uCarInv * vec4(p, 1.)).xyz; float gap = max(-q.z, 0.), w = 0.; vec2 b = max(abs(q.xy - vec2(-.02, 0.)) - uCarBox.xy + .22, 0.); float d2 = dot(b, b), k = uCarBox.z; if (d2 > 9.) return 1.; float a = exp(-d2 / (.05 + .5 * gap * gap + .1 * gap + .35 * k)) * exp(-gap * .55); for (int i = 0; i < 4; i++) { vec2 e = (q.xy - vec2(i < 2 ? uCarWh.x : -uCarWh.x, (i & 1) == 0 ? -uCarWh.y : uCarWh.y)) / uCarWh.zw; w = max(w, exp(-dot(e, e)) * exp(-gap * 9.)); } return (1. - mix(.9, .55, k) * a) * (1. - .75 * w); }
// the whole park's own shadow, drawn once: for all that lies farther off than the moving map
float shadowS(vec3 w, vec3 n) { vec4 q = uShS * vec4(w + n * .35, 1.); float s = 0., j = ign(gl_FragCoord.xy + 5.) * TAU; for (int i = 0; i < 5; i++) { float a = float(i) * 2.39996 + j, k = sqrt((float(i) + .5) / 5.) * .0013; s += texture(uShadowS, vec3(q.xy + vec2(cos(a), sin(a)) * k, q.z - .0012)); } return s / 5.; }
float sunOn(vec3 p, vec3 n) { vec4 q = uShW * vec4(p + n * .3, 1.); vec2 e = abs(q.xy - .5) * 2.; float ed = max(e.x, e.y), k = uShOn > 0. ? smoothstep(.99, .85, ed) : 0., s = 1.; if (k > 0.) s = shadowW(p, n); if (k < 1.) s = mix(shadowS(p + uEyeW, n), s, k); return s; }
#define LAY(c, k) Pn = mix(Pn, k, c); Cv = max(Cv, c);
void main() {
  float dist = length(vP), wz = vP.z + uEyeW.z; vec3 v = -vP / dist, n = normalize(vN); bool floorK = vK == 0, wall = vK == 2; vec2 Q = vU; if (floorK && cutF(Q) > .02) discard; if (dot(n, v) < 0.) n = -n;
  vec2 fw = fwidth(Q) + 1e-4; float px = dist * uPx, f = max(fw.x, fw.y), deep = 0.; vec3 up = n, surf = vec3(0); float F = 0., foam = 0., path = 0.; bool wet = floorK && wz < 0. && pondD(Q) < .4;
  if (wet) {      // under the water: where the look goes in, what small waves do to it, and the tile it ends on
    float t0 = uEyeW.z / max(uEyeW.z - wz, .01); surf = vP * t0; vec2 S = surf.xy + uEyeW.xy; float fs = length(surf) * uPx; vec4 w1 = texture(uFilm, S / 9.), w2 = texture(uFilm, S.yx / 4.1 + .37); vec2 s = (w1.xy * .10 + w2.yx * .07) * sat(1.3 - fs * 1.2); vec2 pq = (S - uPoolP.xy) / max(uPoolP.z, 1.) * .5 + .5; float pin = uPoolP.w > 0. ? smoothstep(0., .06, min(min(pq.x, 1. - pq.x), min(pq.y, 1. - pq.y))) : 0.; if (pin > 0.) { vec4 q = textureLod(uPool, pq, 0.) * pin; s += q.xy; foam = q.w; }
    up = normalize(vec3(-s, 1.)); deep = -wz; path = length(vP - surf) + deep; Q -= clamp(s, -1.2, 1.2) * deep * .6; float c = sat(dot(up, v)); F = .02 + .98 * pow(1. - c, 5.); }
  // ---- the slabs: every one was poured by itself
  vec2 Sl = wall ? vec2(6., 5.2) : vec2(6.); float Tone = h21(floor(Q / Sl) + float(vK) * 17.), Big = n3(Q * .021 + 3.7), Mid = n3(Q * .13 + 11.); vec4 C1 = texture(uConc, Q / 3.9), C2 = texture(uConc, Q.yx / .83 + .37); float Fine = .6 * C1.b + .4 * C2.b;
  vec3 Con = vec3(.5, .465, .405) * (1. + (Tone - .5) * .10 + (Big - .5) * .22 + (Mid - .5) * .16 + (Fine - .5) * .30); Con *= mix(vec3(1), vec3(1.03, 1., .955), sat((Big - .45) * 3.)); float Ro = .74 - .10 * (Fine - .5) - .06 * (Mid - .5); vec2 Bump = (C1.rg - .5) * .55 + (C2.rg - .5) * .45;
  // ---- saw cuts, and the dirt that lies in them
  vec2 Gd = vec2(grl(Q.x, Sl.x), grl(Q.y, Sl.y)); float Cut = max(ln(Gd.x, .032, fw.x), ln(Gd.y, .032, fw.y)), far = sat(f * .5), Halo = max(exp(-abs(Gd.x) / .16), exp(-abs(Gd.y) / .16)) * (.35 + .65 * Mid) * (1. - far); vec2 Hd = vec2(grl(Q.x - Sl.x * .5, Sl.x), grl(Q.y - Sl.y * .5, Sl.y)); float Hair = max(ln(Hd.x, .012, fw.x), ln(Hd.y, .012, fw.y)) * .6;
  vec2 M = (wall ? Q + vec2(${MAP.wall.join('., ')}.) : Q + vec2(${MAP.floor.join('., ')}.)) * ${MAP.k}. / vec2(${MAP.w}., ${MAP.h}.); bool inMap = wall || floorK; vec4 W4 = inMap ? texture(uWear, M) : vec4(0, 0, .2, .8); float Rub = W4.r, Pol = W4.g, Dirt = W4.b, open = W4.a;
  if (wall) { open = mix(.62, .9, sat(vU.y / 30.)); Dirt = .1; vec2 Th = vec2(grl(Q.x - .75, 1.5), grl(Q.y - .65, 1.3)); float Hole = sat((.034 - length(Th)) / max(px, 1e-3) + .5) * sat(.1 / max(px, 1e-3)); Con *= 1. - .55 * Hole * sat(1.4 - px * 30.); float St = vnoise(vec2(Q.x * 1.7, 3.)) * vnoise(vec2(Q.x * .31, 9.)); Con *= 1. - .30 * smoothstep(.22, .62, St) * exp(-(51.06 - Q.y) / 11.) * (.6 + .4 * vnoise(vec2(Q.x * 6., Q.y * .35))); }
  Con *= 1. - .20 * Halo - .30 * Hair; Con *= 1. - .24 * Dirt * (.55 + .45 * Mid);
  // ---- paint: every colour's distance to its edge; an edge drawn by hand is not quite straight
  vec3 Base = Con; float Keep = 0., Cv = 0.;
  if (inMap) { vec4 Da = (texture(uPaA, M) - .5) * 2.4, Db = (texture(uPaB, M) - .5) * 2.4; float Ew = max(.5 * length(fw), .012), Er = ((vnoise(Q * 4.1) - .5) * .018 + (vnoise(Q * 19.) - .5) * .010) * sat(1.5 - px * 12.); vec4 Ca = clamp((Da + Er) / Ew + .5, 0., 1.), Cb = clamp((Db + Er) / Ew + .5, 0., 1.); float Chip = n3(Q * 2.3 + 5.), Fade = .90 + .10 * Mid, Gone = sat((Chip - .70) * 7.) * .55 * sat(1.3 - far * 3.) + Pol * sat((Chip - .42) * 3.) * .55; Keep = (1. - sat(Gone)) * .93; vec3 Pn = Con;
    LAY(Ca.x, uPal[0]) LAY(Ca.y, uPal[1]) LAY(Ca.z, uPal[2]) LAY(Ca.w, uPal[3]) LAY(Cb.x, uPal[4]) LAY(Cb.y, uPal[5]) LAY(Cb.z, uPal[6]) LAY(Cb.w, uPal[7])
    Base = mix(Con, Pn * (Fade + (Fine - .5) * .20 + (Tone - .5) * .05), Cv * Keep); Ro = mix(Ro, .50 + .10 * (Fine - .5), Cv * Keep);
    Base *= 1. - .72 * Cut; Base = mix(Base, Base * .88 + .02, Pol * .35); Ro = mix(Ro, .52, Pol * .6); float Rk = mix(sat(Rub * 1.1), smoothstep(.13, .56, Rub + (C2.b - .5) * .20 + (C1.b - .5) * .14), sat(1.35 - px * 16.)) * (.80 + .40 * Chip); Base = mix(Base, vec3(.030, .029, .030), sat(Rk) * .80); Ro = mix(Ro, .58, Rk * .7); } else Base *= 1. - .72 * Cut;
  if (floorK && wz < 2.6) {      // the pool: tiles of half a metre, the wet edge
    float D = pondD(Q), In = sat((2.05 - wz + .12 * sin(Q.x)) * 9.) * step(D, 6.); if (In > 0.) { vec2 Tf = vec2(grl(Q.x, .55), grl(Q.y, .55)); float Gr = max(ln(Tf.x, .028, fw.x), ln(Tf.y, .028, fw.y)), Tr = h21(floor(Q / .55 + .5)); vec3 Tc = mix(uPal[2], uPal[1], sat(Tr * 1.3 - .45) * .8) * (.86 + .28 * Tr); float band = ln(wz - 1.35, .55, fwidth(wz)); Tc = mix(Tc, uPal[6], band * .9); Tc = mix(Tc, vec3(.62, .62, .58), Gr * .8); Base = mix(Base, Tc, In); Ro = mix(Ro, .16 + .2 * Gr, In); Bump *= 1. - In; float Wt = sat((.42 - wz + .25 * Mid) * 2.6); Base *= 1. - .4 * Wt; Ro = mix(Ro, .07, Wt); } }
  // ---- its fine relief
  float Bs = .42 * (1. - .55 * Cv * Keep) * sat(1.25 - px * 9.); vec2 gr = Bump * Bs * uFine; vec3 tx = normalize(dFdx(vP) * dFdy(vU.y) - dFdy(vP) * dFdx(vU.y) + 1e-9), m = normalize(n + (tx * gr.x + cross(n, tx) * gr.y));
  float nk = max(dot(m, uKeyD), 0.), sh = dot(n, uKeyD) > 0. ? shadow(vP, n) * sunOn(vP, n) : 0., cs = carShade(vP), ao = mix(1., open, .85), nv = sat(dot(m, v)); vec3 key = uKeyC * nk * sh * mix(1., cs, .6) / PI, amb = ambL(m, wz) * ao * cs + uKeyC * .055 * (1. - open) * vec3(1., .9, .78), c;
  if (wet) {      // light that went down through the water, came up again, and what the surface shows of the sky
    vec2 S = surf.xy + uEyeW.xy; float ca = texture(uFilm, Q / 3.1).w + texture(uFilm, Q.yx / 2.3 + .4).w, web = pow(sat(1. - abs(ca) * 9.), 3.) * sat(1.3 - f * 3.); vec3 dim = exp(-vec3(.42, .062, .05) * path); c = Base * (amb + key * (.62 + 1.5 * web)) * dim + vec3(.014, .118, .122) * (1. - dim.g) * (amb.g + key.g * .5 + .015) * 2.3; vec3 r = reflect(-v, up); r.z = abs(r.z); vec3 sv = sunSpec(up, v, .12, vec3(.02)) * sh; c = c * (1. - F) + envL(r, .02, .5) * F + sv; float fo = sat(foam); c = mix(c, uFoamC * (.6 + .5 * sh), fo * .9); }
  else { float r2 = Ro * Ro, F0 = .04, Fr = F0 + (max(1. - Ro, F0) - F0) * pow(1. - nv, 5.); vec3 r = normalize(mix(reflect(-v, m), n, r2 * .5)); c = Base * (amb + key) + envL(r, Ro, wz) * Fr * ao * mix(1., cs, Ro) * mix(.45, 1., open) + sunSpec(m, v, max(Ro, .2), vec3(F0)) * sh * cs; }
  { float q = length(vP - uTail.xyz); c += vec3(1., .012, .02) * uTail.w * (Base + .012) / (1. + q * q * 1.2); }
  c = mix(c, hazeC(-v), hazeA(dist, uEyeW.z, wz)); o = vec4(enc(max(c, 0.)), 0.); }`;

/** a tile of concrete that closes on itself: relief (r, g), grain and pores (b) */
function concrete(n = 256) {
  let s = 424242; const R = () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, (s >>> 8 & 65535) / 65535), h = new Float32Array(n * n);
  for (const [m, a] of [[4, .30], [9, .26], [21, .24], [47, .22], [101, .20], [n, .16]]) { const g = Float32Array.from({ length: m * m }, R); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * m, v = y / n * m, i = Math.floor(u), j = Math.floor(v); let fu = u - i, fv = v - j; fu *= fu * (3 - 2 * fu); fv *= fv * (3 - 2 * fv); const A = g[j % m * m + i % m], B = g[j % m * m + (i + 1) % m], C = g[(j + 1) % m * m + i % m], D = g[(j + 1) % m * m + (i + 1) % m]; h[y * n + x] += a * ((A + (B - A) * fu) * (1 - fv) + (C + (D - C) * fu) * fv - .5); } }
  for (let i = 0; i < 260; i++) { const cx = R() * n, cy = R() * n, r = .7 + 1.7 * R() * R(), d = .16 + .3 * R(); for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const q = Math.hypot(x, y) / r; if (q < 1.6) h[((Math.floor(cy) + y + n) % n) * n + (Math.floor(cx) + x + n) % n] -= d * Math.max(0, 1 - q * q / 2.5); } }
  const o = new Uint8Array(n * n * 4), c = (v) => Math.max(0, Math.min(255, v)); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, a = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], b = h[(y + 1) % n * n + x] - h[(y + n - 1) % n * n + x]; o[i * 4] = c(127.5 - a * 300); o[i * 4 + 1] = c(127.5 - b * 300); o[i * 4 + 2] = c(127.5 + h[i] * 250); o[i * 4 + 3] = 255; }
  return o;
}

/** k: points of paint a metre (4, on phones 2) */
export function createPark(gl, { k = 4 } = {}) {
  const g = groundOf(), n = g.V.length / 3, buf = new ArrayBuffer(n * 28), F = new Float32Array(buf), I = new Int16Array(buf), kind = new Uint8Array(n); g.piece.forEach((p, i) => { for (let c = 0; c < 3; c++) kind[g.T[3 * i + c]] = p; });
  for (let i = 0; i < n; i++) { F.set([g.V[3 * i], g.V[3 * i + 1], g.V[3 * i + 2]], i * 7); I.set([g.N[3 * i] * 32767, g.N[3 * i + 1] * 32767, g.N[3 * i + 2] * 32767, kind[i] / 8 * 32767], i * 14 + 6); F[i * 7 + 5] = g.U[2 * i]; F[i * 7 + 6] = g.U[2 * i + 1]; }
  // handy pieces, so that what lies behind the eye is not drawn
  const keys = new Map(), V = g.V; for (let i = 0; i < g.piece.length; i++) { const a = g.T[3 * i], b = g.T[3 * i + 1], c = g.T[3 * i + 2], p = g.piece[i]; if (p === 0 && Math.min(behind(V[3 * a], V[3 * a + 1]), behind(V[3 * b], V[3 * b + 1]), behind(V[3 * c], V[3 * c + 1])) > .1) continue; const x = (V[3 * a] + V[3 * b] + V[3 * c]) / 3, y = (V[3 * a + 1] + V[3 * b + 1] + V[3 * c + 1]) / 3, q = (p ? 1000 : 0) + Math.floor((x + 144) / 54) * 20 + Math.floor((y + 96) / 48); let l = keys.get(q); if (!l) keys.set(q, l = []); l.push(a, b, c); }
  const all = [...keys.values()], idx = new Uint32Array(all.reduce((a, l) => a + l.length, 0)), pieces = []; let at = 0; for (const l of all) { idx.set(l, at); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const v of l) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], V[3 * v + c]); hi[c] = Math.max(hi[c], V[3 * v + c]); } pieces.push({ first: at, count: l.length, mid: [0, 1, 2].map((c) => (lo[c] + hi[c]) / 2), rad: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, look: 'dry' }); at += l.length; }
  const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.SHORT, true, 28, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 28, 20); gl.bindVertexArray(null);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'), sharp = (t) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, k > 2 ? 8 : 4); return t; }, map = (w, h, data, wrap) => sharp(texture(gl, { w, h, fmt: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], mip: true, wrapS: wrap, wrapT: wrap, data }));
  const p = paintOf(k), w = wearOf(k / 2), tex = [map(p.w, p.h, p.a), map(p.w, p.h, p.b), map(w.w, w.h, w.o), map(256, 256, concrete(), gl.REPEAT)], q = PARK.pool, W = PARK.wall, near = (x, y) => (Math.hypot(x, y) < 1e-9 ? 0 : 0);
  /** the plane that touches the ground where the car is; w = how much it counts (0 high in the air) */
  function under(P) {
    const [x, y, z] = P, d = behind(x, y); let nn, dist, p0;
    if (d > -.5 && x > W.from - 2) { const S = g.info.section, a = x - W.cx, b = y - W.cy, round = a > 0 && b * W.nx - a * W.ny < 0, l = Math.hypot(a, b) || 1, out = round ? [a / l, b / l] : a * W.nx + b * W.ny - W.r > W.y - y ? [W.nx, W.ny] : [0, -1]; let bi = 0, bd = 1e9; for (let i = 0; i < S.n; i++) { const e = (S.d[i] - d) ** 2 + (S.z[i] + PARK.deck - z) ** 2; if (e < bd) { bd = e; bi = i; } } const s = Math.sin(S.a[bi]), c = Math.cos(S.a[bi]); nn = [-s * out[0], -s * out[1], c]; dist = (S.d[bi] - d) * s + (z - PARK.deck - S.z[bi]) * c; }
    else { const e = .3, h = heightAt(x, y), gx = (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), gy = (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e), l = Math.hypot(gx, gy, 1); nn = [-gx / l, -gy / l, 1 / l]; dist = (z - h) / l; }
    p0 = [x - nn[0] * dist, y - nn[1] * dist, z - nn[2] * dist]; const on = x > PARK.x0 && y > PARK.y0 - 30 && y < PARK.y1 && x < PARK.x1; return { n: nn, p: p0, w: on ? Math.max(0, 1 - Math.max(0, dist) / 14) * (dist > -1.5 ? 1 : 0) : 0, dist, f: [1, 0, 0], look: 'dry' };
  }
  return { park: true, ground: g, pieces, vao, look: 'dry', target: 0, high: false, under, points: n, triangles: idx.length / 3,
    u: { uPaA: tex[0], uPaB: tex[1], uWear: tex[2], uConc: tex[3], uPal: PALETTE.flat(), uWallC: [W.cx, W.cy, W.r, W.from], uWallN: [W.nx, W.ny, W.y, 0], uPondA: [...q.a, q.k], uPondB: [...q.b, 0], uFine: 1 },
    free() { gl.deleteVertexArray(vao); gl.deleteBuffer(vb); gl.deleteBuffer(ib); for (const t of tex) t.free(); } };
}
