// Stunt Studio, made by Stockout Studio
// sound.js: everything one hears is calculated here (engine, wind, tyres, touch-down, metal, bricks, pins, nitrous, plunge); only the song is a file.
// The same code plays live and, faster than life, into the saved clip (OfflineAudioContext): everything takes its time as an argument.

const RATE = 44100;

// ---------------------------------------------------------------- small helpers
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the engine: ten cylinders, pulse by pulse
// One turn of the camshaft = ten bursts of hot gas, five in each pipe. Each burst runs down its pipe, is thrown back at the
// open end, and meets the next one: that is what makes the howl. A few turns are laid in a ring, so the loop has no seam.
const RPM = [1300, 2200, 3600, 5600, 8200];
const FIRE = [1, .84, 1.06, .9, .97, 1.1, .82, 1.02, .93, .88];
function* engineLoop(rpm, load) { // every yield is a place where the picture may come first
  const r = rng(rpm * 7 + (load ? 1 : 2)), turn = Math.round(RATE * 120 / rpm), turns = Math.max(4, Math.round(.75 * RATE / turn)), n = turn * turns;
  const pipe = [new Float32Array(n), new Float32Array(n)], tau = RATE * (load ? .0017 : .0012), len = Math.min(turn, Math.round(tau * 7)), puff = new Float64Array(len);
  for (let i = 0; i < len; i++) puff[i] = (1 - Math.exp(-i / 9)) * Math.exp(-i / tau);
  for (let k = 0; k < turns; k++, yield) for (let c = 0; c < 10; c++) {
    const at = Math.round((k + (c + (r() - .5) * .05) / 10) * turn), a = FIRE[c] * (1 + (r() - .5) * (load ? .16 : .5)) * (load ? 1 : (r() < .05 ? 1.9 : .8)), p = pipe[c & 1];
    for (let i = 0; i < len; i++) p[(at + i + n) % n] += a * puff[i] * (1 + (r() - .5) * (load ? .9 : .5));
  }
  const out = new Float32Array(n);
  for (let b = 0; b < 2; b++) {
    const p = pipe[b], d = Math.round(RATE * (b ? .0061 : .0052)), line = new Float32Array(d); let lp = 0, w = 0;
    for (let pass = 0; pass < 2; pass++, yield) for (let i = 0; i < n; i++) {
      const back = line[w]; lp += (back - lp) * .42; const y = p[i] - .62 * lp; line[w] = y; w = (w + 1) % d; if (pass) out[i] += b ? y * .92 : y;
    }
  }
  let mean = 0; for (let i = 0; i < n; i++) mean += out[i] / n;
  const soft = new Float32Array(n); let low = 0, top = 0;                       // no rumble below 40 Hz, a softer top off the gas
  for (let pass = 0; pass < 2; pass++, yield) for (let i = 0; i < n; i++) { const x = out[i] - mean; low += (x - low) * .006; top += (x - low - top) * (load ? .55 : .25); soft[i] = top; }
  let sum = 0; for (let i = 0; i < n; i++) { out[i] = Math.tanh(soft[i] * (load ? 1.5 : .9)); sum += out[i] * out[i]; }
  const g = .22 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) out[i] *= g;
  return out;
}

// Wind and water are noise with its own slow breathing; both ends of the ring are faded over each other.
function* noiseLoop(seconds, kind, seed) {
  const r = rng(seed), n = Math.round(seconds * RATE), f = Math.round(.25 * RATE), raw = new Float32Array(n + f); let b = 0, c = 0;
  for (let i = 0; i < n + f; i++) { if (!(i % 16384)) yield; const w = r() * 2 - 1; if (kind === 'white') raw[i] = w * .5; else { b += (w - b) * .025; c += (b - c) * .3; raw[i] = kind === 'low' ? c * 5 : (b * 2.4 + w * .1); } }
  const gust = [0, 1, 2, 3, 4].map((k) => [Math.round(1 + r() * 2 + k * 2), r() * 6.28, .16 / (1 + k * .4)]), out = new Float32Array(n);
  const breath = (i) => { let g = 1; for (const [m, p, a] of gust) g += a * Math.sin(6.2832 * m * i / n + p); return g; }; let g0 = 0, g1 = breath(0); // so slow that a value every 128 samples is enough
  for (let i = 0; i < n; i++) { const j = i % 128; if (!j) { g0 = g1; g1 = breath(i + 128); if (!(i % 16384)) yield; } const u = i < f ? i / f : 1, v = i < f ? raw[i] * Math.sqrt(u) + raw[n + i] * Math.sqrt(1 - u) : raw[i]; out[i] = v * (g0 + (g1 - g0) * j / 128); }
  return out;
}

