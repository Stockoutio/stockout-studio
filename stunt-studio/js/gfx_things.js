// gfx_things.js: what one can knock over: pins, bricks, parked pickups, many of a kind in one call.
//   const t = createThings(gl, { parked: arrayBuffer | null, small });  t.set(things | null, park.ground.things);  t.shadow(P.thingz, u);  t.draw(P.thing, u)
// things = f.things = { pins: Float32Array(7 n), bricks: Float32Array(7 m), cars: [{ pose: 7 numbers, squash: 0..1, flat: [bonnet, cab, bed] each 0..1 (goes before squash), dents: [{ at, dir, deep, wide }] }] } (place, quaternion x y z w; pins stand on their foot).
import { LIGHT, SHADOW } from './gfx_glsl.js';
import { readCar, carSlots, STRIDE, CAR_FOLD } from './car.js';

const CARS = 8, HITS = 4;      // so many parked cars, so many dents each
const HEAD = `layout(location = 0) in vec3 a_place; layout(location = 1) in vec2 a_normal; layout(location = 2) in uvec4 a_kind; layout(location = 3) in vec3 iP; layout(location = 4) in vec4 iQ;
uniform mat4 uVP; uniform vec3 uEyeW; uniform vec4 uHits[${CARS * HITS * 2}]; uniform vec4 uSquash[${CARS}]; uniform float uKind;
vec3 unfold(vec2 e) { vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.); n.x += n.x >= 0. ? -t : t; n.y += n.y >= 0. ? -t : t; return normalize(n); }
vec3 spin(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
${CAR_FOLD}
// a pickup that something heavy stands on: f = bonnet, cab, bed: the share of the height over 45 cm that is gone; the sides go out, nothing stays straight
vec3 press(vec3 p, vec4 f) { if (f.w <= 0.) return p; float k = mix(mix(f.z, f.y, smoothstep(-.95, -.6, p.x)), f.x, smoothstep(.6, .95, p.x)), s = float(gl_InstanceID) * 2.7, h = max(p.z - .45, 0.), w = crease(p * 1.3 + s) * .5 + crease(p * 3.1 + s) * .28; p.z -= k * h * (1. + .2 * w); p.y *= 1. + k * .12 * smoothstep(.15, .7, h); p.xy += k * h * .16 * vec2(w, crease(p.yxz * 2.3 + s)); return p; }
vec3 dented(vec3 p) { int c = gl_InstanceID; for (int i = 0; i < ${HITS} * ONE; i++) { vec4 a = uHits[(c * ${HITS} + i) * 2]; if (a.w <= 0.) break; p = foldOne(p, a, uHits[(c * ${HITS} + i) * 2 + 1], a_kind.x == 2u ? 1. : 0.); } return p; }
vec3 folded(vec3 p) { return uKind < 1.5 ? p : press(dented(p), uSquash[gl_InstanceID]); }`;
export const V_THING = HEAD + `out vec3 vP, vN, vL; out float vO, vD; flat out ivec2 vS;
void main() { vec3 l = a_place, n = unfold(a_normal); vD = 0.; if (uKind > 1.5 && (uSquash[gl_InstanceID].w > 0. || uHits[gl_InstanceID * ${HITS * 2}].w > 0.)) { vec3 t1 = normalize(cross(n, abs(n.z) < .8 ? vec3(0, 0, 1) : vec3(1, 0, 0))), t2 = cross(n, t1), p = folded(l), a = folded(l + t1 * .03) - p, b = folded(l + t2 * .03) - p, m = cross(a, b); float bent = length(dented(l) - l); l = p; vec3 n0 = n; n = dot(m, m) > 1e-12 ? normalize(m) : n; vD = min(1., (1. - dot(n, n0)) * 2.4 + bent * 1.6); }      // how folded the metal is here
  vL = a_place; vP = iP - uEyeW + spin(iQ, l); vN = spin(iQ, n); vO = float(a_kind.y) / 255.; vS = ivec2(int(a_kind.x), gl_InstanceID); gl_Position = uVP * vec4(vP, 1.); }`;
