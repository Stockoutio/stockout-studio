// Stunt Studio, made by Stockout Studio
// The cars. A car file (data/car_<id>.bin) becomes ONE list of points and ONE list of corners: one draw call for the whole car, wheels included.
// Axes as everywhere: metres, X forward, Y right, Z up. cross(b - a, c - a) of every triangle points outwards.
//
//   const car = readCar(arrayBuffer, {step: 0});          step 0 = fine, 1 = for phones
//   const mesh = uploadCar(gl, car);                      a vertex array: gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0)
//   carBones(car, f.wheels, bones);                       every picture: bones = new Float32Array(16 * BONES), into uniform mat4 u_bone[...]
//   carSlots(car, {paint: [r, g, b]})                     Float32Array(12 * SLOTS): what every slot is made of, into uniform vec4 u_slot[3 * SLOTS]
//
// A point = 20 bytes: place 3 x float (in its bone's frame), normal 2 x i16 normalised (octahedron), then 4 bytes: slot, shade, bone, 0.

export const STRIDE = 20, SLOTS = 32, BONES = 28, DENTS = 8;           // room for every car: u_slot[3 * SLOTS], u_bone[BONES]; so many dents are drawn
export const PLACE = 0, NORMAL = 1, KIND = 2;               // attribute numbers used by uploadCar and CAR_VERT

export function readCar(buffer, {step = 0} = {}) {
  const u = new Uint32Array(buffer, 0, 2);
  if (u[0] !== 0x31434445) throw new Error('not a car file');
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, u[1]))), base = 8 + u[1];
  // who hangs on which bone: 0 = body, 1-4 = wheels FL FR RL RR, 5-8 = brakes, 9... = loose parts (the armchair and its cushion)
  const list = [];
  let loose = 9; const late = [], units = {};
  const names = ['body', 'wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR', 'hub_FL', 'hub_FR', 'hub_RL', 'hub_RR'];
  for (const p of meta.parts) {
    if (p.kind === 'axle' || p.kind === 'shock' || p.kind === 'rods') late.push(p);
    else if (p.places) p.places.forEach((q, i) => list.push({p, bone: (p.kind === 'hub' ? 5 : 1) + i, side: q.side, scale: q.scale}));
    else {
      const bone = p.kind === 'loose' ? loose++ : 0;
      if (bone) names[bone] = p.name;
      list.push({p, bone, side: 1, scale: [1, 1, 1]});
      if (p.mirror) list.push({p, bone, side: -1, scale: [1, 1, 1]});
    }
  }
  let unit = loose; for (const p of late) { units[p.kind] = unit; p.places.forEach((q, i) => list.push({p, bone: unit + i, side: q.side, scale: q.scale})); unit += p.places.length; }      // axles, springs and rods: behind the loose parts
  // only the points this step uses: old number -> new number, part by part
  const used = new Map();
  for (const {p} of list) if (!used.has(p)) {
    const st = p.steps[step], ix = new Uint16Array(buffer, base + st.at, st.corners), to = new Int32Array(p.points).fill(-1), from = [];
    for (const i of ix) if (to[i] < 0) { to[i] = from.length; from.push(i); }
    used.set(p, {ix, to, from});
  }
  let points = 0, corners = 0;
  for (const {p} of list) { points += used.get(p).from.length; corners += p.steps[step].corners; }
  const data = new ArrayBuffer(points * STRIDE), f = new Float32Array(data), s = new Int16Array(data), b = new Uint8Array(data);
  const index = points < 65536 ? new Uint16Array(corners) : new Uint32Array(corners);
  let v = 0, c = 0;
  for (const {p, bone, side, scale} of list) {
    const n = p.points, w = new Uint16Array(buffer, base + p.at, n * 6), h = new Int16Array(buffer, base + p.at, n * 6), k = new Uint8Array(buffer, base + p.at, n * 12);
    const {ix, to, from} = used.get(p), first = v, flip = (side < 0) !== (scale[0] < 0), stretched = scale[0] !== 1 || scale[1] !== 1 || scale[2] !== 1;
    for (const i of from) {
      const F = v * 5, B = v * STRIDE, S = v * 10;
      for (let a = 0; a < 3; a++) f[F + a] = (p.lo[a] + w[6 * i + a] / 65535 * p.size[a]) * scale[a] * (a === 1 ? side : 1);
      let nx = h[6 * i + 4], ny = h[6 * i + 5];
      if (stretched) [nx, ny] = stretch(nx, ny, scale);
      s[S + 6] = nx; s[S + 7] = ny * side;                  // the octahedron mirrors in Y by itself
      b[B + 16] = k[12 * i + 6]; b[B + 17] = k[12 * i + 7]; b[B + 18] = bone; v++;
    }
    for (let i = 0; i < ix.length; i += 3) {
      index[c++] = first + to[ix[i]];
      index[c++] = first + to[ix[i + (flip ? 2 : 1)]];
      index[c++] = first + to[ix[i + (flip ? 1 : 2)]];
    }
  }
  const pane = (from) => { let x = 0, z = 0, n = 0; for (let i = 0; i < points; i++) if (b[i * STRIDE + 16] === 1 && b[i * STRIDE + 18] === 0 && f[i * 5] >= from) { x += f[i * 5]; z += f[i * 5 + 2]; n++; } return n ? [x / n, z / n] : [0, 1]; };
  return {glass: pane(pane(-99)[0]), meta, data, index, points, count: corners, bones: Math.max(9, unit), units: late.length ? units : null, rest: meta.rest || REST, names, hubs: meta.hubs, radius: meta.radius, box: meta.box, lamps: meta.lamps};
}

