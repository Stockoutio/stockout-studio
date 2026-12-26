// Stunt Studio, made by Stockout Studio
//
// core_old.js: the driving of 21 December, written in JavaScript: only for browsers in which the new one (core.js) does not run. A car of 1,450 kg on four springs and four tyres, 120 steps a second, on a road made of small triangles.
// It is the physics of the big version (its core v3.5, C++) written again in JavaScript, line by line in the same order: both work
// with the same 64 bit numbers and use only + - * / and the square root, so the same drive gives the same numbers to the last bit,
// here, there and in every browser. That is also why a saved drive is nothing but the hands: six bytes a step.
//
// Axes: metres, X forward, Y right, Z up; the car's own the same, its origin on the ground in the middle between the axles.
// Everything lives in one long array of numbers, M. A name like P or FWD is a place in it, where a vector of three begins.
// So nothing is thrown away while one drives, and the browser never has to stop and tidy up.

// ---------------------------------------------------------------------------------------------------------------- the car in numbers
export const T = {
  g: 9.81, mass: 1450, inertia: [600, 2000, 2200], comHeight: 0.45, // roll, pitch, yaw (kg m2); middle of the mass over the ground
  hub: [1.35, -0.83, 0.3468, 1.35, 0.83, 0.3468, -1.35, -0.85, 0.3642, -1.35, 0.85, 0.3642], // front left, front right, rear left, rear right
  wheelR: [0.3468, 0.3468, 0.3642, 0.3642], tyreW: [0.265, 0.265, 0.325, 0.325],
  // springs: a soft one, a rubber over the last two centimetres, dampers that are stiffer going out than in
  travelUp: [0.025, 0.025, 0.02, 0.02], travelDown: 0.08, spring: 44451.5625, damper: 5000, damperRebound: 9000, damperQuad: 1500,
  bumpLen: 0.02, bumpRate: 900000, bumpDamp: 9000, bumpMinCos: 0.2, wheelMinCos: 0.2,
  // engine, brakes, air, tyres, steering
  driveA0: 9, drivePow: 450, brakeA: 12, drag: 4.9e-4, rolling: 0.15, latStiff: 7250, mu: 1.4, forceHeight: 0.4, vMax: 120,
  steerTanMax: 0.62, steerSpeed: 18, steerRate: 4, stick: 5.886, stickyMinSpeed: 12, boostA: 9,
  gMax: 10, gLowPass: 0.1, stopLoadMaxG: 40, groundDamp: 1.5, airDamp: 0.6, airAccel: [6, 5, 3],
  grazeFrac: 0.15, bumpSpinKeep: 0.3, alignMaxRate: 3, rotTickMax: 0.0611,
  // when it is over
  crashSpeed: 24, landHardSpeed: 8, landCrashSpeed: 16, landTiltCos: 0.35, crashBodySpeed: 15, roofCrashCos: -0.2,
  stuckTicks: 240, stuckPinnedSpeed: 1, stuckTiltCos: 0.766, stuckTiltSpeed: 20, stuckRestReach: 0.03, respawnHoldTicks: 100,
  // the body: nine points (roof, nose, tail, left, right, four upper corners), twelve on its outline against walls, its floor
  probe: [0, 0, 1.12, 2.39, 0, 0.42, -2.42, 0, 0.55, 0, -1.14, 0.55, 0, 1.14, 0.55, 1.5, -0.85, 0.95, 1.5, 0.85, 0.95, -1.5, -0.85, 1, -1.5, 0.85, 1],
  probeSideReach: 2.5, nearMissSpeed: 40, scrapeFriction: 0.3, scrapeMaxDv: 2.5, probePushRotMax: 0.0125, probeWallCos: 0.5,
  wallProbe: [2.0586, 0.9808, 0.3, 2.0586, -0.9808, 0.3, 2.2532, 0.802, 0.3, 2.2532, -0.802, 0.3, 2.3657, 0.629, 0.3, 2.3657, -0.629, 0.3,
    0.563, 1.1455, 0.5, 0.563, -1.1455, 0.5, -2.15, 0.9638, 0.5, -2.15, -0.9638, 0.5, -2.4001, 0.8032, 0.5, -2.4001, -0.8032, 0.5],
  wallProbeCos: 0.5, wallSpinMax: 0.5, wallSpinFace: 2, floorProbeZ: 0.15,
  // the landing: every corner springs back with a share of its speed, a little different every time
  landBounce: 1, landBounceShare: 1.3, landBounceMin: 0.8, landBounceFull: 2, landBounceMax: 4, landBounceVar: 0.2, landBounceNose: 6,
  landBounceLean: 6, landBounceYaw: 7, landBounceGuide: 4.5, landBounceDown: 5, landBounceRise: 100, landBounceAir: 0.12,
  landBounceDamp: 800, landBounceHands: 4, landSettle: 0.8, landSlide: 0.8, landSwing: 0.2, landCatch: 7, landBounceDice: 162,
  landScrub: 0.3, landLip: [2.39, 0.83, 0.087, -2.05, 0.567, 0.118], landBounceCap: 1,
  // the ramp makes the figure: over a marked edge the car keeps the turn the ramp gave it
  launchTurn: 1, launchTrim: 0.25, launchHold: 3, launchHands: 0.3,
  // over any other edge: nobody turns the car in the air, its nose follows its way like an arrow
  airHands: 0, flyLip: 1, flyArrow: 1.3, flyCalm: 0.8, flyNose: 2, flyRoll: 0.6, flyTrim: [4, 0.15], flyTip: 30,
  // the sea: a fast car planes on it like a stone, brakes, turns a little, floats for some seconds with its nose down and sinks
  sea: 1, seaPlane: 0.6, seaSkin: 0.009, seaDrag: [0.35, 1.5, 1], seaMax: 14, seaFloat: 3, seaNose: 0.65, seaSink: 3, seaCalm: 3, seaHeavy: 3, seaTurn: 1.5, seaWheel: 3, seaLost: 5,
};

const DT = 1 / 120, TWO_PI = 6.283185307179586, DEG = 0.017453292519943295;
// what a triangle of the road can be
export const DRIVE = 1, STICKY = 2, BOOST = 4, LANDING = 8, WALL = 16, KILL = 32, PROP = 64, SPIN_LIP = 128;
// what the car is doing
export const GROUND = 0, AIR = 1, CRASHED = 2, FINISHED = 3, HELD = 4;
// what happened in a step (bits of S[EVENTS])
export const EV = { TAKEOFF: 1, LANDING: 2, HARD: 4, CRASH: 8, SCRAPE: 16, PLACE: 32, FINISH: 64, RESPAWN: 128, BOOST: 256, STICKY: 512,
  SCRUB: 1024, NEAR: 2048, WALL: 4096, OFF: 8192, STOP: 16384, ALIGN: 32768, WATER: 65536, WET: 131072, BRUSH: 262144 };

// ------------------------------------------------------------------------------------------------------------------------- the memory
// M: first the car itself (40 numbers: with S everything one needs to go on exactly from here), then room for one step's work
export const M = new Float64Array(640);
const P = 0, V = 3, W = 6, Q = 9, STEER = 13, COMP = 14, ROLL = 18, PROGRESS = 22, AIRTIME = 23, TOTAL_AIR = 24, WALLTIME = 25, LOOPTIME = 26,
  FLIPACC = 27, APEX = 28, MAX_APEX = 29, TAKEOFF_Z = 30, NEAR_MISS = 31, STOPLOAD = 32, GLOAD = 33, ACCEL_G = 34, ALIGN_CHORD = 35, LAND_VN = 36,
  LAND_COS = 37, IMPACT_VN = 38, SCRAPE_TIME = 39;
export const S = new Int32Array(18);
const TICK = 0, MODE = 1, CONTACTS = 2, PATH_I = 3, PLACE = 4, FINISH_TICK = 5, FLIPS = 6, CRASHES = 7, EVENTS = 8, CAUSE = 9, RESPAWNS = 10,
  HARD_LANDINGS = 11, SCRAPES = 12, STUCK = 13, HOLD = 14, WHEELS = 15, TAGS = 16, KEPT = 17;
let top = 40;
const room = (n) => (top += n) - n;
const FWD = room(3), RIGHT = room(3), UP = room(3); // the car's axes at the start of the step
const F2 = room(3), R2 = room(3), U2 = room(3); // and later in it
const COM = room(3), COM2 = room(3), V0 = room(3), FORCE = room(3), TORQUE = room(3), NAVG = room(3), WB = room(3), ALPHA = room(3);
const RO = room(3), RD = room(3), RT = room(1); // the ray that is asked: from, along, how far
const HIT = room(32), FRESH = room(32), H1 = room(8), H2 = room(8), HX = room(8); // answers: how far, where (3), the road's normal (3), its kind
const TURN = room(3), ROADN = room(3), HANDS = room(3), FIG = room(3), FAXIS = room(3), LIPMOVE = room(3), FREF = room(3), KK = room(1), IRN = room(3);
const A = room(3), B = room(3), C = room(3), D = room(3), E = room(3), TIP = room(3), RC = room(3), RCN = room(3), N = room(3);
const SPEED = room(1), STEER_TAN = room(1), BACK = room(1), NORMAL_SUM = room(1), PEN = room(1), SPIN_STEP = room(1), PUSH_LEFT = room(1), STOP = room(1);
const TOUCH = room(4), PEN_AT = room(4), COMP0 = room(4), OWE = room(4), GOAL = room(3), OUT_SLIP = room(4), OUT_LOAD = room(4);
const RCL = room(12), IRNL = room(12), KL = room(4), AIM = room(4), PUSHES = room(4), LO = room(3), HI = room(3), PC = room(48);
const Q2 = room(4), Q3 = room(4), W2 = room(3), V2 = room(3), P2 = room(3), PLAN = room(4), ARROW = room(1), HARD = room(3), HARD_TURN = room(3), SOFT = room(3), SOFT_TURN = room(3), DEEP = room(1), SHARE = room(1);
const has = new Uint8Array(4), fresh = new Uint8Array(4), on = new Uint8Array(4);
const hub = Float64Array.from(T.hub), wheelR = Float64Array.from(T.wheelR), tyreW = Float64Array.from(T.tyreW), tUp = Float64Array.from(T.travelUp);
const probe = Float64Array.from(T.probe), wallProbe = Float64Array.from(T.wallProbe), landLip = Float64Array.from(T.landLip);
const I0 = T.inertia[0], I1 = T.inertia[1], I2 = T.inertia[2];
let landPhase = 0, landN = 0; // the landing at work
let boosts = 0, stickies = 0, killHit = false, bodyTouch = false, bodyRest = false, bodyAhead = false, wallActed = false;