export const V_THINGZ = HEAD + `void main() { gl_Position = uVP * vec4(iP - uEyeW + spin(iQ, folded(a_place)), 1.); }`;
export const F_THING = LIGHT + SHADOW + `in vec3 vP, vN, vL; in float vO, vD; flat in ivec2 vS; out vec4 o; uniform float uKind, uPx; uniform vec3 uKeyD, uKeyC; uniform vec4 uSlot[SLOTS * 3], uTint[8];
void main() { float dist = length(vP), wz = vP.z + uEyeW.z; vec3 v = -vP / dist, n = normalize(vN), g = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(g, v) < 0.) g = -g; if (dot(n, v) < 0.) n = normalize(n - v * dot(n, v) * 1.02);
  vec4 A = uSlot[vS.x * 3], B = uSlot[vS.x * 3 + 1], G = uSlot[vS.x * 3 + 2]; vec3 base = A.rgb; float rough = B.x, metal = A.w, coat = B.y, ao = vO; float h = h21(vec2(float(vS.y), 3.1));
  if (uKind > .5 && uKind < 1.5) { base = uTint[int(h * 3.99)].rgb * (.82 + .36 * vnoise(vL.xy * 31. + vL.z * 17. + h * 40.)) * (.9 + .2 * h21(vec2(float(vS.y), 9.))); }
  if (uKind > 1.5) { if (vS.x == 0) base = uTint[(vS.y * 3 + 4) & 7].rgb; else if (vS.x == 14) base = mix(base, vec3(.62, .58, .5), .5); float hurt = sat(vD); n = normalize(mix(n, g, .55 * hurt)); float sc = vnoise(vL.xz * 9. + vL.y * 7.) * vnoise(vL.xy * 23.); if (vS.x == 0 || vS.x == 14) { base = mix(base, vec3(.19, .18, .17), sat(hurt * 1.5 * smoothstep(.30, .52, sc))); rough = mix(rough, .55, hurt * .8); coat *= 1. - .75 * hurt; } if (vS.x == 1 && hurt > .3) { base = vec3(.10, .12, .12); rough = .5; coat = .3; } }
  vec3 dx = dFdx(n), dy = dFdy(n); float kr = min(.35 * (dot(dx, dx) + dot(dy, dy)), .2); rough = sqrt(sqrt(pow(rough, 4.) + kr)); float nv = sat(dot(n, v)); vec3 F0 = mix(vec3(.04), base, metal), F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.), r = reflect(-v, n); float up = .5 + .5 * n.z, sh = dot(n, uKeyD) > 0. ? shadowW(vP + g * .05, vec3(0)) * shadow(vP, n) : 0.;
  vec3 floorL = vec3(.5, .465, .405) * (ambL(vec3(0, 0, 1), wz) * .8 + uKeyC * uKeyD.z * .55 / PI), amb = ambL(n, wz) * ao * mix(.75, 1., up) + floorL * (1. - up) * .55 * ao, er = r.z < .02 ? mix(envL(vec3(r.xy, .03), rough, wz), floorL, smoothstep(.06, -.12, r.z)) : envL(r, rough, wz);
  vec3 c = base * (1. - metal) * (amb + uKeyC * max(dot(n, uKeyD), 0.) * sh / PI) + er * F * mix(ao, 1., .2) + sunSpec(n, v, max(rough, .08), F0) * sh * ao;
  if (coat > 0.) { float Fc = .04 + .96 * pow(1. - nv, 5.); vec3 e2 = r.z < .02 ? mix(envL(vec3(r.xy, .03), .06, wz), floorL, smoothstep(.04, -.08, r.z)) : envL(r, sqrt(kr), wz); c = c * (1. - Fc * coat) + e2 * ao * Fc * coat + sunSpec(n, v, .09, vec3(.04)) * sh * coat; }
  c = mix(c, hazeC(-v), hazeA(dist, uEyeW.z, wz)); if (wz < 0.) c = mix(uSeaB * 1.5, c, exp(wz * .8)); o = vec4(enc(max(c, 0.)), 0.); }`;