// a normal on a stretched wheel
function stretch(a, b, s) {
  let x = a / 32767, y = b / 32767, z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) { const t = x; x = (1 - Math.abs(y)) * Math.sign(x || 1); y = (1 - Math.abs(t)) * Math.sign(y || 1); }
  x /= s[0]; y /= s[1]; z /= s[2];
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z); x /= l; y /= l;
  if (z < 0) { const t = x; x = (1 - Math.abs(y)) * Math.sign(x || 1); y = (1 - Math.abs(t)) * Math.sign(y || 1); }
  return [Math.round(x * 32767), Math.round(y * 32767)];
}

export function uploadCar(gl, car) {
  const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, car.data, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, car.index, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(PLACE); gl.vertexAttribPointer(PLACE, 3, gl.FLOAT, false, STRIDE, 0);
  gl.enableVertexAttribArray(NORMAL); gl.vertexAttribPointer(NORMAL, 2, gl.SHORT, true, STRIDE, 12);
  gl.enableVertexAttribArray(KIND); gl.vertexAttribIPointer(KIND, 4, gl.UNSIGNED_BYTE, STRIDE, 16);
  gl.bindVertexArray(null);
  return {vao, count: car.count, type: car.index.BYTES_PER_ELEMENT === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, free() { gl.deleteVertexArray(vao); gl.deleteBuffer(vb); gl.deleteBuffer(ib); }};
}

// the core's hub heights at rest = its wheel radii
const REST = [0.3468, 0.3468, 0.3642, 0.3642];