// ------------------------------------------------------------------------------------------------------------------- a little algebra
// (o = where the answer goes; every argument is a place in M)
const least = (a, b) => (b < a ? b : a);
const most = (a, b) => (a < b ? b : a);
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const abs = (x) => (x < 0 ? -x : x);
const dot = (a, b) => M[a] * M[b] + M[a + 1] * M[b + 1] + M[a + 2] * M[b + 2];
const len = (a) => Math.sqrt(M[a] * M[a] + M[a + 1] * M[a + 1] + M[a + 2] * M[a + 2]);
function set(o, x, y, z) { M[o] = x; M[o + 1] = y; M[o + 2] = z; }
function copy(o, a) { M[o] = M[a]; M[o + 1] = M[a + 1]; M[o + 2] = M[a + 2]; }
function add(o, a, b) { M[o] = M[a] + M[b]; M[o + 1] = M[a + 1] + M[b + 1]; M[o + 2] = M[a + 2] + M[b + 2]; }
function sub(o, a, b) { M[o] = M[a] - M[b]; M[o + 1] = M[a + 1] - M[b + 1]; M[o + 2] = M[a + 2] - M[b + 2]; }
function mul(o, a, k) { M[o] = M[a] * k; M[o + 1] = M[a + 1] * k; M[o + 2] = M[a + 2] * k; }
function addMul(o, a, b, k) { M[o] = M[a] + M[b] * k; M[o + 1] = M[a + 1] + M[b + 1] * k; M[o + 2] = M[a + 2] + M[b + 2] * k; }
function subMul(o, a, b, k) { M[o] = M[a] - M[b] * k; M[o + 1] = M[a + 1] - M[b + 1] * k; M[o + 2] = M[a + 2] - M[b + 2] * k; }
function cross(o, a, b) {
  const ax = M[a], ay = M[a + 1], az = M[a + 2], bx = M[b], by = M[b + 1], bz = M[b + 2];
  M[o] = ay * bz - az * by; M[o + 1] = az * bx - ax * bz; M[o + 2] = ax * by - ay * bx;
}
function norm(o, a) {
  const x = M[a], y = M[a + 1], z = M[a + 2], l = Math.sqrt(x * x + y * y + z * z);
  if (l > 1e-300) { const k = 1 / l; M[o] = x * k; M[o + 1] = y * k; M[o + 2] = z * k; } else { M[o] = 0; M[o + 1] = 0; M[o + 2] = 1; }
}
// attitudes are quaternions, here in the order w x y z
function rotXYZ(o, q, vx, vy, vz) { // from the car to the world; vx vy vz whole numbers
  const w = M[q], x = M[q + 1], y = M[q + 2], z = M[q + 3];
  const tx = (y * vz - z * vy) * 2, ty = (z * vx - x * vz) * 2, tz = (x * vy - y * vx) * 2;
  M[o] = vx + tx * w + (y * tz - z * ty); M[o + 1] = vy + ty * w + (z * tx - x * tz); M[o + 2] = vz + tz * w + (x * ty - y * tx);
}
function rot(o, q, a) {
  const w = M[q], x = M[q + 1], y = M[q + 2], z = M[q + 3], vx = M[a], vy = M[a + 1], vz = M[a + 2];
  const tx = (y * vz - z * vy) * 2, ty = (z * vx - x * vz) * 2, tz = (x * vy - y * vx) * 2;
  M[o] = vx + tx * w + (y * tz - z * ty); M[o + 1] = vy + ty * w + (z * tx - x * tz); M[o + 2] = vz + tz * w + (x * ty - y * tx);
}
function unrot(o, q, a) { // from the world to the car
  const w = M[q], x = -M[q + 1], y = -M[q + 2], z = -M[q + 3], vx = M[a], vy = M[a + 1], vz = M[a + 2];
  const tx = (y * vz - z * vy) * 2, ty = (z * vx - x * vz) * 2, tz = (x * vy - y * vx) * 2;
  M[o] = vx + tx * w + (y * tz - z * ty); M[o + 1] = vy + ty * w + (z * tx - x * tz); M[o + 2] = vz + tz * w + (x * ty - y * tx);
}
function axes(o, q) { rotXYZ(o, q, 1, 0, 0); rotXYZ(o + 3, q, 0, 1, 0); rotXYZ(o + 6, q, 0, 0, 1); }
function setQ(o, w, x, y, z) {
  const l = Math.sqrt(w * w + x * x + y * y + z * z);
  M[o] = w / l; M[o + 1] = x / l; M[o + 2] = y / l; M[o + 3] = z / l;
}
function turnQ(q, w, k) { // turns q by the small turn M[w] * k (half angles): q + k (0, w) q, then back to length 1
  const qw = M[q], qx = M[q + 1], qy = M[q + 2], qz = M[q + 3], hx = k * M[w], hy = k * M[w + 1], hz = k * M[w + 2];
  setQ(q, qw - hx * qx - hy * qy - hz * qz, qx + hx * qw + hy * qz - hz * qy, qy - hx * qz + hy * qw + hz * qx, qz + hx * qy - hy * qx + hz * qw);
}
function frameQ(o, f, r, u) { // the attitude of a car with these three axes
  const m00 = M[f], m01 = M[r], m02 = M[u], m10 = M[f + 1], m11 = M[r + 1], m12 = M[u + 1], m20 = M[f + 2], m21 = M[r + 2], m22 = M[u + 2];
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const k = Math.sqrt(tr + 1) * 2;
    setQ(o, 0.25 * k, (m21 - m12) / k, (m02 - m20) / k, (m10 - m01) / k);
  } else if (m00 > m11 && m00 > m22) {
    const k = Math.sqrt(1 + m00 - m11 - m22) * 2;
    setQ(o, (m21 - m12) / k, 0.25 * k, (m01 + m10) / k, (m02 + m20) / k);
  } else if (m11 > m22) {
    const k = Math.sqrt(1 + m11 - m00 - m22) * 2;
    setQ(o, (m02 - m20) / k, (m01 + m10) / k, 0.25 * k, (m12 + m21) / k);
  } else {
    const k = Math.sqrt(1 + m22 - m00 - m11) * 2;
    setQ(o, (m10 - m01) / k, (m02 + m20) / k, (m12 + m21) / k, 0.25 * k);
  }
}
const smooth01 = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ------------------------------------------------------------------------------------------------------------------ the road, and rays
// tr = the course: pos and nor (three numbers a corner), tri (three corners a triangle), tag; path (15 numbers a frame: metres, place,
// forward, up, and the rest); gates; world. Over the triangles, in the order they come, lies a tree of boxes: eight triangles in a box,
// four boxes in the next larger one. Neighbours in the file are neighbours on the road, so no sorting is needed and it is there at once.
let tr = null;
const LEAF = 8, FAN = 4, FRAME = 15;
function boxTree(t) {
  const nt = t.tri.length / 3, levels = [Math.ceil(nt / LEAF)];
  while (levels[levels.length - 1] > 1) levels.push(Math.ceil(levels[levels.length - 1] / FAN));
  const total = levels.reduce((a, b) => a + b, 0), box = new Float64Array(6 * total), kid = new Int32Array(total), kids = new Uint8Array(total);
  const { pos, tri } = t;
  let from = 0;
  for (let l = 0; l < levels.length; l++) {
    const below = l > 0 ? from - levels[l - 1] : 0;
    for (let i = 0; i < levels[l]; i++) {
      const b = 6 * (from + i);
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      if (l === 0) {
        const first = i * LEAF, n = Math.min(LEAF, nt - first);
        kid[from + i] = -1 - first; kids[from + i] = n;
        for (let k = 3 * first; k < 3 * (first + n); k++) {
          const c = 3 * tri[k], x = pos[c], y = pos[c + 1], z = pos[c + 2];
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
        }
        x0 -= 1e-6; y0 -= 1e-6; z0 -= 1e-6; x1 += 1e-6; y1 += 1e-6; z1 += 1e-6;
      } else {
        const first = below + i * FAN, n = Math.min(FAN, below + levels[l - 1] - first);
        kid[from + i] = first; kids[from + i] = n;
        for (let k = 6 * first; k < 6 * (first + n); k += 6) {
          x0 = Math.min(x0, box[k]); y0 = Math.min(y0, box[k + 1]); z0 = Math.min(z0, box[k + 2]);
          x1 = Math.max(x1, box[k + 3]); y1 = Math.max(y1, box[k + 4]); z1 = Math.max(z1, box[k + 5]);
        }
      }
      box[b] = x0; box[b + 1] = y0; box[b + 2] = z0; box[b + 3] = x1; box[b + 4] = y1; box[b + 5] = z1;
    }
    from += levels[l];
  }
  t.box = box; t.kid = kid; t.kids = kids; t.root = total - 1; t.nt = nt;
}
const stack = new Int32Array(256), nearBy = new Int32Array(256);
let nearN = 0; // the boxes (of 32 triangles) round the car, found once a step; none of them in the air: then every ray is free
function lookRound() {
  const r = 6 + 2 * DT * len(V), x0 = M[P] - r, y0 = M[P + 1] - r, z0 = M[P + 2] - r, x1 = M[P] + r, y1 = M[P + 1] + r, z1 = M[P + 2] + r;
  const { box, kid, kids } = tr;
  nearN = 0;
  let sp = 0;
  stack[sp++] = tr.root;
  while (sp > 0) {
    const n = stack[--sp], b = 6 * n;
    if (box[b] > x1 || box[b + 3] < x0 || box[b + 1] > y1 || box[b + 4] < y0 || box[b + 2] > z1 || box[b + 5] < z0) continue;
    const k = kid[n];
    if (k < 0 || kid[k] < 0) {
      if (nearN < 256) nearBy[nearN++] = n; else { nearBy[0] = tr.root; nearN = 1; return; }
    } else for (let i = 0; i < kids[n]; i++) stack[sp++] = k + i;
  }
}
// The ray RO + t RD, t from 0 to RT: the nearest triangle it meets, into h (t, place, normal, kind). front: only from the side the normals
// show. all: search the whole course, not only round the car.
function ray(h, front, all) {
  const { box, kid, kids, pos, nor, tri, id } = tr; // id: only in the proof, the numbers of the triangles in the big version's file
  const ox = M[RO], oy = M[RO + 1], oz = M[RO + 2], dx = M[RD], dy = M[RD + 1], dz = M[RD + 2];
  const flatX = abs(dx) < 1e-15, flatY = abs(dy) < 1e-15, flatZ = abs(dz) < 1e-15, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  let best = M[RT], hitTri = -1, bu = 0, bv = 0, sp = 0;
  if (all) stack[sp++] = tr.root;
  else for (; sp < nearN; sp++) stack[sp] = nearBy[nearN - 1 - sp]; // the first one found is asked first
  while (sp > 0) {
    const n = stack[--sp], b = 6 * n;
    let t0 = 0, t1 = best;
    if (flatX) { if (ox < box[b] || ox > box[b + 3]) continue; } else {
      const a = (box[b] - ox) * ix, c = (box[b + 3] - ox) * ix;
      if (a < c) { if (a > t0) t0 = a; if (c < t1) t1 = c; } else { if (c > t0) t0 = c; if (a < t1) t1 = a; }
    }
    if (flatY) { if (oy < box[b + 1] || oy > box[b + 4]) continue; } else {
      const a = (box[b + 1] - oy) * iy, c = (box[b + 4] - oy) * iy;
      if (a < c) { if (a > t0) t0 = a; if (c < t1) t1 = c; } else { if (c > t0) t0 = c; if (a < t1) t1 = a; }
    }
    if (flatZ) { if (oz < box[b + 2] || oz > box[b + 5]) continue; } else {
      const a = (box[b + 2] - oz) * iz, c = (box[b + 5] - oz) * iz;
      if (a < c) { if (a > t0) t0 = a; if (c < t1) t1 = c; } else { if (c > t0) t0 = c; if (a < t1) t1 = a; }
    }
    if (t0 > t1) continue;
    const k = kid[n];
    if (k >= 0) { for (let i = 0; i < kids[n]; i++) stack[sp++] = k + i; continue; }
    for (let i = -1 - k, end = i + kids[n]; i < end; i++) {
      const a = 3 * tri[3 * i], b1 = 3 * tri[3 * i + 1], c1 = 3 * tri[3 * i + 2];
      const x0 = pos[a], y0 = pos[a + 1], z0 = pos[a + 2];
      const e1x = pos[b1] - x0, e1y = pos[b1 + 1] - y0, e1z = pos[b1 + 2] - z0, e2x = pos[c1] - x0, e2y = pos[c1 + 1] - y0, e2z = pos[c1 + 2] - z0;
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (abs(det) < 1e-14) continue;
      const inv = 1 / det, tx = ox - x0, ty = oy - y0, tz = oz - z0;
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < -1e-9 || u > 1.000000001) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < -1e-9 || u + v > 1.000000001) continue;
      const th = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (th < 0 || th > best || (th === best && hitTri >= 0 && (id ? id[i] > id[hitTri] : i > hitTri))) continue;
      if (front && (nor[a] + nor[b1] + nor[c1]) * dx + (nor[a + 1] + nor[b1 + 1] + nor[c1 + 1]) * dy + (nor[a + 2] + nor[b1 + 2] + nor[c1 + 2]) * dz >= 0) continue;
      best = th; hitTri = i; bu = u; bv = v;
    }
  }
  if (hitTri < 0) return false;
  const a = 3 * tri[3 * hitTri], b = 3 * tri[3 * hitTri + 1], c = 3 * tri[3 * hitTri + 2], k = 1 - bu - bv;
  M[h] = best;
  M[h + 1] = ox + dx * best; M[h + 2] = oy + dy * best; M[h + 3] = oz + dz * best;
  const nx = nor[a] * k + nor[b] * bu + nor[c] * bv, ny = nor[a + 1] * k + nor[b + 1] * bu + nor[c + 1] * bv, nz = nor[a + 2] * k + nor[b + 2] * bu + nor[c + 2] * bv;
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz), il = 1 / l;
  M[h + 4] = nx * il; M[h + 5] = ny * il; M[h + 6] = nz * il;
  M[h + 7] = tr.tag[hitTri];
  return true;
}
// Is there any triangle in the box LO..HI (in the car's axes at ax)? No: then no ray inside that box can meet one, and none is asked.
function anyInBox(ax) {
  const c0 = 0.5 * (M[LO] + M[HI]), c1 = 0.5 * (M[LO + 1] + M[HI + 1]), c2 = 0.5 * (M[LO + 2] + M[HI + 2]);
  const h0 = 0.5 * (M[HI] - M[LO]), h1 = 0.5 * (M[HI + 1] - M[LO + 1]), h2 = 0.5 * (M[HI + 2] - M[LO + 2]);
  const fx = M[ax], fy = M[ax + 1], fz = M[ax + 2], rx = M[ax + 3], ry = M[ax + 4], rz = M[ax + 5], ux = M[ax + 6], uy = M[ax + 7], uz = M[ax + 8];
  const px = M[P], py = M[P + 1], pz = M[P + 2], l0 = M[LO], l1 = M[LO + 1], l2 = M[LO + 2], g0 = M[HI], g1 = M[HI + 1], g2 = M[HI + 2];
  const cx = px + (fx * c0 + rx * c1 + ux * c2), cy = py + (fy * c0 + ry * c1 + uy * c2), cz = pz + (fz * c0 + rz * c1 + uz * c2);
  const ex = abs(fx) * h0 + abs(rx) * h1 + abs(ux) * h2, ey = abs(fy) * h0 + abs(ry) * h1 + abs(uy) * h2, ez = abs(fz) * h0 + abs(rz) * h1 + abs(uz) * h2;
  const { box, kid, kids, pos, tri } = tr;
  let sp = 0;
  for (; sp < nearN; sp++) stack[sp] = nearBy[sp];
  while (sp > 0) {
    const n = stack[--sp], b = 6 * n;
    if (box[b] > cx + ex || box[b + 3] < cx - ex || box[b + 1] > cy + ey || box[b + 4] < cy - ey || box[b + 2] > cz + ez || box[b + 5] < cz - ez) continue;
    const k = kid[n];
    if (k >= 0) { for (let i = 0; i < kids[n]; i++) stack[sp++] = k + i; continue; }
    for (let i = -1 - k, end = i + kids[n]; i < end; i++) {
      let p = 3 * tri[3 * i], x = pos[p] - px, y = pos[p + 1] - py, z = pos[p + 2] - pz;
      const ax0 = x * fx + y * fy + z * fz, ay0 = x * rx + y * ry + z * rz, az0 = x * ux + y * uy + z * uz;
      p = 3 * tri[3 * i + 1]; x = pos[p] - px; y = pos[p + 1] - py; z = pos[p + 2] - pz;
      const bx = x * fx + y * fy + z * fz, by = x * rx + y * ry + z * rz, bz = x * ux + y * uy + z * uz;
      p = 3 * tri[3 * i + 2]; x = pos[p] - px; y = pos[p + 1] - py; z = pos[p + 2] - pz;
      const dx = x * fx + y * fy + z * fz, dy = x * rx + y * ry + z * rz, dz = x * ux + y * uy + z * uz;
      if ((ax0 > g0 && bx > g0 && dx > g0) || (ax0 < l0 && bx < l0 && dx < l0) || (ay0 > g1 && by > g1 && dy > g1) || (ay0 < l1 && by < l1 && dy < l1) ||
        (az0 > g2 && bz > g2 && dz > g2) || (az0 < l2 && bz < l2 && dz < l2)) continue;
      const e1x = bx - ax0, e1y = by - ay0, e1z = bz - az0, e2x = dx - ax0, e2y = dy - ay0, e2z = dz - az0;
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      if (abs(nx * ax0 + ny * ay0 + nz * az0 - (nx * c0 + ny * c1 + nz * c2)) > abs(nx) * h0 + abs(ny) * h1 + abs(nz) * h2) continue;
      return true;
    }
  }
  return false;
}

// ------------------------------------------------------------------------------------------------------------ pushes at a point of the car
// How easily the point rc (from the middle of the mass) gives way along n: 1 / its mass there, into KK; the turn a push there gives, into IRN.
// rcn: the lever, usually rc x n.
function give(rc, rcn, n) {
  unrot(IRN, Q, rcn);
  M[IRN] /= I0; M[IRN + 1] /= I1; M[IRN + 2] /= I2;
  rot(IRN, Q, IRN);
  const ix = M[IRN], iy = M[IRN + 1], iz = M[IRN + 2], x = M[rc], y = M[rc + 1], z = M[rc + 2];
  M[KK] = 1 / T.mass + ((iy * z - iz * y) * M[n] + (iz * x - ix * z) * M[n + 1] + (ix * y - iy * x) * M[n + 2]);
}
// The speed of the point rc along n
function speedAt(rc, n) {
  const wx = M[W], wy = M[W + 1], wz = M[W + 2], x = M[rc], y = M[rc + 1], z = M[rc + 2];
  return (M[V] + (wy * z - wz * y)) * M[n] + (M[V + 1] + (wz * x - wx * z)) * M[n + 1] + (M[V + 2] + (wx * y - wy * x)) * M[n + 2];
}
// A point of the body (TIP, RC from the middle of the mass) is `depth` deep in something with the normal N: it is pushed out, with the turn
// that belongs to it (IRN, KK, not more than PUSH_LEFT a step); its speed into it is taken out, at most scrapeMaxDv a step, and it scrapes along.
function pushOut(depth, roof) {
  mul(A, IRN, depth / M[KK]);
  let turn = len(A);
  if (turn > M[PUSH_LEFT]) {
    if (turn > 0) mul(A, A, M[PUSH_LEFT] / turn); else set(A, 0, 0, 0);
    turn = M[PUSH_LEFT];
  }
  M[PUSH_LEFT] -= turn;
  let moved = 0;
  if (turn > 0) {
    sub(B, TIP, P); cross(B, A, B);
    moved = dot(B, N);
    turnQ(Q, A, 0.5);
  }
  addMul(P, P, N, depth - moved);
  const vn = speedAt(RC, N);
  if (vn < 0) {
    if (-vn > M[IMPACT_VN]) M[IMPACT_VN] = -vn;
    if (-vn > T.crashBodySpeed) crash(1); else if (roof && dot(U2, N) < T.roofCrashCos) crash(2);
    let dvn = -vn;
    if (dvn > T.scrapeMaxDv) dvn = T.scrapeMaxDv;
    const j = dvn / M[KK];
    addMul(V, V, N, j / T.mass);
    addMul(W, W, IRN, j);
    const vn2 = dot(V, N);
    subMul(A, V, N, vn2);
    const vt = len(A), loss = (T.scrapeFriction * j) / T.mass;
    if (vt > 0) {
      const keep = vt > loss ? (vt - loss) / vt : 0;
      M[V] = M[N] * vn2 + M[A] * keep; M[V + 1] = M[N + 1] * vn2 + M[A + 1] * keep; M[V + 2] = M[N + 2] * vn2 + M[A + 2] * keep;
    }
    if (S[MODE] !== CRASHED) S[EVENTS] |= EV.SCRAPE;
  }
  bodyAxes();
}
function bodyAxes() { axes(F2, Q); addMul(COM2, P, U2, T.comHeight); }
function crash(cause) { // the drive is over. In the proof the car freezes, as in the big version; on the site it goes on falling, or lies there
  if (tr.goesOn) { if (S[CRASHES] === 0) { S[CRASHES] = 1; S[CAUSE] = cause; S[EVENTS] |= EV.CRASH; } return; }
  if (S[MODE] !== CRASHED) { S[MODE] = CRASHED; S[CRASHES]++; S[CAUSE] = cause; S[EVENTS] |= EV.CRASH; }
}

// ------------------------------------------------------------------------------------------------------------------ the place on the course
function putAt(p, f, u, speed) {
  norm(A, f); norm(B, u); cross(C, B, A); norm(C, C); cross(D, A, C);
  copy(P, p); frameQ(Q, A, C, D);
  mul(V, A, speed); set(W, 0, 0, 0);
  M[STEER] = 0;
  for (let i = 0; i < 4; i++) M[COMP + i] = T.travelDown;
}
function calm() { // nothing at work: no jump, no landing
  M[AIRTIME] = M[FLIPACC] = M[APEX] = M[STOPLOAD] = M[GLOAD] = M[ACCEL_G] = M[ALIGN_CHORD] = M[IMPACT_VN] = 0;
  S[STUCK] = S[CONTACTS] = S[WHEELS] = S[TAGS] = S[HOLD] = S[KEPT] = 0;
}
function putAtGate(g) {
  for (let i = 0; i < 9; i++) M[PC + i] = g.at[i];
  putAt(PC, PC + 3, PC + 6, g.speed);
  S[PATH_I] = g.path; M[PROGRESS] = g.s;
  calm();
}
function respawn() {
  putAtGate(S[PLACE] >= 0 && S[PLACE] < tr.places.length ? tr.places[S[PLACE]] : tr.start);
  S[HOLD] = T.respawnHoldTicks;
  S[MODE] = S[HOLD] > 0 ? HELD : GROUND;
  S[RESPAWNS]++; S[EVENTS] |= EV.RESPAWN;
}
// the frame of the course nearest to the car, near the last one: so two roads over each other never get mixed up. Answers the distance squared.
function whereOnCourse() {
  const path = tr.path, n = path.length / FRAME, i0 = S[PATH_I], x = M[P], y = M[P + 1], z = M[P + 2];
  let bestI = i0, bd = 1e300;
  for (let i = Math.max(0, i0 - tr.reach), end = Math.min(n - 1, i0 + tr.reach); i <= end; i++) {
    const k = FRAME * i, dx = x - path[k + 1], dy = y - path[k + 2], dz = z - path[k + 3], d = dx * dx + dy * dy + dz * dz;
    if (d < bd) { bd = d; bestI = i; }
  }
  S[PATH_I] = bestI;
  const k = FRAME * bestI, dx = x - path[k + 1], dy = y - path[k + 2], dz = z - path[k + 3];
  M[PROGRESS] = path[k] + (dx * path[k + 4] + dy * path[k + 5] + dz * path[k + 6]);
  const sea = T.sea > 0 && tr.sea !== null; // a car that has fallen off falls all the way down to the sea
  if (bd > tr.offCourse * tr.offCourse && !(sea && S[CONTACTS] === 0)) crash(8);
  if (tr.killBelow < 1e8 && !sea && dx * path[k + 7] + dy * path[k + 8] + dz * path[k + 9] < -tr.killBelow) crash(7);
  return bd;
}

