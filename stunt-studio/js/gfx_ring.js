// gfx_ring.js: the small ring of the nitrous, exactly as in the big game (its EDScreen.cpp): it comes in the middle when the key works or a stunt has given something,
// empties clockwise from the top, stands for a second and goes again. Nothing in the bottle or nothing to tell: it is not drawn at all. Otherwise the screen stays empty.
//   const ring = createRing();  ring.step(dt, f.nitro) -> { level, alpha } ;  drawn by gfx.js with F_RING after everything else, in the window only (a saved clip shows none)
// f.nitro = { left: 0..1, key: true | false, back: true while time runs backwards, tick: ticks of this try, endless: true = no ring, fills: true = the bottle fills by itself, with time } ; without a bottle f.nitro is missing.
const KIN = .08, KSTAY = 1, KOUT = .4, KEMPTY = .004, KWORTH = .03, clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = (x) => x * x * (3 - 2 * x);

export function createRing() {
  let seen = 0, level = 1, was = -1, calm = 100, gain = 0, quiet = 100, tick = 0, low = 1;
  return {
    step(dt0, n) {
      const dt = clamp(dt0, 0, .1), key = !!(n && n.key);
      if (!n || !(n.left >= 0) || n.endless) { seen = 0; was = -1; calm = 100; return { level: 0, alpha: 0 }; }      // no bottle: nothing to tell
      const now = n.left, fresh = was < 0 || n.back || (n.tick !== undefined && n.tick < tick); tick = n.tick || 0;      // another try, or time runs back: nothing has been done
      const moved = fresh ? 0 : now - was; was = now; calm += dt; quiet += dt; if (fresh) { gain = 0; level = now; calm = 100; }
      if ((key && now > KEMPTY) || moved < -1e-5) calm = 0;
      if (moved > 1e-6 && !n.fills) { gain += moved; quiet = 0; if (gain >= KWORTH || calm < KSTAY) calm = 0; } else if (quiet > 1.2) gain = 0;
      if (n.fills) { low = fresh ? now : Math.min(low, now); if (now >= .999) { if (low < .5 && moved < .2) calm = Math.min(calm, KSTAY - .6); low = 1; } }      // it fills by itself: nobody has to watch that. Only the full ring once, for a moment, if it was below half
      const on = calm < KSTAY; seen = clamp(seen + (on ? dt / KIN : -dt / KOUT), 0, 1);
      if (seen <= 0) level = Math.max(0, now - gain);      // it comes with what one had before the stunt, and fills before one's eyes
      else if (now < level) level += (now - level) * (1 - Math.exp(-dt / .05)); else if (seen > .7) level = Math.min(now, level + Math.max((now - level) * (1 - Math.exp(-dt / .16)), .12 * dt));
      if (level !== now && seen > 0 && on && Math.abs(level - now) > .004) calm = 0;
      const alpha = smooth(seen) * clamp(level / .02, 0, 1); return { level: level < KEMPTY ? 0 : level, alpha: alpha > .004 ? alpha : 0 };      // an empty ring is never drawn: it goes with its last two hundredths
    },
  };
}

/** M: middle (points of the canvas), one unit = 1 on a screen 1080 high; L: what is left, how strong */
export const F_RING = `out vec4 o; uniform vec3 uM; uniform vec2 uL; void over(inout vec4 a, vec3 c, float k) { a = vec4(c * k, k) + a * (1. - k); }
void main() { vec2 p = gl_FragCoord.xy - uM.xy; float u = uM.z, R = 28. * u, H = max(1., 1.7 * u), r = length(p), e = abs(r - R), a = atan(p.x, p.y), s1 = H + 1.2 * u, s2 = H + 3.4 * u, s3 = H + 8. * u; if (e > s3) discard; if (a < 0.) a += TAU;
  float shade = e < s1 ? 1. : e < s2 ? mix(1., .42, (e - s1) / (s2 - s1)) : mix(.42, 0., (e - s2) / (s3 - s2)), line = sat((H + .55 - e) / 1.1), f = 1.4 / R, from = (1. - uL.x) * TAU, left = uL.x > .9998 ? 1. : uL.x <= 0. ? 0. : max(sat((a - from) / f + .5) * sat((TAU - a) / f + .5), sat(.5 - a / f));
  vec3 w = vec3(242., 236., 226.) / 255.; vec4 c = vec4(0); over(c, vec3(0), .38 * shade * uL.y); over(c, w, .20 * line * uL.y); over(c, w, .96 * line * left * uL.y); o = c; }`;