// wheels = the contract's 16 numbers: for FL FR RL RR the height of the hub in the car, angle of roll, steer, on the road.
// loose = {name: 16 numbers} moves a loose part (the armchair) away from its place in the car; without it the part sits where it belongs.
export function carBones(car, wheels, out, loose) {
  for (let i = 0; i < car.bones; i++) { const m = out.subarray(16 * i, 16 * i + 16); m.fill(0); m[0] = m[5] = m[10] = m[15] = 1; }
  for (let i = 0; i < 4; i++) {
    // the core knows one car; another car's wheels move as far up and down, and turn slower if they are larger
    const [x, y, z] = car.hubs[i], R0 = car.rest || REST, h = wheels ? z + wheels[4 * i] - R0[i] : z, r = wheels ? wheels[4 * i + 1] * R0[i] / car.radius[i] : 0, t = wheels ? wheels[4 * i + 2] : 0;
    const cr = Math.cos(r), sr = Math.sin(r), ct = Math.cos(t), st = Math.sin(t), w = 16 * (1 + i), b = 16 * (5 + i);
    // steer about Z (to the right = plus), then the roll about the axle: the top of the wheel goes forward
    out.set([ct * cr, st * cr, -sr, 0, -st, ct, 0, 0, ct * sr, st * sr, cr, 0, x, y, h, 1], w);
    out.set([ct, st, 0, 0, -st, ct, 0, 0, 0, 0, 1, 0, x, y, h, 1], b);
  }
  if (loose) for (const n in loose) { const i = car.names.indexOf(n); if (i > 8) out.set(loose[n], 16 * i); }
  if (car.units) axles(car, out);
  return out;
}

// solid axles: each leans as its two wheels stand; springs and dampers reach from it up to the frame, the rods along the car
function axles(car, out) {
  const {axle, shock, rods} = car.units, {top, low, long, side} = car.meta.unit;
  for (let e = 0; e < 2; e++) {
    const [x, y0, z0] = car.hubs[2 * e + 1], hl = out[16 * (1 + 2 * e) + 14], hr = out[16 * (2 + 2 * e) + 14], k = (hl - hr) / (2 * y0), l = Math.hypot(1, k), c = 1 / l, s = k / l, mid = (hl + hr) / 2;
    if (axle) out.set([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, x, -z0 * s, mid - z0 * c, 1], 16 * (axle + e));
    for (let i = 0; i < 2; i++) {
      const w = 2 * e + i, dz = mid - z0 - k * (i ? side : -side), q = (top - low - dz) / (top - low);
      if (shock) out.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, q, 0, x, 0, top * (1 - q), 1], 16 * (shock + w));
      if (rods) out.set([1, 0, (e ? -1 : 1) * dz / long, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, dz, 1], 16 * (rods + w));
      for (const b of [1 + w, 5 + w]) for (let a = 0; a < 3; a++) { const o = 16 * b + 4 * a, Y = out[o + 1], Z = out[o + 2]; out[o + 1] = Y * c + Z * s; out[o + 2] = Z * c - Y * s; }      // the wheels lean with it
    }
  }
}

/** what hangs or stands loosely (the floor lamp) swings: worked out from the record of the drive alone, so it is the same in the live picture, in the clip and when time runs backwards.
 *  hist = f.hist (240 rows of 12, newest first, 1/120 s apart), s = car.meta.swing = {name, foot, high (of the mass over the foot), hz, damp, limit}. -> 16 numbers for f.loose, or null */
export function carSwing(s, hist) {
  if (!s || !hist) return null; const w = s.hz * 2 * Math.PI, dt = 2 / 120; let a = 0, b = 0, vx = 0, vy = 0, vz = 0;
  for (let i = 0; i + 4 < 240; i += 2) { const o = i * 12, n = o + 24, m = o + 48, t = (i / 2 + 1) * dt, g = Math.exp(-s.damp * w * t) * Math.sin(w * t) * dt / (w * s.high) * (1 - (t / 2) ** 3); vx = (hist[o + 7] - hist[n + 7]) / dt; vy = (hist[o + 8] - hist[n + 8]) / dt; vz = (hist[o + 9] - hist[n + 9]) / dt;
    const x = hist[o + 3], y = hist[o + 4], z = hist[o + 5], q = hist[o + 6], ax = (1 - 2 * (y * y + z * z)) * vx + 2 * (x * y + z * q) * vy + 2 * (x * z - y * q) * vz, ay = 2 * (x * y - z * q) * vx + (1 - 2 * (x * x + z * z)) * vy + 2 * (y * z + x * q) * vz; a -= Math.max(-30, Math.min(30, ax)) * g; b -= Math.max(-30, Math.min(30, ay)) * g; }
  const l = Math.hypot(a, b), k = l > 1e-6 ? s.limit * Math.tanh(l / s.limit) / l : 0; a *= k; b *= k; if (Math.abs(a) + Math.abs(b) < 1e-5) return null;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), X = [ca, 0, -sa], Y = [-sa * sb, cb, -ca * sb], Z = [sa * cb, sb, ca * cb], f = s.foot; return [...X, 0, ...Y, 0, ...Z, 0, ...[0, 1, 2].map(i => f[i] - X[i] * f[0] - Y[i] * f[1] - Z[i] * f[2]), 1];
}