// ------------------------------------------------------------------------------------------------------------------------- the landing
// What is at work is kept in one whole number, S[KEPT] (0: nothing). Its top bits: which.
//   1 down: wheels have touched, the fall is not stopped yet; 2 back: the corners spring back with the speed they owe; 3 hop: no wheel
//   down; 4 settle: on its wheels again, rocking itself quiet; 5 lip: the front wheels are over an edge, the rear ones not yet; 6 spin: in
//   the air with the turn a marked ramp gave it; 7 fly: any other flight
const NONE = 0, DOWN = 1, BACK_UP = 2, HOP = 3, SETTLE = 4, LIP = 5, FIGURE = 6, FLY = 7;
function landingUnpack(r) {
  landPhase = (r >> 28) & 7; landN = (r >> 20) & 255;
  const hop = landPhase === HOP;
  for (let i = 0; i < 4; i++) M[OWE + i] = hop ? 0 : 0.1 * ((r >> (5 * i)) & 31);
  for (let i = 0; i < 3; i++) M[GOAL + i] = hop ? 0.0035 * (((r >> (6 * i)) & 63) - 32) : 0;
}
function landingPack() {
  if (landPhase === NONE) return 0;
  let r = (landPhase << 28) | (Math.min(landN, 255) << 20);
  if (landPhase === HOP) for (let i = 0; i < 3; i++) r |= Math.trunc(clamp(M[GOAL + i] / 0.0035 + 32.5, 1, 63)) << (6 * i);
  else for (let i = 0; i < 4; i++) r |= Math.trunc(clamp(M[OWE + i] * 10 + 0.5, 0, 31)) << (5 * i);
  return r;
}
function noLanding() { landPhase = NONE; landN = 0; for (let i = 0; i < 7; i++) M[OWE + i] = 0; }
// The dice of a landing: the k-th number (-1..1) comes from the last bits of the speed and the tilt it came down with. The same drive always
// lands the same way, any other lands in another. 64 bit whole numbers, in two halves of 32.
const bitsF = new Float64Array(2), bitsU = new Uint32Array(bitsF.buffer), seedHi = new Int32Array(4), seedLo = new Int32Array(4);
let hi = 0, lo = 0;
function shuffleDice() {
  for (let k = 0; k < 4; k++) {
    const x = BigInt.asUintN(64, 0x243F6A8885A308D3n ^ (BigInt(k) * 0x9E3779B97F4A7C15n) ^ BigInt.asUintN(64, BigInt(T.landBounceDice) * 0xD1342543DE82EF95n));
    seedHi[k] = Number(BigInt.asIntN(32, x >> 32n)); seedLo[k] = Number(BigInt.asIntN(32, x));
  }
}
function mul64(bh, bl) {
  const al = lo, a0 = al & 65535, a1 = al >>> 16, b0 = bl & 65535, b1 = bl >>> 16, m0 = Math.imul(a0, b0), m1 = Math.imul(a1, b0), m2 = Math.imul(a0, b1);
  const mid = (m0 >>> 16) + (m1 & 65535) + (m2 & 65535);
  hi = (Math.imul(hi, bl) + Math.imul(al, bh) + Math.imul(a1, b1) + (m1 >>> 16) + (m2 >>> 16) + (mid >>> 16)) | 0;
  lo = (mid << 16) | (m0 & 65535);
}
const shiftXor = (n) => { lo ^= (lo >>> n) | (hi << (32 - n)); hi ^= hi >>> n; };
function dice(k) {
  bitsF[0] = M[LAND_VN]; bitsF[1] = M[LAND_COS];
  hi = seedHi[k]; lo = seedLo[k];
  for (let i = 0; i < 2; i++) {
    hi ^= bitsU[2 * i + 1]; lo ^= bitsU[2 * i];
    const l = (lo >>> 0) + 0x7F4A7C15; lo = l | 0; hi = (hi + 0x9E3779B9 + (l > 4294967295 ? 1 : 0)) | 0;
    shiftXor(30); mul64(0xBF58476D, 0x1CE4E5B9);
    shiftXor(27); mul64(0x94D049BB, 0x133111EB);
    shiftXor(31);
  }
  return ((hi >>> 0) * 2097152 + (lo >>> 11)) * (2 / 9007199254740992) - 1;
}
const diceSide = (k) => { const x = dice(k); return x < 0 ? -0.35 + 0.65 * x : 0.35 + 0.65 * x; }; // never nearly 0: it always leans to one side
const noseSwing = (x) => (x < 0 ? 0.6 * x : x); // the nose hangs far over the front wheels: it swings less far down than up
const landingSize = () => clamp(M[LAND_VN] / 4, 0, 1);
function springBack(u) { // what a corner that comes down with u m/s gives back
  const g = T.landBounceShare * u, topmost = most(T.landBounceMax, 1e-6);
  const x = smooth01((u - T.landBounceMin) / most(T.landBounceFull - T.landBounceMin, 1e-6));
  return clamp((T.landBounce * x * g) / (1 + g / topmost), 0, least(0.9 * u, 3.1));
}
// In a hop of half a second the air along its floor steadies the car: it swings to an attitude of this landing's own over the road under it.
// Into TURN (car's axes) and ROADN; false: no road within four metres. level: to the road's own attitude instead.
function hopTurn(level) {
  const arm = 0.5 * (hub[0] - hub[6]);
  mul(RD, UP, -1); M[RT] = 4;
  addMul(RO, COM, FWD, arm);
  const on0 = ray(H1, true, false) && dot(H1 + 4, UP) > 0.7;
  addMul(RO, COM, FWD, -arm);
  const on1 = ray(H2, true, false) && dot(H2 + 4, UP) > 0.7;
  if (!on0 && !on1) return false;
  if (on0 && on1) { add(ROADN, H1 + 4, H2 + 4); norm(ROADN, ROADN); } else copy(ROADN, on0 ? H1 + 4 : H2 + 4);
  set(A, 0, 0, 0);
  if (on0 && on1) { cross(A, H2 + 4, H1 + 4); mul(A, A, dot(V, FWD) / (2 * arm)); } // how fast the road turns under the car
  unrot(A, Q, A); sub(A, WB, A);
  subMul(B, V, ROADN, dot(V, ROADN));
  const vl = len(B), g0 = level ? 0 : M[GOAL], g1 = level ? 0 : M[GOAL + 1], g2 = level ? 0 : M[GOAL + 2];
  const nose = dot(FWD, ROADN), lean = -dot(RIGHT, ROADN), across = vl > 10 ? -dot(B, RIGHT) / vl : g2;
  const w = T.landBounceGuide, k = w * w, d = 2 * w;
  M[TURN] = clamp(k * (lean - g1) - d * M[A], -8, 8);
  M[TURN + 1] = clamp(k * (nose - g0) - d * M[A + 1], -8, 8);
  M[TURN + 2] = clamp(-k * (across - g2) - d * M[A + 2], -8, 8);
  return true;
}

// ----------------------------------------------------------------------------------------------------- over the edge, and the figure
// A figure is two even turns: the flip about the level line across the car's way (FAXIS) and the roll about its own long axis; and the rest.
// FIG = flip, roll, yaw (rad/s).
function figureAxis(o, v, f, r) {
  set(o, -M[v + 1], M[v], 0);
  if (len(o) < 3) set(o, M[r], M[r + 1], 0);
  if (len(o) > 0.1) norm(o, o); else copy(o, r);
  const c = dot(o, f);
  if (!(1 - c * c > 0.05)) copy(o, r);
}
function figureOf(o, w, e, f) {
  const c = dot(e, f), k = 1 / (1 - c * c), we = dot(w, e), wf = dot(w, f);
  cross(B, e, f);
  M[o] = (we - c * wf) * k; M[o + 1] = (wf - c * we) * k; M[o + 2] = dot(w, B) * k;
}
function figureTurn(o, g, e, f) { // the turning speed that belongs to it
  cross(B, e, f);
  for (let i = 0; i < 3; i++) M[o + i] = M[e + i] * M[g] + M[f + i] * M[g + 1] + M[B + i] * M[g + 2];
}
function figureMid(o, flip, e, f) { cross(B, e, f); addMul(o, f, B, 0.5 * DT * flip); norm(o, o); } // the long axis in the middle of the step
function figurePull(g, flip, roll, step) {
  const k = 1 / (1 + step);
  M[g] = flip + (M[g] - flip) * k; M[g + 1] = roll + (M[g + 1] - roll) * k; M[g + 2] = M[g + 2] / (1 + 3 * step);
}
const figurePack = (flip, roll) => (FIGURE << 28) | ((Math.floor(clamp(roll / 0.0005, -8190, 8190) + 0.5) + 8191) << 14) | (Math.floor(clamp(flip / 0.0005, -8190, 8190) + 0.5) + 8191);
const figureFlip = (r) => 0.0005 * ((r & 16383) - 8191), figureRoll = (r) => 0.0005 * (((r >> 14) & 16383) - 8191);

// The flight ahead, in the step's own arithmetic (gravity and the air's drag; nobody can steer it): where does it meet the road? Answers the
// number of steps until the wheels touch, 0: no road. The road there: H1, the way there: V2; ARROW: the arrow's strength times the time. skip: the first steps, still over the ramp.
const SAME = 1e-7; // a pass that changes a plan by less changes nothing: plans are kept in far larger steps
const AHEAD = 2400, CHUNK = 16, wayP = new Float64Array(3 * AHEAD + 3), wayV = new Float64Array(3 * AHEAD + 3); // the way, step by step
function flightAhead(skip, kind, not) {
  copy(P2, P); copy(V2, V);
  M[ARROW] = 0;
  for (let k = 0; k < 3; k++) { wayP[k] = M[P2 + k]; wayV[k] = M[V2 + k]; }
  for (let from = 0; from < AHEAD; from += CHUNK) {
    // sixteen steps at a time; only where there is any road near them the rays are asked
    let sea = CHUNK;
    for (let i = from; i < from + CHUNK; i++) {
      fall(V2, len(V2));
      addMul(P2, P2, V2, DT);
      const o = 3 * i + 3;
      for (let k = 0; k < 3; k++) { wayP[o + k] = M[P2 + k]; wayV[o + k] = M[V2 + k]; }
      if (M[P2 + 2] < tr.killZ) { sea = i - from; break; }
    }
    const near = from + CHUNK > skip && roadNear(3 * from, 3 * (from + sea) + (sea < CHUNK ? 3 : 0));
    for (let i = from; i < from + sea; i++) {
      const o = 3 * i;
      M[ARROW] += T.flyArrow * least(Math.sqrt(wayV[o] * wayV[o] + wayV[o + 1] * wayV[o + 1] + wayV[o + 2] * wayV[o + 2]) / 75, 1.5) * DT;
      if (!near || i < skip) continue;
      for (let k = 0; k < 3; k++) { M[RO + k] = wayP[o + k]; M[RD + k] = wayP[o + 3 + k] - wayP[o + k]; }
      M[RT] = 1;
      if (!ray(H1, true, true)) continue;
      if ((M[H1 + 7] & kind) === 0 || (M[H1 + 7] & not) !== 0) return 0;
      for (let k = 0; k < 3; k++) M[V2 + k] = wayV[o + 3 + k];
      return Math.trunc(i + M[H1] + 0.5 - clamp(T.travelDown / (most(-dot(V2, H1 + 4), 0.5) * DT), 0, 30)); // the hanging wheels touch first
    }
    if (sea < CHUNK) return 0;
  }
  return 0;
}
function roadNear(from, to) { // is any box of triangles near this piece of the way?
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = from; i <= to; i += 3) {
    const x = wayP[i], y = wayP[i + 1], z = wayP[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  x0 -= 0.01; y0 -= 0.01; z0 -= 0.01; x1 += 0.01; y1 += 0.01; z1 += 0.01;
  const { box, kid, kids } = tr;
  let sp = 0;
  stack[sp++] = tr.root;
  while (sp > 0) {
    const n = stack[--sp], b = 6 * n;
    if (box[b] > x1 || box[b + 3] < x0 || box[b + 1] > y1 || box[b + 4] < y0 || box[b + 2] > z1 || box[b + 5] < z0) continue;
    const k = kid[n];
    if (k < 0) return true;
    for (let i = 0; i < kids[n]; i++) stack[sp++] = k + i;
  }
  return false;
}
function fall(v, sp) { const k = -T.drag * sp; M[v] += (0 + M[v] * k) * DT; M[v + 1] += (0 + M[v + 1] * k) * DT; M[v + 2] += (-T.g + M[v + 2] * k) * DT; }
// the attitude with which it should come down: flat on that road, its nose along its way; into Q3
function landingAttitude(slowest) {
  subMul(A, V2, H1 + 4, dot(V2, H1 + 4));
  if (len(A) < slowest) return false;
  norm(A, A); cross(C, H1 + 4, A);
  frameQ(Q3, A, C, H1 + 4);
  return true;
}
// what is missing from attitude q to Q3, as a small turn times k, in the world's axes
function missing(o, q, k) {
  const lw = M[Q3], lx = M[Q3 + 1], ly = M[Q3 + 2], lz = M[Q3 + 3], w = M[q], x = M[q + 1], y = M[q + 2], z = M[q + 3];
  k = (lw * w + lx * x + ly * y + lz * z < 0 ? -2 : 2) / k;
  set(o, k * (-lw * x + lx * w - ly * z + lz * y), k * (-lw * y + lx * z + ly * w - lz * x), k * (-lw * z - lx * y + ly * x + lz * w));
}
// The figure's two rates, set once as the last wheel leaves a marked edge: the ramp's own, trimmed by a hair so that the car comes down with its
// wheels on the road marked LANDING after the turns the ramp gives.
function figureGoal() {
  const f0 = M[FIG], r0 = M[FIG + 1], y0 = M[FIG + 2];
  let flip = f0, roll = r0;
  const ticks = T.launchTrim > 0 ? flightAhead(60, LANDING, 0) : 0;
  if (ticks <= 0) return figurePack(flip, roll);
  landingAttitude(0);
  const farF = most(T.launchTrim * abs(f0), T.launchTrim), farR = most(T.launchTrim * abs(r0), T.launchTrim);
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < 4; i++) M[Q2 + i] = M[Q + i];
    // the same steps as in the air, in one loop: the pull to the two rates, the turn about both axes, the attitude
    const ex = M[FAXIS], ey = M[FAXIS + 1], ez = M[FAXIS + 2], step = T.launchHold * DT, k1 = 1 / (1 + step), k3 = 1 + 3 * step, h = 0.5 * DT;
    let g0 = f0, g1 = r0, g2 = y0, w = M[Q2], x = M[Q2 + 1], y = M[Q2 + 2], z = M[Q2 + 3], fx = 0, fy = 0, fz = 0;
    for (let i = 0; i <= ticks; i++) {
      let ty = z * 2, tz = -y * 2; // the car's long axis
      fx = 1 + (y * tz - z * ty); fy = ty * w + (0 - x * tz); fz = tz * w + (x * ty - 0);
      if (i === ticks) break;
      g0 = flip + (g0 - flip) * k1; g1 = roll + (g1 - roll) * k1; g2 = g2 / k3;
      const c = h * g0;
      let ax = fx + (ey * fz - ez * fy) * c, ay = fy + (ez * fx - ex * fz) * c, az = fz + (ex * fy - ey * fx) * c;
      const l = 1 / Math.sqrt(ax * ax + ay * ay + az * az); ax *= l; ay *= l; az *= l;
      const hx = h * (ex * g0 + ax * g1 + (ey * az - ez * ay) * g2), hy = h * (ey * g0 + ay * g1 + (ez * ax - ex * az) * g2), hz = h * (ez * g0 + az * g1 + (ex * ay - ey * ax) * g2);
      ty = w; const x0 = x, yy = y, z0 = z;
      w = ty - hx * x0 - hy * yy - hz * z0; x = x0 + hx * ty + hy * z0 - hz * yy; y = yy - hx * z0 + hy * ty + hz * x0; z = z0 + hx * yy - hy * x0 + hz * ty;
      const n = Math.sqrt(w * w + x * x + y * y + z * z); w /= n; x /= n; y /= n; z /= n;
    }
    M[Q2] = w; M[Q2 + 1] = x; M[Q2 + 2] = y; M[Q2 + 3] = z; set(D, fx, fy, fz);
    missing(A, Q2, ticks * DT);
    figureOf(C, A, FAXIS, D);
    const f1 = flip, r1 = roll;
    flip = clamp(flip + M[C], f0 - farF, f0 + farF);
    roll = clamp(roll + M[C + 1], r0 - farR, r0 + farR);
    if (abs(flip - f1) + abs(roll - r1) < SAME) break;
  }
  return figurePack(flip, roll);
}
// Just as the first wheel goes over an edge: the turn the road has under the car, into TURN, from its normals under both axles; its normal in the
// middle into ROADN. False: no edge (edge: the road must end ahead), or not a road of this kind.
function lipTurn(edge, kind) {
  const xr = 0.5 * (hub[6] + hub[9]), xf = 0.5 * (hub[0] + hub[3]);
  mul(RD, UP, -1); M[RT] = T.comHeight + 0.6;
  addMul(E, P, UP, T.comHeight);
  if (edge) { addMul(RO, E, FWD, xf + 0.5); if (ray(H1, true, true)) return false; }
  addMul(RO, E, FWD, xr);
  if (!ray(H2, true, true) || (M[H2 + 7] & kind) === 0) return false;
  for (let k = 0; k < 8; k++) {
    const x = xf - 0.2 * k;
    addMul(RO, E, FWD, x);
    if (!ray(H1, true, true)) continue;
    addMul(RO, E, FWD, x - 0.3); // 0.3 m short of the edge: it may be rounded off
    if (!ray(H1, true, true)) return false;
    sub(A, H1 + 1, H2 + 1);
    const far = len(A);
    if ((M[H1 + 7] & kind) === 0 || far < 0.5) return false;
    cross(TURN, H2 + 4, H1 + 4);
    mul(TURN, TURN, dot(V, FWD) / far);
    const w = len(TURN);
    if (w > 4) mul(TURN, TURN, 4 / w);
    sub(A, H1 + 4, H2 + 4); addMul(ROADN, H2 + 4, A, -xr / far); norm(ROADN, ROADN);
    return true;
  }
  return false;
}
function overTheEdge(marked) { // from here to the last wheel the car turns as if the road went on under it; over a marked edge its way does too
  addMul(W, TURN, ROADN, dot(W, ROADN));
  if (marked) {
    subMul(A, V, ROADN, dot(V, ROADN));
    const al = len(A);
    if (al > 1) mul(V, A, M[SPEED] / al);
  }
  noLanding();
}