let bank = null, making = null, work = 0;
function* makeBank() {
  const b = { on: [], off: [] }; for (const r of RPM) { b.on.push(yield* engineLoop(r, true)); b.off.push(yield* engineLoop(r, false)); }
  b.low = yield* noiseLoop(5.3, 'low', 11); b.mid = yield* noiseLoop(4.1, 'pink', 12); b.high = yield* noiseLoop(3.1, 'white', 13); bank = b;
}
// All loops together are a tenth of a second here and several times that on a phone: so they are made in small bites, some milliseconds a picture.
// Answers true when everything is there; without a limit it does the rest at once (the saved clip).
export function prepareSound(ms = Infinity) {
  if (bank) return true; making = making || makeBank(); const t0 = performance.now(); let t = t0; do { making.next(); t = performance.now(); } while (!bank && t - t0 < ms); work += t - t0; return !!bank;
}
export const soundWork = () => work; // for our own measuring: milliseconds it took all together

// ---------------------------------------------------------------- the songs. Seconds in the file: a quiet bar, a bar that swells, the drop
// (measured: where the bass really sets in), one beat, and the end of the ring of 32 bars that begins with the swell.
export const SONGS = [
  { file: 'music.m4a', swell: 1.722, drop: 3.423, beat: .4225, end: 56.457, level: 1.05 },   // Horn Swells
  { file: 'music2.m4a', swell: 1.7308, drop: 3.441, beat: .42, end: 56.6673, level: 1.0 },   // Rager Supreme
];

// Gears only for the ear: the speed (m/s) at which each one is at its end.
const GEARS = [21, 34, 49, 66, 86, 110, 150];
// How a struck body plate rings for a moment: pitch, share.
const PLATES = [[318, .20], [544, .16], [871, .12], [1460, .08]];

