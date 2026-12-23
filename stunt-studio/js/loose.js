// Stunt Studio, made by Stockout Studio
// loose.js: the pickup carries an armchair in its bed. In the last long fall the straps give way: the chair rises out of the bed, hangs over the
// truck, facing us, and falls beside it. Two seconds after the splash it comes up again, upright, and stays afloat.
// Everything here follows from the record of the drive and the time, so the live picture and the saved clip see the same.
import { turn, unit, against } from './camera.js';

const T = 120, GONE = new Float32Array(16); // all zero: a part that is nowhere
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const times = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const about = (axis, w) => { const s = Math.sin(w / 2), q = [0, 0, 0, Math.cos(w / 2)]; q[axis] = s; return q; };

/** the middles of a car's loose parts, or null if it has no armchair */
export function partsOf(buffer) {
  const n = new Uint32Array(buffer, 0, 2)[1], o = {}; for (const p of JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n))).parts) if (p.kind === 'loose') o[p.name] = p.lo.map((v, i) => v + p.size[i] / 2);
  return o.armchair ? o : null;
}
/** the moment the straps give way: s = the core's numbers, air = seconds without a road */
export const breaks = (d, s) => ({ t: d.n - 1, q: [s[3], s[4], s[5], s[6]], back: unit([-s[7], -s[8], -s[9]]) });

/** where the loose parts are at time x (ticks), in the frame of the car (pose) */
export function looseAt(d, x, pose) {
  const { t, q, back } = d.free, w = d.events.find((e) => e.type === 'water'), age = (x - t) / T, wet = w ? (x - w.t) / T : -1, p = d.parts, up = turn(q, [0, 0, 1]), right = turn(q, [0, 1, 0]), car = [pose[3], pose[4], pose[5], pose[6]], out = {};
  // in the car's frame: a part whose middle c stands at P in the world, turned by r
  const put = (name, P, r, c = p[name]) => { const m = new Float32Array(16), inv = [-car[0], -car[1], -car[2], car[3]], O = add(P, [pose[0], pose[1], pose[2]], -1); let o = turn(inv, O); for (let a = 0; a < 3; a++) { const e = turn(inv, turn(r, [+(a === 0), +(a === 1), +(a === 2)])); m.set(e, 4 * a); o = add(o, e, -c[a]); } m.set(o, 12); m[15] = 1; out[name] = m; };
  // the way of the truck itself; in the water it stops, what is loose goes on
  const at = wet > 0 ? add([w.car[0], w.car[1], w.car[2]], w.vel, wet) : [pose[0], pose[1], pose[2]];
  const fly = (name, rise, drag, aside, spin, axis, with_ = null) => { const c = p[with_ || name], P = add(add(add(add(at, turn(q, c)), up, rise * age), back, drag * age * age / 2), right, aside * age); if (P[2] < -.7) return false; put(name, P, times(q, times(about(1, -spin * age), about(axis, spin * .6 * age))), c); return true; };
  const dry = fly('armchair', 1.25, 1, .12, .34, 2); if (dry) fly('blanket', 1.25, 1, .12, .34, 2, 'armchair'); if (!dry) out.armchair = out.blanket = GONE;
  if (!fly('cushion', 1.9, 1.7, -.35, 1.3, 0)) out.cushion = GONE;
  for (const [n, k] of [['strap_seat', 1], ['strap_back', -1]]) if (wet > 0 || !fly(n, 4 + k, 13, 3 * k, 5 * k, 0)) out[n] = GONE;
  if (wet > UP) { // afloat, between us and the jet, a little to the left, looking at us
    const s = wet - UP, a = against(w.vel), f = [Math.cos(a), Math.sin(a), 0], l = [Math.sin(a), -Math.cos(a), 0], bob = (s, deep) => -1.5 * Math.exp(-1.9 * s) * Math.cos(3.6 * s) + deep + .05 * Math.sin(1.7 * s), P = add(add([w.at[0], w.at[1], 0], f, -13 - .1 * s), l, 2.7 + .12 * s);
    const r = times(about(2, a + .32 * Math.sin(.35 * s + .6)), times(about(1, .09 * Math.sin(1.15 * s) + .5 * Math.exp(-1.6 * s)), about(0, .07 * Math.sin(.9 * s + 1)))); P[2] = bob(s, .02); put('armchair', P, r); put('blanket', P, r, p.armchair);
    if (s > .55) { const c = add(add(P, f, -1.1), l, 1.25 + .1 * s); c[2] = bob(s - .55, .02); put('cushion', c, times(about(2, a + .7 + .2 * s), about(1, 1.3 + .1 * Math.sin(1.9 * s)))); }
  }
  return out;
}
const UP = 2.1; // seconds after the splash
