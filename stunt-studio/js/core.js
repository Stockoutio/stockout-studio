// Stunt Studio, made by Stockout Studio
// core.js: the driving. The very C++ the big game drives with (tyres, springs, engine, nitrous, everything loose, cars that fold), made ready for the browser: data/drive.bin.
// Nothing steers for the player. A browser that cannot run it gets the old law in core_old.js (four courses, no park): then core.real is false.
//
//   const core = await loadCore(fetchBin)        at once, nothing is waited for; core.ready says when the program is awake (true, or false: the old law drives)
//   core.course(g); core.vehicle('truck'); core.reset(0); then core.step({gas, brake, steer, keys, nitro}) 120 times a second; core.s and core.events as ever
//   core.look(t)                                 before a picture: puts core.s, core.things, core.dents, core.nitro as they were at tick t (between two ticks too); without t: now
//   core.back.start(); core.back.run(seconds); core.back.stop()     time runs backwards while a key is held, and on from there
import { readCourse, loadOld } from './core_old.js';

const GAME = { hyper: 'mk2' }, FRAME = 15, KEEP = 40 * 120, KIND = { brick: 1, car: 4, pin: 5 };
const TYPES = ['', 'lip', 'touch', 'landed', 'water', 'lost', 'place', 'finish', 'hit', 'thing'], CAUSES = ['', 'wall', 'roof', 'too hard', 'on its side', 'touched', 'water', 'below', 'away', 'stuck', 'too hard'], WHAT = { 1: 'brick', 4: 'car', 5: 'pin' };

// ---- the packed file. LZMA, unpacked here by hand: a third smaller than what a web space would do by itself, and the same everywhere. One byte (lc), then the stream.
// It works in slices of a few milliseconds, so that a picture that runs meanwhile goes on running.
async function unpack(src, size, slice = 7) {
  const out = new Uint8Array(size), lc = src[0], P = new Uint16Array(1846 + (768 << lc)).fill(1024), pause = () => new Promise((r) => setTimeout(r, 0));
  // where each kind of question keeps its odds: match 0, rep 192, g0 204, g1 216, g2 228, long 240, slot 432, far 688, near 802, length 818, length again 1332, letters 1846
  let at = 6, range = -1 >>> 0, code = ((src[2] << 24) | (src[3] << 16) | (src[4] << 8) | src[5]) >>> 0, o = 0, state = 0, r0 = 0, r1 = 0, r2 = 0, r3 = 0;
  const bit = (i) => { const p = P[i], b = (range >>> 11) * p; let v; if (code < b) { range = b; P[i] = p + ((2048 - p) >> 5); v = 0; } else { range -= b; code -= b; P[i] = p - (p >> 5); v = 1; } if (range < 16777216) { range = (range << 8) >>> 0; code = ((code << 8) | src[at++]) >>> 0; } return v; };
  const tree = (i, n) => { let m = 1; for (let k = 0; k < n; k++) m = (m << 1) | bit(i + m); return m - (1 << n); }, back = (i, n) => { let m = 1, v = 0; for (let k = 0; k < n; k++) { const b = bit(i + m); m = (m << 1) | b; v |= b << k; } return v; };
  const length = (i) => (bit(i) ? (bit(i + 1) ? 16 + tree(i + 258, 8) : 8 + tree(i + 130, 3)) : tree(i + 2, 3));
  const run = (end) => {
    while (o < end) {
      if (!bit(state << 4)) {
        const l = 1846 + 768 * (o ? out[o - 1] >> (8 - lc) : 0); let m = 1; if (state >= 7) { let c = out[o - r0 - 1], b, k; do { k = (c >> 7) & 1; c <<= 1; b = bit(l + ((1 + k) << 8) + m); m = (m << 1) | b; } while (k === b && m < 256); } while (m < 256) m = (m << 1) | bit(l + m); out[o++] = m; state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6; continue;
      }
      let len;
      if (bit(192 + state)) {
        if (!bit(204 + state)) { if (!bit(240 + (state << 4))) { state = state < 7 ? 9 : 11; out[o] = out[o - r0 - 1]; o++; continue; } } else { let d; if (!bit(216 + state)) d = r1; else { if (!bit(228 + state)) d = r2; else { d = r3; r3 = r2; } r2 = r1; } r1 = r0; r0 = d; }
        len = length(1332); state = state < 7 ? 8 : 11;
      } else {
        r3 = r2; r2 = r1; r1 = r0; len = length(818); state = state < 7 ? 7 : 10; const slot = tree(432 + (Math.min(len, 3) << 6), 6);
        if (slot < 4) r0 = slot; else { const n = (slot >> 1) - 1; r0 = ((2 | (slot & 1)) << n) >>> 0; if (slot < 14) r0 += back(687 + r0 - slot, n); else { let v = 0; for (let k = n - 4; k > 0; k--) { range >>>= 1; if (code >= range) { code -= range; v = (v << 1) | 1; } else v <<= 1; if (range < 16777216) { range = (range << 8) >>> 0; code = ((code << 8) | src[at++]) >>> 0; } } r0 += v * 16 + back(802, 4); } }
      }
      for (len += 2; len > 0 && o < size; len--, o++) out[o] = out[o - r0 - 1];
    }
  };
  for (let t = performance.now(); o < size;) { run(Math.min(size, o + 4096)); if (performance.now() - t > slice) { await pause(); t = performance.now(); } } return out;
}
async function parts(buffer) { // drive.bin: "EDW1", length of the head, the head (JSON: {list: [[name, bytes, packed bytes] ...], places, ...}), the parts
  const b = new Uint8Array(buffer), n = new DataView(buffer).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n))); let at = 8 + n;
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'EDW1') throw new Error('not the driving');
  const o = { head }; for (const [name, size, packed] of head.list) { o[name] = await unpack(b.subarray(at, at + packed), size); at += packed; } return o;
}

