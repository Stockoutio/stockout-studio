// Stunt Studio, made by Stockout Studio
// gfx_glsl.js: the shaders of the picture: sea, road, car, air and water, lens. All light is linear; places are metres from the eye
// (x ahead, y right, z up). The scene is kept as c / (1 + brightest) until the lens, so that edges are smoothed as the eye sees them.
import { NOISE, PANO } from './gfx_gl.js';
import { CAR_VERT } from './car.js';
import { CLOUD } from './gfx_sky.js';

export const ENC = `
float mx3(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec3 enc(vec3 c) { return c / (1. + mx3(c)); }
vec3 dec(vec3 c) { return c / max(1. - mx3(c), .004); }
`;

// the light all things share: the panorama (sharp and rough), the sun, the haze, what the sea throws back
export const LIGHT = PANO + NOISE + ENC + `
uniform sampler2D uSkyA, uSkyB; uniform vec4 uSkyT;      // how far from A to B, seconds since A, since B, mip that fits a pixel
uniform vec3 uSun, uSunC, uSeaB, uEyeW; uniform vec4 uHaze;  // haze: per metre, height, tint of the far, strength of the key
uniform sampler2D uAmbC;      // eight points worked out anew for every picture: light from six sides, the mean of the sky, mist
vec3 drift(vec3 d, float t) { d.xy -= vec2(.883, .469) * (t * .012 * d.z * smoothstep(.22, .36, d.z)); return normalize(d); }
vec3 skyL(vec3 d, float lod) { d.z = max(d.z, .001); vec2 u = skyUV(drift(d, uSkyT.z)); return mix(textureLod(uSkyA, u, lod).rgb, textureLod(uSkyB, u, lod).rgb, uSkyT.x); }
vec3 hazeC(vec3 d) { float k = smoothstep(.02, .45, abs(d.z)); return mix(skyL(vec3(normalize(d.xy + 1e-5), .012), 4. + 2. * k), texelFetch(uAmbC, ivec2(6, 0), 0).rgb, k); }
vec3 mistL(vec3 v) { return texelFetch(uAmbC, ivec2(7, 0), 0).rgb + uSunC * (.06 + .6 * pow(sat(dot(v, uSun)), 5.)); }
float hazeA(float dist, float z0, float z1) { float h = uHaze.y, dz = z1 - z0, a = abs(dz) < 1. ? exp(-z0 / h) : h * (exp(-z0 / h) - exp(-z1 / h)) / dz; return 1. - exp(-uHaze.x * dist * max(a, 0.)); }
// what a mirror sees that looks along d; rough 0..1. Below the horizon: the sea, seen flat, fading into its haze
vec3 envL(vec3 d, float rough, float z) {
  float c = max(-d.z, .001), w = .012 + rough * .45, k = smoothstep(-w, w, d.z), F = .02 + .54 * pow(1. - c, 5.); vec3 s = skyL(normalize(vec3(d.xy, d.z > 0. ? d.z : (c + .12) * smoothstep(0., -.15, d.z))), mix(max(rough * 7.5, 5. * step(d.z, -.05)), max(rough * 7.5, uSkyT.w), k));
  vec3 g = mix(s * F + uSeaB, hazeC(d), hazeA(max(z, 1.) / c, z, 0.)); return mix(g, s, k); }
// light from all round on a face that looks along n
vec3 ambL(vec3 n, float z) { vec3 q = n * n; ivec3 i = ivec3(lessThan(n, vec3(0))); return q.x * texelFetch(uAmbC, ivec2(i.x, 0), 0).rgb + q.y * texelFetch(uAmbC, ivec2(2 + i.y, 0), 0).rgb + q.z * texelFetch(uAmbC, ivec2(4 + i.z, 0), 0).rgb; }
float D_GGX(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (PI * d * d + 1e-7); }
float V_S(float nv, float nl, float a) { return .5 / mix(2. * nl * nv, nl + nv, a); }
vec3 sunSpec(vec3 n, vec3 v, float rough, vec3 F0) { float a = max(rough * rough, .002), nl = sat(dot(n, uSun)); if (nl <= 0.) return vec3(0); vec3 h = normalize(uSun + v); float nh = sat(dot(n, h)), nv = abs(dot(n, v)) + 1e-3, vh = sat(dot(v, h)); return uSunC * (F0 + (1. - F0) * pow(1. - vh, 5.)) * (D_GGX(nh, a) * V_S(nv, nl, a) * nl); }
// exact share of a pixel of width f that a line of width w covers
float ln(float x, float w, float f) { f = max(f, 1e-4); return sat((min(x + f * .5, w * .5) - max(x - f * .5, -w * .5)) / f); }
float lnr(float x, float p, float w, float f) { return mix(ln(mod(x + p * .5, p) - p * .5, w, f), w / p, sat(f / p * 1.4 - .4)); }
`;

/** the eight points: light from six sides (+x -x +y -y up down), the mean of the sky, what mist throws back */
export const F_AMBC = LIGHT + `out vec4 o; vec3 round6(vec3 n) { vec3 up = skyL(normalize(vec3(n.xy, max(n.z, 0.) + .45)), 7.5); float k = .5 + .5 * n.z; return up * k + (skyL(vec3(0, 0, 1), 6.) * .02 + uSeaB) * (1. - k) + skyL(vec3(normalize(n.xy + 1e-5), .012), 4.) * (1. - abs(n.z)) * .18; }
void main() { int i = int(gl_FragCoord.x); vec3 n = vec3(0); float s = (i & 1) == 0 ? 1. : -1.; vec3 mean = skyL(vec3(normalize(uSun.xy) * .25, .8), 8.) * .9, c; if (i < 6) { if (i < 2) n.x = s; else if (i < 4) n.y = s; else n.z = s; c = round6(n); } else c = i == 6 ? mean : skyL(normalize(vec3(0, 0, 1)), 7.5) * 1.1 + skyL(normalize(vec3(uSun.xy, .22)), 7.) * .55; o = vec4(c, 1.); }`;

export const SHADOW = `
uniform highp sampler2DShadow uShadow; uniform mat4 uShM; uniform vec4 uShP; uniform highp sampler2DShadow uShadowW; uniform mat4 uShW; uniform float uShOn;      // on, softness near, softness per metre, metres of depth; the wide one: the course on itself
float shadowW(vec3 p, vec3 n) { if (uShOn <= 0.) return 1.; vec4 q = uShW * vec4(p + n * .3, 1.); vec2 e = abs(q.xy - .5) * 2.; float ed = max(e.x, e.y); if (ed > .99 || q.z < 0. || q.z > 1.) return 1.; float s = 0., j = ign(gl_FragCoord.xy + 17.) * TAU; for (int i = 0; i < 6; i++) { float a = float(i) * 2.39996 + j, k = sqrt((float(i) + .5) / 6.) * .0022; s += texture(uShadowW, vec3(q.xy + vec2(cos(a), sin(a)) * k, q.z - .00022)); } return mix(s / 6., 1., smoothstep(.85, .99, ed)); }
float shadow(vec3 p, vec3 n) {
  if (uShP.x <= 0.) return 1.; vec4 q = uShM * vec4(p + n * .015, 1.); if (any(lessThan(q.xy, vec2(.002))) || any(greaterThan(q.xy, vec2(.998))) || q.z < 0.) return 1.;
  float far = max(0., q.z - .5) * uShP.w, r = uShP.y + uShP.z * far, z = min(q.z, .9995) - .0012, s = 0., j = ign(gl_FragCoord.xy) * TAU;
  for (int i = 0; i < 12 * ONE; i++) { float a = float(i) * 2.39996 + j, k = sqrt((float(i) + .5) / 12.) * r; s += texture(uShadow, vec3(q.xy + vec2(cos(a), sin(a)) * k, z)); }
  return mix(1., s / 12., uShP.x); }
`;

