// Stunt Studio, made by Stockout Studio
// camera.js: a calm eye behind the car that looks down the line. It steps with the physics (120 a second) and what it needs to
// know is written into the record, so the saved clip sees the same drive in another shape of picture.
// Axes: X forward, Y right, Z up; quaternions x, y, z, w.

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const turn = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// X, Y, Z = the three axes of the eye in the world -> quaternion
function fromAxes(X, Y, Z) {
  const t = X[0] + Y[1] + Z[2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; }
  else if (X[0] > Y[1] && X[0] > Z[2]) { const s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; q = [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; }
  else if (Y[1] > Z[2]) { const s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; q = [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; }
  else { const s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; }
  const l = Math.hypot(...q); return q.map((v) => v / l);
}

// what is written every tick: anchor 0-2, line 3-5, up 6-8, distance 9, height 10, lens 11, look down 12, beside at the start 13, dip 14, swing 15,
// steep 16, heading 17, low over the water 18, look of the low place 19, how steep the line is 20
export const CAM = 21;
const SUN = .2;            // where the sun stands, radians to the right of X: the splash is seen against it
/** which way one looks at a splash: against the sun, or along the way if the car came from there */
export const against = (v) => { const head = Math.atan2(v[1], v[0]); return Math.cos(head - SUN) > .3 ? SUN : head; };
const SWING = .56;         // in a somersault the eye goes this far round the car, away from the sun, and has the sun in the picture

export function makeCamera() {
  let a, F, U, D, H, L, look, side, dip, dipV, dive, V0, free, intro, swing, steep, head, low, lowLook, from, hit, down, line, aim;
  const Z = [0, 0, 1];
  return {
    wide: false, // a course that falls like a stair into the sea: the eye looks out over the sea, not along the road
    reset(P, q, first) { a = [...P]; F = turn(q, [1, 0, 0]); U = turn(q, Z); D = 8; H = 2.3; L = 0; look = .07; side = 0; dip = dipV = 0; dive = 0; V0 = null; free = 0; swing = 0; steep = 0; head = Math.atan2(F[1], F[0]); low = lowLook = 0; down = false; line = 1; from = hit = null; intro = first ? 1 : 0; },
    kick(force) { dipV -= 2.6 * Math.min(1, force); },
    // P place, q attitude, V speed, on = wheels on the road (0..1), to = seconds to the water (or null), wet = seconds since the water (or null), beside = 0..1 how far the eye
    // swings to the side to show a somersault whole; dt = seconds of the watcher's clock (longer than a tick in slow motion)
    step(P, q, V, on, to, wet, beside, dt) {
      const v = Math.hypot(...V), k = (tau) => 1 - Math.exp(-dt / tau), nose = turn(q, [1, 0, 0]);
      if (to != null && to < .5 && !V0 && V[2] < -18) { V0 = [...V]; dive = 0; }
      if (V0) { // the car drops away from the eye into the sea; the eye comes to rest above the splash ...
        dive += dt; const s = 1 - smooth(0, .6, dive);
        if (wet == null) a = [a[0] + V0[0] * s * dt, a[1] + V0[1] * s * dt, a[2] + V0[2] * s * dt];
        else { // ... swings back and down until it stands low over the water, the crown and the jet against the sun, and rises again very slowly
          if (!from) { from = { a: [...a], D, H, look: Math.asin(F[2]) - look }; hit = [...P]; hit[2] = Math.max(hit[2], 0); head = Math.atan2(V0[1], V0[0]); aim = against(V0); }
          const back = smooth(.1, 1.5, wet), down = smooth(.12, 1.9, wet), R = 37 - 5 * smooth(1.6, 7, wet), z = 3.4 + 1.6 * smooth(3, 12, wet);
          a = [from.a[0] + (hit[0] - Math.cos(aim) * R - from.a[0]) * back, from.a[1] + (hit[1] - Math.sin(aim) * R - from.a[1]) * back, from.a[2] + (hit[2] + z - from.a[2]) * down];
          D = from.D * (1 - back); H = from.H * (1 - back); low = down;
          { const far = Math.hypot(hit[0] - a[0] + F[0] * D, hit[1] - a[1] + F[1] * D); a[2] = Math.max(a[2], hit[2] + (3.8 + 5 * (1 - smooth(10, 30, far))) * smooth(0, .45, wet) + F[2] * D - U[2] * H * .8); } // never at the water line: higher the nearer it still is to the hit
          const flat = Math.hypot(hit[0] - a[0], hit[1] - a[1]); // the look rises with the jet (crown at 1, jet from 1.9 to 3.4 on the watcher's clock) and comes down with it
          lowLook = Math.atan2(hit[2] + 5 + 7 * smooth(1.8, 3.1, wet) - 6 * smooth(3.3, 5.3, wet) - a[2], Math.max(6, flat));
          if (!this.wide) { low = 1; lowLook = from.look + (lowLook - from.look) * down; steep += (1 - steep) * k(.35); }
          let t = aim - head; t -= Math.round(t / 6.2832) * 6.2832; head += t * k(.5);
        }
      } else {
        a = [a[0] + V[0] * dt, a[1] + V[1] * dt, a[2] + V[2] * dt]; a = mix(a, P, k(.1));
        const dir = v > .5 ? unit(V) : nose, want = unit(mix(nose, dir, smooth(3, 15, v)));
        F = unit(mix(F, want, k((on > .2 ? .2 : .3) + .7 * steep))); const flat = Math.hypot(F[0], F[1]); if (flat > .06) { let t = Math.atan2(F[1], F[0]) - head; t -= Math.round(t / 6.2832) * 6.2832; head += t * k(.5) * Math.min(1, flat * 3); }
        // on a stair like a wall the horizon stays at the upper edge: that is how one feels how steep and how high it is
        if (this.wide) { if (!down && F[2] < -.5) down = true; if (down && F[2] > -.25) down = false; } else down = false;
        steep += ((down ? 1 : 0) - steep) * k(.5); line += (Math.asin(Math.min(1, Math.max(.6, -F[2]))) - line) * k(1.4);
      }
      // which way is up: the world's, a little of the road's (in a loop all of it); looking straight down it keeps what it had
      const carUp = turn(q, Z), W = mix(Z, carUp, on * (.3 + .7 * smooth(-.8, -.3, -carUp[2]))), pr = dot(W, F), T = [W[0] - F[0] * pr, W[1] - F[1] * pr, W[2] - F[2] * pr], tl = Math.hypot(...T);
      const ur = dot(U, F); U = unit([U[0] - F[0] * ur, U[1] - F[1] * ur, U[2] - F[2] * ur]);
      if (tl > .02) U = unit(mix(U, unit(T), k(.22) * Math.min(1, tl * 5)));
      const fast = smooth(6, 105, v); free += ((on < .2 ? 1 : 0) - free) * k(.6);
      if (!from) { D += (7.2 + 2.6 * fast + 1.9 * free * (1 - steep) - D) * k(.45); H += (2.05 + 1.0 * fast + .5 * free * (1 - steep) - H) * k(.45); }
      L += ((V0 ? .35 : fast) - L) * k(.5); look += (.085 + .05 * fast - look) * k(.5);
      dipV += (-dip * 420 - dipV * 26) * dt; dip += dipV * dt; if (intro > 0 && v > 5) intro = Math.max(0, intro - dt * .55);
      side = intro; swing += (beside - swing) * k(.22);
    },
    write(r, o) { r.set(a, o); r.set(F, o + 3); r.set(U, o + 6); r[o + 9] = D; r[o + 10] = H; r[o + 11] = L; r[o + 12] = look; r[o + 13] = side; r[o + 14] = dip; r[o + 15] = swing; r[o + 16] = steep; r[o + 17] = head; r[o + 18] = low; r[o + 19] = lowLook; r[o + 20] = line; },
  };
}

// from what is written to the picture of a given shape (aspect = width / height): place, attitude, vertical opening
export function view(c, aspect) {
  let F = unit([c[3], c[4], c[5]]), U = [c[6], c[7], c[8]]; const p = dot(F, U); U = unit([U[0] - F[0] * p, U[1] - F[1] * p, U[2] - F[2] * p]);
  if (c[15] > .001) { const w = SWING * c[15], k = Math.cos(w), n = Math.sin(w), Rz = (v) => [v[0] * k - v[1] * n, v[0] * n + v[1] * k, v[2]]; F = Rz(F); U = Rz(U); } // round the car; the horizon stays level, the car stays where it is in the picture
  const Y0 = cross(U, F), tall = Math.max(0, Math.min(1, (1.3 - aspect) / .75)), st = c[16], s = c[13], e = s * s * (3 - 2 * s);
  const D = c[9] * (1 + .1 * tall) * (1 + st * (.08 + .04 * tall)), H = (c[10] + c[14] * (1 - c[18])) * (1 + .12 * tall * (1 - st)) * (1 - .22 * st);
  // at the very first the eye stands low beside the tail; as the car gathers way it moves in behind
  // (the narrower the picture, the further back and the more it looks at the car itself: the whole car stands in it, also the wide truck on a slim phone)
  const slim = Math.max(0, Math.min(1, (1.25 - aspect) / .8)), back = D * (1 - .22 * e + .22 * e * slim), up = H * (1 - .5 * e), out = 3.6 * e * (1 - .45 * tall);
  const at = [0, 1, 2].map((i) => c[i] - F[i] * back + U[i] * up - Y0[i] * out);
  const yaw = Math.atan2(out, back) * (.8 + .16 * slim), down = c[12] * (1 - .6 * e) + .02 * tall, cy = Math.cos(yaw), sy = Math.sin(yaw), cd = Math.cos(down), sd = Math.sin(down);
  let X = [0, 1, 2].map((i) => (F[i] * cy + Y0[i] * sy) * cd - U[i] * sd), Y = [0, 1, 2].map((i) => Y0[i] * cy - F[i] * sy);
  const lens = (deg) => Math.tan(deg * Math.PI / 360); let open = lens(50 + 25 * c[11]) * (aspect < 1.3 ? Math.pow(1.3 / aspect, .42) : 1);
  if (st > .001) { // the fall: turned from the line towards the horizon, a wide lens
    const lo = c[18], car = c[20] + .21, tilt = Math.max(.715, car - .575) * (1 - tall) + Math.max(.82, car - .66) * tall, down2 = -tilt * (1 - lo) + c[19] * lo, h = c[17], W = [Math.cos(h) * Math.cos(down2), Math.sin(h) * Math.cos(down2), Math.sin(down2)];
    X = unit(mix(X, W, st)); Y = unit(mix(Y, [-Math.sin(h), Math.cos(h), 0], st)); const q = dot(X, Y); Y = unit([Y[0] - X[0] * q, Y[1] - X[1] * q, Y[2] - X[2] * q]);
    const wide = (lens(84) * (1 - tall) + Math.tan(tilt + .06) * tall) * (1 - lo) + lens(46 + 26 * tall) * lo; open += (wide - open) * st;
  }
  return { at, q: fromAxes(X, Y, cross(X, Y)), fov_deg: Math.atan(open) * 360 / Math.PI };
}
