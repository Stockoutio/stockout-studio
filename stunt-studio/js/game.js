// Stunt Studio, made by Stockout Studio
// game.js: puts the parts together. No menu: a picture at once, the car rolls to the edge by itself; the first click, touch or key makes it yours.
import { loadCore } from './core.js';
import { createGfx } from './gfx.js';
import { Drive, emptyFrame, toWater, pace, TICKS } from './drive.js';
import { makeCamera, smooth } from './camera.js';
import { createInput } from './input.js';
import { createSound, prepareSound, SONGS } from './sound.js';
import { makeClip, clipSound, span, lastOf } from './clip.js';
import { partsOf, breaks } from './loose.js';

const anyway = location.hash === '#anyway', STEP = 1 / TICKS, $ = (id) => document.getElementById(id);
const COURSES = ['fall', 'flip', 'double', 'stunt'], CARS = ['truck', 'hyper', 'hatch', 'blade', 'jewel'];
const files = window.STUNT_FILES || null; // the one-file version carries its data inside
async function fetchBin(name) {
  if (files) { if (!files[name]) throw new Error('missing ' + name); return files[name](); }
  for (let i = 0; ; i++) try { const r = await fetch('data/' + name); if (!r.ok) throw new Error(r.status); return await r.arrayBuffer(); } catch (e) { if (i > 1) throw new Error('missing ' + name + ' ' + e.message); await new Promise((r) => setTimeout(r, 700)); } // a weak line gets three tries
}

let g, core, canvas = $('see'), input, cam = makeCamera();
let now = 'fall', place = {}, drive = null, mode = 'watch', left = 0, last = 0, clock = 0, raf = 0, started = false, busy = false, ended = null, shown = false, kept = null, restartAt = 0;
let ctx = null, snd = null, song = null, quiet = false, heard = false, wanted = false, warm = false;
const f = emptyFrame(), ear = {}, bins = {}, cars = [], still = { gas: 0, brake: 0, steer: 0, pitch: 0, roll: 0, yaw: 0 };

// ---------------------------------------------------------------- loading: the first picture first, everything else behind it
const get = (id) => (bins[id] = bins[id] || Promise.all([fetchBin(`course_${id}.bin`), fetchBin(`mesh_${id}.bin`)]).then(([road, mesh]) => { road.name = mesh.name = id; return { road, mesh }; }));
async function begin() {
  const parts = Promise.all([loadCore(fetchBin), createGfx(canvas, { quality: 'auto', anyway }), fetchBin('car_truck.bin'), get('fall')]);
  open(); if (ctx) ctx.suspend().catch(() => {}); // the browser takes a tenth to half a second to open the loudspeaker and stands still meanwhile: here nobody sees it, the files are still on their way and the card builds its programs
  const [c, gg, car, one] = await parts;
  core = c; g = gg; g.car(car); g.look('last_light'); cars.push(car);
  size(); g.course(one.mesh); road(one.road); fresh(true);
  input = createInput(canvas, { wake, go, again: () => again(), quiet: hush, car: otherCar, full, rest: () => (paused ? goOn() : rest()) });
  draw(0); canvas.classList.add('lit'); document.body.classList.add('lit'); $('go').textContent = touchy() ? 'Tap to drive' : 'Click to drive'; started = true; run(); if (early) wake(early);
  // behind the picture: the song, the next stunts (the engine's sound: prepare())
  const learn = async (i) => { try { tunes[i] = { ...SONGS[i], buffer: await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await fetchBin(SONGS[i].file)) }; if (!song) { song = tunes[i]; if (snd) snd.song(song); } } catch { /* then without it */ } };
  await learn(0); settle();
  for (const id of COURSES.slice(1)) await get(id).catch(() => { bins[id] = null; });
  await learn(1);
  await moreCars();
}
let ride = 0; const tunes = [], SINGS = { fall: 0, flip: 0, double: 1, stunt: 1 }; // which song goes with which stunt
async function moreCars() { const id = CARS[cars.length]; if (id) await fetchBin(`car_${id}.bin`).then((b) => { cars.push(b); $('car').hidden = false; }).catch(() => {}); } // the next one is fetched when the last one is being driven
function otherCar() { if (busy || cars.length < 2) return; ride = (ride + 1) % cars.length; if (ride === cars.length - 1) moreCars(); restartAt = 0; veil(() => { g.car(cars[ride]); fresh(false); }); }
const dry = () => { const w = g && g.water; if (w) w.stop(); }; // the real water (water.js, it lives in the picture) forgets the last splash