const oct = (n) => { const l = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]); let a = n[0] / l, b = n[1] / l; if (n[2] < 0) [a, b] = [(1 - Math.abs(b)) * (a >= 0 ? 1 : -1), (1 - Math.abs(a)) * (b >= 0 ? 1 : -1)]; return [Math.round(a * 32767), Math.round(b * 32767)]; };
function solid() { const P = [], T = []; return { add(p, n, slot, shade = 255) { P.push([p, oct(n), slot, shade]); return P.length - 1; }, tri(...i) { T.push(...i); }, done() { const b = new ArrayBuffer(P.length * STRIDE), f = new Float32Array(b), s = new Int16Array(b), u = new Uint8Array(b); P.forEach(([p, n, k, a], i) => { f.set(p, i * 5); s.set(n, i * 10 + 6); u.set([k, a, 0, 0], i * 20 + 16); }); return { data: b, index: new Uint16Array(T) }; } }; }
/** the big game's pin: 3.4 m high, turned, two red bands round its neck */
function pin(N) {
  const L = [[0, 0], [.0, .205], [.02, .23], [.12, .27], [.30, .32], [.45, .372], [.60, .42], [.72, .465], [.85, .50], [.95, .521], [1.05, .53], [1.15, .526], [1.25, .51], [1.37, .474], [1.50, .43], [1.62, .381], [1.75, .33], [1.88, .28], [2.0, .24], [2.08, .217], [2.139, .204], [2.14, .204], [2.24, .19], [2.241, .19], [2.339, .181], [2.34, .181], [2.44, .185], [2.441, .185], [2.5, .19], [2.65, .22], [2.75, .25], [2.85, .28], [2.93, .294], [3.0, .30], [3.08, .295], [3.15, .28], [3.22, .252], [3.28, .21], [3.33, .155], [3.36, .12], [3.385, .07], [3.4, 0]], m = solid(), id = [];
  L.forEach(([z, r], j) => { const a = L[Math.max(j - 1, 1)], b = L[Math.min(j + 1, L.length - 1)], dz = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dz, dr) || 1, red = (z > 2.1395 && z < 2.2405) || (z > 2.3395 && z < 2.4405) ? 1 : 0, nz = j === 0 ? -1 : j === L.length - 1 ? 1 : -dr / l, nr = j === 0 || j === L.length - 1 ? 0 : dz / l, row = []; for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2; row.push(m.add([r * Math.cos(t), r * Math.sin(t), z], [nr * Math.cos(t), nr * Math.sin(t), nz], red, 255 * Math.min(1, .45 + z * 1.1))); } id.push(row); });
  for (let j = 0; j + 1 < L.length; j++) { if (L[j + 1][0] - L[j][0] < .0011 && j > 1) continue; for (let i = 0; i < N; i++) { const a = id[j][i], b = id[j][i + 1], c = id[j + 1][i + 1], d = id[j + 1][i]; if (L[j][1] > 0) m.tri(a, b, c); if (L[j + 1][1] > 0) m.tri(a, c, d); } }
  return m.done();
}
/** a brick with softly broken edges */
function brick(h = [.15, .30, .15], c = .016) {
  const m = solid(), id = {}; for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const b = (a + 1) % 3, d = (a + 2) % 3, f = []; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s * h[a]; p[b] = u * (h[b] - c); p[d] = v * (h[d] - c); n[a] = s; const k = m.add(p, n, 0, 235), w = [0, 0, 0]; w[a] = s; w[b] = u; w[d] = v; id[a + ':' + w.join()] = k; f.push(k); } if (s > 0) { m.tri(f[0], f[1], f[2]); m.tri(f[0], f[2], f[3]); } else { m.tri(f[0], f[2], f[1]); m.tri(f[0], f[3], f[2]); } }
  const at = (a, w) => id[a + ':' + w.join()]; for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, d = (a + 2) % 3; for (const u of [-1, 1]) for (const v of [-1, 1]) { const w0 = [0, 0, 0], w1 = [0, 0, 0]; w0[b] = w1[b] = u; w0[d] = w1[d] = v; w0[a] = -1; w1[a] = 1; const q = [at(b, w0), at(b, w1), at(d, w1), at(d, w0)]; if (u * v > 0) { m.tri(q[0], q[2], q[1]); m.tri(q[0], q[3], q[2]); } else { m.tri(q[0], q[1], q[2]); m.tri(q[0], q[2], q[3]); } } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const w = [x, y, z], q = [at(0, w), at(1, w), at(2, w)]; if (x * y * z > 0) m.tri(q[0], q[1], q[2]); else m.tri(q[0], q[2], q[1]); }
  return m.done();
}
/** a car file as one still thing: wheels where they stand */
function still(buffer, step) { const c = readCar(buffer, { step }), f = new Float32Array(c.data), b = new Uint8Array(c.data); for (let i = 0; i < c.points; i++) { const k = b[i * 20 + 18]; if (k > 0 && k < 9) { const h = c.hubs[(k - 1) % 4]; for (let a = 0; a < 3; a++) f[i * 5 + a] += h[a]; } } return { data: c.data, index: c.index, slots: carSlots(c) }; }

