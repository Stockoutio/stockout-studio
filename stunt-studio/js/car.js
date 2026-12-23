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

export const STRIDE = 20, SLOTS = 32, BONES = 16;           // room for every car: u_slot[3 * SLOTS], u_bone[BONES]
export const PLACE = 0, NORMAL = 1, KIND = 2;               // attribute numbers used by uploadCar and CAR_VERT

export function readCar(buffer, {step = 0} = {}) {
  const u = new Uint32Array(buffer, 0, 2);
  if (u[0] !== 0x31434445) throw new Error('not a car file');
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, u[1]))), base = 8 + u[1];
  // who hangs on which bone: 0 = body, 1-4 = wheels FL FR RL RR, 5-8 = brakes, 9... = loose parts (the armchair and its cushion)
  const list = [];
  let loose = 9;
  const names = ['body', 'wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR', 'hub_FL', 'hub_FR', 'hub_RL', 'hub_RR'];
  for (const p of meta.parts) {
    if (p.places) p.places.forEach((q, i) => list.push({p, bone: (p.kind === 'hub' ? 5 : 1) + i, side: q.side, scale: q.scale}));
    else {
      const bone = p.kind === 'loose' ? loose++ : 0;
      if (bone) names[bone] = p.name;
      list.push({p, bone, side: 1, scale: [1, 1, 1]});
      if (p.mirror) list.push({p, bone, side: -1, scale: [1, 1, 1]});
    }
  }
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
    const {ix, to, from} = used.get(p), first = v, stretched = scale[0] !== 1 || scale[1] !== 1 || scale[2] !== 1;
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
      index[c++] = first + to[ix[i + (side < 0 ? 2 : 1)]];
      index[c++] = first + to[ix[i + (side < 0 ? 1 : 2)]];
    }
  }
  return {meta, data, index, points, count: corners, bones: Math.max(9, loose), names, hubs: meta.hubs, radius: meta.radius, box: meta.box, lamps: meta.lamps};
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
    const [x, y, z] = car.hubs[i], h = wheels ? z + wheels[4 * i] - REST[i] : z, r = wheels ? wheels[4 * i + 1] * REST[i] / car.radius[i] : 0, t = wheels ? wheels[4 * i + 2] : 0;
    const cr = Math.cos(r), sr = Math.sin(r), ct = Math.cos(t), st = Math.sin(t), w = 16 * (1 + i), b = 16 * (5 + i);
    // steer about Z (to the right = plus), then the roll about the axle: the top of the wheel goes forward
    out.set([ct * cr, st * cr, -sr, 0, -st, ct, 0, 0, ct * sr, st * sr, cr, 0, x, y, h, 1], w);
    out.set([ct, st, 0, 0, -st, ct, 0, 0, 0, 0, 1, 0, x, y, h, 1], b);
  }
  if (loose) for (const n in loose) { const i = car.names.indexOf(n); if (i > 8) out.set(loose[n], 16 * i); }
  return out;
}

// three vec4 a slot: (red, green, blue, metallic), (roughness, clear coat, 0, 0), (glow red, green, blue, 0); colours linear
export function carSlots(car, colours = {}) {
  const S = car.meta.slots, o = new Float32Array(12 * SLOTS);
  S.forEach(([name, r, g, b, metal, rough, coat, er, eg, eb], i) => { const c = colours[name] ?? [r, g, b]; o.set([c[0], c[1], c[2], metal, rough, coat, 0, 0, er, eg, eb, 0], 12 * i); });
  return o;
}
export const slotNumber = (car, name) => car.meta.slots.findIndex(s => s[0] === name);

// for the vertex shader: car_place, car_normal in the car's frame, car_slot, car_shade
export const CAR_VERT = `
layout(location = 0) in vec3 a_place; layout(location = 1) in vec2 a_normal; layout(location = 2) in uvec4 a_kind;
uniform mat4 u_bone[BONES];
vec3 car_unfold(vec2 e) { vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.); n.x += n.x >= 0. ? -t : t; n.y += n.y >= 0. ? -t : t; return normalize(n); }
#define car_place (u_bone[a_kind.z] * vec4(a_place, 1.)).xyz
#define car_normal (mat3(u_bone[a_kind.z]) * car_unfold(a_normal))
#define car_slot int(a_kind.x)
#define car_shade (float(a_kind.y) / 255.)
`;