// ---------------------------------------------------------------- one try
// Before a course is shown the computer drives it once, unseen, as far as the edge: then the game knows how long the way to it is, and a try can
// begin two bars of the song before the fall. That is what makes "again" quick, and the drop of the bass lands on the edge.
// The third star: [metres from the leftmost to the rightmost place on the road (before the edge where there is one to jump), metres off the middle at the end].
// Tried with 90 drives of random hands on each stunt: about one in ten or twenty gets it. One click and no hand on the wheel is worth one star.
const SWING = { fall: [6, 2], flip: [3, 1.5], double: [3, 1.5], stunt: [4, 1.5] };
function swing(s) { // how far to the sides the car has been
  if (s[20] + s[28] + s[36] + s[44] < 3 || (JUMPS.has(now) && drive.lip >= 0)) return; const p = core.path(), F = 15, last = p.length / F - 2; let i = drive.at_i || 0; while (i < last && p[F * (i + 1)] <= s[16]) i++; drive.at_i = i;
  const o = F * i, w = [p[o + 4], p[o + 5], p[o + 6]], u = [p[o + 7], p[o + 8], p[o + 9]], y = (u[1] * w[2] - u[2] * w[1]) * (s[0] - p[o + 1]) + (u[2] * w[0] - u[0] * w[2]) * (s[1] - p[o + 2]) + (u[0] * w[1] - u[1] * w[0]) * (s[2] - p[o + 3]);
  if (Math.abs(y) < 60) { drive.most_l = Math.min(drive.most_l || 0, y); drive.most_r = Math.max(drive.most_r || 0, y); }
}
const wide = () => (drive.most_r || 0) - (drive.most_l || 0) >= SWING[now][0], played = () => (drive.hands || 0) > .4 * TICKS;
const JUMPS = new Set(['flip', 'double']), LEAD = Math.round(3.42 * TICKS), known = {}, RING = { fall: 60 }; // the outermost ring in the sea as the picture has it, metres
function road(b) {
  core.course(b); const k = b.name; if (known[k]) { place = known[k]; return; }
  let edge = 0, metres = 0, flight = 0, level = 0, levelAt = 0, loop = false, land = null;
  const seek = (stop) => {
    core.reset(0); core.auto(true); const s = core.s;
    for (let i = 1; i <= stop; i++) {
      core.step(still); const rise = 2 * (s[3] * s[5] - s[6] * s[4]), top = 1 - 2 * (s[3] * s[3] + s[4] * s[4]); // how far the nose points up; the roof's height
      if (Math.abs(rise) < .035 && top > .9) { level = i; levelAt = s[16]; }
      if (!edge && top < -.2) { edge = level; metres = levelAt; loop = true; return; } // a loop: it begins where the road begins to rise
      for (const e of core.events) { if (!edge && e.type === 'lip') { edge = i; metres = s[16]; if (!JUMPS.has(k)) return; } else if (edge && e.type === 'landed') { flight = i - edge; land = [e.at[0], e.at[1], s[7], s[8]]; return; } }
    }
  };
  seek(40 * TICKS); let from = null;
  if (edge > LEAD + 30 && core.save) { const lip = edge; seek(lip - LEAD); from = core.save(); edge = lip; }
  const i = core.info || {}; place = known[k] = { from, flight, land, loop, stair: k === 'fall', last_m: i.target && i.lip_m ? i.lip_m[i.lip_m.length - 1] : Infinity, lip_m: edge ? [metres] : i.lip_m || [], target: i.target ? [i.target[0], i.target[1], i.target[2], RING[k] || i.target[3]] : null, sea_z: i.sea_z || 0 };
}
function fresh(intro) {
  core.reset(0); core.auto(mode === 'watch'); if (place.from && mode !== 'watch') { core.restore(place.from); core.events.length = 0; } if (place.stair) core.auto(true); drive = new Drive(now); drive.stair = place.stair; drive.parts = place.target ? partsOf(cars[ride]) : null; stood = 0; ended = null; shown = false; left = 0; smoothFor = eyeFor = 0; deep = null; over = false;
  cam.wide = place.stair; cam.reset(core.s.subarray(0, 3), core.s.subarray(3, 7), intro); cam.step(core.s.subarray(0, 3), core.s.subarray(3, 7), core.s.subarray(7, 10), 1, null, null, 0, STEP); drive.push(core.s, 0, cam);
  dry(); panel(false); if (input) input.straighten(); song = tunes[SINGS[now]] || tunes[0] || null; drive.song = song; if (snd) { snd.again(ctx.currentTime); snd.song(song); }
}
// under water the car keeps some of its way, slows down and sinks (the core stands still there)
let deep = null, over = false, stood = 0; // stood: 0 not moved yet, then how long the car has been standing (ticks); over: the course has ended above the sea, the rest is the game's
function sink(s) {
  if (!deep) deep = [...drive.frame(drive.n - 1, 1, 0, 0, f).pose, ...drive.at(drive.n - 1).subarray(7, 10)];
  if (drive.water < 0) { deep[9] -= 9.81 * STEP; for (let a = 0; a < 3; a++) deep[a] += deep[7 + a] * STEP; } // the last metres of the way down to the sea
  else { const k = Math.exp(-3.4 * STEP); for (let a = 0; a < 3; a++) { const to = a === 2 ? -2.2 : 0; deep[7 + a] = (deep[7 + a] - to) * k + to; deep[a] += deep[7 + a] * STEP; } }
  for (let a = 0; a < 3; a++) { s[a] = deep[a]; s[7 + a] = deep[7 + a]; } for (let a = 3; a < 7; a++) s[a] = deep[a]; s[13] = Math.hypot(deep[7], deep[8], deep[9]); s[14] = 99; for (let w = 20; w < 52; w += 8) s[w] = 0;
}
let gasNow = 0, smoothFor = 0, eyeFor = 0; // eyeFor: seconds since the hit on the watcher's clock
function tick() {
  if (ended && drive.n - ended.t > 14 * TICKS) { input.read(STEP); return; } // long over: the evening goes on, the car does not (a gamepad is only heard if one asks it)
  let i = still; const s = core.s;
  // to the edge of the great fall the car rolls by itself, always with the same way on (all pieces hang on that); from the edge on it is the player's
  if (mode === 'drive') i = ended ? { ...still, brake: ended.kind === 'land' ? (drive.n - ended.t < 1.2 * TICKS ? .35 : 1) : 0 } : input.read(STEP); else input.read(STEP);
  core.step(i); if (!core.swims && (drive.water >= 0 || over)) sink(s); gasNow = mode === 'watch' ? (drive.water < 0 ? .55 : 0) : ended ? 0 : i.gas;
  const on = (s[20] + s[28] + s[36] + s[44]) / 4, P = s.subarray(0, 3), V = s.subarray(7, 10); let hit = 0;
  if (place.loop && drive.lip < 0 && s[16] >= place.lip_m[0]) drive.lip = drive.n;
  for (const e of core.events) if (e.type === 'touch' || e.type === 'landed') hit = Math.max(hit, e.force || 0);
  if (hit > .05) cam.kick(hit);
  probe[2] = P[2]; probe[9] = V[2]; probe[11] = on; probe[32] = s[14];
  cam.step(P, s.subarray(3, 7), V, on, toWater(probe, place), drive.water >= 0 ? (eyeFor += STEP / pace((drive.n - drive.water) * STEP)) : null, beside(on), drive.water >= 0 ? STEP / pace((drive.n - drive.water) * STEP) : STEP);
  drive.push(s, gasNow, cam); if (mode === 'drive' && !ended) { if (i.gas > .1 || Math.abs(i.steer) > .1) drive.hands = (drive.hands || 0) + 1; swing(s); }
  if (drive.parts && !drive.free && drive.water < 0 && s[14] < 99 && (s[14] > 1.4 * TICKS || (s[14] > .3 * TICKS && s[16] >= place.last_m - 1))) drive.free = breaks(drive, s); // no more road until the sea: the armchair leaves the pickup
  if (over && drive.water < 0 && s[2] <= place.sea_z) event({ type: 'water', force: 1, at: [s[0], s[1], place.sea_z] });
  if (!over && drive.water < 0) for (const e of core.events) event(e);
  if (JUMPS.has(now) && !ended && drive.landed != null && drive.lip >= 0) { smoothFor = on > .7 ? smoothFor + 1 : 0; if (smoothFor > 1.5 * TICKS) arrived(); }
  // a car that has come to a stop before the end: three seconds, then the next try
  if (mode === 'drive' && !ended) { if (s[13] > 2) stood = 1; else if (stood && s[13] < .8 && ++stood > 3 * TICKS) { stood = 0; again(); } else if (!stood && drive.n % (6 * TICKS) === 3 * TICKS) keysFor(3); }
  if (ended) { const since = (drive.n - ended.t) * STEP;
    if (ended.stars === 0) { if (since > (drive.water >= 0 ? 3.2 : .9)) again(); } // the water: crown, then the jet at 1.3 to 2.8 s
    else if (mode === 'watch') { if (since > 6.5) again(true); }
    else if (!shown && since > (ended.kind === 'sea' ? 2.8 : .7)) panel(true); }
}
// in a long flight the eye swings out to the side, and it is back behind the car before the road comes
function beside(on) { if (!place.flight || drive.lip < 0 || on > .2 || drive.landed != null || drive.water >= 0) return 0; const p = (drive.n - drive.lip) / place.flight; return smooth(.02, .3, p) * (1 - smooth(.66, .9, p)); }
const probe = new Float32Array(40);
function event(e) {
  if (e.type === 'touch' || e.type === 'water') drive.mark(e.type, e);
  if (snd && heard && (e.type === 'touch' || e.type === 'water')) snd.hit(e.type, e.type === 'water' ? 1 : e.force, ctx.currentTime + .003);
  if (e.type === 'lip') drive.lips.push(drive.n - 1);
  if (e.type === 'lip' && drive.lip < 0) { drive.lip = drive.n - 1; if (mode === 'drive') core.auto(false); }
  if (e.type === 'landed' && e.clean) { (drive.lands = drive.lands || []).push({ ...e.clean }); if (drive.landed == null) { drive.landed = drive.n; const L = place.land; if (L && e.at) drive.beside = Math.abs((e.at[0] - L[0]) * L[3] - (e.at[1] - L[1]) * L[2]) / (Math.hypot(L[2], L[3]) || 1); } } // metres beside the middle
  if (e.type === 'water' && drive.water < 0) { drive.water = drive.n - 1; const T = place.target; if (!ended) { if (T) { const off = Math.hypot(e.at[0] - T[0], e.at[1] - T[1]), d = off / T[3], mid = d < .2, best = mid && played() && wide() && off < SWING[now][1]; drive.tip = !played() ? 'The car did that by itself. Your turn.' : !mid ? 'Two stars: hit the middle.' : wide() ? 'Wide enough. Now closer to the middle.' : THIRD; finish('sea', best ? 3 : mid && played() ? 2 : d < 6 ? 1 : 0, best ? 'Perfect' : mid ? 'Bullseye' : d < 1.05 ? 'Close' : 'Splash'); } else finish('sea', 0, ''); } }
  if (e.type === 'lost' && e.cause === 'water' && drive.water < 0) event({ type: 'water', force: 1, at: [...e.at] });
  if (e.type === 'lost' && !ended) finish('lost', 0, '');
  if (e.type === 'finish') { if (place.target) over = true; else arrived(); } }