// ---------------------------------------------------------------- the sea
/** one field of waves as a picture that closes on itself: slopes, their square (its mip levels know what is lost: roughness), height */
export const F_WAVES = `in vec2 vUV; out vec4 o; uniform vec4 uW[36]; uniform float uLen; void main() { vec2 s = vec2(0); float h = 0.; vec2 p = vUV * TAU; for (int i = 0; i < 36; i++) { vec4 w = uW[i]; float a = dot(w.xy, p) + w.w; s += w.xy * (w.z * cos(a)); h += w.z * sin(a); } o = vec4(s, dot(s, s), h * uLen / TAU); }`;
export const SEA = `
uniform sampler2D uW0, uW1, uW2; uniform vec4 uSeaP; uniform vec4 uSplash[4]; uniform vec4 uTarget; uniform vec3 uFoamC, uKeyT; uniform sampler2D uPool; uniform vec4 uPoolP;      // SeaP: time, waves, foam, -
#define L0 620.
#define L1 97.
#define L2 13.3
vec4 wv(sampler2D t, vec2 p, float L, vec2 dx, vec2 dy, vec2 cs) { p = vec2(p.x * cs.x + p.y * cs.y, -p.x * cs.y + p.y * cs.x) / L; vec4 w = textureGrad(t, p, vec2(dx.x * cs.x + dx.y * cs.y, -dx.x * cs.y + dx.y * cs.x) / L, vec2(dy.x * cs.x + dy.y * cs.y, -dy.x * cs.y + dy.y * cs.x) / L); w.xy = vec2(w.x * cs.x - w.y * cs.y, w.x * cs.y + w.y * cs.x); return w; }
float lace(vec2 p) { vec2 i = floor(p), f = p - i; float a = 9., b = 9.; for (int k = 0; k < 9 * ONE; k++) { vec2 g = vec2(k % 3 - 1, k / 3 - 1), h = rnd2(i + g), d = g + h - f; float q = dot(d, d); if (q < a) { b = a; a = q; } else b = min(b, q); } return 1. - sat((sqrt(b) - sqrt(a)) * 1.9); }
float fbm(vec2 p) { return .5 * vnoise(p) + .27 * vnoise(p * 2.03 + 7.1) + .15 * vnoise(p * 4.1 + 3.7) + .08 * vnoise(p * 8.3); }
/** colour of the sea along a ray d (d.z < 0) from the eye at height z */
vec3 sea(vec3 d, float px, out float dist) {
  float z = max(uEyeW.z, .3); dist = z / max(-d.z, 1e-5); vec2 P = uEyeW.xy + d.xy * dist, al = normalize(d.xy + 1e-6), ac = vec2(-al.y, al.x); float f0 = dist * px, f1 = f0 / max(-d.z, .003); vec2 dx = ac * f0, dy = al * f1; float fm = sqrt(f0 * min(f1, f0 * 16.));
  // near the water one sees its hills: walk to the true surface
  if (z < 60.) for (int i = 0; i < 3 * ONE; i++) { float h = (wv(uW0, P, L0, dx, dy, vec2(1, 0)).w + wv(uW1, P, L1, dx, dy, vec2(.978, -.208)).w) * uSeaP.y; dist = max(z - h, .1) / max(-d.z, 1e-4); P = uEyeW.xy + d.xy * min(dist, 3000.); }
  vec2 Q = P + 140. * vec2(vnoise(P / 830.), vnoise(P / 830. + 40.)) + 30. * vec2(vnoise(P / 170. + 9.), vnoise(P / 170. + 77.)); float g1 = vnoise(P / 2300. + uSeaP.x * .002), g2 = vnoise(P.yx / 640. + 17. - uSeaP.x * .004), gust = sat(.6 * g1 + .4 * g2), ro = mix(.55, 1.35, smoothstep(.2, .8, gust));
  float pk = smoothstep(.38, .62, vnoise(P / 900. + 31.)); vec2 P1 = z < 90. ? P : Q; vec4 a = wv(uW0, P1, L0, dx, dy, vec2(1, 0)), a2 = wv(uW0, P1 * .83 + 311., L0, dx, dy, vec2(.9455, .3256)), b = wv(uW1, P1, L1, dx, dy, vec2(.978, -.208)), b2 = wv(uW1, P1 * .71 + 57., L1, dx, dy, vec2(.8, .6)); a = mix(a, a2, pk); b = mix(b, b2, 1. - pk);
  vec4 c = fm < 14. ? wv(uW2, P, L2, dx, dy, vec2(.927, .375)) : vec4(0, 0, .012, 0);
  float ga = uSeaP.y * mix(1., ro, .4), gb = uSeaP.y * ro, gc = uSeaP.y * ro; { float ka = 1. / (1. + fm * fm / 500.), kb = 1. / (1. + fm * fm / 40.); a.xy *= ka; a.w *= ka; b.xy *= kb; b.w *= kb; c.xy *= 1. / (1. + 5. * fm * fm); } vec2 s = a.xy * ga + b.xy * gb + c.xy * gc; float var = .006 * ro * ro + max(a.z - dot(a.xy, a.xy), 0.) * ga * ga + max(b.z - dot(b.xy, b.xy), 0.) * gb * gb + max(c.z - dot(c.xy, c.xy), 0.) * gc * gc;
  // the computed water (water.js): slopes, height, foam on a square of its own
  vec2 pq = (P - uPoolP.xy) / max(uPoolP.z, 1.) * .5 + .5; float pin = uPoolP.w > 0. ? smoothstep(0., .06, min(min(pq.x, 1. - pq.x), min(pq.y, 1. - pq.y))) : 0.; vec4 pool = vec4(0); if (pin > 0.) { pool = textureLod(uPool, pq, 0.) * pin; s = s * (1. - .6 * pin) + pool.xy; }
  // where something fell in: rings that run out, white water that stays
  float wash = 0.; for (int i = 0; i < 4 * ONE; i++) { vec4 q = uSplash[i]; if (q.w <= 0.) continue; vec2 v = P - q.xy; float r = length(v) / sqrt(q.w), t = q.z; if (r > 90.) continue; vec2 u = v / max(length(v), .05); float ed = 3. + 11. * (1. - exp(-t / 1.2)) + 1.6 * sqrt(t), wob = .72 + .56 * fbm(u * 2.3 + q.xy * .13 + r * .06), k = r / (ed * wob);
    float bd = exp(-pow((r - 4.2 * t - 2.) / (2.6 + 1.2 * t), 2.)) * exp(-t / 5.); s += u * (.5 * bd * sin(r * TAU / (1.4 + .55 * t) - t * 9.) / (1. + pow(fm / 1.2, 2.)));
    vec2 vw = v + (vec2(vnoise(v * .4 + 3.), vnoise(v * .4 + 60.)) - .5) * 4.; float ch = fm > 1.5 ? .5 : lace(vw * .42 - u * t * .15) * .55 + lace(vw * 1.25 + q.xy) * .3 + .25 * vnoise(v * .23 + 5.); wash = max(wash, ((1. - smoothstep(.7, 1.08, k)) * (1.15 * exp(-t / 5.) + .3 * exp(-t / 16.)) * mix(1., smoothstep(.38, .75, ch + .25 * exp(-t * 1.2)), sat(.45 + t * .5)) + exp(-pow((k - .92) / .12, 2.)) * .8 * exp(-t / 4.)) * smoothstep(0., .2, t)); }
  vec3 n = normalize(vec3(-s, 1)), v = -d; float cv = dot(n, v); cv = min(sqrt(cv * cv + .001 + .9 * max(-cv, 0.)), 1.); float sg = sqrt(var), F = .02 + .98 * pow(1. - cv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5));
  vec3 r = reflect(d, n); r.z = abs(r.z) + .95 * sg * (1. - cv); r = normalize(r); vec3 refl = skyL(r, clamp(log2(1. + sg * 90.), 0., 7.));
  // light that comes back out of the water: more where a face leans to the bright side, through thin crests toward the sun
  float lean = dot(s, -normalize(uSun.xy)), crest = sat((a.w * .16 + b.w * .7) * uSeaP.y * .8 + .15); float shade = mix(1., smoothstep(.28, .62, vnoise(P / 760. + vec2(uSeaP.x * .006, 3.)) * .7 + vnoise(P / 260. + 21.) * .3), .5 * smoothstep(120., 500., z)); vec3 body = uSeaB * shade * (.75 + .5 * gust) * (1. + 3.4 * clamp(lean, -.28, .4)) + uSeaB * vec3(1.3, 2.2, 1.5) * crest * crest * (.5 + 2. * pow(sat(dot(d, uSun)), 3.));
  vec3 col = refl * F + body * (1. - F);
  // the sun's path: how many faces lean so that they throw it here
  { vec3 h = normalize(uSun + v); vec2 sh = -h.xy / h.z - s; float w2 = var + .0009, p = exp(-dot(sh, sh) / w2) / (PI * w2), nv = max(v.z, .05), Fs = .02 + .98 * pow(1. - sat(dot(h, v)), 5.);
    float gl = Fs * p / (4. * nv * h.z * h.z * h.z * h.z); float tw = fm < 6. ? mix(1., 3. * step(.72, h21(floor(P / max(fm * 2., .12)) + floor(uSeaP.x * 9.))), .55 * sat(1.4 - fm / 4.)) : 1.; col += uSunC * uHaze.w * min(gl, 24.) * tw * smoothstep(.0, .02, uSun.z + .03); float w3 = .16 + var; col += uSunC * uHaze.w * uSeaP.w * exp(-dot(sh, sh) / w3) * (.55 + 2.6 * clamp(lean + .1, 0., .5)); }
  // the target floats on the swell; foam runs over it
  if (uTarget.w > 0.) { vec2 q = P - uTarget.xy; float rr = length(q) / uTarget.w; if (rr < 1.05) { float fw = fm / uTarget.w, bob = .5 + .5 * a.w / 2., ring = 0.; for (int i = 0; i < 4; i++) ring += (i % 2 == 0 ? 1. : -1.) * smoothstep(fw, -fw, rr - 1. + .25 * float(i)); vec3 tc = mix(vec3(.80, .025, .03), vec3(.95), sat(ring)); float m = smoothstep(fw, -fw, rr - 1.); vec3 E = ambL(normalize(vec3(-s * .5, 1.)), 5.) * 1.7 + uSunC * max(dot(normalize(vec3(-s * 1.4, 1.)), uSun), 0.) * .5; col = mix(col, tc * E + refl * F * .5, m * .95 * smoothstep(12., 160., z));
      // low over the water it is four floating tubes, red and white by turns, wet and round
      float near = 1. - smoothstep(60., 200., z); if (near > 0.) { float k = floor(rr * 4. + .5), off = (rr - k * .25) * uTarget.w, an = atan(q.y, q.x) / TAU, b = ln(off, 1.3, fm); if (k > .5 && b > 0.) { float seg = step(.5, fract(an * k * 10.)), up = sqrt(max(1. - off * off / .45, .05)); vec3 bn = normalize(vec3(normalize(q) * off * 1.4 - s * .5, up)); vec3 bc = mix(vec3(.72, .02, .025), vec3(.85, .84, .82), seg); col = mix(col, bc * (texelFetch(uAmbC, ivec2(4, 0), 0).rgb * (.4 + .8 * up) + uKeyT * max(dot(bn, uSun), 0.) * .5) + skyL(reflect(d, bn), 3.) * .07, b * near); } } } }
  // foam: crests that break in the gusts, old lace drawn out by the wind; far away a share of white
  { vec2 wq = vec2(dot(Q, vec2(.91, .41)), dot(Q, vec2(-.41, .91))); float br = vnoise(wq / vec2(9., 21.) + vec2(uSeaP.x * .16, 0.)) * .62 + vnoise(wq / vec2(4.1, 8.) + 5. + vec2(uSeaP.x * .3, 0.)) * .38, bg = vnoise(P / 210. - uSeaP.x * .02), cov = smoothstep(.80, .93, br + .16 * (gust - .5) + .14 * (bg - .5) + .05 * b.w) * uSeaP.z; float st = fbm(wq / vec2(170., 9.)); float st2 = fbm(wq / vec2(620., 26.) + 40.); cov = cov * .9 + (.16 * smoothstep(.54, .8, st) + .22 * smoothstep(.6, .82, st2)) * uSeaP.z * smoothstep(.25, .75, gust); cov = max(max(sat(cov), wash), pool.w);
    if (cov > .002) { float nr = sat(1.3 - fm / 1.8), la = fm > 2.4 ? .5 : mix(.5, .25 * fbm(P / 5.) + .75 * lace(P / 1.7 + s * 2. + vnoise(P * .7)), sat(2. - fm / 1.2)), l2 = fm > .5 ? .5 : mix(.5, lace(P / .42 + s), sat(1.6 - fm / .3)); la = mix(la, l2, .3); float cut = sat((la - (1. - cov * .95)) / mix(.75, .22, nr) + .1 * nr * cov); cut = 1. - (1. - cut) * (1. - cut); float lit = sat(.55 + 1.2 * lean); col = mix(col, uFoamC * (.55 + .6 * lit), sat(cut) * .92); } }
  return col; }
`;
/** sky and sea where nothing stands before them: two halves, drawn one after the other */
export const F_SEA = LIGHT + SEA + `in vec2 vUV; out vec4 o; uniform mat3 uRay; uniform float uPx; void main() { vec3 d = normalize(uRay * vec3(1., vUV * 2. - 1.)); if (d.z > 0.) discard; float dist; vec3 c = sea(d, uPx, dist); o = vec4(enc(mix(c, hazeC(d), hazeA(dist, uEyeW.z, 0.))), 0.); }`;
export const F_SKY = LIGHT + `uniform vec4 uSeaP; vec4 sky2(vec3 d, float lod) { d.z = max(d.z, .001); return mix(textureLod(uSkyA, skyUV(drift(d, uSkyT.y)), lod), textureLod(uSkyB, skyUV(drift(d, uSkyT.z)), lod), uSkyT.x); } in vec2 vUV; out vec4 o; uniform mat3 uRay; uniform float uPx; uniform vec4 uDisc, uHalo; uniform vec3 uDiscC, uSunTrue; uniform vec4 uStars;
void main() {
  vec3 d = normalize(uRay * vec3(1., vUV * 2. - 1.)), c; if (d.z <= 0.) discard;
  {
    vec4 sk = sky2(d, uSkyT.w); c = sk.rgb; float clear = sk.a * sk.a; float ang = acos(clamp(dot(d, uSunTrue), -1., 1.)) * 57.29578, low = exp(-d.z * 57.3 * 1.1) * uDisc.w;
    float limb = .45 + .55 * sqrt(sat(1. - ang * ang / (uDisc.y * uDisc.y)));
    if (uDisc.w <= 0. && ang < uDisc.y * 1.1) { vec3 rx = normalize(cross(vec3(0, 0, 1), uSunTrue)), ry = cross(uSunTrue, rx); vec2 m = vec2(dot(d, rx), dot(d, ry)) * 57.29578 / uDisc.y; limb = 1.; limb -= .42 * exp(-dot(m - vec2(-.3, .42), m - vec2(-.3, .42)) / .068) + .4 * exp(-dot(m - vec2(.18, .4), m - vec2(.18, .4)) / .033) + .42 * exp(-dot(m - vec2(.36, .14), m - vec2(.36, .14)) / .033) + .36 * exp(-dot(m - vec2(-.55, .02), m - vec2(-.55, .02)) / .058) + .3 * exp(-dot(m - vec2(-.22, -.32), m - vec2(-.22, -.32)) / .04); }
    vec3 dc = uDiscC * vec3(1., 1. - .45 * low, 1. - .8 * low); c += dc * uDisc.x * limb * sat((uDisc.y - ang) / max(uDisc.z, uPx * 57.3) + .5) * clear; c += uDiscC * (uHalo.x * exp(-ang / uHalo.y) * (.35 + .65 * clear) + uHalo.z * exp(-ang / uHalo.w));
    if (uStars.x > 0. && d.z > .02 && clear > .01) { vec3 a = abs(d); vec2 f; float face; if (a.z >= a.x && a.z >= a.y) { f = d.xy / a.z; face = 0.; } else if (a.x >= a.y) { f = d.yz / a.x; face = d.x > 0. ? 1. : 2.; } else { f = d.xz / a.y; face = d.y > 0. ? 3. : 4.; } vec3 st = vec3(0);
      for (int i = 0; i < 2 * ONE; i++) { float n = i == 0 ? 34. : 110.; vec2 q = f * n + 200., id = floor(q); vec3 h = hash3(uint(id.x) + uint(id.y) * 1973U + uint(face) * 9277U + uint(i) * 26699U); vec2 of = (fract(q) - .1 - .8 * h.xy) / n; float s = max(.00042, .75 * uPx), m = h.z * h.z; m = m * m * m * (i == 0 ? 1. : .16) + (i == 0 ? .03 : .012); float keep = step(1. - uStars.y * (i == 0 ? .8 : .42), fract(h.x * 57.31 + h.y * 13.7)), tw = 1. + uStars.z * sin(uSeaP.x * (5. + 9. * h.y) + h.x * 60.) * (1. - .7 * sat(d.z)); st += mix(vec3(.72, .84, 1.25), vec3(1.25, .95, .7), fract(h.y * 31.7)) * (keep * m * tw * exp(-dot(of, of) / (s * s)) * (.00042 * .00042) / (s * s)); }
      c += st * uStars.x * clear * smoothstep(uStars.w, uStars.w + 22., asin(d.z) * 57.29578) / (1. + 6. * dot(c, vec3(.33))); }
    c = mix(hazeC(d), c, smoothstep(0., .007, d.z));
  }
  o = vec4(enc(c), 0.); }`;

