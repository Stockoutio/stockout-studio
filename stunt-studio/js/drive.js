// Stunt Studio, made by Stockout Studio
// drive.js: the record of one drive, tick by tick. The live picture is nothing else than the newest end of this record, drawn between two
// ticks; the saved clip draws the same record again. When time runs backwards the record is read backwards, and where one lets go it is cut.
import { CAM, view } from './camera.js';
import { looseAt } from './loose.js';

// one row a tick: place 0-2, attitude 3-6, speed 7-9, vapour 10, on the road 11, wheels 12-27 (hub height, roll, steer, on the road),
// m/s 28, gas 29, slip 30, load 31, ticks in the air 32, metres 33, then the camera, last how far the bottle of nitrous is open
const OPEN = 34 + CAM, W = OPEN + 1, HIST = 240, TICKS = 120;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const later = (t, k) => (t < 0 ? -1 : Math.max(0, t - k)); // a moment after the first k rows are gone; -1 stays "never"

export class Drive {
  constructor(course, t0 = 0) { this.course = course; this.t0 = t0; this.d = new Float32Array(W * TICKS * 40); this.n = 0; this.events = []; this.noises = []; this.lip = -1; this.water = -1; this.end = -1; this.lips = []; this.lands = []; this.parts = null; this.free = null; this.steam = 0; this.row = new Float32Array(W); this.dry = false; } // t0: the core's tick of the first row; dry: a place without the sea under it (the park)
  push(s, gas, cam) {
    if ((this.n + 1) * W > this.d.length) { const b = new Float32Array(this.d.length * 2); b.set(this.d); this.d = b; }
    const o = this.n * W, d = this.d, p = o - W, first = this.n === 0; for (let i = 0; i < 10; i++) d[o + i] = s[i];
    if (!first && d[o + 3] * d[p + 3] + d[o + 4] * d[p + 4] + d[o + 5] * d[p + 5] + d[o + 6] * d[p + 6] < 0) for (let i = 3; i < 7; i++) d[o + i] = -d[o + i]; // the short way round
    let on = 0, slip = 0, load = 0;
    for (let w = 0; w < 4; w++) {
      const k = 20 + 8 * w, q = o + 12 + 4 * w; on += s[k] / 4; slip = Math.max(slip, s[k + 4]); load += s[k + 5] / 4;
      d[q] = s[k + 1]; d[q + 1] = s[k + 2]; d[q + 2] = s[k + 3]; d[q + 3] = s[k];
      if (!first) { const was = d[p + 13 + 4 * w], due = was + s[13] / .35 / TICKS; let r = d[q + 1]; if (Math.abs(r - was) > 6) r += Math.round((due - r) / 6.2832) * 6.2832; d[q + 1] = r; } // a turning wheel counts on, also if the core starts again at 0
    }
    // how much white the air shows: speed, and more of it where the car is pulled or thrown about
    let pull = 0; if (!first) { const ax = (d[o + 7] - d[p + 7]) * TICKS, ay = (d[o + 8] - d[p + 8]) * TICKS, az = (d[o + 9] - d[p + 9]) * TICKS + 9.81; pull = clamp((Math.hypot(ax, ay, az) - 8) / 30, 0, 1); }
    const v = s[13], turning = Math.min(1, Math.hypot(s[10], s[11], s[12]) / 1.2), want = clamp((v - 28) / 75, 0, 1) * clamp(.3 + .45 * pull + .3 * turning + (on < .2 ? .25 : 0), 0, 1);
    this.steam = this.water >= 0 ? 0 : this.steam + (want - this.steam) * .05; // no air trails under water
    d[o + 10] = this.steam; d[o + 11] = on; d[o + 28] = v; d[o + 29] = gas; d[o + 30] = slip; d[o + 31] = load; d[o + 32] = s[14]; d[o + 33] = s[16];
    cam.write(d, o + 34); d[o + OPEN] = s[59] > 0 ? s[59] : 0; this.n++;
  }
  /** what came after the first n rows never was (time ran back) */
  cut(n) {
    this.n = n = clamp(Math.round(n), 1, this.n); const old = (t) => t < n; this.events = this.events.filter((e) => old(e.t)); this.noises = this.noises.filter((e) => old(e.t)); this.lips = this.lips.filter(old); this.lands = this.lands.filter((l) => old(l.t));
    if (this.lip >= n) this.lip = -1; if (this.water >= n) this.water = -1; this.end = -1; if (this.free && this.free.t >= n) this.free = null; this.steam = this.d[(n - 1) * W + 10];
  }
  /** the first k rows are not needed any more (the park has no end) */
  drop(k) {
    this.d.copyWithin(0, k * W, this.n * W); this.n -= k; this.t0 += k; for (const l of ['events', 'noises', 'lands']) { this[l] = this[l].filter((e) => e.t >= k); for (const e of this[l]) e.t -= k; }
    this.lips = this.lips.filter((t) => t >= k).map((t) => t - k); this.lip = later(this.lip, k); this.water = later(this.water, k); this.end = later(this.end, k);
  }
  // one step on the watcher's clock, in ticks
  go(x, dt) { return x + dt * TICKS * pace(this.water < 0 ? null : (x - this.water) / TICKS); }
  // the row at a time between two ticks
  at(x) { const d = this.d, r = this.row, i = clamp(Math.floor(x), 0, this.n - 1), j = Math.min(i + 1, this.n - 1), k = clamp(x - i, 0, 1), a = i * W, b = j * W; for (let c = 0; c < W; c++) r[c] = d[a + c] + (d[b + c] - d[a + c]) * k; return r; }
  /** how far the bottle of nitrous was open in row i */
  open(i) { return this.d[i * W + OPEN]; }
  mark(type, e) { const t = this.n - 1; this.events.push({ t, type, at: [e.at[0], e.at[1], e.at[2]], force: e.force || 0, vel: [this.d[t * W + 7], this.d[t * W + 8], this.d[t * W + 9]], car: [this.d[t * W], this.d[t * W + 1], this.d[t * W + 2]] }); }
  /** something one hears but that needs no picture of its own: metal, a brick, a pin */
  noise(type, force) { this.noises.push({ t: this.n - 1, type, force }); }
  // everything the picture needs at time x (in ticks), for a picture of this shape
  frame(x, aspect, t, dt, f) {
    const r = this.at(x), d = this.d; f.t = t; f.dt = dt;
    let l = Math.hypot(r[3], r[4], r[5], r[6]) || 1; for (let i = 0; i < 7; i++) f.pose[i] = i < 3 ? r[i] : r[i] / l;
    for (let i = 0; i < 16; i++) f.wheels[i] = r[12 + i];
    f.cam = view(r.subarray(34), aspect); f.speed = r[28]; f.load = r[31]; f.flame = 0; f.near = r[34 + 13];
    const h = f.hist; let o = 0;
    for (let i = 0; i < HIST; i++, o += 12) { const y = Math.max(0, x - i), a = Math.min(Math.floor(y), this.n - 1), k = y - a, p = a * W, q = Math.min(a + 1, this.n - 1) * W; for (let c = 0; c < 12; c++) h[o + c] = d[p + c] + (d[q + c] - d[p + c]) * k; }
    f.touches = []; f.water = [];
    for (let i = this.events.length - 1; i >= 0; i--) { const e = this.events[i], age = (x - e.t) / TICKS; if (age < 0) continue; if (age > 9) break; if (age > (e.type === 'water' ? 9 : 4)) continue;
      if (e.type === 'touch' && f.touches.length < 16) f.touches.push({ at: e.at, force: e.force, age }); if (e.type === 'water' && f.water.length < 16) f.water.push({ at: e.at, vel: e.vel, age, force: e.force || 1 }); }
    f.loose = this.free && x >= this.free.t ? looseAt(this, x, f.pose) : null; // the pickup's armchair
    return f;
  }
  // the same for the ear; lip = the edge on which the drop of the song falls
  ear(x, info, o, lip = this.lip) {
    const r = this.at(x); o.speed = r[28]; o.gas = r[29]; o.slip = r[30]; o.on = r[11]; o.open = r[OPEN]; o.wet = this.water >= 0 && x >= this.water;
    o.sinceLip = lip >= 0 && x >= lip ? (x - lip) / TICKS : null;
    o.toLip = null;
    if (o.sinceLip == null) { if (lip >= 0) o.toLip = (lip - x) / TICKS; else if (info && info.lip_m && info.lip_m.length) { const m = info.lip_m[0] - r[33], back = this.at(Math.max(0, x - 24)), v0 = back[28], v = this.at(x)[28], a = clamp((v - v0) / .2, 0, 14); o.toLip = m <= 0 ? 0 : v < .3 ? null : a > .2 ? (Math.sqrt(v * v + 2 * a * m) - v) / a : m / v; } }
    o.toWater = this.water >= 0 ? (x < this.water ? (this.water - x) / TICKS : null) : this.dry ? null : toWater(this.at(x), info);
    return o;
  }
}
// seconds until a car in the air meets the sea
export function toWater(r, info) { const sea = info && info.sea_z != null ? info.sea_z : 0, z = r[2] - sea, vz = r[9]; if (r[11] > .2 || r[32] < 6 || vz > -12 || z > 400) return null; if (z <= 0) return 0; return (vz + Math.sqrt(vz * vz + 19.62 * z)) / 9.81; }
export const emptyFrame = () => ({ t: 0, dt: 0, pose: new Float32Array(7), wheels: new Float32Array(16), cam: null, hist: new Float32Array(HIST * 12), touches: [], water: [], speed: 0, flame: 0, load: 0 });
// the watcher's clock and the car's: for a moment after the hit the world runs slower. s = the car's seconds since the hit
export function pace(s) { if (s == null || s < 0 || s > 1.1) return 1; const t = s < .3 ? 0 : (s - .3) / .8; return .45 + .55 * t * t * (3 - 2 * t); }
export { TICKS };