function arrived() { if (!ended) { const l = drive.lands || [], c = l.length ? l.reduce((a, b) => ((b.into_ms || 0) > (a.into_ms || 0) ? b : a)) : null, x = c ? Math.abs(c.nose_deg || 0) / 9 + Math.abs(c.lean_deg || 0) / 9 + Math.max(0, (c.into_ms || 0) - 5) / 6 + (drive.beside || 0) / 1.6 : .5, best = x < 2.2 && wide() && (drive.beside || 0) < SWING[now][1]; drive.tip = x >= 2.2 ? 'Two stars: land in the middle.' : wide() ? 'Wide enough. Now closer to the middle.' : THIRD; finish('land', best ? 3 : x < 2.2 ? 2 : 1, best ? 'Perfect' : x < 2.2 ? 'Clean' : 'Rough'); }
}
const THIRD = 'Third star: swing wide to both sides first, then hit the middle.';
function finish(kind, stars, word) { if (mode === 'drive') runs++; ended = { kind, stars, word, t: drive.n }; drive.end = drive.n; if (stars > 0) { kept = drive; ready = null; } }

// ---------------------------------------------------------------- what the player does
function wake(kind) {
  if (paused) goOn(); loud(); document.body.dataset.by = kind;
  if (mode !== 'watch') return;
  mode = 'drive'; document.body.classList.add('on-road'); keysFor(3);
  if (drive.lip >= 0) again(); else if (!place.stair) core.auto(false); // over the edge already: from the start again, so that nobody wakes up in the middle of a fall
}
// one click before everything is there is not lost
let early = null; for (const e of ['pointerdown', 'keydown']) addEventListener(e, (x) => { if (!started && !(x.target && x.target.closest && x.target.closest('a, button'))) early = e === 'keydown' ? 'keys' : x.pointerType === 'mouse' ? 'mouse' : 'touch'; });
const touchy = () => matchMedia('(pointer: coarse)').matches;
function go() { if (busy || !ended) return; if (shown) next(); else if (mode === 'drive' && !ended.stars && drive.n - ended.t > .9 * TICKS) again(); } // after a miss one need not wait for the end of the splash
function again(watch = false) { if (busy || performance.now() < restartAt) return; restartAt = performance.now() + 260; veil(() => { fresh(watch); }); }
function next() { const i = COURSES.indexOf(now); let id = null; for (let k = 1; k <= COURSES.length && !id; k++) { const c = COURSES[(i + k) % COURSES.length]; if (bins[c]) id = c; }
  if (busy || id === now || !id) { again(); return; }
  busy = true; const v = $('veil'); v.classList.add('on'); Promise.all([bins[id], new Promise((r) => setTimeout(r, 160))]).then(([b]) => { now = id; g.course(b.mesh); road(b.road); fresh(true); }).catch(() => { bins[id] = null; fresh(false); }).finally(() => { busy = false; v.classList.remove('on'); }); }