// ---------------------------------------------------------------- the road
export const V_ROAD = `layout(location = 0) in vec3 aP; layout(location = 1) in vec4 aN; layout(location = 2) in vec4 aU; uniform mat4 uVP; uniform vec3 uEyeW; out vec3 vP, vN; out vec4 vU; flat out int vK; void main() { vP = aP - uEyeW; vN = aN.xyz / 127.; vK = int(aN.w + .5); vU = aU; gl_Position = uVP * vec4(vP, 1.); }`;
export const F_ROAD = LIGHT + SHADOW + `in vec3 vP, vN; in vec4 vU; flat in int vK; out vec4 o; uniform vec3 uKeyD, uKeyC, uBodyC;
uniform sampler2D uMirror, uFilm; uniform vec4 uMir; uniform vec4 uCarBox; uniform mat4 uCarInv; uniform vec4 uRoad, uRoadC; uniform vec3 uLineC, uEdgeL, uSeaC2; uniform vec2 uRes; uniform float uPx, uRung; uniform vec4 uTail;      // Road: wet 0..1, stains, tyre marks, seams
float carShade(vec3 p, vec3 n) { if (uCarBox.w <= 0.) return 1.; vec3 q = (uCarInv * vec4(p, 1.)).xyz; float gap = max(-q.z, 0.), out2 = length(max(abs(q.xy - vec2(-.02, 0.)) - uCarBox.xy + .22, 0.)), a = exp(-out2 * out2 / (.05 + .5 * gap * gap + .1 * gap)) * exp(-gap * .55); float w = 0.; for (int i = 0; i < 4; i++) { vec2 h = vec2(i < 2 ? 1.35 : -1.35, (i & 1) == 0 ? -.84 : .84), e = (q.xy - h) / vec2(.26, .19); w = max(w, exp(-dot(e, e)) * exp(-gap * 9.)); } return (1. - .9 * a) * (1. - .75 * w); }
void main() {
  float dist = length(vP), wz = vP.z + uEyeW.z; if (wz < -.6) discard; vec3 v = -vP / dist, n = normalize(vN), c; float x = vU.x, s = vU.y, ed = vU.z, en = vU.w; vec2 fw = fwidth(vU.xy) + 1e-4; float f = max(fw.x, fw.y);
  if (dot(n, v) < 0.) n = -n; vec3 m = n, alb = vec3(.02), glow = vec3(0); float rough = .3, F0 = .05, top = 0., wet = 0., lost = 0.; bool road = vK == 0;
  if (road) {
    vec2 P = vec2(x, s); wet = uRoad.x; top = 1.; F0 = mix(.04, .055, wet);
    float n1 = vnoise(P * .21 + 3.), n2 = mix(.5, vnoise(P * 1.3 + 2. * n1) * .6 + vnoise(P.yx * 2.9 + 11.) * .4, sat(1.5 - f)), n3 = mix(.5, vnoise(P * vec2(9., 7.)), sat(1.4 - f * 6.)), n4 = mix(.5, h21(floor(P * 70.)), sat(1.2 - f * 45.));
    float pud = smoothstep(.36, .7, n1 * .7 + n2 * .3) * wet, stain = mix(1., .72 + .56 * (n1 * .5 + n2 * .3 + n3 * .2), uRoad.y); alb = uRoadC.rgb * stain * (.86 + .28 * n4);
    // old rubber: dark streaks along the way, most where everybody drives
    alb *= 1. - .7 * uRoad.z * exp(-x * x / 30.) * smoothstep(.45, .8, vnoise(vec2(x * 3.1, s * .035)) * .6 + vnoise(vec2(x * 9., s * .06 + 9.)) * .4);
    // plates that differ a little, seams every 12 m and along them; a thin line at the edge, dashes in the middle, pale rungs for the eye to count
    float cv = h21(vec2(floor(s / 12.), floor((x + 4.5) / 9.)) + 3.7), seam = max(lnr(s, 12., .035, fw.y), max(ln(abs(x) - 4.5, .03, fw.x), .6 * lnr(s + 6., 12., .012, fw.y))) * uRoad.w; alb *= mix(1., .62 + .76 * cv, uRoadC.w);
    float line = max(ln(ed - .55, .16, fw.x), ln(x, .14, fw.x) * mix(step(.5, fract(s / 9.)), .5, sat(f * .4))) * uRoadC.w * (.82 + .18 * n3), rg = lnr(s + 6., 24., .5, fw.y) * smoothstep(6.5, 7.5, abs(x)) * uRung; alb = mix(alb, uLineC, max(line, rg * .55)) * (1. - .85 * seam);
    // a skin of water with its own small waves; what is too small to see makes the mirror dull
    rough = mix(mix(mix(.62, .26, wet) + (cv - .5) * .11, .045, pud), .5, seam); vec4 w1 = texture(uFilm, P / 7.3), w2 = texture(uFilm, P.yx / 2.1 + .37); vec2 k = (w1.xy * .07 + w2.yx * .05) * mix(1., .28, pud) * mix(.4, 1., wet); lost = (max(w1.z - dot(w1.xy, w1.xy), 0.) * .005 + max(w2.z - dot(w2.xy, w2.xy), 0.) * .0025) * mix(1., .08, pud);
    vec3 tx = normalize(dFdx(vP) * dFdy(vU.y) - dFdy(vP) * dFdx(vU.y)), ty = cross(n, tx); m = normalize(n + tx * k.x + ty * k.y);
  } else if (vK == 1) {      // the underside: satin dark, ribs, a seam of light along the keel
    float rib = lnr(s, 6., .22, fw.y); alb = uBodyC * mix(1., 2.2, rib) * (1. - .6 * lnr(x, 3.2, .05, fw.x)); rough = .38; F0 = .09; glow = uEdgeL * .5 * max(ln(x, .06, fw.x), .5 * sat(.03 / max(fw.x, .06)) * step(abs(x), fw.x));
  } else if (vK == 2) { F0 = .06; alb = uBodyC * .5; } else if (vK == 3) { glow = uEdgeL * (.75 + .25 * sat(en * .3)); rough = .1; F0 = .04; }
  else { alb = uBodyC * .6; rough = .35; glow = uEdgeL * .9 * ln(s - .03, .05, fw.y); }
  float nv = sat(dot(m, v)), r2 = rough * rough; vec3 nx = dFdx(m), ny = dFdy(m); r2 = sqrt(r2 * r2 + min(.5 * (dot(nx, nx) + dot(ny, ny)), .18) + 2. * lost); rough = sqrt(r2); float F = F0 + (max(1. - rough, F0) - F0) * pow(1. - nv, 5.); vec3 r = reflect(-v, m); r = normalize(mix(r, n, rough * rough * .5));
  float cs = road ? carShade(vP, n) : 1., sh = dot(n, uKeyD) > 0. ? (road ? shadow(vP, n) : 1.) * shadowW(vP, n) : 0., hid = 1.; vec3 refl = envL(r, rough, wz);
  if (road && uMir.w > 0.) { vec4 t = textureLod(uMirror, gl_FragCoord.xy / uRes + (m - n).xy * .35, rough * 4.); refl = mix(refl, dec(t.rgb / max(t.a, 1e-3)), sat(t.a) * uMir.w); hid = 1. - sat(t.a * 1.3) * uMir.w; }
  c = alb * (ambL(n, wz) * cs + uKeyC * max(dot(n, uKeyD), 0.) * sh * mix(1., cs, .6) / PI) + refl * F * mix(1., cs, rough) + sunSpec(m, v, rough, vec3(F0)) * sh * hid + glow;
  if (road) { c += sunSpec(m, v, .5, vec3(F0)) * sh * hid * .8 * wet; float q = length(vP - uTail.xyz); c += vec3(1., .012, .02) * uTail.w * (alb + .012) / (1. + q * q * 1.2); }
  c = mix(c, hazeC(-v), hazeA(dist, uEyeW.z, wz)); o = vec4(enc(max(c, 0.)), 0.); }`;