// ------------------------------------------------------------------------------------------------------------------- any other flight
// Its long tail and its wing hold the car a little like an arrow: the nose follows the way it flies and rides a little above it, a roll runs
// out. PLAN = the flight's own three numbers, set once at the edge: nose above its way, nose beside it, roll it runs out to.
const planBits = (x, step) => Math.floor(clamp(x / step, -255, 255) + 0.5) + 256;
const planPack = () => (FLY << 28) | planBits(M[PLAN], 0.001) | (planBits(M[PLAN + 1], 0.001) << 9) | (planBits(M[PLAN + 2], 0.002) << 18);
const flying = (r) => ((r >> 28) & 7) === FLY && (r & (1 << 27)) === 0;
function planUnpack(r) { M[PLAN] = 0.001 * ((r & 511) - 256); M[PLAN + 1] = 0.001 * (((r >> 9) & 511) - 256); M[PLAN + 2] = 0.002 * (((r >> 18) & 511) - 256); }
function flightTurn(o, v, q, w) { // one step of it: the turning speed w (world) of a car that flies with v and stands like q
  const qw = M[q], qx = M[q + 1], qy = M[q + 2], qz = M[q + 3];
  axes(PC, q); // forward, right, up
  const fx = M[PC], fy = M[PC + 1], fz = M[PC + 2], vx = M[v], vy = M[v + 1], vz = M[v + 2], wx = M[w], wy = M[w + 1], wz = M[w + 2];
  const sp = Math.sqrt(vx * vx + vy * vy + vz * vz), roll = wx * fx + wy * fy + wz * fz;
  const rolled = (roll + DT * T.flyRoll * M[PLAN + 2]) / (1 + DT * T.flyRoll);
  let ax = wx - fx * roll, ay = wy - fy * roll, az = wz - fz * roll;
  if (sp > 1) {
    const is = 1 / sp, yx = vx * is, yy = vy * is, yz = vz * is, nose = M[PLAN], side = M[PLAN + 1];
    let tx = yx + (M[PC + 6] * nose + M[PC + 3] * side), ty = yy + (M[PC + 7] * nose + M[PC + 4] * side), tz = yz + (M[PC + 8] * nose + M[PC + 5] * side);
    const il = 1 / Math.sqrt(tx * tx + ty * ty + tz * tz); tx *= il; ty *= il; tz *= il; // where the nose wants to point
    const gz = -T.g / most(sp, 10), bx = yy * gz - yz * 0, by = yz * 0 - yx * gz, bz = yx * 0 - yy * 0, bf = bx * fx + by * fy + bz * fz; // how its way turns
    const k = T.flyArrow * least(sp / 75, 1.5), d = 2 * T.flyCalm * k, kk = k * k, e = 1 / (1 + d * DT);
    ax = (ax + ((fy * tz - fz * ty) * kk + (bx - fx * bf) * d) * DT) * e;
    ay = (ay + ((fz * tx - fx * tz) * kk + (by - fy * bf) * d) * DT) * e;
    az = (az + ((fx * ty - fy * tx) * kk + (bz - fz * bf) * d) * DT) * e;
  }
  M[o] = ax + fx * rolled; M[o + 1] = ay + fy * rolled; M[o + 2] = az + fz * rolled;
}

function flightGoal() { // sets the plan so that it comes down flat on the road its way meets, as far as flyTrim allows
  const own = T.flyNose * DEG, far = T.flyTrim[0] * DEG, farRoll = T.flyTrim[1];
  set(PLAN, own, 0, 0);
  if (far <= 0 && farRoll <= 0) return planPack();
  const ticks = flightAhead(12, DRIVE, KILL);
  if (ticks <= 12 || !landingAttitude(5)) return planPack();
  const turned = M[ARROW], time = ticks * DT, rt = T.flyRoll * time;
  const reachN = (turned * turned) / (turned * turned + 2.5), reachR = most((time * rt) / (rt + 2), 1e-6);
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < 4; i++) M[Q2 + i] = M[Q + i];
    copy(W2, W);
    for (let i = 0; i < ticks; i++) { const o = 3 * i; M[V2] = wayV[o]; M[V2 + 1] = wayV[o + 1]; M[V2 + 2] = wayV[o + 2]; flightTurn(W2, V2, Q2, W2); turnQ(Q2, W2, 0.5 * DT); }
    missing(A, Q2, 1); unrot(A, Q2, A);
    const p0 = M[PLAN], p1 = M[PLAN + 1], p2 = M[PLAN + 2];
    M[PLAN] = clamp(p0 - M[A + 1] / reachN, own - far, own + far);
    M[PLAN + 1] = clamp(p1 + M[A + 2] / reachN, -far, far);
    M[PLAN + 2] = clamp(p2 + M[A] / reachR, -farRoll, farRoll);
    if (abs(M[PLAN] - p0) + abs(M[PLAN + 1] - p1) + abs(M[PLAN + 2] - p2) < SAME) break;
  }
  return planPack();
}

// ----------------------------------------------------------------------------------------------------------------------------- the sea
// The car as the water sees it: five rows of three upright strips from its floor to its roof. x: the row's place; tilt: how far the floor is turned
// up there (its nose is a bow); z0, z1: floor and roof. Each strip is carried by the air in it, braked by what is dipped, and its floor planes.
const SEA_X = Float64Array.of(2.1, 1.1, 0, -1.1, -2.1), SEA_TILT = Float64Array.of(0.26, 0.05, 0, 0, 0), SEA_Z0 = Float64Array.of(0.16, 0.13, 0.13, 0.13, 0.16), SEA_Z1 = Float64Array.of(0.75, 1, 1.15, 1.05, 0.95);
function speedOf(o, rc) { cross(o, W, rc); add(o, V, o); } // the velocity of the point rc of the car
function push(rc, f) { add(HARD, HARD, f); cross(E, rc, f); add(HARD_TURN, HARD_TURN, E); }
function seaForce(level, air) { // the water's push now: HARD (m/s2) and HARD_TURN about the middle of the mass; SHARE of the body under, DEEP; answers the dipped wheels
  set(HARD, 0, 0, 0); set(HARD_TURN, 0, 0, 0); set(SOFT, 0, 0, 0); set(SOFT_TURN, 0, 0, 0);
  M[DEEP] = -1e9; M[SHARE] = 0;
  const upz = M[UP + 2];
  for (let i = 0; i < 5; i++) for (let k = -1; k <= 1; k++) {
    const y = 0.75 * k, high = SEA_Z1[i] - SEA_Z0[i];
    for (let j = 0; j < 3; j++) M[A + j] = M[P + j] + (M[FWD + j] * SEA_X[i] + M[RIGHT + j] * y + M[UP + j] * SEA_Z0[i]);
    const a = level - M[A + 2], b = a - upz * high; // how deep its foot and its head are
    M[DEEP] = most(M[DEEP], most(a, b));
    if (a <= 0 && b <= 0) continue;
    const wet = a > 0 && b > 0 ? 1 : a > 0 ? a / (a - b) : b / (b - a), mid = a > 0 && b <= 0 ? 0.5 * wet : a > 0 ? 0.5 : 1 - 0.5 * wet;
    M[SHARE] += wet / 15;
    addMul(B, A, UP, mid * high); sub(B, B, COM); sub(A, A, COM); // the middle of what is under, and the foot
    const lift = (T.g * air * (1 - (T.seaNose * SEA_X[i]) / SEA_X[0]) * wet) / 15; // more of the air sits in the tail
    M[SOFT + 2] += lift; set(C, 0, 0, lift); cross(E, B, C); add(SOFT_TURN, SOFT_TURN, E);
    speedOf(D, B);
    const sp = len(D), body = (wet * smooth01((wet - 0.15) / 0.35)) / 15, d0 = -T.seaDrag[0] * dot(D, FWD), d1 = -T.seaDrag[1] * dot(D, RIGHT), d2 = -T.seaDrag[2] * dot(D, UP), q = sp * body;
    for (let j = 0; j < 3; j++) M[C + j] = (M[FWD + j] * d0 + M[RIGHT + j] * d1 + M[UP + j] * d2) * q;
    push(B, C);
    if (a > 0 && upz > 0) { // the floor planes
      speedOf(D, A); subMul(N, UP, FWD, SEA_TILT[i]); norm(N, N);
      const sf = len(D), into = -dot(D, N), full = least(a / 0.12, 1) / 15, plane = into > 0 ? T.seaPlane * sf * into * full : 0, skin = T.seaSkin * sf * full;
      for (let j = 0; j < 3; j++) M[C + j] = M[N + j] * plane - (M[D + j] - M[N + j] * -into) * skin;
      push(A, C);
    }
  }
  let dipped = 0;
  for (let i = 0; i < 4; i++) {
    const z = hub[3 * i + 2] - T.travelDown + M[COMP + i];
    for (let j = 0; j < 3; j++) M[A + j] = M[P + j] + (M[FWD + j] * hub[3 * i] + M[RIGHT + j] * hub[3 * i + 1] + M[UP + j] * z);
    const d = level - M[A + 2] + wheelR[i];
    if (d <= 0) continue;
    dipped |= 1 << i;
    sub(A, A, COM); speedOf(D, A); mul(C, D, (-T.seaWheel * least(d / wheelR[i], 1) * len(D)) / (75 * 75)); push(A, C);
  }
  const h = len(HARD), far = T.seaMax * T.g, k = h > far ? far / h : 1;
  mul(HARD, HARD, k); add(HARD, HARD, SOFT); mul(HARD_TURN, HARD_TURN, k); add(HARD_TURN, HARD_TURN, SOFT_TURN);
  return dipped;
}
// What the sea remembers of the car, in S[HOLD]: the steps it has lain there, its touches, how this one turns it, the steps since it was wet
let lain = 0, touches = 0, seaTurn = 0, dry = 0;
function seaUnpack(r) { lain = r & 2047; touches = (r >> 11) & 63; seaTurn = ((r >> 17) & 63) - 32; dry = (r >> 23) & 255; }
const seaPack = () => Math.min(lain, 2047) | (Math.min(touches, 63) << 11) | ((seaTurn + 32) << 17) | (Math.min(dry, 255) << 23);
function seaDice() { // to which side this touch turns it, from the last bits of its speed; never close to 0
  bitsF[0] = M[V + 2]; bitsF[1] = M[W + 1];
  const u = (x) => BigInt.asUintN(64, x), bits = new BigUint64Array(bitsF.buffer);
  let h = u((bits[0] ^ u(bits[1] * 0x9E3779B97F4A7C15n)) * 0xBF58476D1CE4E5B9n);
  h = u((h ^ (h >> 31n)) * 0x94D049BB133111EBn);
  const x = Number((h ^ (h >> 30n)) % 21n);
  return (h >> 40n) & 1n ? 11 + x : -11 - x;
}
function inTheSea(speed) { // answers whether the body is wet
  const level = tr.sea, out = 1 - smooth01((lain * DT - 0.3 * T.seaSink) / most(0.7 * T.seaSink, DT)); // the air leaves it once it lies still
  const dipped = seaForce(level, 0.8 + (T.seaFloat - 0.8) * out), wet = M[SHARE] > 0;
  if (dipped !== 0) S[EVENTS] |= EV.BRUSH;
  if (wet) {
    S[EVENTS] |= EV.WET;
    if (S[HOLD] !== 0 && dry >= 255) lain = touches = 0; // long ago
    if (S[HOLD] === 0 || dry >= 12) { S[EVENTS] |= EV.WATER; seaTurn = seaDice(); if (S[HOLD] === 0) lain = touches = 0; touches++; }
    dry = 0;
    if (speed < 14) lain++;
  } else dry = Math.min(dry + 1, 255);
  addMul(FORCE, FORCE, HARD, T.mass); addMul(TORQUE, TORQUE, HARD_TURN, T.mass / most(T.seaHeavy, 1));
  return wet;
}