function veil(fn) { const v = $('veil'); v.classList.add('on'); setTimeout(() => { fn(); v.classList.remove('on'); }, 85); }

// ---------------------------------------------------------------- sound: begins with the first touch, as browsers want it
// Behind the first pictures, a few milliseconds each: the physics runs itself in, the engine's loops are made, then the instrument. So the touch only has to wake it.
function prepare() {
  if (!warm) { warm = !core.warm || core.warm(5); return; } if (snd || !ctx || !prepareSound(wanted ? 9 : 4)) return;
  snd = createSound(ctx, ctx.destination, song); snd.quiet(quiet, 0); if (wanted) loud();
}
function open() { const A = window.AudioContext || window.webkitAudioContext; if (A) try { ctx = new A({ latencyHint: 'interactive' }); } catch { /* then without sound */ } }
function loud() {
  wanted = true; if (!ctx) return;
  const on = () => { if (!heard && snd && ctx.state === 'running') { heard = true; snd.start(ctx.currentTime + .01); } };
  if (ctx.state === 'running') on(); else ctx.resume().then(on).catch(() => {});
}
for (const e of ['touchend', 'click']) addEventListener(e, () => { if (ctx && !heard) loud(); }, { passive: true }); // some phones count only these as a touch
function hush() { quiet = !quiet; $('hush').setAttribute('aria-pressed', quiet); if (snd) snd.quiet(quiet, ctx.currentTime); }