// ---------------------------------------------------------------- the car
export const V_CAR = CAR_VERT + `uniform mat4 uCar, uVP; uniform vec4 uFlip; out vec3 vP, vN, vL; flat out ivec3 vS; out float vO;
void main() { vec3 l = car_place, p = (uCar * vec4(l, 1.)).xyz; vL = a_kind.z == 0u ? l : a_place; vP = p; vN = mat3(uCar) * car_normal; vS = ivec3(car_slot, int(a_kind.z), 0); vO = car_shade; if (dot(uFlip.xyz, uFlip.xyz) > 0.) p -= 2. * (dot(uFlip.xyz, p) + uFlip.w) * uFlip.xyz; gl_Position = uVP * vec4(p, 1.); }`;
export const F_CAR = LIGHT + SHADOW + `in vec3 vP, vN, vL; flat in ivec3 vS; in float vO; out vec4 o; uniform float uAirK; uniform vec3 uEyeL; uniform vec3 uKeyD, uKeyC; uniform vec4 uSlot[SLOTS * 3]; uniform vec3 uEyeP; uniform mat4 uCar; uniform vec4 uPlane, uPlaneN2; uniform vec4 uRoadC, uRoad; uniform float uSpin, uFlat; uniform vec3 uLampK, uRim; uniform vec4 uFlip;
// what the paint sees: the road under it, or sky and sea
vec3 around(vec3 p, vec3 r, float rough, float wz) {
  vec3 e = envL(r, rough, wz); if (uPlane.w <= -90.) return e; float nr = dot(uPlaneN2.xyz, r), h = dot(uPlaneN2.xyz, p) + uPlane.w; float k = smoothstep(.02 + rough * .4, -.02 - rough * .4, nr) * uPlaneN2.w; if (k <= 0. || h < -.5) return e;
  float t = max(h, .02) / max(-nr, .03); vec3 q = p + r * t, g = uRoadC.rgb * (ambL(uPlaneN2.xyz, wz) + uKeyC * max(dot(uPlaneN2.xyz, uKeyD), 0.) / PI), rr = reflect(r, uPlaneN2.xyz); float c = sat(abs(nr)), F = .04 + .9 * pow(1. - c, 5.) * uRoad.x; vec3 cl = (transpose(mat3(uCar)) * (q - uCar[3].xyz)); float oc = 1. - .85 * exp(-pow(length(max(abs(cl.xy) - vec2(2.1, .8), 0.)), 2.) / .35) * exp(-max(h - 1.2, 0.)); g = g * oc + skyL(rr, 4.) * F * oc; return mix(e, g, k * exp(-t * .02)); }
void main() {
  int sl = vS.x, bn = vS.y; bool wheel = bn >= 1 && bn <= 4; if (wheel && uSpin > .5 && (sl == 7 || sl == 8 || sl == 5 || sl == 4) && uSpin * 1.4 - .7 > ign(gl_FragCoord.xy)) discard;
  vec4 A = uSlot[sl * 3], B = uSlot[sl * 3 + 1], G = uSlot[sl * 3 + 2]; vec3 v = uEyeP - vP; float dist = length(v), wz = vP.z + uEyeW.z; v /= dist; vec3 n = normalize(vN); if (dot(n, v) < 0.) n = normalize(n - v * dot(n, v) * 1.02);
  float rough = B.x, metal = A.w, coat = B.y, ao = vO; vec3 dx = dFdx(n), dy = dFdy(n); float kr = min(.35 * (dot(dx, dx) + dot(dy, dy)), .2);
  if (sl == 6 && uSpin > .2) rough = .7;
  vec3 base = A.rgb, m = n;
  if (sl == 0) { float px = length(fwidth(vL)); vec3 cell = floor(vL * 900.); vec3 h = hash3(uint(int(cell.x) * 7919 + int(cell.y) * 104729 + int(cell.z) * 1299709)) * 2. - 1.; float k = sat(1.6 - px * 900. * .7); m = normalize(n + h * .22 * k); base *= 1. + .5 * k * h.x; }      // flakes
  if (sl == 3) { vec2 q = vL.xy * 260.; float w = step(.5, fract((floor(q.x) + floor(q.y)) * .25)); base *= mix(1., .55 + .9 * w, sat(1.5 - length(fwidth(q)))); }      // woven carbon
  float nv = sat(dot(n, v)); rough = sqrt(sqrt(pow(rough, 4.) + kr)); vec3 F0 = mix(vec3(.04), base, metal), F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.); float sh = uFlat > .5 ? 1. : shadow(vP, n) * shadowW(vP, vec3(0));
  vec3 r = reflect(-v, n); float ro = mix(ao, 1., .15) * smoothstep(-.1, .45, ao + dot(r, n) * .2);
  vec3 c = base * (1. - metal) * (ambL(n, wz) * ao + uKeyC * max(dot(n, uKeyD), 0.) * sh / PI) + around(vP, reflect(-v, m), rough, wz) * F * ro + sunSpec(m, v, rough, F0) * sh * ao;
  if (coat > 0.) { float cr = sqrt(sqrt(.00002 + kr)), Fc = .04 + .96 * pow(1. - nv, 5.); c = c * (1. - Fc * coat) + around(vP, r, cr, wz) * ro * Fc * coat + sunSpec(n, v, max(cr, .06), vec3(.04)) * sh * coat; }
  c += uEyeL * (base * (1. - .5 * metal) * (.45 + .55 * nv) + .02 * coat * pow(nv, 24.)) * (.3 + .7 * ao);      // the eye's own soft light
  c += uRim * pow(1. - nv, 4.) * (coat * .7 + .3) * ao;
  // free in the air: light from sky and sea reaches it from everywhere, also the belly, and the sun draws its edges
  if (uAirK > 0.) { vec3 am = ambL(n, wz) + skyL(vec3(normalize(uSun.xy), .15), 6.) * .10 * sat(.5 - .5 * n.z); c += uAirK * ((base + .035) * am * (.35 + .65 * ao) * 1.3 + uSunC * .5 * pow(1. - nv, 3.) * pow(sat(.35 - dot(v, uSun)), 2.) * (.3 + .7 * ao)); } c += G.rgb * (sl == 10 ? uLampK.x : sl == 11 ? uLampK.y : uLampK.z) * (.5 + .5 * nv);
  c = mix(c, hazeC(-v), hazeA(dist, uEyeW.z, wz)); if (wz < 0.) c = mix(uSeaB * 1.5, c, exp(wz * .8)); o = vec4(enc(max(c, 0.)), 1.); }`;