// three vec4 a slot: (red, green, blue, metallic), (roughness, clear coat, 0, 0), (glow red, green, blue, 0); colours linear
export function carSlots(car, colours = {}) {
  const S = car.meta.slots, o = new Float32Array(12 * SLOTS);
  S.forEach(([name, r, g, b, metal, rough, coat, er, eg, eb], i) => { const c = colours[name] ?? [r, g, b]; o.set([c[0], c[1], c[2], metal, rough, coat, 0, 0, er, eg, eb, 0], 12 * i); });
  return o;
}
export const slotNumber = (car, name) => car.meta.slots.findIndex(s => s[0] === name);

// metal that folds. One hit: a.xyz where it was (in the car's frame), a.w how deep, b.xyz which way it pushed, b.w how wide: the metal goes back as far as what hit it came, and lies in creases; what is dark behind it (back = 1) goes a little further, or it would come through
export const CAR_FOLD = `
float crease(vec3 p) { return sin(p.x * 9.1 + 2.3 * sin(p.y * 5.3 + p.z * 3.1)) * sin(p.y * 8.3 + 1.9 * sin(p.z * 6.7 + p.x)) * sin(p.z * 10.7 + p.x * 3.7 + 1.1); }
vec3 foldOne(vec3 p, vec4 a, vec4 b, float back) { vec3 d = p - a.xyz; float al = dot(d, b.xyz), q = (dot(d, d) - al * al) / (b.w * b.w); if (q > 5.) return p; float w = exp(-q), f = a.w * w * (1. + .55 * crease(p * 1.7 + a.xyz)) + back * w * min(a.w * .5, .11) - .75 * max(al, 0.); return p + b.xyz * max(f, 0.) + vec3(crease(p.yzx * 2.1), crease(p.zxy * 2.1), crease(p * 2.6)) * (.16 * a.w * w * exp(-max(al, 0.) * 2.)); }
`;

// for the vertex shader: car_place, car_normal in the car's frame, car_slot, car_shade
export const CAR_VERT = CAR_FOLD + `
layout(location = 0) in vec3 a_place; layout(location = 1) in vec2 a_normal; layout(location = 2) in uvec4 a_kind;
uniform mat4 u_bone[BONES]; uniform vec4 uDent[DENTS * 2]; uniform int uDentN;
vec3 car_unfold(vec2 e) { vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.); n.x += n.x >= 0. ? -t : t; n.y += n.y >= 0. ? -t : t; return normalize(n); }
#define car_place (u_bone[a_kind.z] * vec4(a_place, 1.)).xyz
#define car_normal (mat3(u_bone[a_kind.z]) * car_unfold(a_normal))
vec3 car_fold(vec3 p) { for (int i = 0; i < uDentN; i++) p = foldOne(p, uDent[2 * i], uDent[2 * i + 1], a_kind.x == 2u ? 1. : 0.); return p; }      // only the body folds: wheels, axles and what is loose stay whole
#define car_folds (uDentN > 0 && a_kind.z == 0u)
#define car_slot int(a_kind.x)
#define car_shade (float(a_kind.y) / 255.)
`;