// ---------------------------------------------------------------- the few things one reads
let hintOff = 0;
function keysFor(secs) { // the keys, for three seconds
  const by = document.body.dataset.by, h = $('hint');
  h.innerHTML = by === 'touch' ? '<span>Hold to go</span><span>Slide your thumb to steer</span>' : by === 'pad' ? '<span><kbd>A</kbd> go</span><span>Stick to steer</span><span><kbd>Y</kbd> again</span>' : '<span><kbd>\u2191</kbd> go</span><span><kbd>\u2190</kbd><kbd>\u2192</kbd> steer</span><span><kbd>R</kbd> again</span>';
  h.classList.add('on'); clearTimeout(hintOff); hintOff = setTimeout(() => h.classList.remove('on'), secs * 1000);
}
function panel(on) {
  shown = on; $('hint').hidden = on; const p = $('end'); if (!on) { p.classList.remove('on'); shut(); return; }
  $('hint').classList.remove('on'); $('word').textContent = ended.word; $('tip').textContent = ended.stars < 3 ? drive.tip || '' : ''; [...$('stars').children].forEach((s, i) => s.classList.toggle('lit', i < ended.stars)); p.classList.add('on'); clipButton('idle'); setTimeout(() => { if (shown) card(); }, 900);
}
function clipButton(state, part = 0) { const b = $('save'); b.dataset.state = state; b.style.setProperty('--part', part); $('savetext').textContent = state === 'busy' ? 'Saving' : state === 'share' ? 'Share' : state === 'done' ? 'Saved' : 'Save this as a clip'; }