export const V_CARZ = CAR_VERT + `uniform mat4 uCar, uVP; void main() { gl_Position = uVP * vec4((uCar * vec4(car_place, 1.)).xyz, 1.); }`;
export const F_NONE = `out vec4 o; void main() { o = vec4(1); }`;
// a wheel seen from its side and the same smeared round its axle: what turns fast is a disc of a certain clearness and shine
export const V_WHEELPIC = `layout(location = 0) in vec3 a_place; layout(location = 1) in vec2 a_normal; layout(location = 2) in uvec4 a_kind; uniform float uR; uniform int uBone; flat out int vS; out float vO; void main() { vS = int(a_kind.x); vO = float(a_kind.y) / 255.; gl_Position = int(a_kind.z) == uBone ? vec4(a_place.x / uR, a_place.z / uR, clamp(a_place.y * 2., -1., 1.), 1.) : vec4(9., 9., 9., 1.); }`;
export const F_WHEELPIC = `flat in int vS; in float vO; out vec4 o; uniform vec4 uSlot[SLOTS * 3]; void main() { if (vS == 6) discard; o = vec4(uSlot[vS * 3].rgb * (.3 + .7 * vO), 1.); }`;
export const F_WHEELRING = `in vec2 vUV; out vec4 o; uniform sampler2D uPic; void main() { vec4 s = vec4(0); for (int i = 0; i < 180; i++) { float a = float(i) / 180. * TAU; s += textureLod(uPic, .5 + .5 * vUV.x * vec2(cos(a), sin(a)), 0.); } o = s / 180.; }`;
export const V_DISC = `uniform mat4 u_bone[BONES]; uniform mat4 uCar, uVP; uniform vec4 uDiscs[4]; uniform vec4 uFlip; out vec3 vP, vN; out vec2 vQ; void main() { int w = gl_InstanceID; vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vec4 d = uDiscs[w]; vec3 l = (u_bone[5 + w] * vec4(q.x * d.x, d.y, q.y * d.x, 1.)).xyz; vQ = q; vP = (uCar * vec4(l, 1.)).xyz; vN = mat3(uCar) * mat3(u_bone[5 + w]) * vec3(0., sign(d.y), 0.); vec3 p = vP; if (dot(uFlip.xyz, uFlip.xyz) > 0.) p -= 2. * (dot(uFlip.xyz, p) + uFlip.w) * uFlip.xyz; gl_Position = uVP * vec4(p, 1.); }`;
export const F_DISC = LIGHT + `in vec3 vP, vN; in vec2 vQ; out vec4 o; uniform sampler2D uRing; uniform float uSpin; uniform vec3 uEyeP; void main() { float r = length(vQ); if (r > .985) discard; vec4 t = textureLod(uRing, vec2(r, .5), 0.); vec3 v = normalize(uEyeP - vP), n = normalize(vN); if (dot(n, v) < 0.) discard; vec3 b = t.rgb / max(t.a, .02); float wz = vP.z + uEyeW.z;
  vec3 c = b * (envL(reflect(-v, n), .42, wz) * 1.5 + ambL(n, wz) * .5) + sunSpec(n, v, .38, b); float a = smoothstep(.0, 1., t.a) * sat(uSpin * 1.6 - .6) * smoothstep(.985, .95, r); o = vec4(enc(c) * a, a); }`;