// ---------------------------------------------------------------- one instrument in one context
export function createSound(ctx, dest, tune = null) { // tune = one of SONGS with its buffer
  prepareSound(); const B = bank, A = {};
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q, to, db = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; b.connect(to); return b; };
  const buf = (d) => { const b = ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); return b; };
  const loop = (d, to, at = 0) => { const s = ctx.createBufferSource(); s.buffer = d.duration ? d : buf(d); s.loop = true; s.connect(to); s.start(0, at); return s; };

  const press = ctx.createDynamicsCompressor(); press.threshold.value = -9; press.knee.value = 8; press.ratio.value = 7; press.attack.value = .003; press.release.value = .16;
  const lid = ctx.createDynamicsCompressor(); lid.threshold.value = -3; lid.knee.value = 0; lid.ratio.value = 20; lid.attack.value = .001; lid.release.value = .06; // nothing ever clips
  const master = gain(0, dest), out = gain(.7, master); lid.connect(out); press.connect(lid);
  const world = gain(.5, press);       // everything but the song and the plunge: holds its breath before the water
  const sea = gain(1.7, press);          // the plunge and what follows
  const songOut = gain(1, null), songTone = filt('lowpass', 20000, .5, press); songOut.connect(songTone);

  // engine
  const eOut = gain(0, world), eTop = filt('lowpass', 7000, .4, eOut), eB = filt('peaking', 1150, 1.1, eTop, 4), eA = filt('peaking', 175, .9, eB, 6), eIn = gain(1, eA);
  const eng = RPM.map((r, i) => { const a = gain(0, eIn), b = gain(0, eIn); return { a, b, sa: loop(B.on[i], a, i * .01), sb: loop(B.off[i], b, i * .02) }; });
  // wind: rumble, rush, hiss; tyres on a wet road
  const wLow = gain(0, world), wMid = gain(0, world), wHigh = gain(0, world), tRoll = gain(0, world), tWet = gain(0, world), tCry = gain(0, world), air = gain(.05, press);
  const bLow = buf(B.low), bMid = buf(B.mid), bHigh = buf(B.high);
  const fMid = filt('bandpass', 600, .55, wMid), fLow = filt('lowpass', 210, .5, wLow), fHigh = filt('highpass', 3600, .5, wHigh);
  loop(bLow, fLow); loop(bMid, fMid, 1); loop(bHigh, fHigh, .4);
  loop(bMid, filt('bandpass', 330, .8, tRoll), 2.2); loop(bHigh, filt('bandpass', 4200, .5, tWet), 1.7);
  const cry1 = filt('bandpass', 930, 14, tCry), cry2 = filt('bandpass', 1240, 18, tCry); loop(bHigh, cry1, .9); loop(bHigh, cry2, 2.1);
  loop(bLow, filt('lowpass', 420, .3, air), 3.3);
  // nitrous: cold gas that rushes out of the bottle, and the push under it; both follow the valve
  const nHiss = gain(0, world), nPush = gain(0, world); loop(bHigh, filt('bandpass', 3400, .7, nHiss), .2); loop(bMid, filt('lowpass', 620, .8, nPush), 1.4);

  let gear = 0, rpm = 1100, shift = 0, wasGear = 0, gasNow = 0, wetFor = 0, airFor = 0, quiet = false, level = 1, deep = 1, flows = false;
  const set = (p, v, t, tau) => p.setTargetAtTime(v, t, tau);

  // ---- the song follows the drive: it waits quietly, swells so that the drop falls exactly on the edge, and holds its breath on one beat if the driver does
  let song = null, songState = 'off';
  function play(from, t, fade, a, b) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = tune.buffer; s.loop = true; s.loopStart = a; s.loopEnd = b; s.connect(g); g.connect(songOut);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fade); s.start(t, from);
    if (song) { const o = song; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(1, t); o.g.gain.linearRampToValueAtTime(0, t + Math.max(.012, fade)); o.s.stop(t + fade + .05); }
    song = { s, g };
  }
  function follow(st, t) {
    if (!tune) return;
    const { drop, swell, beat, end } = tune;
    if (st.sinceLip != null) { if (songState !== 'song') { const late = st.sinceLip > .12; play(late ? drop + (st.sinceLip % (end - drop)) : drop - .004, t, late ? .3 : .006, swell, end); songState = 'song'; } return; }
    const to = st.toLip == null ? 99 : st.toLip;
    if (to < .05 && songState === 'swell') { play(drop - .004, t + Math.max(0, to - .02), .006, swell, end); songState = 'song'; return; }
    if (to <= drop - swell && songState !== 'swell' && songState !== 'song') { play(drop - Math.max(to, .1), t, songState === 'off' ? .15 : .03, drop - beat, drop); songState = 'swell'; return; }
    if (songState === 'off') { play(0, t, .5, 0, swell); songState = 'lead'; }
  }

  // ---- every picture: what the car does -> how it sounds
  A.update = (st, t, dt) => {
    follow(st, t);
    const v = st.speed, on = st.on;
    airFor = on < .2 ? airFor + dt : 0; // over the edge the engine screams once, then the driver lifts: what remains is the air and the song
    gasNow += ((st.wet ? 0 : airFor > .3 ? st.gas * .1 : st.gas) - gasNow) * Math.min(1, dt * (airFor > .3 ? 5 : 14));
    if (on > .2) {
      while (gear < GEARS.length - 1 && v > GEARS[gear] * .97) gear++;
      while (gear > 0 && v < GEARS[gear - 1] * .74) gear--;
      if (gear > wasGear && !st.back) { shift = .085; A.hit('shift', .4 + .6 * gasNow, t); }
      wasGear = gear;
    }
    shift = Math.max(0, shift - dt);
    let want = 1000 + 7600 * v / GEARS[gear];
    if (on < .2) want = 1900 + 6600 * gasNow; // nothing to push against: in the air it runs free
    want = clamp(want, 1000 + 1500 * gasNow, 8650);
    rpm += (want - rpm) * Math.min(1, dt * (on < .2 ? (want > rpm ? 9 : 2.6) : shift ? 26 : 16));
    const limit = on < .2 && rpm > 8300 ? .72 + .28 * Math.sin(t * 118) : 1;
    const x = clamp(Math.log(rpm / RPM[0]) / Math.log(RPM[4] / RPM[0]) * 4, 0, 4);
    for (let i = 0; i < 5; i++) {
      const e = eng[i], xi = Math.log(RPM[i] / RPM[0]) / Math.log(RPM[4] / RPM[0]) * 4, lo = i ? Math.log(RPM[i - 1] / RPM[0]) / Math.log(RPM[4] / RPM[0]) * 4 : -9, hi = i < 4 ? Math.log(RPM[i + 1] / RPM[0]) / Math.log(RPM[4] / RPM[0]) * 4 : 99;
      const w = x < xi ? clamp((x - lo) / (xi - lo), 0, 1) : clamp((hi - x) / (hi - xi), 0, 1), g = Math.sin(w * 1.5708), rate = clamp(rpm * deep / RPM[i], .3, 3.2);
      set(e.a.gain, g * (.12 + .88 * gasNow) * limit * (shift ? .35 : 1), t, .018); set(e.b.gain, g * (1 - gasNow) * .55, t, .03);
      set(e.sa.playbackRate, rate, t, .02); set(e.sb.playbackRate, rate, t, .02);
    }
    set(eTop.frequency, 2600 + 6500 * gasNow, t, .05);
    const fast = v / 100;
    set(eOut.gain, st.wet ? 0 : (.26 + .2 * gasNow) * (1 - .3 * ramp(60, 150, v)) * (1 - .55 * ramp(.3, 1.1, airFor)), t, st.wet ? .05 : .06);
    const free = 1 - on;
    set(wLow.gain, st.wet ? 0 : clamp(.24 * fast * fast, 0, .4) * (1 + .35 * free), t, .08);
    set(wMid.gain, st.wet ? 0 : clamp(.42 * Math.pow(fast, 1.8), 0, .7) * (1 + .25 * free), t, .08); set(fMid.frequency, 330 + 780 * fast, t, .1);
    set(wHigh.gain, st.wet ? 0 : clamp(.07 * Math.pow(fast, 2.6), 0, .16), t, .08);
    set(tRoll.gain, st.wet ? 0 : on * clamp(.26 * Math.pow(fast, .7), 0, .34), t, .02); set(tWet.gain, st.wet ? 0 : on * clamp(.09 * fast, 0, .12), t, .025);
    set(tCry.gain, st.wet ? 0 : on * ramp(.18, .8, st.slip) * .5 * ramp(3, 20, v), t, .04); set(cry1.frequency, 860 + 200 * st.slip, t, .05);
    const open = st.back || st.wet ? 0 : st.open || 0; set(nHiss.gain, .26 * open, t, .03); set(nPush.gain, .5 * open, t, .05); if (open > .1 && !flows) A.hit('open', 1, t); flows = open > .1;
    // the breath before the water, and the world from below
    wetFor = st.wet ? wetFor + dt : 0;
    const hush = !st.wet && st.toWater != null && st.toWater < .42;
    set(world.gain, hush ? .015 : .5, t, hush ? .07 : .05);
    set(songOut.gain, hush ? .03 : st.wet ? (wetFor < .5 ? .15 : .8) : tune ? tune.level : 1, t, hush ? .06 : st.wet ? .5 : .05);
    set(songTone.frequency, st.wet ? (wetFor < 1.1 ? 320 : clamp(320 + (wetFor - 1.1) * 900, 320, 5200)) : 20000, t, st.wet ? .12 : .05);
    set(air.gain, st.wet ? .22 : .06, t, .6);
  };

  // ---- single sounds
  const tone = (t, f0, f1, dur, vol, to, type = 'sine') => { const o = ctx.createOscillator(), g = gain(0, to); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g); o.start(t); o.stop(t + dur + .02); };
  const burst = (t, type, f0, f1, q, dur, vol, to, b = bHigh, attack = .002) => { const s = ctx.createBufferSource(), g = gain(0, to), f = filt(type, f0, q, g); s.buffer = b; s.loop = true; s.connect(f); f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * .8); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.start(t, Math.random() * 2); s.stop(t + dur + .02); };
  A.hit = (what, force, t) => {
    const k = clamp(force, 0, 1);
    if (what === 'shift') { burst(t + .03, 'lowpass', 900, 160, .7, .12, .35 * k, world, bMid); return; }
    if (what === 'touch') { // four tyres, springs, the body: heavy and short
      if (k < .03) return;
      tone(t, 95 + 30 * k, 38, .16 + .2 * k, .95 * Math.sqrt(k), world); burst(t, 'lowpass', 1500, 180, .6, .1 + .1 * k, .9 * k, world, bMid);
      burst(t + .004, 'bandpass', 2100, 900, 2.5, .07 + .12 * k, .3 * k, world); if (k > .35) burst(t + .035, 'bandpass', 520, 300, 3, .12, .55 * k, world, bMid);
      return;
    }
    if (what === 'open') { burst(t, 'highpass', 5200, 2600, .6, .16, .42, world); tone(t, 150, 60, .12, .3, world); return; } // the valve
    if (what === 'hit' || what === 'car') { // sheet metal: the blow, the crunch, plates that ring for a moment
      if (k < .03) return; const q = what === 'car' ? 1.18 : 1; tone(t, 118, 42, .13 + .14 * k, .85 * k, world); burst(t, 'bandpass', 1500 * q, 380, .8, .1 + .24 * k, 1.15 * k, world, bMid); burst(t + .006, 'highpass', 2600, 1600, .6, .05 + .1 * k, .3 * k, world);
      for (const [f, a] of PLATES) { const p = f * q * (.92 + .16 * Math.random()); tone(t + .018 * Math.random(), p, p * .95, .06 + .2 * k * Math.random(), a * k, world, 'triangle'); } return;
    }
    if (what === 'brick') { burst(t, 'bandpass', 800 + 1000 * Math.random(), 480, 2.2, .04 + .06 * k, .55 * Math.sqrt(k), world, bMid); tone(t, 200 + 110 * Math.random(), 115, .05, .22 * k, world); return; }
    if (what === 'pin') { const f = 780 + 280 * Math.random(); tone(t, f, f * .96, .11, .42 * Math.sqrt(k), world); tone(t, f * 2.7, f * 2.6, .05, .16 * Math.sqrt(k), world); burst(t, 'highpass', 2400, 1700, .7, .03, .3 * k, world); return; }
    if (what === 'water') { const d = .4 + .6 * k; // the slap, the weight, the hole that closes, bubbles, and the water that comes down again; a pool makes less of it than the sea
      burst(t, 'highpass', 900, 300, .5, .09, k, sea); burst(t, 'lowpass', 6500, 240, .5, 1.5 * d, 1.5 * k, sea, bMid); tone(t, 74, 24, 1.3 * d, 1.25 * k, sea); tone(t + .21, 52, 27, .9 * d, .8 * k, sea);
      burst(t + .16, 'lowpass', 500, 120, .7, 1.6 * d, 1.3 * k, sea, bLow, .12);
      for (let i = 0; i < 46 * k; i++) { const a = t + .3 + Math.pow(Math.random(), 1.5) * 2.6 * d, f = 170 + Math.random() * 620; tone(a, f, f * (1.35 + Math.random() * .5), .05 + Math.random() * .08, .05 + .07 * Math.random(), sea); }
      burst(t + .55 * d, 'highpass', 1500, 2600, .4, 3.4 * d, .34 * k, sea, bHigh, .7 * d); burst(t + d, 'bandpass', 900, 500, .6, 3.2 * d, .4 * k, sea, bMid, .8 * d);
    }
  };
  A.song = (b) => { tune = b; };
  A.big = (yes) => { deep = yes ? .6 : 1; }; // a monster truck's engine turns more slowly
  A.again = (t, on = false) => { gear = wasGear = 0; rpm = 1100; wetFor = airFor = 0; if (on) return; /* the song goes on: the park */ if (song) { song.g.gain.cancelScheduledValues(t); song.g.gain.setValueAtTime(1, t); song.g.gain.linearRampToValueAtTime(0, t + .09); song.s.stop(t + .12); song = null; } songState = 'off'; };
  A.quiet = (q, t) => { quiet = q; set(master.gain, quiet ? 0 : level, t, .04); };
  A.start = (t, fade = .25) => { master.gain.setValueAtTime(0, t); if (!quiet) master.gain.linearRampToValueAtTime(level, t + fade); };
  A.solo = (what) => { if (what !== 'world') world.disconnect(); if (what !== 'sea') sea.disconnect(); if (what !== 'song') songTone.disconnect(); }; // for our own measuring
  A.state = () => ({ rpm, gear, songState });
  return A;
}