// ---------------------------------------------------------------- the card: the big game on Steam, and where to follow. What stands on it comes from settings.txt.
// Never before the first run is over, never twice in five minutes, one click closes it. Nothing is loaded from those places; they are only links.
let runs = 0, cardAt = -Infinity, set = {};
async function settle() { try { const t = new TextDecoder().decode(files ? await files['settings.txt']() : await fetch('/settings.txt', { cache: 'no-cache' }).then((r) => (r.ok ? r.arrayBuffer() : new ArrayBuffer(0)))); for (const l of t.split(/\r?\n/)) { const m = l.match(/^\s*(\w+)\s*=\s*(\S+)\s*$/); if (m) set[m[1].toLowerCase()] = m[2]; } } catch { /* then without the card */ } }
function card() {
  if (!runs || performance.now() - cardAt < 5 * 60000) return; const web = (k) => (/^https:\/\//.test(set[k] || '') ? set[k] : null), box = $('cardtext'); box.textContent = '';
  const line = (t) => { const p = document.createElement('p'); p.textContent = t; box.append(p); }, row = (l) => { const d = document.createElement('div'); d.className = 'row'; for (const [t, u, main] of l) { const a = document.createElement('a'); a.href = u; a.textContent = t; a.target = '_blank'; a.rel = 'noopener'; if (main) a.className = 'main'; d.append(a); } box.append(d); };
  if (web('steam')) { const u = new URL(web('steam')); u.searchParams.set('utm_source', set.from || 'browser'); u.searchParams.set('utm_campaign', 'wishlist'); u.searchParams.set('utm_content', 'browser_game'); line('The big one is coming to Steam. Put it on your wishlist.'); row([['Wishlist on Steam', u.href, 1]]); }
  const l = [['X', web('x')], ['TikTok', web('tiktok')], ['YouTube', web('youtube')]].filter((x) => x[1]); if (l.length) { line('Follow the crashes.'); row(l); }
  if (box.childElementCount) { cardAt = performance.now(); $('card').classList.add('on'); }
}
function shut() { $('card').classList.remove('on'); }
$('shut').onclick = () => { shut(); $('shut').blur(); };

// ---------------------------------------------------------------- the clip of the last try
let stop = null, ready = null;
async function save() {
  if (ready) { try { await navigator.share({ files: [ready] }); } catch { /* closed again */ } return; }
  if (busy) { if (stop) stop.abort(); return; } if (!kept) return;
  if (kept === drive) while (drive.n <= lastOf(drive) && drive.n - drive.end < 6 * TICKS) tick(); // whoever is quick with the button: the record first runs on to the end of the jet
  busy = true; stop = new AbortController(); clipButton('busy'); dry();
  try {
    const blob = await makeClip({ g, drive: kept, info: known[kept.course], song: kept.song, signal: stop.signal, onPart: (x) => clipButton('busy', x) });
    const file = new File([blob], 'stunt-studio-' + kept.course + (blob.type.includes('webm') ? '.webm' : '.mp4'), { type: blob.type });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { ready = file; clipButton('share'); }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); clipButton('done'); }
    window.dispatchEvent(new CustomEvent('clip', { detail: file }));
  } catch (e) { clipButton('idle'); if (e.name !== 'AbortError') console.warn('clip: ' + e.message); }
  busy = false; stop = null; last = 0; g.shot(0, 0); dry();
}