// ---------------------------------------------------------------- air and water: every drop from time and seed
export const PART = `uniform mat4 uVP; uniform vec4 uCamR, uCamU; uniform vec2 uScr;`;
export const SOFT = `uniform sampler2D uDepth; uniform vec2 uZ, uRes; float sceneZ() { float d = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r * 2. - 1.; return uZ.x / (uZ.y - d); }`;
/** water thrown up: kind 0 = the sea hit by the car, 1 = a wheel that touches down, 2 = spray behind turning wheels, 3 = the white the air shows behind the rear corners */
export const V_WATER = LIGHT + PART + `uniform sampler2D uHist; uniform vec4 uAt, uVel, uK; uniform float uDT, uT; uniform vec3 uHub[4]; uniform mat4 uCarInv; out vec2 vQ; out vec4 vC; flat out vec2 vM;      // At: place from the eye, age; Vel, force; K: kind, count, size, floor
vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  uint id = uint(gl_InstanceID); vec3 h = hash3(id * 3U + 11U), g = hash3(id * 3U + 5077U), j = hash3(id + 90001U); vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float shred = 0., kind = uK.x, f = uVel.w, age = uAt.w, a = 1., sz = .1, str = 0.; vec3 p, v0, p0 = uAt.xyz; const vec3 G = vec3(0, 0, -9.81); float an = h.x * TAU; vec2 dr = vec2(cos(an), sin(an)); vM = vec2(0, j.x); gl_Position = vec4(9, 9, 9, 1);
  if (kind < .5) {      // the sea hit by the car: fingers of water all round, a pillar as the hole closes, a little mist
    float part = g.x, born = 0., life; float fi = floor(h.x * 17.), fan = (fi + .5 + (pow(abs(h.y * 2. - 1.), 1.7) * sign(h.y - .5)) * .42) / 17. * TAU + .3 * sin(fi * 3.7), fs1 = .55 + .75 * fract(fi * .618); 
    if (part < .62) { dr = vec2(cos(fan), sin(fan)); float q1 = pow(j.y, .6); born = .1 * j.z; v0 = vec3(dr * mix(3., 13., h.z) * fs1 + uVel.xy * .06, mix(5., 25., q1 * h.z + .12 * g.z) * fs1) * sqrt(f); p0.xy += dr * mix(1.2, 2.6, j.x); sz = mix(.02, .15, pow(g.y, 5.)); str = 1.; }
    else if (part < .9) { born = .3 + .32 * j.z; v0 = vec3(dr * 2.2 * h.z * h.z, mix(9., 33., pow(h.y, .8))) * sqrt(f); p0.xy += dr * j.x * 1.1; sz = mix(.025, .17, pow(g.y, 4.)); str = 1.; }
    else { born = .12 + .4 * j.z; v0 = vec3(dr * mix(3., 13., h.z), mix(2., 16., h.y * h.y)) * sqrt(f); sz = mix(1.2, 3.6, g.y); vM.x = 1.; }
    float t = age - born; if (t < 0.) return; float dk = vM.x > .5 ? 1.5 : .16 + .015 / max(sz, .03); vec3 gg = vM.x > .5 ? G * .1 : G, e = v0 * (1. - exp(-dk * t)) / dk; p = p0 + e + gg * (t - (1. - exp(-dk * t)) / dk) / dk; vec3 v = v0 * exp(-dk * t) + gg * (1. - exp(-dk * t)) / dk;
    life = vM.x > .5 ? 1.6 + 2. * g.z : 9.; if (t > life) return; if (vM.x > .5) { sz *= 1. + 1.2 * t; a = .02 * smoothstep(life, life * .15, t) * smoothstep(0., .2, t); } else { a = .85 * smoothstep(0., .03, t); } if (p.z + uEyeW.z < -.3) return; v0 = v;
  } else if (kind < 1.5) { float up = mix(1., 5., h.y * h.y) * f; v0 = vec3(dr * mix(.5, 3.5, h.z), up) + uVel.xyz * mix(.25, .8, g.x); p = p0 + v0 * age + G * .5 * age * age; float life = .25 + .5 * g.y; if (age > life) return; bool mi = g.z > .75; vM.x = mi ? 1. : 0.; sz = mi ? .22 + .9 * age : mix(.012, .035, j.y); str = 1.; a = (mi ? .16 : .75) * smoothstep(life, 0., age) * f * uK.w;
  } else if (kind < 2.5) {      // behind the wheels on a wet road: born where the wheel was, thrown up and back
    int w = int(id) & 3; float life = .16 + .5 * h.y, ph = fract(uT / life + g.x), ag = ph * life; int i = min(int(ag / uDT), 239); vec4 A = texelFetch(uHist, ivec2(0, i), 0), B = texelFetch(uHist, ivec2(1, i), 0), C = texelFetch(uHist, ivec2(2, i), 0); if (C.w < .5) return; vec4 qq = vec4(A.w, B.xyz); vec3 vel = vec3(B.w, C.xy), up = rot(qq, vec3(0, 0, 1)), si = rot(qq, vec3(0, 1, 0)), fo = rot(qq, vec3(1, 0, 0)); float sp = length(vel), k = sat(sp / 60.) * uK.w;
    p0 = A.xyz + rot(qq, vec3(uHub[w].x - .22, uHub[w].y + (h.z - .5) * .26, .06)); v0 = vel * mix(.12, .6, j.x) + (up * mix(.4, 4.2, h.x * h.x) + si * (g.y - .5) * 2.6 + sign(uHub[w].y) * si * .8) * (.4 + sp * .012); float dk = 2.6; p = p0 + v0 * (1. - exp(-dk * ag)) / dk + G * .35 * ag * ag; bool mi = g.z > .55; vM.x = mi ? 1. : 0.; sz = mi ? .07 + 1.25 * ag : mix(.006, .02, j.y); str = 1.; a = k * (mi ? .13 : .3) * smoothstep(1., .35, ph) * smoothstep(0., .08, ph); v0 = v0 * exp(-dk * ag); }
  if (kind > 2.5) {      // vapour: puffs of air torn off at the rear corners, each stays where it was born and grows
    float n = uK.y, dl = 1.15 / (n * .5), k = float(id >> 1U), sd = (id & 1U) == 0U ? -1. : 1., tb = (floor(uT / dl) - k) * dl, ag = uT - tb; uint bi = uint(int(floor(uT / dl) - k) & 65535); h = hash3(bi * 2U + uint(id & 1U) + 77U); g = hash3(bi * 2U + uint(id & 1U) + 9977U); float fi = ag / uDT; int i = min(int(fi), 238); float fr = fi - float(i);
    vec4 A = mix(texelFetch(uHist, ivec2(0, i), 0), texelFetch(uHist, ivec2(0, i + 1), 0), fr), B = mix(texelFetch(uHist, ivec2(1, i), 0), texelFetch(uHist, ivec2(1, i + 1), 0), fr), C = texelFetch(uHist, ivec2(2, i), 0); vec3 c = vec3(uHub[0].xy * vec2(1., sd), uHub[0].z), vel = vec3(B.w, C.xy); p = A.xyz + rot(normalize(vec4(A.w, B.xyz)), c); float x = sat(ag / 1.15);
    p += (h - .5) * (.06 + 1.7 * pow(x, .8)) + vel * .02 * x; sz = mix(.09, 1.25, pow(x, .8)) * mix(.75, 1.35, g.x); a = C.z * uK.w * mix(.30, .075, pow(x, .35)) * pow(1. - x, 1.3) * smoothstep(0., .012, ag) * mix(.6, 1.2, g.y); shred = min(length(vel) * dl * 2.2, 3.) / max(sz, .1); vM = vec2(1., g.z); str = 0.; v0 = vel; vec3 kq = (uCarInv * vec4(p, 1.)).xyz, bx = abs(kq - vec3(0, 0, .62)) - vec3(2.3, .95, .45); a *= smoothstep(-.02, .1 + sz * .5, length(max(bx, 0.)) + min(max(bx.x, max(bx.y, bx.z)), 0.)) * smoothstep(3., 9., length(p)); if (a < .002) return; }
  float d = length(p); a *= smoothstep(.6, 2.5, d); vec3 R = uCamR.xyz, U = uCamU.xyz, fw = normalize(p); if (str > 0. && vM.x < .5) { vec3 s = v0 - (kind > 1.5 ? uVel.xyz : vec3(0)); vec2 e = vec2(dot(s, R), dot(s, U)); float l = length(e); if (l > .01) { vec2 u = e / l; R = uCamR.xyz * u.x + uCamU.xyz * u.y; U = uCamU.xyz * u.x - uCamR.xyz * u.y; float st = min(l * (kind > 1.5 ? .006 : .012), 1.6); float mn = d * uScr.y * .55; float s0 = max(sz, mn); a *= sz / s0 * sz / s0 * (sz + st) / (s0 + st) * s0 / sz; sz = s0; p += R * q.x * st * .5; } }
  if (kind > 2.5) { vec2 e = vec2(dot(v0, R), dot(v0, U)); float l = length(e); vec2 u = l > .01 ? e / l : vec2(1, 0); R = uCamR.xyz * u.x + uCamU.xyz * u.y; U = uCamU.xyz * u.x - uCamR.xyz * u.y; R *= 1. + shred * sat(l / max(length(v0), 1.)); } else if (vM.x > .5) { float c = cos(j.y * 6.), s = sin(j.y * 6.); q = mat2(c, s, -s, c) * q; }
  p += (R * q.x + U * q.y) * sz; vQ = q; if (vM.x > .5) vQ = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float fs = pow(sat(dot(fw, uSun)), 5.), up = sat(.5 + .5 * q.y); vC = vec4(mistL(fw) * mix(.7, 1.15, up), a); gl_Position = uVP * vec4(p, 1.); }`;