// ---------------------------------------------------------------------------------------------------------------------------- one step
// The hands come as whole numbers, as they are saved: steer -127..127, gas and brake 0..255, pitch and roll -127..127, flags (8: back to the
// last place).
export function tick(steer, gas, brake, pitch, roll, flags) {
  const touching = (S[EVENTS] & EV.WALL) !== 0; // the body touched something in the last step
  S[EVENTS] = 0;
  if ((flags & 8) !== 0 && S[MODE] !== FINISHED) { respawn(); S[TICK]++; return; }
  if (S[MODE] === CRASHED || S[MODE] === FINISHED) { S[TICK]++; return; }
  if (S[MODE] === HELD) { S[TICK]++; if (--S[HOLD] <= 0) { S[HOLD] = 0; S[MODE] = GROUND; } return; }

  const m = T.mass, thr = gas / 255, brk = brake / 255, steerIn = clamp(steer / 127, -1, 1), step = T.steerRate * DT;
  M[STEER] += clamp(steerIn - M[STEER], -step, step);
  copy(V0, V);
  axes(FWD, Q);
  addMul(COM, P, UP, T.comHeight);
  const speed = len(V);
  M[SPEED] = speed;
  M[STEER_TAN] = (M[STEER] * T.steerTanMax) / (1 + speed / T.steerSpeed);
  lookRound();

  // what is at work: a landing, an edge, a figure, a flight
  const kept0 = S[KEPT], phase0 = (kept0 >> 28) & 7, bounceOn = T.landBounce > 0, launchOn = T.launchTurn > 0, flyOn = T.airHands < 1 && T.flyArrow > 0;
  let launch = launchOn && (phase0 === LIP || phase0 === FIGURE) ? phase0 : 0;
  const launchKept = launch !== 0 ? kept0 : 0, flyKept = flyOn && flying(kept0) ? kept0 : 0;
  let plainLip = launch === LIP && (kept0 & 256) !== 0, flyNow = 0, figureKept = 0, lipTicks = 0; // plainLip: an edge without the mark
  if (bounceOn && launch === 0 && phase0 !== FLY) landingUnpack(kept0); else noLanding();
  const maskBefore = S[WHEELS], tagsBefore = S[TAGS], wasAir = S[MODE] === AIR, longAir = bounceOn && wasAir && M[AIRTIME] >= T.landBounceAir;
  // back: how far the car is back to its stiff self after the last touch, 0 while it lands and hops, 1 = quiet
  const back = landPhase === NONE ? 1 : landPhase === SETTLE ? smooth01((landN * DT) / most(T.landSettle, DT)) : 0;
  M[BACK] = back;
  let roadUnder = true;

  set(FORCE, 0, 0, -T.g * m); set(TORQUE, 0, 0, 0); set(NAVG, 0, 0, 0); set(LIPMOVE, 0, 0, 0);
  for (let i = 0; i < 4; i++) { M[TOUCH + i] = 0; M[COMP0 + i] = M[COMP + i]; }
  const contacts = wheels(thr, brk, maskBefore, longAir);
  S[CONTACTS] = contacts;
  if (contacts > 0) norm(NAVG, NAVG); else copy(NAVG, UP);
  if ((S[TAGS] & DRIVE) === 0 && contacts > 0) S[EVENTS] |= EV.OFF;

  // the first touch after a jump: how hard, how crooked
  if (wasAir && contacts > 0) {
    S[EVENTS] |= EV.LANDING;
    M[LAND_VN] = -dot(V0, NAVG); M[LAND_COS] = dot(UP, NAVG);
    if (M[LAND_VN] > T.landCrashSpeed) crash(3);
    else if (M[LAND_COS] < T.landTiltCos) crash(4);
    else if (M[LAND_VN] > T.landHardSpeed) { S[EVENTS] |= EV.HARD; S[HARD_LANDINGS]++; }
  }
  if (bounceOn) {
    // what each corner that comes down now will give back, with the turn of nose and lean that belong to this landing
    const kick = T.landBounce * T.landBounceGuide * DEG * landingSize();
    for (let i = 0; i < 4; i++) {
      const u = M[TOUCH + i];
      if (u <= 0) continue;
      if (landPhase === NONE || landPhase === HOP || landPhase === SETTLE) { landPhase = DOWN; landN = 0; M[OWE] = M[OWE + 1] = M[OWE + 2] = M[OWE + 3] = 0; }
      const turn = noseSwing(diceSide(1)) * T.landBounceNose * hub[3 * i] - diceSide(2) * T.landBounceLean * hub[3 * i + 1], gives = springBack(u);
      M[OWE + i] = gives > 0 ? 0.1 * Math.floor(clamp(gives * (1 + T.landBounceVar * dice(0)) + kick * turn, 0, least(0.9 * u, 3.1)) * 10) : 0;
    }
    if (landPhase === HOP && contacts > 0) { landPhase = SETTLE; landN = 0; } // a soft touch after a hop
  }

  // over the edge
  const wheelbase = hub[0] - hub[6];
  if (launch === LIP && contacts > 0) {
    lipTicks = (launchKept & 255) + 1; // still on it: no longer than going over it takes
    if ((S[TAGS] & (plainLip ? DRIVE : SPIN_LIP)) === 0 || (plainLip && (S[WHEELS] & 3) !== 0) || speed < 5 || lipTicks * DT * speed > 2 * wheelbase + 2 || lipTicks > 200) { launch = 0; plainLip = false; }
  } else if (launch === FIGURE && contacts > 0) launch = 0; // the road has the car again
  else if (launchOn && launch === 0 && S[MODE] === GROUND && ((tagsBefore | S[TAGS]) & SPIN_LIP) !== 0 && S[WHEELS] !== 15 && speed >= 5) {
    if (lipTurn(contacts > 0, SPIN_LIP)) { launch = LIP; plainLip = false; overTheEdge(true); }
  }
  if (flyOn && T.flyLip > 0 && launch === 0 && S[MODE] === GROUND && contacts > 0 && (S[WHEELS] & 3) === 0 && speed >= 8) {
    if (lipTurn(true, DRIVE)) { launch = LIP; plainLip = true; overTheEdge(false); }
  }

  // the sea: nothing of it runs for a car that is over it
  let wet = false;
  if (T.sea > 0 && tr.sea !== null) {
    seaUnpack(S[HOLD]);
    if (M[P + 2] < tr.sea + 3) { wet = inTheSea(speed); if (wet && (launch !== 0 || flyKept !== 0)) launch = 0; } // the water has the car: no figure, no flight any more
    else { M[SHARE] = 0; if (S[HOLD] !== 0) dry = Math.min(dry + 1, 255); }
    S[HOLD] = S[HOLD] === 0 && !wet ? 0 : seaPack();
  } else M[SHARE] = 0;

  // what else pushes: roads that hold, roads that push, the air, and too much weight in too tight a curve
  if (stickies >= 2) { addMul(FORCE, FORCE, NAVG, -T.stick * m); S[EVENTS] |= EV.STICKY; }
  if (boosts > 0) { subMul(A, FWD, NAVG, dot(FWD, NAVG)); norm(A, A); addMul(FORCE, FORCE, A, T.boostA * (m / 4) * boosts); S[EVENTS] |= EV.BOOST; }
  addMul(FORCE, FORCE, V, -T.drag * speed * m);
  M[GLOAD] += (M[NORMAL_SUM] / m + M[STOPLOAD] / m - M[GLOAD]) * T.gLowPass;
  if (M[GLOAD] > T.gMax * T.g && speed > 1) { addMul(FORCE, FORCE, V, (-(M[GLOAD] - T.gMax * T.g) * m) / speed); S[EVENTS] |= EV.SCRUB; }

  // how the car turns, in its own axes
  unrot(WB, Q, W); unrot(A, Q, TORQUE);
  const wx = M[WB], wy = M[WB + 1], wz = M[WB + 2], ix = I0 * wx, iy = I1 * wy, iz = I2 * wz;
  set(ALPHA, (M[A] - (wy * iz - wz * iy)) / I0, (M[A + 1] - (wz * ix - wx * iz)) / I1, (M[A + 2] - (wx * iy - wy * ix)) / I2);
  let damp = T.groundDamp;
  set(HANDS, 0, 0, 0);
  if (contacts === 0) {
    // the air. airHands is 0: the hands turn the front wheels and nothing else (1 = the older car, for the proof)
    let rollIn = -clamp(roll / 127, -1, 1), pitchIn = clamp(pitch / 127, -1, 1), yawIn = steerIn;
    if (landPhase !== NONE && T.landBounceHands > 0) {
      const k = most(landPhase === SETTLE ? back : 0, smooth01((wasAir ? M[AIRTIME] : 0) / T.landBounceHands));
      rollIn *= k; pitchIn *= k; yawIn *= k;
    }
    if (T.airHands < 1) { rollIn *= T.airHands; pitchIn *= T.airHands; yawIn *= T.airHands; set(HANDS, rollIn * T.airAccel[0], pitchIn * T.airAccel[1], yawIn * T.airAccel[2]); }
    if (launch !== 0) {
      set(ALPHA, 0, 0, 0);
      set(FIG, pitchIn * T.launchHands * T.airAccel[1], rollIn * T.launchHands * T.airAccel[0], yawIn * T.launchHands * T.airAccel[2]);
    }
    M[ALPHA] += rollIn * T.airAccel[0]; M[ALPHA + 1] += pitchIn * T.airAccel[1]; M[ALPHA + 2] += yawIn * T.airAccel[2];
    if (landPhase === HOP) {
      roadUnder = hopTurn(false);
      if (roadUnder) { add(ALPHA, ALPHA, TURN); addMul(FORCE, FORCE, ROADN, -T.landBounceDown * m * least((speed * speed) / (75 * 75), 1.5)); }
    }
    damp = T.airDamp;
  } else if (landPhase !== NONE && back < 1 && T.landCatch > 0) {
    // after a touch the car turns its nose back into its way, lightly damped: the tail swings out and back once or twice and is caught
    subMul(A, V, NAVG, dot(V, NAVG));
    const vl = len(A);
    if (vl > 10) {
      const across = -dot(A, RIGHT) / vl, far = (T.mu * T.g) / vl, want = clamp((vl * M[STEER_TAN]) / wheelbase, -far, far);
      const turn = -T.landCatch * T.landCatch * across + 0.9 * T.landCatch * (want - dot(W, NAVG));
      mul(B, NAVG, clamp(turn, -8, 8) * (1 - back)); unrot(B, Q, B); add(ALPHA, ALPHA, B);
    }
  }
  if (contacts > 0 && contacts < 3 && (landPhase === BACK_UP || landPhase === SETTLE)) {
    // on one or two wheels after a touch: the air levels the car, so it does not go on leaning on one of them
    const far = smooth01((0.9962 - dot(UP, NAVG)) / (0.9962 - 0.9703));
    if (far > 0 && hopTurn(true)) {
      M[ALPHA] += M[TURN] * far; M[ALPHA + 1] += M[TURN + 1] * far; M[ALPHA + 2] += 0;
      addMul(FORCE, FORCE, ROADN, -T.landBounceDown * m * least((speed * speed) / (75 * 75), 1.5) * far);
    }
  }
  if (plainLip && launch === LIP && contacts === 0) launch = 0; // the last wheel has left: a flight, no figure
  if (wet && contacts === 0) { // the water turns the car, slows its turning, and pulls it a little to one side while it is fast
    const q = least(M[SHARE] * 4, 1), k = 1 / (1 + (T.airDamp + T.seaCalm * q) * DT);
    M[ALPHA + 2] += ((T.seaTurn * seaTurn) / 31) * q * least(speed / 30, 1);
    for (let i = 0; i < 3; i++) M[WB + i] = (M[WB + i] + M[ALPHA + i] * DT) * k;
    noLanding();
  } else if (flyOn && launch === 0 && contacts === 0 && landPhase === NONE && !touching) {
    flyNow = flyKept !== 0 ? flyKept : flightGoal();
    planUnpack(flyNow);
    flightTurn(WB, V, Q, W); unrot(WB, Q, WB); addMul(WB, WB, HANDS, DT);
  } else if (launch !== 0 && contacts === 0) {
    const t0 = M[FIG], t1 = M[FIG + 1], t2 = M[FIG + 2]; // what the hands add
    figureAxis(FAXIS, V, FWD, RIGHT);
    figureOf(FIG, W, FAXIS, FWD);
    figureKept = launch === FIGURE ? launchKept : figureGoal();
    launch = FIGURE;
    M[FIG] += t0 * DT; M[FIG + 1] += t1 * DT; M[FIG + 2] += t2 * DT;
    figurePull(FIG, figureFlip(figureKept), figureRoll(figureKept), T.launchHold * DT);
    figureMid(E, M[FIG], FAXIS, FWD); figureTurn(WB, FIG, FAXIS, E); unrot(WB, Q, WB);
  } else if (launch === LIP) {
    // on the edge the turn stays as it is, whatever single springs push; over a marked one the car's way turns with the road
    if (!plainLip) {
      norm(A, V); subMul(B, W, UP, dot(W, UP)); cross(C, B, V);
      const along = dot(FORCE, A);
      for (let i = 0; i < 3; i++) M[FORCE + i] = M[A + i] * along + M[C + i] * m;
      mul(LIPMOVE, FORCE, (-0.5 * DT * DT) / m);
    } else if (speed < T.flyTip) addMul(WB, WB, ALPHA, DT * (1 - smooth01((speed - 0.4 * T.flyTip) / (0.6 * T.flyTip)))); // it only rolls over the edge: it tips, as its weight has it
  } else {
    const k = 1 / (1 + damp * DT);
    for (let i = 0; i < 3; i++) M[WB + i] = (M[WB + i] + M[ALPHA + i] * DT) * k;
  }
  rot(W, Q, WB);

  // it moves
  addMul(V, V, FORCE, DT / m);
  const sp2 = len(V);
  if (sp2 > T.vMax) mul(V, V, T.vMax / sp2);
  addMul(P, P, V, DT);
  if (launch === LIP) add(P, P, LIPMOVE);
  turnQ(Q, W, 0.5 * DT);
  if (launch === FIGURE) { rotXYZ(E, Q, 1, 0, 0); figureTurn(W, FIG, FAXIS, E); } // the roll goes on about the car's axis where it is now
  M[SPIN_STEP] = len(W) * DT;

  stops(contacts, launch === LIP && !plainLip, plainLip, wasAir);
  level(contacts, launch, back);
  bodyAxes();
  body(contacts, speed);
  outOfTheRoad(contacts, launch, launchOn, flyOn);

  // the books: jumps, turns, walls, loops
  if (S[MODE] !== CRASHED) {
    if (contacts === 0) {
      if (!wasAir) { M[TAKEOFF_Z] = M[P + 2]; M[AIRTIME] = 0; M[FLIPACC] = 0; M[APEX] = 0; S[EVENTS] |= EV.TAKEOFF; }
      S[MODE] = AIR;
      M[AIRTIME] += DT; M[TOTAL_AIR] += DT;
      M[APEX] = most(M[APEX], M[P + 2] - M[TAKEOFF_Z]);
      M[FLIPACC] += Math.sqrt(M[WB] * M[WB] + M[WB + 1] * M[WB + 1]) * DT;
    } else {
      if (wasAir && M[AIRTIME] > 0.3) { S[FLIPS] += Math.floor(M[FLIPACC] / TWO_PI + 0.15); M[MAX_APEX] = most(M[MAX_APEX], M[APEX]); }
      S[MODE] = GROUND;
      if (M[U2 + 2] < 0.5) M[WALLTIME] += DT;
      if (M[U2 + 2] < -0.3) M[LOOPTIME] += DT;
    }
  }
  if (bounceOn) { landingNext(contacts, roadUnder); S[KEPT] = landingPack(); }
  if (launchOn) {
    if (S[MODE] === CRASHED || (bodyTouch && launch === FIGURE)) launch = 0;
    if (launch !== 0) S[KEPT] = launch === FIGURE ? figureKept : (LIP << 28) | (plainLip ? 256 : 0) | lipTicks;
    else if (!bounceOn) S[KEPT] = 0;
  }
  if (flyNow !== 0 && S[MODE] === AIR && launch === 0 && landPhase === NONE) S[KEPT] = flyNow;
  S[TICK]++;

  // where it is, and whether it is over
  const bd = whereOnCourse();
  if (T.sea > 0 && tr.sea !== null) { if (lain * DT >= T.seaLost || M[P + 2] < tr.sea - 60) crash(6); } // the sea has it for good
  else if (M[P + 2] < tr.killZ) crash(6);
  const places = tr.places, next = S[PLACE] + 1;
  if (next < places.length && bd < places[next].radius * places[next].radius && M[PROGRESS] >= places[next].s) { S[PLACE]++; S[EVENTS] |= EV.PLACE; }
  if (S[MODE] !== CRASHED && S[PLACE] + 1 >= places.length && bd < tr.finish.radius * tr.finish.radius && M[PROGRESS] >= tr.finish.s && S[FINISH_TICK] < 0 && !(tr.goesOn && tr.target)) { // where there is a ring in the sea, the splash is the end
    if (!tr.goesOn) S[MODE] = FINISHED;
    S[FINISH_TICK] = S[TICK]; S[EVENTS] |= EV.FINISH;
  }
  if (S[MODE] === GROUND || S[MODE] === AIR) stuck(contacts, gas);
  sub(A, V, V0); mul(A, A, 1 / DT); M[A + 2] += T.g;
  M[ACCEL_G] = len(A) / T.g; // what one feels in the seat
}