// ---------------------------------------------------------------- the picture, between two ticks
function size() { const d = Math.min(devicePixelRatio || 1, 3); g.size(Math.max(2, Math.round(innerWidth * d)), Math.max(2, Math.round(innerHeight * d)), 1); }
function draw(dt) { clock += dt; g.frame(drive.frame(drive.n - 2 + left, innerWidth / innerHeight, clock, dt, f)); }
function run() { if (!raf && started) { last = 0; raf = requestAnimationFrame(loop); } }
function loop(t) {
  raf = requestAnimationFrame(loop);
  const dt = last ? Math.min(.1, (t - last) / 1000) : 1 / 60; last = t;
  if (busy && stop) return; // the machine draws the clip
  draw(forward(dt));
}
function forward(dt) {
  prepare(); const slow = pace(drive.water < 0 ? null : (drive.n - 2 + left - drive.water) / TICKS); left += dt * TICKS * slow; let k = 0; while (left >= 1) { left -= 1; tick(); if (++k > 14) { left = 0; break; } }
  if (snd && heard) snd.update(drive.ear(drive.n - 2 + left, place, ear), ctx.currentTime + .004, dt);
  return dt * slow; // so much time has gone by in the world
}
function pause() { cancelAnimationFrame(raf); raf = 0; if (ctx && ctx.state === 'running') ctx.suspend(); }
function unpause() { run(); if (ctx && heard) ctx.resume(); }
// whoever leaves in the middle of a drive finds the car where it was, and goes on with a click; at the start and at the end nothing asks
let paused = false;
const playing = () => started && mode === 'drive' && !shown && !busy;
function rest() { if (paused || !playing()) return; paused = true; pause(); $('resttext').textContent = touchy() ? 'Tap to go on' : 'Click to go on'; document.body.classList.add('resting'); card(); }
function goOn() { if (!paused) return; paused = false; document.body.classList.remove('resting'); shut(); unpause(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); if (!stop) pause(); } else if (!paused) unpause(); });
addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus()) rest(); }, 150)); // the keys go elsewhere now, for example to the page round the game

// ---------------------------------------------------------------- full screen, where the browser has it (not on an iPhone)
const page = document.documentElement, isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function full() { if ($('full').hidden) return; const f = isFull() ? document.exitFullscreen || document.webkitExitFullscreen : page.requestFullscreen || page.webkitRequestFullscreen; try { const p = f.call(isFull() ? document : page); if (p && p.catch) p.catch(() => {}); } catch { /* then not */ } }
$('full').hidden = !(document.fullscreenEnabled || document.webkitFullscreenEnabled); $('full').onclick = () => { full(); $('full').blur(); };
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => $('full').setAttribute('aria-pressed', isFull()));
addEventListener('resize', () => { if (g) { size(); if (!raf) draw(0); } });
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); started = false; cancelAnimationFrame(raf); raf = 0; });
canvas.addEventListener('webglcontextrestored', async () => { try { g = await createGfx(canvas, { quality: 'auto', anyway }); g.car(cars[ride]); g.look('last_light'); size(); g.course((await bins[now]).mesh); started = true; run(); } catch (e) { sorry(e); } });
$('hush').onclick = () => { loud(); hush(); $('hush').blur(); };
$('again').onclick = () => again(); $('car').onclick = otherCar; $('next').onclick = () => { if (!busy) next(); }; $('save').onclick = save;

function sorry(e) {
  const m = String(e && e.message), b = $('retry'); let t = 'Something went wrong while the game was starting. Loading the page again often helps.', go = 'Load again', to = () => location.reload();
  if (m.startsWith('no webgl2')) { t = 'Your browser cannot show this game yet. A newer Chrome, Edge, Firefox or Safari can. If yours is new, switch on \u201chardware acceleration\u201d in its settings and load the page again.'; }
  else if (m.startsWith('slow card')) { t = 'Your browser is drawing without the graphics card, so the game would crawl. Switch on \u201chardware acceleration\u201d in the browser\u2019s settings and load the page again.'; go = 'Try it anyway'; to = () => { history.replaceState(null, '', location.pathname + location.search + '#anyway'); location.reload(); }; }
  else if (m.startsWith('missing')) t = 'A part of the game did not arrive. Please check your connection and load the page again.';
  $('why').textContent = t; b.textContent = go; b.hidden = false; b.onclick = to; document.body.classList.add('sorry'); console.warn(e && (e.stack || e.message)); }
begin().catch(sorry);

// for our own tests only: drive the game by hand, picture by picture
window.STUNT = { get drive() { return drive; }, get kept() { return kept; }, get mode() { return mode; }, get ended() { return ended; }, get paused() { return paused; }, rest, goOn, get g() { return g; }, get core() { return core; }, get snd() { return snd; }, get ctx() { return ctx; }, get song() { return song; }, get course() { return now; },
  hold() { cancelAnimationFrame(raf); raf = 0; started = false; }, free() { started = true; run(); }, move(dt) { draw(forward(dt)); }, goto(id) { now = id; return bins[id].then((b) => { g.course(b.mesh); road(b.road); fresh(true); }); }, again, save,
  async wear(id) { const b = await fetchBin(`car_${id}.bin`); cars[ride] = b; g.car(b); fresh(false); },
  listen: (solo) => { const d = kept || drive, [a, b] = span(d); return clipSound(d, a, b, known[d.course], d.song, 48000, solo); } };