const PLAIN = (() => { const o = new Float32Array(12 * 32); o.set([.86, .84, .80, 0, .10, 1, 0, 0, 0, 0, 0, 0], 0); o.set([.552, .0080, .0116, 0, .10, 1, 0, 0, 0, 0, 0, 0], 12); return o; })(), CLAY = (() => { const o = new Float32Array(12 * 32); o.set([.4, .1, .04, 0, .88, 0, 0, 0, 0, 0, 0, 0], 0); return o; })();
const CLAYS = [.375, .098, .036, 0, .292, .072, .030, 0, .451, .141, .058, 0, .334, .085, .040, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], PAINTS = [.33, .030, .018, 0, .62, .52, .34, 0, .016, .115, .135, 0, .52, .20, .022, 0, .022, .098, .17, 0, .10, .16, .055, 0, .60, .55, .46, 0, .16, .035, .024, 0];

export function createThings(gl, { parked = null, small = false } = {}) {
  const make = (m, room, slots, tint, kind) => { const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), nb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.SHORT, true, STRIDE, 12); gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, STRIDE, 16);
    gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, room * 28, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribDivisor(3, 1); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 28, 12); gl.vertexAttribDivisor(4, 1); gl.bindVertexArray(null);
    return { vao, nb, room, n: 0, count: m.index.length, type: m.index.BYTES_PER_ELEMENT === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, u: { uSlot: slots, uTint: tint, uKind: kind }, free() { gl.deleteVertexArray(vao); for (const b of [vb, ib, nb]) gl.deleteBuffer(b); } }; };
  const kinds = [make(pin(small ? 14 : 28), 32, PLAIN, CLAYS, 0), make(brick(), 512, CLAY, CLAYS, 1)]; if (parked) { const m = still(parked, small ? 1 : 0); kinds.push(make(m, CARS, m.slots, PAINTS, 2)); }
  const hits = new Float32Array(CARS * HITS * 8), squash = new Float32Array(CARS * 4), poses = new Float32Array(CARS * 7); let rest = null;
  const put = (k, a, n) => { if (!k) return; k.n = Math.min(n, k.room); if (k.n) { gl.bindBuffer(gl.ARRAY_BUFFER, k.nb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a, 0, k.n * 7); } };
  const flat = (l) => { const o = new Float32Array(l.length * 7); l.forEach(([x, y, z, a], i) => o.set([x, y, z, 0, 0, Math.sin(a / 2), Math.cos(a / 2)], i * 7)); return o; };
  return { kinds,
    /** where everything is in this picture; without f.things as it stands at the beginning */
    set(t, home) { if (!rest && home) rest = { pins: flat(home.pins), bricks: flat(home.bricks), cars: home.cars.map((c) => ({ pose: flat([c]) })) }; const s = t || rest; if (!s) return; put(kinds[0], s.pins, s.pins.length / 7); put(kinds[1], s.bricks, s.bricks.length / 7);
      if (kinds[2]) { hits.fill(0); squash.fill(0); const n = Math.min(CARS, s.cars.length); for (let i = 0; i < n; i++) { const c = s.cars[i]; for (let k = 0; k < 7; k++) poses[i * 7 + k] = c.pose[k]; const q = c.squash || 0, fl = c.flat || [q * .12, q * .55, q * .2]; for (let k = 0; k < 3; k++) squash[i * 4 + k] = Math.max(0, Math.min(.85, fl[k])); squash[i * 4 + 3] = Math.max(fl[0], fl[1], fl[2]); (c.dents || []).slice(0, HITS).forEach((d, j) => hits.set([...d.at, d.deep, ...d.dir, d.wide], (i * HITS + j) * 8)); } put(kinds[2], poses, n); } },
    each(set) { for (const k of kinds) if (k.n) { set({ ...k.u, uHits: hits, uSquash: squash }); gl.bindVertexArray(k.vao); gl.drawElementsInstanced(gl.TRIANGLES, k.count, k.type, 0, k.n); } },
    get triangles() { return kinds.reduce((a, k) => a + k.count / 3 * k.n, 0); }, free() { for (const k of kinds) k.free(); } };
}