export const F_WATER = NOISE + ENC + SOFT + `in vec2 vQ; in vec4 vC; flat in vec2 vM; out vec4 o; void main() { float z = 1. / gl_FragCoord.w, s = sceneZ(); if (z > s) discard; float r = dot(vQ, vQ), a; if (vM.x > .5) { float n = vnoise(vQ * 1.7 + vM.y * 50.) * .55 + vnoise(vQ * 4.3 + vM.y * 90.) * .3 + vnoise(vQ * 9. + vM.y * 70.) * .15; a = smoothstep(.95, .0, r * .9 + (.62 - n) * 1.7) * sat((s - z) * .9); } else { float n = vnoise(vQ * 1.9 + vM.y * 91.); a = smoothstep(.9, .3, r + (n - .5) * .9); } a *= vC.a; if (a < .002) discard; float sh = vM.x > .5 ? .55 + .9 * vnoise(vQ * 2.1 + vM.y * 33.) : 1.25; o = vec4(enc(vC.rgb * sh) * a, a); }`;

// ---------------------------------------------------------------- the lens
export const F_DOWN = ENC + `in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPxl; uniform float uFirst; vec3 g(vec2 d) { vec3 c = textureLod(uT, vUV + d * uPxl, 0.).rgb; return uFirst > .5 ? min(dec(c), 40.) : c; } void main() {
  vec3 a = g(vec2(-1, -1)), b = g(vec2(1, -1)), c = g(vec2(-1, 1)), d = g(vec2(1, 1)), m = g(vec2(0)), e = g(vec2(-2, 0)), f = g(vec2(2, 0)), h = g(vec2(0, -2)), i = g(vec2(0, 2)), j = g(vec2(-2, -2)), k = g(vec2(2, -2)), l = g(vec2(-2, 2)), n = g(vec2(2, 2));
  if (uFirst > .5) { vec3 q[5] = vec3[5]((a + b + c + d) * .25, (j + e + h + m) * .25, (e + l + m + i) * .25, (h + m + k + f) * .25, (m + i + f + n) * .25); float w = 0.; vec3 s = vec3(0); for (int t = 0; t < 5; t++) { float u = (t == 0 ? .5 : .125) / (1. + mx3(q[t])); s += q[t] * u; w += u; } o = vec4(s / w, 1.); }
  else o = vec4((a + b + c + d) * .125 + (j + k + l + n) * .03125 + (e + f + h + i) * .0625 + m * .125, 1.); }`;