export async function loadCore(fetchBin) {
  const s = new Float32Array(64), events = [], pool = Array.from({ length: 16 }, () => ({ type: '', force: 0, wheel: -1, at: [0, 0, 0], vel: [0, 0, 0], clean: { wheels_ms: 0, nose_deg: 0, lean_deg: 0, into_ms: 0 }, cause: '', air_s: 0, place: 0, what: '', by: '' }));
  const hands = new Float32Array(3), auto3 = { on: false }, pedals = { steer: 0, gas: 0, brake: 0 };
  let raw = null, w = null, x = null, mem = null, old = null, box = null, ground = null, line = null, wheel = 0, standing = false, cage = null, cageAsked = null, vehicle = 'truck', outAt = 0, evAt = 0, warmed = 0, dead = false, scratch = 0; const broken = { lamp: 0, glass: 0 };
  const f32 = (p, n) => new Float32Array(mem.buffer, p, n), put = (u) => { const p = x.malloc(u.length + 8); new Uint8Array(mem.buffer, p, u.length).set(u); return p; }, text = (t) => { const u = new TextEncoder().encode(t + '\0'); return put(u); };

  // ---- the ground: corners, normals and triangles into the program, as its own file format wants them
  function lay(g) {
    const enc = new TextEncoder().encode(JSON.stringify({ web: g.name })), n = g.V.length / 3, m = g.T.length / 3, P = g.path, G = g.gates, sizes = [enc.length, 24 * n, 12 * n, 12 * m, 2 * m, 2 * m, 128 * P.length, 128 * G.length, 64], ids = ['META', 'VERT', 'NORM', 'TRIS', 'TAGS', 'PIEC', 'PATH', 'GATE', 'WRLD'], counts = [0, n, n, m, m, m, P.length, G.length, 1];
    let size = 32; for (const k of sizes) size += 16 + Math.ceil(k / 8) * 8; const p = x.malloc(size), a = mem.buffer, d = new DataView(a, p, size), u8 = new Uint8Array(a, p, size); u8.fill(0, 0, 32); u8.set([69, 68, 67, 79, 76, 50]); d.setUint32(8, 2, true); d.setUint32(12, 9, true); let at = 32;
    ids.forEach((id, i) => {
      for (let k = 0; k < 4; k++) u8[at + k] = id.charCodeAt(k); d.setUint32(at + 4, counts[i], true); d.setUint32(at + 8, sizes[i], true); d.setUint32(at + 12, 0, true); const o = at + 16, q = p + o; at = o + Math.ceil(sizes[i] / 8) * 8;
      if (i === 0) u8.set(enc, o); else if (i === 1) new Float64Array(a, q, 3 * n).set(g.V); else if (i === 2) new Float32Array(a, q, 3 * n).set(g.N); else if (i === 3) new Uint32Array(a, q, 3 * m).set(g.T); else if (i === 4) { const t = new Uint16Array(a, q, m); if (g.tag) t.set(g.tag); else t.fill(1); } else if (i === 5) { const t = new Uint16Array(a, q, m); if (g.piece) t.set(g.piece); else t.fill(0); }
      else if (i === 6) P.forEach((f, k) => { const v = new Float64Array(a, q + 128 * k, 15); v.set([f.s, ...f.p, ...f.f, ...f.u, ...f.r, f.width, f.v]); d.setUint32(o + 128 * k + 120, 0, true); d.setUint32(o + 128 * k + 124, f.flags, true); });
      else if (i === 7) G.forEach((f, k) => { [f.kind, f.order, f.path, 0].forEach((v, j) => d.setUint32(o + 128 * k + 4 * j, v, true)); new Float64Array(a, q + 128 * k + 16, 14).set([f.s, f.radius, ...f.p, ...f.f, ...f.u, f.speed, 0, 0]); });
      else new Float64Array(a, q, 8).set([-60, 1e9, 1e9, 0, 0, 0, 0, 0]);
    });
    const bad = x.ground(p, size, g.park ? 1 : 0); x.free(p); if (bad) throw new Error('the ground is not right'); x.finish(g.finish);
  }
  function fromCourse(t) { // one of the four small course files
    const path = []; for (let i = 0; i < t.path.length; i += FRAME) { const v = t.path.subarray(i, i + FRAME), f = [v[4], v[5], v[6]], u = [v[7], v[8], v[9]]; path.push({ s: v[0], p: [v[1], v[2], v[3]], f, u, r: [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]], width: v[10], v: v[11], flags: v[12] }); }
    const gate = (g, kind, order) => ({ kind, order, path: g.path, s: g.s, radius: g.radius, p: g.at.slice(0, 3), f: g.at.slice(3, 6), u: g.at.slice(6, 9), speed: g.speed });
    return { name: t.name, V: t.pos, N: t.nor, T: t.tri, tag: t.tag, path, gates: [gate(t.start, 0, 0), ...t.places.map((g, i) => gate(g, 1, i)), { ...gate(t.finish, 2, 0), s: 1e9 }], finish: t.target ? 1e18 : t.finish.s, places: t.places.length, length: path[path.length - 1].s, target: t.target, lips: t.lips, sea: t.sea };
  }
  function fromPark(g) { // the corner of the park: no road, no end
    const { p, f, u } = g.start, r = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]], gate = (kind, path, s) => ({ kind, order: 0, path, s, radius: .001, p, f, u, speed: 0 });
    return { name: g.name || 'park', park: true, V: g.V, N: g.N, T: g.T, piece: g.piece, path: [0, 1, 2].map((i) => ({ s: i, p: p.map((v, k) => v + f[k] * i), f, u, r, width: 10, v: 0, flags: 0 })), gates: [gate(0, 0, 0), gate(2, 2, 1e9)], finish: 1e18, places: 0, length: 0, target: null, lips: [], sea: 0, things: g.things };
  }
  function first() { // the car at the start before the program is awake: enough for the first picture
    const g = ground && ground.gates[0]; if (!g) return; const f = g.f, u = g.u, r = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]], m = [f[0], r[0], u[0], f[1], r[1], u[1], f[2], r[2], u[2]], t = 1 + m[0] + m[4] + m[8], q = [0, 0, 0, 1];
    if (t > .1) { const k = .5 / Math.sqrt(t); q[3] = .25 / k; q[0] = (m[7] - m[5]) * k; q[1] = (m[2] - m[6]) * k; q[2] = (m[3] - m[1]) * k; } else { q[2] = 1; q[3] = 0; }
    s.fill(0); s.set(g.p, 0); s.set(q, 3); for (let k = 0; k < 3; k++) s[7 + k] = f[k] * g.speed; s[13] = g.speed; for (let i = 0; i < 4; i++) { s[20 + 8 * i] = 1; s[21 + 8 * i] = box ? box.head.rest[GAME[vehicle] || vehicle][i] : i < 2 ? .35 : .36; s[25 + 8 * i] = 1; } s[58] = -1;
  }
  // ---- the numbers of the car at this place, and what stands there
  function numbers() {
    const car = GAME[vehicle] || vehicle, h = box.head, L = h.cars.indexOf(car) + h.cars.length * h.places.indexOf(h.places.includes(ground.name) ? ground.name : 'park'), T = new Float64Array(box.base.buffer.slice(box.base.byteOffset, box.base.byteOffset + box.base.length)), d = new DataView(box.numbers.buffer, box.numbers.byteOffset, box.numbers.length);
    let at = 0; for (let i = 0; i <= L; i++) { const n = d.getUint16(at, true); at += 2; if (i === L) for (let k = 0; k < n; k++) T[d.getUint16(at + 2 * k, true)] = d.getFloat64(at + 2 * n + 8 * k, true); at += 10 * n; }
    const p = put(new Uint8Array(T.buffer)), q = text(car); if (x.car(p, T.length * 8, q)) throw new Error('numbers'); x.free(p); x.free(q);
  }
  const things = { pins: new Float32Array(0), bricks: new Float32Array(0), cars: [] }, dents = [], nitro = { left: 0, on: 0, key: false, hist: new Float32Array(240) }; let rows = null; const flow = new Float32Array(KEEP), held = new Float64Array(KEEP); // how far the bottle was open in every tick, and how the wheel was held
  function stand() {
    things.pins = things.bricks = new Float32Array(0); things.cars = []; rows = null; standing = false; x.clear(); const t = ground.things; if (!t) return;
    for (const q of t.pins) x.add(KIND.pin, ...q, -1); for (const q of t.bricks) x.add(KIND.brick, ...q, 1); for (const q of t.cars) x.add(KIND.car, ...q, -1);
    const big = vehicle === 'living' && cage, p = big ? put(cage) : 0, n = x.stand(p, big ? cage.length : 0); if (p) x.free(p); if (n < 0) throw new Error('things');
    things.pins = new Float32Array(7 * t.pins.length); things.bricks = new Float32Array(7 * t.bricks.length); rows = { pins: t.pins.length, bricks: t.bricks.length, folds: x.yards() > 0 };
    things.cars = t.cars.map((q) => ({ pose: new Float32Array([q[0], q[1], q[2], 0, 0, Math.sin(q[3] / 2), Math.cos(q[3] / 2)]), first: new Float32Array([q[0], q[1], q[2], 0, 0, Math.sin(q[3] / 2), Math.cos(q[3] / 2)]), home: q, how: 0, squash: 0, flat: new Float32Array(3), dents: [], nodes: rows.folds ? new Float32Array(3 * x.yardnodes()) : null, mid: new Float32Array(3), bodies: new Float32Array(40), panes: 0, parts: 0 })); standing = true;
  }
  const dentsOf = (p, n, list) => { const v = f32(p, 8 * n); while (list.length < n) list.push({ at: [0, 0, 0], dir: [0, 0, 0], deep: 0, wide: 0 }); list.length = n; for (let i = 0; i < n; i++) { const d = list[i], o = 8 * i; for (let k = 0; k < 3; k++) { d.at[k] = v[o + k]; d.dir[k] = v[o + 3 + k]; } d.deep = v[o + 6]; d.wide = v[o + 7]; } };
  const shape = () => { if (rest3) { const p = put(new Uint8Array(rest3.buffer)); x.shape(p, rest3.length); x.free(p); } };
  // a pickup that folds: where its frame is and how it is turned (the best rigid fit of what lies low), and how far what was above has come down. flat: bonnet, cab, bed, each the share of its height over 45 cm that is gone; squash: the cab alone, 1 = the roof lies on the bonnet
  let rest3 = null, low = null, high = null; const A = new Float64Array(9);
  function fit(c) {
    const v = c.nodes, r = rest3, n = v.length / 3, q = c.pose; if (!low) { low = []; high = [[], [], []]; for (let i = 0; i < n; i++) { const z = r[3 * i + 2], u = r[3 * i]; if (z < .75) low.push(i); else if (z > .95) high[u > .75 ? 0 : u > -.75 ? 1 : 2].push(i); } }
    let mx = 0, my = 0, mz = 0, Mx = 0, My = 0, Mz = 0; for (const i of low) { mx += v[3 * i]; my += v[3 * i + 1]; mz += v[3 * i + 2]; Mx += r[3 * i]; My += r[3 * i + 1]; Mz += r[3 * i + 2]; } const s = 1 / low.length; mx *= s; my *= s; mz *= s; Mx *= s; My *= s; Mz *= s; A.fill(0);
    for (const i of low) { const a = v[3 * i] - mx, b = v[3 * i + 1] - my, d = v[3 * i + 2] - mz, e = r[3 * i] - Mx, f = r[3 * i + 1] - My, g = r[3 * i + 2] - Mz; A[0] += a * e; A[1] += b * e; A[2] += d * e; A[3] += a * f; A[4] += b * f; A[5] += d * f; A[6] += a * g; A[7] += b * g; A[8] += d * g; }
    let [, , , x1, y1, z1, w1] = q, R; const mat = () => [1 - 2 * (y1 * y1 + z1 * z1), 2 * (x1 * y1 + z1 * w1), 2 * (x1 * z1 - y1 * w1), 2 * (x1 * y1 - z1 * w1), 1 - 2 * (x1 * x1 + z1 * z1), 2 * (y1 * z1 + x1 * w1), 2 * (x1 * z1 + y1 * w1), 2 * (y1 * z1 - x1 * w1), 1 - 2 * (x1 * x1 + y1 * y1)];
    for (let k = 0; k < 12; k++) { R = mat(); let ox = 0, oy = 0, oz = 0, d = 1e-9; for (let j = 0; j < 9; j += 3) { ox += R[j + 1] * A[j + 2] - R[j + 2] * A[j + 1]; oy += R[j + 2] * A[j] - R[j] * A[j + 2]; oz += R[j] * A[j + 1] - R[j + 1] * A[j]; d += R[j] * A[j] + R[j + 1] * A[j + 1] + R[j + 2] * A[j + 2]; } d = 1 / Math.max(Math.abs(d), 1e-9); ox *= d; oy *= d; oz *= d; const l = Math.hypot(ox, oy, oz); if (l < 1e-6) break; const h = Math.sin(l / 2) / l, a = ox * h, b = oy * h, e = oz * h, w = Math.cos(l / 2), X = w * x1 + a * w1 + b * z1 - e * y1, Y = w * y1 - a * z1 + b * w1 + e * x1, Z = w * z1 + a * y1 - b * x1 + e * w1; w1 = w * w1 - a * x1 - b * y1 - e * z1; x1 = X; y1 = Y; z1 = Z; }
    R = mat(); q[0] = c.mid[0] + mx - (R[0] * Mx + R[3] * My + R[6] * Mz); q[1] = c.mid[1] + my - (R[1] * Mx + R[4] * My + R[7] * Mz); q[2] = c.mid[2] + mz - (R[2] * Mx + R[5] * My + R[8] * Mz); q[3] = x1; q[4] = y1; q[5] = z1; q[6] = w1;
    const px = q[0] - c.mid[0], py = q[1] - c.mid[1], pz = q[2] - c.mid[2]; high.forEach((L, k) => { let a = 0, b = 0; for (const i of L) { a += Math.max(.45, (v[3 * i] - px) * R[6] + (v[3 * i + 1] - py) * R[7] + (v[3 * i + 2] - pz) * R[8]) - .45; b += r[3 * i + 2] - .45; } c.flat[k] = Math.min(1, Math.max(0, 1 - a / b)); }); c.squash = Math.min(1, 1.85 * c.flat[1]);
  }
  function picture(t) { // what stands about, dents, bottle: as it was at tick t (t < 0: now)
    dentsOf(x.dents(), x.ndents(), dents); const roof = vehicle === 'living' ? 2.3 : .85; broken.glass = dents.some((d) => d.deep > .4 || (d.deep > .1 && d.at[2] > roof)) ? 1 : 0; // the windscreen: a hard blow anywhere, or a light one on the roof; whole again when time runs back
    if (rows) {
      const v = f32(x.loose(), 7 * x.nloose()); things.pins.set(v.subarray(0, 7 * rows.pins)); things.bricks.set(v.subarray(7 * rows.pins, 7 * (rows.pins + rows.bricks)));
      things.cars.forEach((c, i) => {
        if (rows.folds) { c.how = x.yard(i, scratch, scratch + 16, scratch + 16 + 12 * x.yardnodes()); if (c.how) { c.mid.set(f32(scratch, 3)); c.nodes.set(f32(scratch + 16, c.nodes.length)); c.bodies.set(f32(scratch + 16 + 4 * c.nodes.length, 40)); c.panes = x.yardbits(i, 0); c.parts = x.yardbits(i, 1); fit(c); } else { c.squash = 0; c.flat.fill(0); c.panes = c.parts = 0; c.pose.set(c.first); } }
        else { const k = 7 * (rows.pins + rows.bricks + i); c.pose.set(v.subarray(k, k + 7)); dentsOf(scratch, x.cardents(rows.pins + rows.bricks + i, scratch, 6, t), c.dents); c.how = c.dents.length ? 1 : 0; }
      });
    }
    nitro.left = s[58]; nitro.on = s[59]; nitro.key = s[60] > 0; const now = Math.floor(s[15]), from = x.first(); for (let i = 0; i < 240; i++) nitro.hist[i] = now - i < from ? 0 : flow[(now - i) % KEEP];
  }
  const take = () => { s.set(f32(outAt, 64)); };
  function told() { // what happened in this tick
    const n = x.nevents(), v = f32(evAt, 20 * 16); events.length = n;
    for (let i = 0; i < n; i++) { const e = pool[i], o = 20 * i; e.type = TYPES[v[o]]; e.force = v[o + 1]; e.wheel = v[o + 2]; for (let k = 0; k < 3; k++) { e.at[k] = v[o + 3 + k]; e.vel[k] = v[o + 6 + k]; } e.cause = e.type === 'lost' ? CAUSES[v[o + 9]] || '' : ''; e.air_s = v[o + 10]; e.place = v[o + 11]; e.clean.wheels_ms = v[o + 12]; e.clean.nose_deg = v[o + 13]; e.clean.lean_deg = v[o + 14]; e.clean.into_ms = v[o + 15]; e.what = e.type === 'thing' ? WHAT[e.wheel] || '' : ''; e.by = e.type === 'thing' ? ['ground', 'me', 'thing'][v[o + 9]] : ''; events[i] = e; }
  }

  // a heap of bricks costs time. How exactly it is worked out is bounded in the big game too (every PC must bear it); here every phone must: a tick that took too long makes the next ones cheaper
  let room = .3, most = .5, pace = 0;
  function afford(ms) { const was = room; if (ms > 3) room = Math.max(.06, room * .75); else if (ms < 1 && room < most) room = Math.min(most, room * 1.01); if (room !== was && x.room) x.room(room); }
  function measure() { x.try_(0, 0); let now = 1e9; for (let i = 0; i < 3; i++) { const t = performance.now(); x.try_(20, 0); now = Math.min(now, (performance.now() - t) / (vehicle === 'living' ? 52 : 20)); } pace = pace ? Math.min(now, pace * 1.3) : now; most = Math.min(.5, Math.max(.06, .011 / Math.max(pace, 1e-3))); room = Math.min(room, most); if (pace < .03) room = most; x.room(room); } // how fast this machine is, before anything is hit: 60 ticks that nobody sees
  // the driver of the picture that runs by itself: along the middle of the road, at the speed the road was built for
  let along = 0;
  function itself() {
    if (!line) { pedals.steer = 0; pedals.gas = 0; pedals.brake = 1; return; } x.driver(scratch); const v = new Float64Array(mem.buffer, scratch, 3), p = line.path, n = p.length / FRAME; if (p[FRAME * along] > s[16]) along = 0; while (along < n - 2 && p[FRAME * (along + 1)] <= s[16]) along++;
    const o = FRAME * along, f = Math.min(1, Math.max(0, (s[16] - p[o]) / Math.max(.01, p[o + FRAME] - p[o]))), want = Math.max(3, p[o + 11] + (p[o + FRAME + 11] - p[o + 11]) * f), k = FRAME * Math.min(n - 1, along + 8), e = want - s[13], push = (p[k + 11] - p[o + 11]) * want / Math.max(.1, p[k] - p[o]); // so many m/s2 the road asks for
    const up = 2 * (s[3] * s[5] - s[6] * s[4]) * 9.81, a = e * 6 + push + up + .4; pedals.steer = v[0]; pedals.gas = s[54] > 0 ? Math.min(1, Math.max(0, a / 9)) : 0; pedals.brake = s[54] > 0 ? Math.min(1, Math.max(0, -a / 12 - .05)) : 0; wheel = pedals.steer;
  }

  const core = {
    s, events, hands, T: null, name: '', places: 0, length: 0, moments: [], info: null, swims: true, things, dents, nitro, broken, real: true, awake: false, vehicles: ['truck', 'hyper', 'hatch', 'blade', 'jewel', 'living'],
    get now() { return x ? x.last() : 0; }, get first() { return x ? x.first() : 0; },                     // the ticks one can go back to
    get tick() { return s[15]; },
    // a course file (ArrayBuffer) or the ground of the park (groundOf() of park_ground.js)
    course(g) {
      raw = g instanceof ArrayBuffer || g.byteLength !== undefined ? g : null; line = raw ? readCourse(g) : null; if (line && g.name) line.name = g.name; ground = line ? fromCourse(line) : fromPark(g); core.name = ground.name; core.places = ground.places; core.length = ground.length; wheel = 0;
      core.info = { name: ground.name, length_m: ground.length, lip_m: ground.lips.map((l) => l.m), lip_ticks: ground.lips.map((l) => l.tick), target: ground.target, places: ground.places, sea_z: ground.sea, park: !!ground.park };
      if (old) { if (line) old.course(g); } else if (x) { lay(ground); numbers(); stand(); } first();
    },
    async load(name) { const b = await fetchBin(`course_${name}.bin`); b.name = name; core.course(b); },
    // the car one drives; then reset(). The monster truck wants a file of its own first (core.need('living')), else the pickups stand like rocks under it
    vehicle(name) { vehicle = core.vehicles.includes(name) ? name : 'truck'; if (x && ground) { const was = rows && rows.folds; numbers(); if (ground.things && (vehicle === 'living' || was)) stand(); } },
    async need(name) { if (name !== 'living' || cage || !box || !box.head.cage) return; await (cageAsked = cageAsked || fetchBin('fold.bin').then(parts).then((o) => { cage = o.cage; if (o.shape) { rest3 = new Float32Array(o.shape.buffer.slice(o.shape.byteOffset, o.shape.byteOffset + o.shape.length)); shape(); } })); },
    reset(place = 0) { wheel = 0; events.length = 0; auto3.on = false; if (old) { old.reset(place); return; } if (!x) { first(); return; } x.begin(place); x.keys_start && x.keys_start(0); if (rows) measure(); take(); picture(-1); },
    // one tick. steer -1..1: with keys: true it is a key (the wheel takes its time, as in the big game), else a stick or a thumb. brake: brakes, and backwards when it stands
    step(i) {
      if (old) { old.step(i); return; } if (!x) return;
      if (auto3.on) itself(); else { const v = i.steer || 0; wheel = i.keys ? x.keys(wheel, v, s[13], i.hand ? 1 : 0) : x.stick(v, s[13], i.hand ? 1 : 0); pedals.steer = wheel; pedals.gas = i.gas || 0; pedals.brake = i.brake || 0; }
      hands[0] = pedals.steer; hands[1] = pedals.gas; hands[2] = pedals.brake; const t = rows ? performance.now() : 0; try { x.tick(pedals.steer, pedals.gas, pedals.brake, (i.nitro && !auto3.on ? 16 : 0) | (i.hand ? 4 : 0)); } catch (e) { events.length = 0; again(e); return; } if (rows) afford(performance.now() - t); take(); told(); flow[s[15] % KEEP] = s[59]; held[s[15] % KEEP] = wheel;
    },
    look(t) { if (old || !x) return; if (t === undefined || t === null || t < 0) { x.paint(); picture(-1); return; } x.show(t); take(); picture(t); },
    show(t) { core.look(t); },
    resume(t) { if (old || !x) return 0; const k = x.resume(Math.round(t)); wheel = held[k % KEEP]; events.length = 0; take(); picture(-1); return k; },
    // time backwards: real speed at once, twice as fast after half a second, up to seven times (the big game's own); a short press goes back a good half second
    back: {
      on: false, at: 0, held: 0, least: 0,
      start() { if (!x || this.on || x.last() - x.first() < 4) return false; this.on = true; this.at = x.last(); this.held = 0; this.least = .45; return true; },
      run(dt, held = true) { if (!this.on || !x) return this.on = false; this.held += dt; this.least -= dt; const rate = Math.min(7, 1 + 1.9 * this.held) * Math.min(1, Math.max(.25, this.held / .12)); this.at = Math.max(x.first(), this.at - rate * dt * 120); core.look(this.at); if (!held && this.least <= 0) { this.stop(); return false; } return true; },
      stop() { if (!this.on) return; this.on = false; core.resume(this.at); },
    },
    auto(yes) { if (old) old.auto(yes); auto3.on = !!yes; },
    help() {},
    // how exactly a heap of loose bricks is worked out: 1 as in the big game, less on a slow machine
    room(v) { if (v === undefined) return { room, most, pace }; room = most = v; if (x) x.room(v); return null; },
    keys: (wheel, key, speed) => (x ? x.keys(wheel, key, speed, 0) : key), // the wheel under a key, one tick on: the big game's own
    // how far it is to the ground from here (m), -1: nothing there within far
    ray: (at, dir, far = 100) => (x ? x.ray(at[0], at[1], at[2], dir[0], dir[1], dir[2], far) : -1),
    moment() {},
    // a browser makes code fast only after it has run for a while: the game calls this while a picture stands (true: enough)
    warm(ms = 6) { if (old) return old.warm(ms); if (!x || !ground) return false; if (warmed > 40) return true; const end = performance.now() + ms; do { x.try_(warmed ? 60 : 0, 0); warmed++; } while (warmed <= 40 && performance.now() < end); return warmed > 40; },
    path: () => (line ? line.path : new Float64Array(0)),
    save(o) { if (old) return { old: old.save() }; if (!x) return o || {}; const n = x.state_size(), p = x.state(); o = o || {}; o.state = new Uint8Array(mem.buffer, p, n).slice(); o.wheel = wheel; const h = x.keys_size ? x.keys_size() : 0; o.keys = h ? new Uint8Array(mem.buffer, x.keys_memory(), h).slice() : null; return o; },
    restore(o) { if (old) { if (o.old) old.restore(o.old); return; } if (!x || !o.state) return; const p = put(o.state); x.put(p); x.free(p); wheel = o.wheel || 0; if (x.keys_start) { x.keys_start(wheel); if (o.keys && o.keys.length === x.keys_size()) new Uint8Array(mem.buffer).set(o.keys, x.keys_memory()); } events.length = 0; take(); picture(-1); },
    ready: null,
  };
  let mod = null, env = null;
  async function start() { // the program in fresh memory: at the start of the page, and should it ever stop in the middle of a drive (never seen): then one stands at the start again
    const ins = await WebAssembly.instantiate(mod, env); w = ins; x = w.exports; mem = x.memory; if (x._initialize) x._initialize(); outAt = x.out(); evAt = x.events(); scratch = x.malloc(16384); if (x.room) x.room(room); if (cage) shape();
    if (ground) { lay(ground); numbers(); stand(); x.begin(0); take(); picture(-1); } core.awake = true;
  }
  function again(e) { if (typeof console !== 'undefined') console.warn('the driving stopped and starts anew: ' + e.message); x = null; core.awake = false; start(); }
  async function wake() {
    if (typeof WebAssembly !== 'object' || dead) throw new Error('no WebAssembly');
    box = await parts(await fetchBin('drive.bin')); const none = () => 0; env = {}; mod = await WebAssembly.compile(box.program); for (const i of WebAssembly.Module.imports(mod)) (env[i.module] = env[i.module] || {})[i.name] = i.name === 'proc_exit' || i.name === 'abort' ? () => { throw new Error('the driving stopped'); } : none;
    await start(); box.program = null; return true;
  }
  core.ready = wake().catch(async (e) => {
    if (typeof console !== 'undefined') console.warn('the driving of today does not run here, the old one does it: ' + e.message); x = null; old = await loadOld(fetchBin); core.real = false; core.awake = true; core.vehicles = core.vehicles.slice(0, 5); core.swims = old.swims; for (const k of ['moments']) core[k] = old[k];
    Object.defineProperty(core, 's', { value: old.s }); Object.defineProperty(core, 'events', { value: old.events }); if (raw) { old.course(raw); old.reset(0); } return false;
  });
  return core;
}