// The four wheels: a ray each from the top of its travel down through the hub; spring, rubber, dampers, and what the tyre does with it.
function wheels(thr, brk, maskBefore, longAir) {
  const m = T.mass, quarter = m / 4, back = M[BACK], steerTan = M[STEER_TAN], stickyOn = M[SPEED] >= T.stickyMinSpeed;
  let contacts = 0, normalSum = 0;
  boosts = 0; stickies = 0; killHit = false;
  S[WHEELS] = 0; S[TAGS] = 0;
  const fx = M[FWD], fy = M[FWD + 1], fz = M[FWD + 2], rx = M[RIGHT], ry = M[RIGHT + 1], rz = M[RIGHT + 2], ux = M[UP], uy = M[UP + 1], uz = M[UP + 2];
  const vx = M[V], vy = M[V + 1], vz = M[V + 2], wx = M[W], wy = M[W + 1], wz = M[W + 2], cx = M[COM], cy = M[COM + 1], cz = M[COM + 2];
  for (let i = 0; i < 4; i++) {
    const h = HIT + 8 * i, hx = hub[3 * i], hy = hub[3 * i + 1], hz = hub[3 * i + 2], full = tUp[i] + T.travelDown, L = full + wheelR[i];
    const ox = M[P] + (fx * hx + rx * hy + ux * hz) + ux * tUp[i], oy = M[P + 1] + (fy * hx + ry * hy + uy * hz) + uy * tUp[i], oz = M[P + 2] + (fz * hx + rz * hy + uz * hz) + uz * tUp[i];
    // the speed of the top of the travel; the ray looks as far ahead as it comes down in this step
    let ex = ox - cx, ey = oy - cy, ez = oz - cz;
    const tx = vx + (wy * ez - wz * ey), ty = vy + (wz * ex - wx * ez), tz = vz + (wx * ey - wy * ex), down = -(tx * ux + ty * uy + tz * uz), ahead = down > 0 ? down * DT : 0;
    M[RO] = ox; M[RO + 1] = oy; M[RO + 2] = oz; M[RD] = ux * -1; M[RD + 1] = uy * -1; M[RD + 2] = uz * -1; M[RT] = ahead > 0 ? L + ahead : L;
    let hit = ray(h, true, false);
    const nx = M[h + 4], ny = M[h + 5], nz = M[h + 6], un = ux * nx + uy * ny + uz * nz;
    if (hit && un < T.wheelMinCos) hit = false; // a kerb's side, a wall: the body's business
    has[i] = hit ? 1 : 0;
    M[OUT_SLIP + i] = 0; M[OUT_LOAD + i] = 0;
    if (!hit) { M[COMP + i] = 0; continue; }
    let comp = L - M[h], inFrac = 1;
    if (comp < 0) { inFrac = 1 + comp / ahead; comp = 0; } // the ground is reached during this step
    const rate = -(tx * nx + ty * ny + tz * nz) / most(un, T.bumpMinCos), tag = M[h + 7] | 0;
    M[COMP + i] = comp;
    contacts++; S[WHEELS] |= 1 << i; S[TAGS] |= tag;
    if ((tag & KILL) !== 0) killHit = true;
    if ((tag & BOOST) !== 0) boosts++;
    M[NAVG] += nx; M[NAVG + 1] += ny; M[NAVG + 2] += nz;
    // the point where it touches: its arm from the middle of the mass, its speed
    const px = M[h + 1], py = M[h + 2], pz = M[h + 3];
    ex = px - cx; ey = py - cy; ez = pz - cz;
    const sx = vx + (wy * ez - wz * ey), sy = vy + (wz * ex - wx * ez), sz = vz + (wx * ey - wy * ex), into = -(sx * nx + sy * ny + sz * nz);
    let touch = 0;
    if ((maskBefore & (1 << i)) === 0 && (longAir || landPhase === DOWN || landPhase === BACK_UP) && un > 0.92 && into > T.landBounceMin) touch = M[TOUCH + i] = into;
    const sticky = (tag & STICKY) !== 0 && stickyOn;
    if (sticky) stickies++;
    // spring, rubber, dampers
    const cc = least(comp, full);
    let fn = T.spring * cc, x = cc - (full - T.bumpLen);
    if (x > 0) fn += (T.bumpRate * x * x) / T.bumpLen; else x = 0;
    const spring = fn;
    let rateOf = rate < 0 ? T.damperRebound : T.damper;
    if ((landPhase === SETTLE || landPhase === BACK_UP) && rate < 0) rateOf = T.landBounceDamp + (rateOf - T.landBounceDamp) * back; // weaker, so one sees it work
    fn += rateOf * rate;
    if (x > 0) fn += T.bumpDamp * (x / T.bumpLen) * rate;
    if (rate > 0) fn += least(T.damperQuad * rate * rate, (quarter * rate) / DT);
    if (fn > spring) {
      // the dampers never do more than stop the point where it touches within the step
      M[RC] = ex; M[RC + 1] = ey; M[RC + 2] = ez;
      M[RCN] = ey * nz - ez * ny; M[RCN + 1] = ez * nx - ex * nz; M[RCN + 2] = ex * ny - ey * nx;
      give(RC, RCN, h + 4);
      const cap = into > 0 ? into / (M[KK] * DT) : 0;
      if (fn - spring > cap) fn = spring + cap;
    }
    if (inFrac < 1) fn *= inFrac;
    fn = fn < 0 ? 0 : fn;
    normalSum += fn;
    let gx = nx * fn, gy = ny * fn, gz = nz * fn;
    M[FORCE] += gx; M[FORCE + 1] += gy; M[FORCE + 2] += gz;
    M[TORQUE] += ey * gz - ez * gy; M[TORQUE + 1] += ez * gx - ex * gz; M[TORQUE + 2] += ex * gy - ey * gx;
    // the tyre: where it points on the road (a), its side (b)
    let ax = fx, ay = fy, az = fz, k = 1;
    if (i < 2) {
      ax = fx + rx * steerTan; ay = fy + ry * steerTan; az = fz + rz * steerTan;
      k = 1 / Math.sqrt(ax * ax + ay * ay + az * az); ax *= k; ay *= k; az *= k;
    }
    k = ax * nx + ay * ny + az * nz;
    ax -= nx * k; ay -= ny * k; az -= nz * k;
    k = 1 / Math.sqrt(ax * ax + ay * ay + az * az); ax *= k; ay *= k; az *= k;
    const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
    const along = sx * ax + sy * ay + sz * az, across = sx * bx + sy * by + sz * bz;
    const load = fn + M[STOPLOAD] * 0.25 + (sticky ? T.stick * quarter : 0);
    const drive = thr * least(T.driveA0, T.drivePow / most(abs(along), 5)) * quarter;
    const resist = least((brk * T.brakeA + T.rolling) * quarter, (abs(along) * quarter) / DT);
    let fl = drive - (along > 0 ? resist : along < 0 ? -resist : 0), side = T.latStiff;
    if (landPhase !== NONE || touch > 0) {
      const lack = landPhase === NONE ? 1 : 1 - back; // at a touch the tyres have not caught the car yet, the front ones least
      side *= 1 - T.landSlide * lack;
      if (i < 2) side *= 1 - T.landSwing * lack;
    }
    if (touch > 0) { // the wheel spins up on the road and takes a little speed
      const y = smooth01((touch - T.landBounceMin) / most(T.landBounceFull - T.landBounceMin, 1e-6));
      fl -= ((least(T.landScrub * y, abs(along)) * quarter) / DT) * (along < 0 ? -1 : 1);
    }
    let fs = clamp(-across * side, (-abs(across) * quarter) / DT, (abs(across) * quarter) / DT);
    const lim = T.mu * load, want = Math.sqrt(fl * fl + fs * fs);
    if (want > lim && want > 0) { fl *= lim / want; fs *= lim / want; }
    M[OUT_SLIP + i] = lim > 0 ? least(want / lim, 4) : 0; M[OUT_LOAD + i] = load / (quarter * T.g);
    gx = ax * fl + bx * fs; gy = ay * fl + by * fs; gz = az * fl + bz * fs;
    M[FORCE] += gx; M[FORCE + 1] += gy; M[FORCE + 2] += gz;
    ex = px + nx * T.forceHeight - cx; ey = py + ny * T.forceHeight - cy; ez = pz + nz * T.forceHeight - cz;
    M[TORQUE] += ey * gz - ez * gy; M[TORQUE + 1] += ez * gx - ex * gz; M[TORQUE + 2] += ex * gy - ey * gx;
    const turned = M[ROLL + i] + (along / wheelR[i]) * DT;
    M[ROLL + i] = turned - TWO_PI * Math.floor(turned / TWO_PI);
  }
  M[NORMAL_SUM] = normalSum;
  return contacts;
}

// The stops: no wheel sinks through the road found in this step. In a landing every corner stands for itself and is lifted until it leaves the
// road with the speed it owes; otherwise the car as a whole keeps its speed along a curve and loses what goes into the road at a real blow.
function hubPlace(o, i) { // the top of the travel of wheel i, with the axes at F2
  const hx = hub[3 * i], hy = hub[3 * i + 1], hz = hub[3 * i + 2] + tUp[i];
  for (let a = 0; a < 3; a++) M[o + a] = M[P + a] + (M[F2 + a] * hx + M[R2 + a] * hy + M[U2 + a] * hz);
}
function stops(contacts, marked, plain, wasAir) { // marked, plain: it goes over an edge
  const m = T.mass;
  axes(F2, Q);
  let pen = 0, stopLoad = 0;
  for (let i = 0; i < 4; i++) {
    M[PEN_AT + i] = -1;
    if (has[i] === 0) continue;
    const h = HIT + 8 * i, den = dot(U2, h + 4);
    if (den < T.bumpMinCos) continue;
    hubPlace(A, i); sub(A, A, h + 1);
    const deep = wheelR[i] - dot(A, h + 4) / den;
    M[PEN_AT + i] = deep;
    pen = most(pen, deep);
  }
  if (landPhase !== NONE && landPhase !== HOP) stopLoad = corners(contacts, pen, wasAir);
  else if (marked) { if (pen > 0) addMul(P, P, NAVG, pen); }
  else if (pen > 0) {
    addMul(P, P, NAVG, pen);
    const vn = dot(V, NAVG);
    if (vn < 0) {
      const sp0 = len(V);
      if (-vn > T.crashSpeed) crash(wasAir ? 3 : 10);
      subMul(A, V, NAVG, vn);
      let blow = false;
      if (-vn < T.grazeFrac * sp0) { norm(A, A); mul(A, A, sp0); } else blow = true; // a curve turns the car; only a blow brakes it
      copy(V, A);
      stopLoad = (m * -vn) / DT;
      S[EVENTS] |= EV.STOP;
      if (blow && !plain) { mul(B, NAVG, dot(W, NAVG)); sub(C, W, B); addMul(W, B, C, T.bumpSpinKeep); }
    }
  }
  M[PEN] = pen;
  M[STOPLOAD] = least(stopLoad, T.stopLoadMaxG * m * T.g);
}
function corners(contacts, pen, wasAir) {
  const m = T.mass, quarter = m / 4;
  if (pen > 0) addMul(P, P, NAVG, pen);
  const vnBefore = dot(V, NAVG);
  if (pen > 0 && -vnBefore > T.crashSpeed) crash(wasAir ? 3 : 10);
  const spBefore = len(V);
  addMul(COM2, P, U2, T.comHeight);
  let gives = false;
  for (let i = 0; i < 4; i++) {
    M[PUSHES + i] = 0; on[i] = 0;
    if (has[i] === 0) { M[OWE + i] = 0; continue; }
    const h = HIT + 8 * i, rc = RCL + 3 * i;
    sub(rc, h + 1, COM2); cross(RCN, rc, h + 4);
    give(rc, RCN, h + 4); copy(IRNL + 3 * i, IRN); M[KL + i] = M[KK];
    const vc = speedAt(rc, h + 4), owe = M[OWE + i];
    let isOn = M[PEN_AT + i] > 0;
    M[AIM + i] = 0;
    if (owe > 0 && (isOn || vc >= 0)) {
      isOn = true; gives = true;
      const full = tUp[i] + T.travelDown, sunk = least(M[COMP + i], full), rub = most(sunk - (full - T.bumpLen), 0);
      const held = (T.spring * sunk * sunk + (rub > 0 ? (T.bumpRate * rub * rub * rub) / (1.5 * T.bumpLen) : 0)) / quarter; // spring and rubber give this by themselves
      let aim = Math.sqrt(most(owe * owe - held, 0));
      if (T.landBounceRise > 0) aim = least(aim, vc < -0.05 ? 0 : most(vc, 0) + T.landBounceRise * DT); // first it stops, then it is lifted
      M[AIM + i] = aim;
    }
    on[i] = isOn ? 1 : 0;
  }
  for (let pass = 0; pass < 8; pass++) for (let i = 0; i < 4; i++) {
    if (on[i] === 0) continue;
    const n = HIT + 8 * i + 4, j = most((M[AIM + i] - speedAt(RCL + 3 * i, n)) / M[KL + i], -M[PUSHES + i]); // the road only pushes
    M[PUSHES + i] += j;
    addMul(V, V, n, j / m); addMul(W, W, IRNL + 3 * i, j);
  }
  notTooFast();
  if (T.landBounceCap > 0 && landPhase === BACK_UP && contacts > 0) {
    const rise = dot(V, NAVG) - T.landBounceCap * M[LAND_VN];
    if (rise > 0) subMul(V, V, NAVG, rise); // it never springs back faster than it came
  }
  const sum = M[PUSHES] + M[PUSHES + 1] + M[PUSHES + 2] + M[PUSHES + 3];
  let stopLoad = 0;
  if (sum > 0) {
    stopLoad = sum / DT;
    if (vnBefore < 0 && pen > 0) S[EVENTS] |= EV.STOP;
    const sp1 = len(V);
    if (landPhase === SETTLE && -vnBefore < T.grazeFrac * spBefore && sp1 > 1) mul(V, V, spBefore / sp1);
  }
  if (gives && landPhase === DOWN) { // the first corner springs back: the tail steps out a little to one side
    addMul(W, W, NAVG, diceSide(3) * T.landBounceYaw * T.landBounce * T.landBounceGuide * DEG * landingSize());
    landPhase = BACK_UP; landN = 0;
  }
  return stopLoad;
}
function notTooFast() { // no corner spins the car up faster than it may turn in a step
  const w1 = len(W), far = most((0.8 * T.rotTickMax) / DT, M[SPIN_STEP] / DT);
  if (w1 > far) mul(W, W, far / w1);
}
// On three or four wheels, or on its stops, the car's up is drawn to the road's: this holds it in loops and on walls.
function level(contacts, launch, back) {
  M[ALIGN_CHORD] = 0;
  let k = 1;
  if (landPhase !== NONE) k = most(back, smooth01((0.9962 - dot(U2, NAVG)) / (0.9962 - 0.9703)));
  if (!((contacts >= 3 || M[PEN] > 0) && k > 0 && launch !== LIP)) return;
  if (landPhase === NONE) add(A, U2, NAVG); else { const k2 = 2 - k; for (let i = 0; i < 3; i++) M[A + i] = M[U2 + i] * k2 + M[NAVG + i] * k; }
  norm(A, A);
  const cap = least(T.alignMaxRate * DT * k, most(T.rotTickMax - M[SPIN_STEP], 0));
  sub(B, A, U2);
  const cl = len(B);
  if (cl > cap) { addMul(A, U2, B, cap / cl); norm(A, A); S[EVENTS] |= EV.ALIGN; }
  sub(B, A, U2); M[ALIGN_CHORD] = len(B);
  cross(C, U2, A);
  setQ(Q2, 1 + dot(U2, A), M[C], M[C + 1], M[C + 2]);
  const aw = M[Q2], ax = M[Q2 + 1], ay = M[Q2 + 2], az = M[Q2 + 3], w = M[Q], x = M[Q + 1], y = M[Q + 2], z = M[Q + 3];
  setQ(Q, aw * w - ax * x - ay * y - az * z, aw * x + ax * w + ay * z - az * y, aw * y - ax * z + ay * w + az * x, aw * z + ax * y - ay * x + az * w);
  mul(B, NAVG, dot(W, NAVG)); sub(C, W, B); add(W, B, C);
}