export const F_UP = `in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPxl; uniform float uW; void main() { vec3 s = vec3(0); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) s += textureLod(uT, vUV + vec2(x, y) * uPxl, 0.).rgb * float((2 - abs(x)) * (2 - abs(y))); o = vec4(s / 16. * uW, 1.); }`;
export const F_EXPO = `out vec4 o; uniform sampler2D uT, uOld; uniform vec4 uE; uniform float uAd; void main() { float s = 0., w = 0.; for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) { vec2 u = (vec2(x, y) + .5) / 8., d = u - vec2(.5, .38); float k = exp(-dot(d, d) * 5.); s += k * log(max(dot(textureLod(uT, u, 0.).rgb, vec3(.3, .55, .15)), 1e-4)); w += k; } float l = exp(s / w), e = clamp(pow(uE.x / l, uE.w), uE.y, uE.z), old = texelFetch(uOld, ivec2(0), 0).r; o = vec4(old > 0. ? old * pow(e / old, uAd) : e); }`;
/** the last way: to the window, or upside down into a picture that is read back */
export const V_LENS = `out vec2 vUV; uniform float uUp; void main() { vUV = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4((vUV * 2. - 1.) * vec2(1., uUp), 0., 1.); }`;
export const F_LENS = NOISE + ENC + `in vec2 vUV; out vec4 o; uniform sampler2D uT, uB, uX, uDepth; uniform mat4 uP0, uP1; uniform mat3 uRay; uniform vec4 uM, uL; uniform vec2 uZ, uSrc; uniform float uEyeZ, uSeed, uFx;      // M: shutter share, longest (part of the height), aspect, samples | L: glow, contrast, saturation, vignette
vec3 film(vec3 c) { c = .18 * pow(max(c, 1e-6) / .18, vec3(uL.y)); c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081); return sat(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c); }
vec4 tex(vec2 u) { return textureLod(uT, u, 0.); }
vec4 smoothEdge(vec2 u) {      // where the card has no finer samples: edges found by brightness, smoothed along their way
  vec2 p = 1. / uSrc; vec4 m = tex(u); vec3 L = vec3(.4, .5, .1); float c = dot(m.rgb, L), a = dot(tex(u + vec2(-.5, -.5) * p).rgb, L), b = dot(tex(u + vec2(.5, -.5) * p).rgb, L), d = dot(tex(u + vec2(-.5, .5) * p).rgb, L), e = dot(tex(u + vec2(.5, .5) * p).rgb, L), lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e)));
  if (hi - lo < max(.02, hi * .09)) return m; vec2 g = vec2(-((a + b) - (d + e)), (a + d) - (b + e)); g = clamp(g / (min(abs(g.x), abs(g.y)) + max((a + b + d + e) * .03, .004)), -6., 6.) * p; vec4 r = .5 * (tex(u + g * (1. / 3. - .5)) + tex(u + g * (2. / 3. - .5))), s = r * .5 + .25 * (tex(u - g * .5) + tex(u + g * .5)); float y = dot(s.rgb, L); return y < lo || y > hi ? r : s; }
void main() {
  vec4 m = uFx > .5 ? smoothEdge(vUV) : tex(vUV); vec3 c = dec(m.rgb);
  if (uM.x > 0.) { float zb = texelFetch(uDepth, ivec2(vUV * uSrc), 0).r, w = uZ.x / (uZ.y - (zb * 2. - 1.)); vec3 r = uRay * vec3(1., vUV * 2. - 1.); if (zb >= 1.) w = r.z < 0. ? min(uEyeZ / max(-r.z, 1e-5), 60000.) : 60000.; vec4 q = (m.a > .5 ? uP1 : uP0) * vec4(r * w, 1.); vec2 ve = q.w > .01 ? (vUV * 2. - 1. - q.xy / q.w) * .5 * uM.x : vec2(0); float l = length(ve * vec2(uM.z, 1.)); ve *= min(1., uM.y / max(l, 1e-5)); l = min(l, uM.y);
    if (l * uSrc.y > 1.) { float j = ign(gl_FragCoord.xy + uSeed * 5.588) - .5, n = 1.; vec3 s = c; int N = int(uM.w); for (int i = 0; i < N; i++) { float k = (float(i) + .5 + j) / float(N) - .5; vec4 t = tex(vUV + ve * k); float u = abs(t.a - m.a) > .5 ? 0. : 1.; s += dec(t.rgb) * u; n += u; } c = s / n; } }
  else if (uM.w < 0.) { vec2 p = 1. / uSrc; vec3 a = dec(tex(vUV + vec2(p.x, 0)).rgb), b = dec(tex(vUV - vec2(p.x, 0)).rgb), d = dec(tex(vUV + vec2(0, p.y)).rgb), e = dec(tex(vUV - vec2(0, p.y)).rgb); c = clamp(c * 1.8 - (a + b + d + e) * .2, min(c, min(min(a, b), min(d, e))), max(c, max(max(a, b), max(d, e)))); }
  c += (textureLod(uB, vUV, 0.).rgb - c * .35) * uL.x; c = max(c, 0.) * texelFetch(uX, ivec2(0), 0).r; vec2 k = vUV - .5; c *= 1. - uL.w * smoothstep(.12, .75, dot(k, k) * 1.4);
  float y = dot(c, vec3(.3, .55, .15)); c = max(y + (c - y) * uL.z, 0.); c = film(c); c = mix(12.92 * c, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  float n = h21(gl_FragCoord.xy + uSeed * 17.3) + h21(gl_FragCoord.xy + 71.7 + uSeed * 31.1) - 1.; o = vec4(c + n / 255., 1.); }`;

// ---------------------------------------------------------------- clouds one falls past: the bodies of the sky, small and near, marched anew in every picture (in half size)
export const F_LOW = LIGHT + CLOUD + `in vec2 vUV; out vec4 o; uniform sampler2D uDepth; uniform mat3 uRay; uniform vec2 uZ, uSrc; uniform int uIds[10]; uniform int uN; uniform float uPx, uSteps; uniform vec3 uKey, uKeyC; uniform vec4 uK2;
float HG(float c, float g) { float d = 1. + g * g - 2. * g * c; return (1. - g * g) / (4. * PI * d * sqrt(d)); }
void main() {
  vec3 r = uRay * vec3(1., vUV * 2. - 1.); float rl = length(r), zb = texelFetch(uDepth, ivec2(vUV * uSrc), 0).r, far = zb >= 1. ? 1e6 : uZ.x / (uZ.y - (zb * 2. - 1.)) * rl; vec3 d = r / rl, sum = vec3(0); float T = 1., j0 = ign(gl_FragCoord.xy), cs = dot(d, uKey); if (d.z < 0.) far = min(far, uEyeW.z / -d.z);
  vec3 LS = skyL(normalize(vec3(normalize(uSun.xy), .25)), 7.), LA = skyL(normalize(vec3(-normalize(uSun.xy), .3)), 7.), LU = skyL(vec3(0, 0, 1), 8.); float p0 = .65 * HG(cs, .7) + .35 * HG(cs, -.2), p1 = .5 * HG(cs, .4) + .5 * HG(cs, -.1);
  for (int n = 0; n < uN && T > .02; n++) { Cloud c = getCloud(uIds[n]); float k = texelFetch(uInst, ivec2(5, uIds[n]), 0).w; vec3 a = (uEyeW - c.C) / k; vec2 h; if (!boxHit(a, d, c.lo, c.hi, h)) continue; h.y = min(h.y, far / k); if (h.x >= h.y) continue;
    float fp = max(h.x * uPx * 1.4, 26.), st = clamp((h.y - h.x) / uSteps, max(fp, 12.), 90.), t = h.x + j0 * st, md = 330. * c.bump + 120. * c.wisp + 60.;
    for (int i = 0; i < 64 * ONE && t < h.y; i++) { vec3 p = a + d * t; float d0 = body(c, p); if (d0 > md) { t += max((d0 - md) * .8, st); continue; } float ds = surf(c, p, fp, d0); if (ds > 0.) { t += max(st, ds * .7); continue; }
      float ho = per(p, 520., c.off + .13) * .6 + per(p, 210., c.off + .57) * .4, al = 1. - exp(-dens(c, p, ds) * c.sig * smoothstep(-.32, .3, ho) * 1.5 * st * sat(t * k / 6.)); if (al > .002) { vec4 v = lightAt(c, p); float d1 = body(c, p + uKey * 160.), tau = v.x + sat(.5 - d1 / 320.) * 160. * c.sig + max(-ds, 0.) * c.sig * .5; vec3 L = uKeyC * uK2.x * (p0 * exp(-tau) + p1 * (.75 * exp(-.3 * tau) + .3 * exp(-.07 * tau))) + (LS * v.y * .16 + LA * v.z * .3 + LU * v.w * .6) * uK2.y * (.6 + .4 * smoothstep(-60., 30., d0 - ds)); float ha = hazeA(t * k, uEyeW.z, uEyeW.z + d.z * t * k); L = mix(L, hazeC(d), ha); sum += T * al * L; T *= 1. - al; if (T < .02) break; }
      t += st * (.8 + .4 * fract(j0 + float(i) * .618)); } }
  float a = 1. - T; vec3 c = a > .001 ? sum / a : vec3(0); o = vec4(enc(c) * a, a); }`;
export const F_LAY = `in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPxl; void main() { vec2 p = uPxl * .5; o = .25 * (textureLod(uT, vUV + vec2(p.x, p.y * .4), 0.) + textureLod(uT, vUV + vec2(-p.x * .4, p.y), 0.) + textureLod(uT, vUV + vec2(-p.x, -p.y * .4), 0.) + textureLod(uT, vUV + vec2(p.x * .4, -p.y), 0.)); }`;