// The body against everything: its floor, nose and tail edge, nine points of the body, its outline against walls.
function body(contacts, speed) {
  M[IMPACT_VN] = 0; M[PUSH_LEFT] = T.probePushRotMax;
  bodyTouch = false; bodyRest = false; bodyAhead = false; wallActed = false;
  if (nearN > 0) {
    if (T.floorProbeZ > 0) floor();
    if (landPhase !== NONE) lipAndTail();
    points(contacts, speed);
    walls(contacts);
  }
  if (bodyTouch && S[MODE] !== CRASHED) { M[SCRAPE_TIME] += DT; if ((S[EVENTS] & EV.SCRAPE) !== 0) S[SCRAPES]++; }
  if (killHit) crash(5);
}
function hitNote() { bodyTouch = true; S[EVENTS] |= EV.WALL; if ((M[HX + 7] & KILL) !== 0) killHit = true; copy(N, HX + 4); sub(RC, TIP, COM2); }
function bodyPoint(o, x, y, z) { for (let i = 0; i < 3; i++) M[o + i] = M[P + i] + (M[F2 + i] * x + M[R2 + i] * y + M[U2 + i] * z); }
function floor() { // 28 columns between the wheels: a kerb that passes under the car pushes it up
  const xF = least(hub[0], hub[3]), xR = most(hub[6], hub[9]), tall = T.comHeight - T.floorProbeZ;
  let ya = 1e300;
  for (let i = 0; i < 4; i++) ya = least(ya, abs(hub[3 * i + 1]) - 0.5 * tyreW[i]);
  set(LO, xR - 0.001, -ya - 0.001, T.floorProbeZ - 0.001); set(HI, xF + 0.001, ya + 0.001, T.comHeight + 0.001);
  if (!anyInBox(F2)) return;
  for (let ix = 0; ix < 7; ix++) for (let iy = 0; iy < 4; iy++) {
    bodyPoint(RO, xR + (xF - xR) * (ix / 6), -ya + 2 * ya * (iy / 3), T.comHeight);
    mul(RD, U2, -1); M[RT] = tall;
    if (!ray(HX, false, false)) continue;
    const dn = dot(HX + 4, RD);
    if (-dn <= 0.5) continue;
    const depth = (tall - M[HX]) * -dn;
    if (depth <= 1e-4) continue;
    addMul(TIP, RO, RD, tall);
    hitNote();
    cross(RCN, RC, N); give(RC, RCN, N);
    pushOut(depth, false);
  }
}
function lipAndTail() { // nose and tail hang a metre beyond the wheels: in a landing the road pushes them out, gently
  let pushed = false;
  for (let k = 0; k < 4; k++) {
    const at = k < 2 ? 0 : 3, lx = landLip[at], ly = (k & 1) !== 0 ? landLip[at + 1] : -landLip[at + 1], tall = T.comHeight - landLip[at + 2];
    for (let i = 0; i < 3; i++) { M[RC + i] = M[F2 + i] * lx + M[R2 + i] * ly + M[U2 + i] * -tall; M[RO + i] = M[COM2 + i] + M[RC + i] + M[U2 + i] * tall; }
    mul(RD, U2, -1); M[RT] = tall + 0.2;
    if (!ray(HX, false, false) || dot(HX + 4, U2) <= 0.5) continue;
    const depth = (tall - M[HX]) * dot(HX + 4, U2), dvn = least(((depth > 0 ? 0.3 : 1) * depth) / DT, 1) - speedAt(RC, HX + 4);
    if (dvn <= 0) continue;
    cross(RCN, RC, HX + 4); give(RC, RCN, HX + 4);
    const j = dvn / M[KK];
    addMul(V, V, HX + 4, j / T.mass); addMul(W, W, IRN, j);
    subMul(A, V, HX + 4, dot(V, HX + 4));
    subMul(V, V, A, least((T.scrapeFriction * j) / T.mass / most(len(A), 1e-6), 1));
    pushed = true;
  }
  if (pushed) notTooFast();
}
function points(contacts, speed) {
  for (let k = 0; k < 9; k++) {
    bodyPoint(TIP, probe[3 * k], probe[3 * k + 1], probe[3 * k + 2]);
    sub(RD, TIP, COM2);
    const l = len(RD), side = k === 3 || k === 4;
    mul(RD, RD, 1 / l); copy(RO, COM2);
    M[RT] = side ? T.probeSideReach : l + T.stuckRestReach;
    if (!ray(HX, false, false)) continue;
    const t = M[HX], facing = dot(HX + 4, RD) < 0;
    if (t > l - 1e-4 || (side && t >= l - 1e-4)) { // near something, not in it
      if (facing && (!side || t < l + T.stuckRestReach)) { bodyRest = true; if (dot(HX + 4, F2) < 0) bodyAhead = true; }
      if (side && speed > T.nearMissSpeed) { M[NEAR_MISS] += DT; S[EVENTS] |= EV.NEAR; }
      continue;
    }
    if (!facing) continue;
    if (dot(HX + 4, F2) < 0) bodyAhead = true;
    hitNote();
    cross(RCN, RC, N);
    if (contacts >= 2 && abs(dot(N, NAVG)) < T.probeWallCos) mul(RCN, NAVG, dot(RCN, NAVG)); // a wall turns a driving car along it, it does not trip it over
    give(RC, RCN, N);
    pushOut(l - t, k === 0 || k >= 5);
  }
}
function walls(contacts) { // twelve points on the outline and the outer faces of the front tyres; they know only walls, never a floor
  if (contacts < 2) for (let i = 0; i < 3; i++) M[FREF + i] = tr.path[FRAME * S[PATH_I] + 7 + i]; else copy(FREF, NAVG);
  const sl = Math.sqrt(1 + M[STEER_TAN] * M[STEER_TAN]), cx = 1 / sl, cy = M[STEER_TAN] / sl;
  for (let i = 0; i < 36; i++) M[PC + i] = wallProbe[i];
  for (let j = 0; j < 4; j++) {
    const w = j >> 1, e = (j & 1) !== 0 ? -1 : 1, side = hub[3 * w + 1] < 0 ? -1 : 1, half = 0.5 * tyreW[w];
    set(PC + 36 + 3 * j, hub[3 * w] + e * wheelR[w] * cx - side * half * cy, hub[3 * w + 1] + e * wheelR[w] * cy + side * half * cx, hub[3 * w + 2]);
  }
  sub(A, COM2, P);
  for (let a = 0; a < 3; a++) {
    let l = dot(A, F2 + 3 * a), g = l;
    for (let k = 0; k < 16; k++) { const x = M[PC + 3 * k + a]; if (x < l) l = x; if (x > g) g = x; }
    M[LO + a] = l - 0.001; M[HI + a] = g + 0.001;
  }
  if (!anyInBox(F2)) return;
  let deepest = 0;
  for (let k = 0; k < 16; k++) {
    bodyPoint(TIP, M[PC + 3 * k], M[PC + 3 * k + 1], M[PC + 3 * k + 2]);
    sub(RD, TIP, COM2);
    const l = len(RD);
    mul(RD, RD, 1 / l); copy(RO, COM2); M[RT] = l;
    if (!ray(HX, false, false)) continue;
    const dn = dot(HX + 4, RD);
    if (dn >= 0 || abs(dot(HX + 4, U2)) >= T.wallProbeCos || abs(dot(HX + 4, FREF)) >= T.wallProbeCos) continue;
    const depth = (l - M[HX]) * -dn;
    if (depth <= 1e-4) continue;
    wallActed = true;
    if (depth > deepest) { deepest = depth; copy(D, HX + 1); copy(E, HX + 4); }
    if (dot(HX + 4, F2) < 0) bodyAhead = true;
    hitNote();
    cross(B, RC, N); mul(RCN, FREF, dot(B, FREF)); // it turns the car only about the floor's up
    give(RC, RCN, N);
    if (M[KK] < 1 / T.mass) M[KK] = 1 / T.mass;
    pushOut(depth, false);
  }
  if (wallActed) alongTheWall(deepest);
}
function alongTheWall(deepest) { // along a wall the car may turn as fast as the wall and the road do, not faster: it slides along and is not thrown back
  let low = -T.wallSpinMax, high = T.wallSpinMax;
  const path = tr.path, n = path.length / FRAME, i0 = S[PATH_I] + 1 < n ? S[PATH_I] : n - 2, a = FRAME * i0, b = a + FRAME;
  const ds = path[b] - path[a], ax = path[a + 4], ay = path[a + 5], az = path[a + 6], bx = path[b + 4], by = path[b + 5], bz = path[b + 6];
  const dx = path[b + 1] - path[a + 1], dy = path[b + 2] - path[a + 2], dz = path[b + 3] - path[a + 3];
  if (ds > 1e-6 && ax * bx + ay * by + az * bz > 0.99 && dx * dx + dy * dy + dz * dz <= 4 * ds * ds) {
    const turn = (ay * bz - az * by) * M[FREF] + (az * bx - ax * bz) * M[FREF + 1] + (ax * by - ay * bx) * M[FREF + 2];
    let road = ((M[V] * ax + M[V + 1] * ay + M[V + 2] * az) * turn) / ds;
    if (T.wallSpinFace > 0 && abs(road) > T.wallSpinMax) {
      const face = deepest > 0 ? T.wallSpinFace * faceTurn() : 0;
      if (road * face <= 0) road = 0; else if (abs(face) < abs(road)) road = face;
    }
    low = least(low, road); high = most(high, road);
  }
  const wy = dot(W, FREF);
  if (wy > high) subMul(W, W, FREF, wy - high); else if (wy < low) subMul(W, W, FREF, wy - low);
}
function faceTurn() { // how fast (rad/s) the wall touched at D (normal E) turns under a car that goes along it: three rays, 2 m apart
  subMul(A, E, FREF, dot(E, FREF));
  const nl = len(A);
  if (!(nl > 1e-6)) return 0;
  mul(A, A, 1 / nl); cross(B, FREF, A);
  let vt = dot(V, B);
  if (vt < 0) { mul(B, B, -1); vt = -vt; }
  mul(RD, A, -1); M[RT] = 1.5;
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 3; i++) M[RO + i] = M[D + i] + M[A + i] * 0.5 + M[B + i] * ((k - 1) * 2);
    if (!ray(HX, false, true)) return 0;
    if (dot(HX + 4, RD) >= 0 || abs(dot(HX + 4, U2)) >= T.wallProbeCos || abs(dot(HX + 4, FREF)) >= T.wallProbeCos) return 0;
    const q = PC + 3 * k;
    addMul(q, RO, RD, M[HX]); subMul(q, q, FREF, dot(q, FREF));
  }
  sub(PC + 9, PC + 3, PC); sub(PC + 12, PC + 6, PC + 3);
  const la = len(PC + 9), lb = len(PC + 12);
  if (!(la > 1e-6 && lb > 1e-6) || dot(PC + 9, PC + 12) <= 0) return 0;
  cross(PC + 15, PC + 9, PC + 12);
  return vt * (dot(PC + 15, FREF) / (la * lb) / (0.5 * (la + lb)));
}

// The end of the step: no tyre ends it inside the road; then where the wheels are drawn.
function freshRays() {
  axes(F2, Q);
  for (let i = 0; i < 4; i++) {
    hubPlace(RO, i); mul(RD, U2, -1);
    M[RT] = tUp[i] + T.travelDown + wheelR[i];
    fresh[i] = ray(FRESH + 8 * i, true, false) ? 1 : 0;
  }
}
function outOfTheRoad(contacts, launch, launchOn, flyOn) {
  if (contacts > 0) {
    axes(F2, Q);
    let push = 0;
    for (let i = 0; i < 4; i++) {
      if (has[i] === 0) continue;
      const h = HIT + 8 * i, den = dot(U2, h + 4), nn = dot(NAVG, h + 4);
      if (den < T.bumpMinCos || nn < 0.1) continue;
      hubPlace(A, i); sub(A, A, h + 1);
      const deep = wheelR[i] - dot(A, h + 4) / den;
      if (deep > 0) push = most(push, (deep * den) / nn);
    }
    if (push > 0) addMul(P, P, NAVG, push);
  }
  freshRays();
  if (contacts > 0) { // on a curved road the ground rises within the step: once more against the road as it is now
    set(N, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const h = FRESH + 8 * i;
      on[i] = 0;
      if (has[i] === 0 || fresh[i] === 0 || M[h] > wheelR[i]) continue;
      if (dot(U2, h + 4) >= T.bumpMinCos) { on[i] = 1; add(N, N, h + 4); }
    }
    const l = len(N);
    if (l > 1e-9) {
      mul(N, N, 1 / l);
      let push = 0;
      for (let i = 0; i < 4; i++) {
        const h = FRESH + 8 * i;
        if (on[i] === 0) continue;
        const nn = dot(N, h + 4), deep = wheelR[i] - M[h];
        if (nn >= 0.1 && deep > 0) push = most(push, (deep * dot(U2, h + 4)) / nn);
      }
      if (push > 0) { addMul(P, P, N, push); freshRays(); }
    }
  }
  // drawing: each tyre, a cylinder, lies against the road it finds; a hanging wheel swings down in a few steps
  const st = (M[STEER] * T.steerTanMax) / (1 + len(V) / T.steerSpeed);
  addMul(A, F2, R2, st); norm(A, A); cross(B, U2, A); norm(B, B); // the front axle
  for (let i = 0; i < 4; i++) {
    const full = tUp[i] + T.travelDown, r = wheelR[i], w = tyreW[i];
    let c = 0, h = FRESH + 8 * i, hit = fresh[i] === 1;
    if (!hit) {
      hubPlace(RO, i); mul(RD, U2, -1);
      M[RT] = full + Math.sqrt(r * r + 0.25 * w * w) / 0.9;
      h = HX; hit = ray(HX, true, false);
    }
    if (hit) {
      const den = dot(U2, h + 4);
      if (den >= T.wheelMinCos) { const na = dot(h + 4, i < 2 ? B : R2); c = full - M[h] + (r * Math.sqrt(most(0, 1 - na * na)) + 0.5 * w * abs(na)) / den; }
    } else if (launch !== 0 || (launchOn && has[i] === 1 && (M[HIT + 8 * i + 7] & SPIN_LIP) !== 0) || (flyOn && M[COMP0 + i] > 0)) c = most(c, M[COMP0 + i] - 1.5 * DT);
    M[COMP + i] = clamp(c, 0, full);
  }
}

function landingNext(contacts, roadUnder) { // the landing's next step
  if (S[MODE] === CRASHED) { landPhase = NONE; return; }
  if (landPhase === NONE) return;
  landN = Math.min(landN + 1, 255);
  if (contacts === 0 && landPhase !== HOP) {
    // it leaves the road: it will swing on the way the road has turned it, how far is the dice's
    unrot(A, Q, W); rotXYZ(B, Q, 1, 0, 0); rotXYZ(C, Q, 0, 1, 0);
    const g = least(T.landBounce, 1.5) * DEG * landingSize(), d0 = diceSide(1), d1 = diceSide(2), d2 = diceSide(3);
    const slip = -dot(V, C) / most(dot(V, B), 10), wx = M[A], wy = M[A + 1];
    M[GOAL] = noseSwing((abs(wy) > 0.03 ? -wy : d0) < 0 ? -abs(d0) : abs(d0)) * T.landBounceNose * g;
    M[GOAL + 1] = abs(d1) * T.landBounceLean * g * ((abs(wx) > 0.03 ? -wx : d1) < 0 ? -1 : 1);
    M[GOAL + 2] = abs(d2) * T.landBounceYaw * g * ((abs(slip) > 0.03 ? slip : d2) < 0 ? -1 : 1);
    landPhase = HOP; landN = 0;
  } else if (landPhase === HOP && (landN >= 250 || (!roadUnder && landN >= 12))) landPhase = NONE; // no road under it any more: a jump, not a hop
  else if ((landPhase === DOWN && landN > 40) || (landPhase === BACK_UP && landN > (contacts === 4 ? 12 : 40))) { landPhase = SETTLE; landN = 0; }
  else if (landPhase === SETTLE && landN * DT >= T.landSettle) landPhase = NONE;
  if (landPhase !== DOWN && landPhase !== BACK_UP) M[OWE] = M[OWE + 1] = M[OWE + 2] = M[OWE + 3] = 0;
}
function stuck(contacts, gas) { // two seconds on its roof, on its side, or pushing against something: over
  const k = FRAME * S[PATH_I] + 4, along = M[V] * tr.path[k] + M[V + 1] * tr.path[k + 1] + M[V + 2] * tr.path[k + 2], touch = bodyTouch || bodyRest;
  const pinned = touch && bodyAhead && (gas > 0 || boosts > 0) && along < T.stuckPinnedSpeed;
  const tilted = contacts > 0 && contacts < 3 && dot(U2, NAVG) < T.stuckTiltCos && along < T.stuckTiltSpeed;
  if ((touch && contacts < 3) || pinned || tilted || (contacts > 0 && len(V) < 0.5 && M[NAVG + 2] < 0.3)) {
    S[STUCK]++;
    if (S[STUCK] >= T.stuckTicks) crash(9);
  } else if (contacts >= 3) S[STUCK] = 0;
}

// the course t, and the car at its start
export function begin(t) {
  tr = t;
  if (t.numbers) Object.assign(T, t.numbers); // the numbers this course was laid with, where they are others than today's
  if (!t.box) boxTree(t);
  shuffleDice();
  M.fill(0); S.fill(0);
  putAtGate(t.start);
  M[PROGRESS] = 0; S[PLACE] = -1; S[FINISH_TICK] = -1;
}

// ------------------------------------------------------------------------------------------------------------------- the course as a file
// "EDC1", the length of the head, the head (JSON), then rows of whole numbers. A road is the same thing over and over, a little further on: so
// every number is guessed from the row before, the row before that and its left neighbour, and only what the guess is off by is written, mostly
// one byte or nothing. rows() reads n numbers: blocks of [how many, how long a row is], in them zigzag numbers of 7 bits a byte; a 0 is
// followed by how many more zeros come.
let bytes = null, at = 0;
function number() { let x = 0, k = 1, b; do { b = bytes[at++]; x += (b & 127) * k; k *= 128; } while (b > 127); return x; }
function rows(n) {
  const x = new Int32Array(n);
  let i = 0, zeros = 0;
  while (i < n) {
    const end = i + number(), r = number();
    zeros = 0;
    for (; i < end; i++) {
      const a = i >= r ? x[i - r] : 0, b = i >= 2 * r ? x[i - 2 * r] : a, c = i > 0 ? x[i - 1] : 0, d = i > r ? x[i - r - 1] : 0, e = i > 2 * r ? x[i - 2 * r - 1] : d;
      let off = 0;
      if (zeros > 0) zeros--; else { const z = number(); if (z === 0) zeros = number(); else off = z & 1 ? -(z + 1) / 2 : z / 2; }
      x[i] = off + (r > 1 ? 2 * a - b + c - (2 * d - e) : 2 * a - b);
    }
  }
  return x;
}
export function readCourse(buffer) {
  bytes = new Uint8Array(buffer); at = 8;
  const n = new DataView(buffer).getUint32(4, true);
  if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'EDC1') throw new Error('not a course');
  const t = JSON.parse(new TextDecoder().decode(bytes.subarray(at, at + n)));
  at += n;
  const three = (count, k) => { // three rows of whole numbers side by side: x y z
    const v = new Float64Array(3 * count);
    for (let a = 0; a < 3; a++) { const x = rows(count); for (let i = 0; i < count; i++) v[3 * i + a] = x[i] * k; }
    return v;
  };
  t.pos = three(t.corners, t.fine); t.nor = three(t.corners, 1);
  for (let i = 0; i < t.nor.length; i += 3) {
    const x = t.nor[i], y = t.nor[i + 1], z = t.nor[i + 2], k = 1 / Math.sqrt(x * x + y * y + z * z);
    t.nor[i] = x * k; t.nor[i + 1] = y * k; t.nor[i + 2] = z * k;
  }
  const a = rows(t.triangles), b = rows(t.triangles), c = rows(t.triangles);
  t.tri = new Uint32Array(3 * t.triangles);
  for (let i = 0; i < a.length; i++) { t.tri[3 * i] = a[i]; t.tri[3 * i + 1] = a[i] + b[i]; t.tri[3 * i + 2] = a[i] + c[i]; }
  t.tag = Uint16Array.from(rows(t.triangles));
  // the line of the course: metres, place, forward, up, width, speed it was built for, kind (1: no road here)
  const m = t.frames, p = new Float64Array(FRAME * m), s = rows(m), put = (o, v, k) => { for (let i = 0; i < m; i++) p[FRAME * i + o] = v[i] * k; };
  put(0, s, t.fine);
  for (let o = 1; o < 4; o++) put(o, rows(m), t.fine);
  for (let o = 4; o < 10; o++) put(o, rows(m), 1 / 32767);
  put(10, rows(m), 0.01); put(11, rows(m), 0.01); put(12, rows(m), 1);
  for (let i = 0; i < m; i++) for (const o of [FRAME * i + 4, FRAME * i + 7]) { const k = 1 / Math.sqrt(p[o] * p[o] + p[o + 1] * p[o + 1] + p[o + 2] * p[o + 2]); p[o] *= k; p[o + 1] *= k; p[o + 2] *= k; }
  t.path = p;
  t.drives = t.drives.map((d) => ({ ...d, hands: Array.from({ length: 3 }, () => rows(d.ticks)) }));
  bytes = null;
  t.goesOn = true; // on the site a drive goes on after its end: the car falls, swims, lies there, until reset()
  return t;
}

// ---------------------------------------------------------------------------------------------------------------- what the game sees of it
// const core = await loadCore(fetchBin); core.course(buffer); core.reset(); then core.step(input) 120 times a second. After each step core.s
// holds the car (see the list in state()) and core.events what happened. Nothing is made new while one drives: events are used again.
const s = new Float32Array(64), CAUSES = ['', 'wall', 'roof', 'too hard', 'on its side', 'touched', 'water', 'below', 'away', 'stuck', 'too hard'];
const events = [], pool = Array.from({ length: 16 }, () => ({ type: '', force: 0, wheel: -1, at: [0, 0, 0], vel: [0, 0, 0], clean: { wheels_ms: 0, nose_deg: 0, lean_deg: 0, into_ms: 0 }, cause: '', air_s: 0, place: 0 }));
let used = 0, airTicks = 0, wetTicks = 0, hopping = false, landing = null, landingAge = 0, landingWheels = 0;
let warmed = 0;
const still = { steer: 0, gas: 1, brake: 0 }, WARM = 10;
const landingAt = { nose: 0, lean: 0, into: 0, air: 0, at: [0, 0, 0] };
function event(type, force, wheel, from) {
  const e = pool[used < 15 ? used++ : 15];
  e.type = type; e.force = clamp(force, 0, 1); e.wheel = wheel; e.cause = ''; e.air_s = 0; e.place = S[PLACE] + 1;
  for (let i = 0; i < 3; i++) e.vel[i] = M[V + i];
  e.at[0] = M[from]; e.at[1] = M[from + 1]; e.at[2] = M[from + 2];
  events[used - 1] = e;
  return e;
}
function state() {
  s[0] = M[P]; s[1] = M[P + 1]; s[2] = M[P + 2]; // place
  s[3] = M[Q + 1]; s[4] = M[Q + 2]; s[5] = M[Q + 3]; s[6] = M[Q]; // attitude x y z w
  s[7] = M[V]; s[8] = M[V + 1]; s[9] = M[V + 2]; // velocity
  unrot(A, Q, W); s[10] = M[A]; s[11] = M[A + 1]; s[12] = M[A + 2]; // turning, in the car's axes
  const speed = len(V), angle = Math.atan((M[STEER] * T.steerTanMax) / (1 + speed / T.steerSpeed));
  s[13] = speed; s[14] = airTicks; s[15] = S[TICK]; s[16] = M[PROGRESS]; s[17] = S[PLACE] + 1; s[18] = M[STEER]; s[19] = 0;
  for (let i = 0; i < 4; i++) {
    const o = 20 + 8 * i;
    s[o] = (S[WHEELS] >> i) & 1;
    s[o + 1] = hub[3 * i + 2] + M[COMP + i] - T.travelDown; // height of the hub in the car
    s[o + 2] = M[ROLL + i]; s[o + 3] = i < 2 ? angle : 0;
    s[o + 4] = clamp(M[OUT_SLIP + i] - 0.7, 0, 1); // 0 the tyre holds, 1 it slides
    s[o + 5] = M[OUT_LOAD + i]; // 1 = a quarter of the car
    s[o + 6] = clamp(M[TOUCH + i] / 6, 0, 1); s[o + 7] = 0;
  }
  s[52] = S[CRASHES] > 0 || S[MODE] === CRASHED ? 2 : S[FINISH_TICK] >= 0 ? 3 : S[MODE]; s[56] = wetTicks > 0 ? M[SHARE] : 0; s[57] = wetTicks > 0 ? M[DEEP] : 0; s[53] = M[ACCEL_G]; s[54] = (S[KEPT] >> 28) & 7; s[55] = M[APEX];
}
function report() { // the bits of the step as events
  const bits = S[EVENTS], contacts = S[CONTACTS], air0 = airTicks;
  airTicks = contacts === 0 ? airTicks + 1 : 0;
  if ((bits & EV.TAKEOFF) !== 0) { hopping = ((S[KEPT] >> 28) & 7) === HOP; if (!hopping) event('lip', M[SPEED] / 90, -1, P); }
  if ((bits & EV.LANDING) !== 0 && !hopping && air0 >= 24) {
    landing = landingAt; landingAge = 0; landingWheels = 0;
    landing.into = M[LAND_VN]; landing.air = air0 * DT;
    // how it stood over the road at the first touch
    landing.nose = Math.asin(clamp(dot(FWD, NAVG), -1, 1)) / DEG; landing.lean = Math.asin(clamp(-dot(RIGHT, NAVG), -1, 1)) / DEG;
    for (let i = 0; i < 3; i++) landing.at[i] = M[P + i];
  }
  for (let i = 0; i < 4; i++) if (M[TOUCH + i] > 0) event('touch', M[TOUCH + i] / 6, i, HIT + 8 * i + 1);
  if (landing !== null) {
    landingWheels |= S[WHEELS];
    if (landingWheels === 15 || landingAge >= 30 || S[MODE] === CRASHED) {
      const e = event('landed', landing.into / 8, -1, P);
      e.at[0] = landing.at[0]; e.at[1] = landing.at[1]; e.at[2] = landing.at[2]; e.air_s = landing.air;
      e.clean.wheels_ms = (landingAge * 1000) / 120; e.clean.nose_deg = landing.nose; e.clean.lean_deg = landing.lean; e.clean.into_ms = landing.into;
      landing = null;
    }
    landingAge++;
  }
  // the sea: the first touch is the big one, later ones are where it skips; force by how fast it goes in
  if ((bits & EV.WATER) !== 0) { const e = event('water', touches === 1 ? 0.35 + (0.65 * len(V0)) / 90 : (0.5 * len(V0)) / 90, -1, P); e.at[2] = tr.sea; for (let i = 0; i < 3; i++) e.vel[i] = M[V0 + i]; }
  if ((bits & EV.WET) !== 0) wetTicks++;
  if ((bits & EV.PLACE) !== 0) event('place', 0, -1, P);
  if ((bits & EV.FINISH) !== 0 && wetTicks === 0) event('finish', 0, -1, P);
  if ((bits & EV.CRASH) !== 0 && wetTicks === 0 && S[FINISH_TICK] < 0) event('lost', len(V) / 60, -1, P).cause = CAUSES[S[CAUSE]];
}
export async function loadOld(fetchBin) {
  const core = {
    s, events, hands: held, T, name: '', places: 0, length: 0, moments: [], info: null, swims: true, // swims: the core goes on in the water
    course(buffer) { begin(readCourse(buffer)); core.moments = tr.moments.map(({ at, tick, metres, kmh }) => ({ at, tick, metres, kmh })); core.name = tr.name; core.info = { name: tr.name, length_m: tr.path[tr.path.length - FRAME], lip_m: tr.lips.map((l) => l.m), lip_ticks: tr.lips.map((l) => l.tick), target: tr.target, places: tr.places.length, sea_z: tr.sea }; core.places = tr.places.length; core.length = tr.path[tr.path.length - FRAME]; core.reset(0); },
    async load(name) { core.course(await fetchBin(`course_${name}.bin`)); },
    // the car at a place: 0 the start, 1.. the places on the way. At once, without waiting.
    reset(place = 0) {
      const g = place > 0 && place <= tr.places.length ? tr.places[place - 1] : tr.start;
      M.fill(0); S.fill(0);
      putAtGate(g);
      S[PLACE] = place > 0 ? place - 1 : -1; S[FINISH_TICK] = -1; S[MODE] = GROUND;
      airTicks = 0; wetTicks = 0; hopping = false; landing = null; used = 0; events.length = 0;
      begun(place);
      state();
    },
    step(input) {
      used = 0; events.length = 0;
      const h = hands(input);
      tick(h[0], h[1], h[2], 0, 0, 0);
      report(); events.length = used;
      state();
    },
    auto(yes) { autoOn = yes; if (yes) begun(S[PLACE] + 1); },
    help(k) { helpK = k; }, // how much the line keeper helps a person, 0..1 (1 as delivered)
    // Into the computer's drive at one of its moments (core.moments: {at: 'edge' | 'landing', tick, metres, kmh}), half a second before it happens;
    // with auto(true) it goes on from there to the last bit. For the start picture, for a replay, for warm().
    moment(k) {
      const m = tr.moments[k];
      M.fill(0); for (let i = 0; i < 40; i++) M[i] = m.m[i];
      S.set(m.s);
      airTicks = m.air; wetTicks = 0; hopping = m.hop; landing = null; used = 0; events.length = 0; holdY = 0;
      drive = tr.drives[0]; driveAt = m.tick;
      state();
    },
    // A browser makes code fast only after it has run for a while. warm() drives the moments of the course in secret for some milliseconds and puts
    // everything back; the game calls it while the start picture stands (answer true: enough), so that nothing halts at the first edge.
    warm(ms = 6) {
      if (warmed >= WARM || tr.moments.length === 0) return true;
      const end = performance.now() + ms, m = M.slice(), k = S.slice(), v = s.slice(), was = [airTicks, hopping, landing, landingAge, landingWheels, drive, driveAt, holdY, autoOn];
      do {
        core.moment(warmed % tr.moments.length); autoOn = (warmed & 1) === 0;
        for (let i = 0; i < 75; i++) core.step(still);
        warmed++;
      } while (warmed < WARM && performance.now() < end);
      M.set(m); S.set(k); s.set(v); [airTicks, hopping, landing, landingAge, landingWheels, drive, driveAt, holdY, autoOn] = was;
      used = 0; events.length = 0;
      return warmed >= WARM;
    },
    path: () => tr.path,
    save(o) { o ??= { m: new Float64Array(40), s: new Int32Array(18), at: 0, air: 0 }; o.at = drive === null ? -1 : driveAt; o.air = airTicks; for (let i = 0; i < 40; i++) o.m[i] = M[i]; o.s.set(S); return o; },
    restore(o) { M.set(o.m); S.set(o.s); airTicks = o.air; wetTicks = 0; landing = null; hopping = false; holdY = 0; drive = o.at >= 0 ? tr.drives[0] : null; driveAt = Math.max(o.at, 0); used = 0; events.length = 0; state(); },
  };
  return core;
}

// ------------------------------------------------------------------------------------------------------------------------ who holds the wheel
// Three of them. A saved drive (the best one, in the course's file; the same hands give the same drive in every browser). The computer: it
// follows the middle of the road at the speed the course was built for. And the keeper, a light hand on a person's wheel: a push of a key moves the
// line the car follows, as quickly as the tyres allow at this speed, and never off the road; let go, and it runs straight. Before a jump the line
// comes back to the middle, and while the gas is down the keeper holds the speed the ramp was made for (on a course with `hold`: everywhere). In the air nobody does anything.
let autoOn = false, helpK = 1, drive = null, driveAt = 0, holdY = 0;
const held = new Int32Array(3), K = room(4), LINE = room(3), SIDE = room(3), WAY = room(3); // K: steer, y, gas, brake as the computer has them
function begun(place) { driveAt = 0; holdY = 0; drive = place === 0 && S[TICK] === 0 && tr.drives.length > 0 ? tr.drives[0] : null; }
// where the car is on the road and what steering brings it to `aim` metres right of the middle
function lineSteer(aim, drift) { // drift: how fast it should go sideways, m/s
  const path = tr.path, n = path.length / FRAME, i = S[PATH_I], v = most(3, len(V)), at0 = FRAME * i;
  let j = i;
  while (j < n - 1 && path[FRAME * j] < path[at0] + 0.1 * v + 1) j++;
  const b = FRAME * j, up = S[CONTACTS] > 0 ? NAVG : UP;
  for (let a = 0; a < 3; a++) { M[WAY + a] = path[at0 + 4 + a]; M[LINE + a] = path[at0 + 7 + a]; M[B + a] = path[b + 4 + a]; M[C + a] = M[P + a] - path[at0 + 1 + a]; }
  cross(A, WAY, B);
  const bend = j > i ? dot(A, LINE) / (path[b] - path[at0]) : 0; // the road's own turn, 1/m
  cross(SIDE, LINE, WAY); norm(SIDE, SIDE);
  const y = dot(C, SIDE);
  cross(SIDE, up, WAY); norm(SIDE, SIDE);
  const vy = dot(V, SIDE), pull = clamp(-1.6 * (y - aim) - 2.4 * (vy - drift), -7, 7) + bend * v * v, side = pull + T.g * M[SIDE + 2];
  const slip = dot(V, RIGHT) / most(1, dot(V, FWD)), slip0 = (1.35 * pull) / (v * v) - (T.mass * side) / (4 * T.latStiff * v);
  const tan = (2.7 * pull) / (v * v) + 0.75 * (slip - slip0) - 0.06 * (dot(W, up) - pull / v);
  M[K] = clamp((tan * (1 + v / T.steerSpeed)) / T.steerTanMax, -1, 1); M[K + 1] = y;
}
// the pedals that hold the course's speed (path: the speed it was built for, read between two frames)
function pathAt(metres, what) {
  const path = tr.path, last = path.length / FRAME - 2;
  let i = Math.min(S[PATH_I], last);
  while (i < last && path[FRAME * (i + 1)] < metres) i++;
  while (i > 0 && path[FRAME * i] > metres) i--;
  const a = FRAME * i, k = clamp((metres - path[a]) / (path[a + FRAME] - path[a]), 0, 1);
  return path[a + what] + (path[a + FRAME + what] - path[a + what]) * k;
}
function pace(k) {
  const v = len(V), at = M[PROGRESS], ahead = at + 0.05 * v, wide = most(1, 0.05 * v), here = pathAt(at, 11), v0 = pathAt(ahead - wide, 11), v1 = pathAt(ahead + wide, 11);
  if (!(v1 > 0)) { M[K + 2] = 1; M[K + 3] = 0; return; }
  const need = (v1 * v1 - v0 * v0) / (4 * wide) + T.drag * v * v + T.rolling + T.g * pathAt(ahead, 6) - k * (v - here);
  M[K + 2] = clamp(need / least(T.driveA0, T.drivePow / most(v, 5)), 0, 1);
  M[K + 3] = clamp((-need - 0.4) / T.brakeA, 0, 1);
}
function metresToJump(far) { // how far to the next edge of the road, if there is one on the next stretch
  const path = tr.path, n = path.length / FRAME, from = path[FRAME * S[PATH_I]];
  if ((path[FRAME * S[PATH_I] + 12] & 1) !== 0) return 0; // its nose is over the edge, wheels are still on the road
  for (let i = S[PATH_I]; i < n && path[FRAME * i] < from + far; i++) if ((path[FRAME * i + 12] & 1) !== 0) return path[FRAME * i] - from;
  return 1e9;
}
function hands(input) {
  axes(FWD, Q);
  if (tr.goesOn && (S[CRASHES] > 0 || wetTicks > 0)) { held[0] = held[1] = held[2] = 0; return held; }
  if (autoOn) {
    if (drive !== null) {
      if (driveAt < drive.ticks) { for (let i = 0; i < 3; i++) held[i] = drive.hands[i][driveAt]; driveAt++; return held; }
      drive = null;
    }
    lineSteer(0, 0); pace(6);
    const flies = S[CONTACTS] === 0;
    if (S[FINISH_TICK] >= 0) { M[K + 2] = 0; M[K + 3] = 0.5; }
    held[0] = flies ? 0 : Math.round(M[K] * 127); held[1] = flies ? 0 : Math.round(M[K + 2] * 255); held[2] = flies ? 0 : Math.round(M[K + 3] * 255);
    return held;
  }
  let x = clamp(input.steer || 0, -1, 1), gas = clamp(input.gas || 0, 0, 1), brake = clamp(input.brake || 0, 0, 1);
  if (helpK > 0 && (S[CONTACTS] > 0 || S[TICK] === 0)) {
    const v = len(V), left = metresToJump(80 + 2.5 * v), jump = left < 1e9;
    // the push moves the line the car follows; close to an edge ahead it counts less and less, and the line comes back to the middle
    const calm = jump ? smooth01((left - 0.35 * v) / (0.9 * v + 1)) : 1, side = most(tr.path[FRAME * S[PATH_I] + 10] / 2 - 2.8 - (jump ? 1 : 0), 0.5);
    const drift = x * calm * least(0.16 * v, 9);
    if (M[AIRTIME] > 0.3 && airTicks > 0) holdY = M[K + 1];
    holdY = clamp(holdY + drift * DT, M[K + 1] - 2.5, M[K + 1] + 2.5);
    if (jump) holdY -= holdY * DT * 1.2 * (1.2 - calm);
    holdY = clamp(holdY, -side, side);
    lineSteer(holdY, (holdY >= side && drift > 0) || (holdY <= -side && drift < 0) ? 0 : drift);
    x += (M[K] - x) * helpK;
    if ((jump || tr.hold) && gas > 0.25 && brake < 0.05) { pace(6); gas += (M[K + 2] - gas) * helpK; brake += (M[K + 3] - brake) * helpK; }
  }
  held[0] = Math.round(x * 127); held[1] = Math.round(gas * 255); held[2] = Math.round(brake * 255);
  return held;
}
