// Stunt Studio, made by Stockout Studio
// game.js: puts the parts together. No menu: a picture at once, the car rolls by itself; the first click, touch or key makes it yours, and from then on nobody else steers.
import { loadCore } from './core.js';
import { createGfx } from './gfx.js';
import { Drive, emptyFrame, toWater, pace, TICKS } from './drive.js';
import { makeCamera, smooth } from './camera.js';
import { createInput } from './input.js';
import { createSound, prepareSound, SONGS } from './sound.js';
import { makeClip, clipSound, span, lastOf, lastSeconds } from './clip.js';
import { partsOf, breaks } from './loose.js';
import { poolD } from './park_ground.js';

const anyway = location.hash === '#anyway', STEP = 1 / TICKS, $ = (id) => document.getElementById(id), body = document.body, page = document.documentElement;
const PLACES = ['fall', 'flip', 'stunt', 'park', 'double'], CARS = ['truck', 'hyper', 'hatch', 'blade', 'jewel'], TRUCK = 'living'; // THE LIVING ROOM drives in the park only
const files = window.STUNT_FILES || null; // the one-file version carries its data inside
async function fetchBin(name) {
  if (files) { if (!files[name]) throw new Error('missing ' + name); return files[name](); }
  for (let i = 0; ; i++) try { const r = await fetch('data/' + name); if (!r.ok) throw new Error(r.status); return await r.arrayBuffer(); } catch (e) { if (i > 1) throw new Error('missing ' + name + ' ' + e.message); await new Promise((r) => setTimeout(r, 700)); } // a weak line gets three tries
}

let g, core, canvas = $('see'), input, cam = makeCamera();
let now = 'fall', ride = 'truck', place = {}, drive = null, mode = 'watch', left = 0, view = 0, last = 0, clock = 0, raf = 0, started = false, busy = false, ended = null, shown = null, kept = null, restartAt = 0, misses = 0;
let ctx = null, snd = null, song = null, quiet = false, heard = false, wanted = false, warm = false;
const f = emptyFrame(), ear = {}, bins = {}, garage = {}, bodies = {}, still = { gas: 0, brake: 0, steer: 0, keys: false, nitro: false, hand: false, pitch: 0, roll: 0, yaw: 0 };

// ---------------------------------------------------------------- loading: the first picture first; what comes next is fetched while one drives here
const once = (shelf, id, how) => (shelf[id] = shelf[id] || how().catch((e) => { shelf[id] = null; throw e; }));
const get = (id) => once(bins, id, () => (id === 'park' ? fetchBin('car_parked.bin').then((parked) => ({ parked })) : Promise.all([fetchBin(`course_${id}.bin`), fetchBin(`mesh_${id}.bin`)]).then(([road, mesh]) => { road.name = mesh.name = id; return { road, mesh }; })));
const car = (id) => once(garage, id, () => Promise.all([fetchBin(`car_${id}.bin`), id === TRUCK ? core.need(TRUCK) : null]).then(([b]) => { bodies[id] = b; return b; }));
async function begin() {
  const parts = Promise.all([loadCore(fetchBin), createGfx(canvas, { quality: 'auto', anyway }), car('truck'), get('fall')]);
  open(); if (ctx) ctx.suspend().catch(() => {}); // the browser takes a tenth to half a second to open the loudspeaker and stands still meanwhile: here nobody sees it, the files are still on their way and the card builds its programs
  const [c, gg, buffer, one] = await parts;
  core = c; g = gg; await core.ready; if (!core.real) PLACES.splice(PLACES.indexOf('park'), 1); // a browser that cannot run the big game's driving gets the old law: no park, no nitrous, no way back in time
  if (!core.real) for (const t of thumb()) if (t.dataset.as !== 'brake') t.remove();
  g.car(buffer); g.look('last_light'); size(); lay('fall', one); fresh(true);
  input = createInput(canvas, { wake, go, again: () => { if (paused) goOn(); again(); }, quiet: hush, car: () => { if (paused) goOn(); otherCar(); }, full, rest: () => (paused ? goOn() : rest()), clip, next: () => { if (mode !== 'watch') { if (paused) goOn(); next(); } }, place: thumbAt, thumbs });
  draw(0); canvas.classList.add('lit'); body.classList.add('lit'); $('go').textContent = touchy() ? 'Tap to drive' : 'Click to drive'; $('backkey').textContent = BACK; started = true; run(); if (early) wake(early);
  await learn(0); settle(); if (mode !== 'watch') ahead();
}
const tunes = [], SINGS = { fall: 0, flip: 0, stunt: 1, park: 0, double: 1 }; // which song goes with which place
const learned = {}, learn = (i) => once(learned, i, async () => { tunes[i] = { ...SONGS[i], buffer: await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await fetchBin(SONGS[i].file)) }; if (!song) { song = tunes[i]; if (snd) snd.song(song); } }).catch(() => {}); // on its way already: not asked for twice; it does not come: then without it
// Nothing is fetched before it is likely to be needed: whoever leaves after the first fall has not loaded the rest.
const AHEAD = { fall: () => [() => get('flip')], flip: () => [() => learn(1), () => get('stunt'), film, () => car('hyper')], stunt: () => [() => learn(1), () => core.real && get('park'), () => core.real && car(TRUCK)], park: () => [() => car(TRUCK), () => get('double')], double: () => [() => learn(1)] };
async function ahead() { for (const job of AHEAD[now]()) try { await job(); } catch { /* it is asked for again when it is needed */ } }

// ---------------------------------------------------------------- a place, a vehicle
/** the place itself: what one sees and what the wheels drive on */
function lay(id, b) {
  now = id; body.classList.toggle('park', id === 'park');
  if (id === 'park') { const p = g.park({ parked: b.parked }); p.ground.name = 'park'; core.course(p.ground); } else { g.course(b.mesh); core.course(b.road); }
  core.vehicle(ride); road();
}
function wear(id) { ride = id; g.car(bodies[id]); core.vehicle(id); }
// under the dark cover: work that takes a moment. fn may wait for files
async function cover(fn, text = '') { if (busy) return; busy = true; if (core.back.on) core.back.stop(); const v = $('veil'); v.textContent = text; v.classList.add('on'); try { await new Promise((r) => setTimeout(r, text ? 260 : 160)); await fn(); } catch (e) { console.warn(e.message); if (!drive || drive.course !== now) fresh(false); } busy = false; v.classList.remove('on'); }
let met = false; // the monster truck: the second vehicle in the park, whichever car one came with
function otherCar() {
  if (busy || mode === 'watch') return; const list = now === 'park' ? [CARS[0], TRUCK, ...CARS.slice(1)] : CARS; let id = list[(list.indexOf(ride) + 1) % list.length]; if (now === 'park' && !met) id = TRUCK; if (id === TRUCK) { met = true; told.truck = true; }
  restartAt = 0; cover(async () => { await car(id); wear(id); road(); fresh(now === 'park'); const i = CARS.indexOf(id) + 1; if (i && CARS[i]) car(CARS[i]).catch(() => {}); }); // the next one is fetched while this one is driven
}
function next() {
  if (busy) return; const id = PLACES[(PLACES.indexOf(now) + 1) % PLACES.length]; misses = 0;
  cover(async () => { const b = await get(id); if (ride === TRUCK && id !== 'park') wear(before); if (id === 'park') before = ride; lay(id, b); fresh(true); ahead(); }, id === 'park' ? 'Stunt Park' : '');
}
let before = 'truck'; // the car one came to the park with
const dry = () => { const w = g && g.water; if (w) w.stop(); }; // the real water (water.js, it lives in the picture) forgets the last splash

// ---------------------------------------------------------------- one try
// Before a course is shown the computer drives it once, unseen, as far as the edge: then the game knows how long the way to it is, and a try can
// begin two bars of the song before the edge. That is what makes "again" quick, and the drop of the bass lands on the edge.
// Stars: one for getting there, two for the middle or a soft landing, three for the same with nitrous. Holding the gas alone is worth two on the great fall and the backflip, one on the others.
const played = () => (drive.hands || 0) > .4 * TICKS, breath = () => { let k = 0; for (let i = 0; i < drive.n; i++) if (drive.open(i) > .5) k++; return k / TICKS; }; // seconds of nitrous in this try
const NITRO = { fall: 2, flip: .1, stunt: 1 }; // so much of it for the third star
const JUMPS = new Set(['flip', 'double']), LEAD = Math.round(3.42 * TICKS), known = {}, RING = { fall: 60 }; // the outermost ring in the sea as the picture has it, metres
function road() {
  const k = now + ' ' + ride; if (known[k]) { place = known[k]; return; } if (now === 'park') { place = known[k] = { park: true, lip_m: [], sea_z: 0, target: null, stair: false, last_m: Infinity }; return; }
  let edge = 0, metres = 0, flight = 0, level = 0, levelAt = 0, loop = false, land = null;
  const seek = (stop) => {
    core.reset(0); core.auto(true); const s = core.s;
    for (let i = 1; i <= stop; i++) {
      core.step(still); const rise = 2 * (s[3] * s[5] - s[6] * s[4]), top = 1 - 2 * (s[3] * s[3] + s[4] * s[4]); // how far the nose points up; the roof's height
      if (Math.abs(rise) < .035 && top > .9) { level = i; levelAt = s[16]; }
      if (!edge && top < -.2) { edge = level; metres = levelAt; loop = true; return; } // a loop: it begins where the road begins to rise
      for (const e of core.events) { if (!edge && e.type === 'lip') { edge = i; metres = s[16]; if (!JUMPS.has(now)) return; } else if (edge && e.type === 'landed') { flight = i - edge; land = [e.at[0], e.at[1], s[7], s[8]]; return; } }
    }
  };
  seek(40 * TICKS); let from = null;
  if (edge > LEAD + 30 && core.save) { const lip = edge; seek(lip - LEAD); from = core.save(); edge = lip; }
  const i = core.info || {}; place = known[k] = { from, flight, land, loop, stair: now === 'fall', last_m: i.target && i.lip_m ? i.lip_m[i.lip_m.length - 1] : Infinity, lip_m: edge ? [metres] : i.lip_m || [], target: i.target ? [i.target[0], i.target[1], i.target[2], RING[now] || i.target[3]] : null, sea_z: i.sea_z || 0 };
}
function fresh(intro) {
  if (core.back && core.back.on) core.back.stop(); core.reset(0); core.auto(mode === 'watch'); if (place.from && mode !== 'watch') { core.restore(place.from); core.events.length = 0; } if (!core.real && place.stair) core.auto(true); // (the old law's great fall hangs on one way to the edge)
  const stays = place.park && drive && drive.course === 'park' && drive.lip >= 0; drive = new Drive(now, core.s[15] || 0); drive.stair = place.stair; drive.dry = !!place.park; drive.parts = place.target ? partsOf(bodies[ride]) : null; stood = 0; ended = null; left = 0; view = 0; smoothFor = eyeFor = 0; deep = null; over = false; ready = null; loudAt.length = 0;
  const s = core.s; cam.open = place.park ? core.ray : null; cam.big = ride === TRUCK ? 1 : 0; cam.wide = place.stair; cam.reset(s.subarray(0, 3), s.subarray(3, 7), intro); cam.step(s.subarray(0, 3), s.subarray(3, 7), s.subarray(7, 10), 1, null, null, 0, STEP); drive.push(s, 0, cam);
  dry(); panel(null); song = tunes[SINGS[now]] || tunes[0] || null; drive.song = song; if (snd) { snd.again(ctx.currentTime, stays); snd.big(ride === TRUCK); if (!stays) snd.song(song); }
}
// the old law stands still in the water; there the car keeps some of its way, slows down and sinks by the game's own hand
let deep = null, over = false, stood = 0; // stood: 0 not moved yet, then how long the car has been standing (ticks); over: the course has ended above the sea
function sink(s) {
  if (!deep) deep = [...drive.frame(drive.n - 1, 1, 0, 0, f).pose, ...drive.at(drive.n - 1).subarray(7, 10)];
  if (drive.water < 0) { deep[9] -= 9.81 * STEP; for (let a = 0; a < 3; a++) deep[a] += deep[7 + a] * STEP; } // the last metres of the way down to the sea
  else { const k = Math.exp(-3.4 * STEP); for (let a = 0; a < 3; a++) { const to = a === 2 ? -2.2 : 0; deep[7 + a] = (deep[7 + a] - to) * k + to; deep[a] += deep[7 + a] * STEP; } }
  for (let a = 0; a < 3; a++) { s[a] = deep[a]; s[7 + a] = deep[7 + a]; } for (let a = 3; a < 7; a++) s[a] = deep[a]; s[13] = Math.hypot(deep[7], deep[8], deep[9]); s[14] = 99; for (let w = 20; w < 52; w += 8) s[w] = 0;
}
let gasNow = 0, smoothFor = 0, eyeFor = 0; // eyeFor: seconds since the hit on the watcher's clock
const probe = new Float32Array(40), loudAt = [];
function tick() {
  const s = core.s, mine = mode === 'drive' && !ended, i = mine ? (test || input.read()) : mode === 'drive' && ended.kind === 'land' ? { ...still, brake: drive.n - ended.t < 1.2 * TICKS ? .35 : 1 } : still;
  core.step(i); if (!core.swims && (drive.water >= 0 || over)) sink(s); gasNow = mode === 'watch' ? (drive.water < 0 ? .55 : 0) : mine ? i.gas : 0;
  const on = (s[20] + s[28] + s[36] + s[44]) / 4, P = s.subarray(0, 3), V = s.subarray(7, 10); let hit = 0;
  if (drive.lip < 0 && place.lip_m.length && s[16] >= place.lip_m[0] + (place.loop ? 0 : 2)) drive.lip = drive.n; // a loop has no edge, and whoever creeps over one is not reported
  for (const e of core.events) if (e.type === 'touch' || e.type === 'landed' || e.type === 'hit') hit = Math.max(hit, (e.force || 0) * (e.type === 'hit' ? .7 : 1));
  if (hit > .05) cam.kick(hit);
  probe[2] = P[2]; probe[9] = V[2]; probe[11] = on; probe[32] = s[14];
  const wet = drive.water >= 0 ? STEP / pace((drive.n - drive.water) * STEP) : 0; cam.step(P, s.subarray(3, 7), V, on, toWater(probe, place), wet ? (eyeFor += wet) : null, beside(on), wet || STEP);
  drive.push(s, gasNow, cam); if (mine) { if (i.gas > .1 || Math.abs(i.steer) > .1) drive.hands = (drive.hands || 0) + 1; if (i.nitro && s[60] > 0) told.nitro = true; }
  if (drive.parts && !drive.free && drive.water < 0 && s[14] < 99 && (s[14] > 1.4 * TICKS || (s[14] > .3 * TICKS && s[16] >= place.last_m - 1))) drive.free = breaks(drive, s); // no more road until the sea: the armchair leaves the pickup
  if (over && drive.water < 0 && s[2] <= place.sea_z) event({ type: 'water', force: 1, at: [s[0], s[1], place.sea_z] });
  if (drive.water < 0) for (const e of core.events) event(e);
  if (place.park) { if (mode === 'drive') stroll(s, on); if (drive.n > 100 * TICKS) { const k = 40 * TICKS; drive.drop(k); view -= k; if (ended) ended.t -= k; } }
  if (JUMPS.has(now) && !ended && drive.landed != null && drive.lip >= 0) { smoothFor = on > .7 ? smoothFor + 1 : 0; if (smoothFor > 1.5 * TICKS) arrived(); }
  // a car that has come to a stop before the end: three seconds, then the next try; one that never moved: the keys once more
  if (mine && !ended) { if (s[13] > 2) stood = 1; else if (stood && !place.park && s[13] < .8 && ++stood > 3 * TICKS) { stood = 0; again(false, true); } else if (!stood && drive.n % (6 * TICKS) === 3 * TICKS) keysFor(3); if (!told.nitro && core.real && now === 'fall' && drive.lips.length && on > .9 && s[13] > 25) say('nitro'); }
  if (ended) { const since = (drive.n - ended.t) * STEP;
    if (mode === 'watch') { if (since > (ended.stars ? 6.5 : 3.5)) again(true); }
    else if (ended.stars === 0) { if (misses > 2 && !shown && since > .8) panel('way'); if (since > (shown ? 7 : ended.long ? 5.5 : place.park ? 6 : ended.kind === 'sea' ? 3.2 : 2.4)) again(false, true); } // the water: crown, then the jet at 1.3 to 2.8 s
    else if (!shown && since > (ended.kind === 'sea' ? 2.8 : .7)) panel('end'); }
}
// in a long flight the eye swings out to the side, and it is back behind the car before the road comes
function beside(on) { if (!place.flight || drive.lip < 0 || on > .2 || drive.landed != null || drive.water >= 0) return 0; const p = (drive.n - drive.lip) / place.flight; return smooth(.02, .3, p) * (1 - smooth(.66, .9, p)); }
function ring(type, force) { // what one hears of metal, bricks and pins: the first few of a heap, not two hundred at once
  if (force < .04) return; const t = drive.n; while (loudAt.length && loudAt[0] < t - 12) loudAt.shift(); if (loudAt.length > 8) return; loudAt.push(t); drive.noise(type, force); if (snd && heard) snd.hit(type, force, ctx.currentTime + .003);
}
function event(e) {
  const pond = place.park && e.type === 'water' && poolD(e.at[0], e.at[1]) < 4;
  if (e.type === 'hit') ring('hit', e.force * .9); if (e.type === 'thing') { ring(e.what, e.force * (e.by === 'me' ? 1 : .6)); if (e.by === 'me' && mode === 'drive') { drive.met = drive.n; if (e.what === 'car' && ride !== TRUCK && !bumped) bumped = Math.max(1, free); } return; }
  if (pond && drive.splash && drive.n - drive.splash < TICKS) return; if (pond) drive.splash = drive.n;
  if (e.type === 'touch' || e.type === 'water') drive.mark(e.type, pond ? { at: e.at, force: Math.max(.25, e.force) } : e);
  if (snd && heard && (e.type === 'touch' || e.type === 'water')) snd.hit(e.type, e.type === 'water' && !pond ? 1 : e.force, ctx.currentTime + .003);
  if (pond) return;
  if (e.type === 'lip') drive.lips.push(drive.n - 1);
  if (e.type === 'lip' && drive.lip < 0) { drive.lip = drive.n - 1; if (mode === 'drive') core.auto(false); }
  if (e.type === 'landed' && e.clean) { drive.lands.push({ ...e.clean, t: drive.n - 1, air: e.air_s || 0 }); if (drive.landed == null) { drive.landed = drive.n; const L = place.land; if (L && e.at) drive.beside = Math.abs((e.at[0] - L[0]) * L[3] - (e.at[1] - L[1]) * L[2]) / (Math.hypot(L[2], L[3]) || 1); } } // metres beside the middle
  if (e.type === 'water' && drive.water < 0) { drive.water = drive.n - 1; const T = place.target; if (!ended) { if (T) { const d = Math.hypot(e.at[0] - T[0], e.at[1] - T[1]) / T[3], mid = d < .2, k = breath(), best = mid && played() && (core.real ? k >= NITRO[now] : d < .03);
    drive.tip = !played() ? 'The car did that by itself. Your turn.' : !mid ? 'Two stars: hit the middle.' : !core.real ? '' : k ? 'Third star: more nitrous.' : 'Third star: again, with nitrous.'; finish('sea', best ? 3 : mid && played() ? 2 : d < 6 ? 1 : 0, best ? 'Perfect' : mid ? 'Bullseye' : d < 1.05 ? 'Close' : 'Splash'); } else finish('sea', 0, ''); } }
  if (e.type === 'lost' && e.cause === 'water' && drive.water < 0 && !place.park) event({ type: 'water', force: 1, at: [...e.at] });
  if (e.type === 'lost' && !ended) finish('lost', 0, '');
  if (e.type === 'finish') { if (place.target) over = true; else arrived(); } }
function arrived() { if (ended) return; const c = drive.lands.reduce((a, b) => ((b.into_ms || 0) > (a.into_ms || 0) ? b : a), {}), hard = c.into_ms || 0, k = breath(), soft = hard < 14 && Math.abs(c.lean_deg || 0) < 20, clean = soft && (drive.beside || 0) < 3.5, best = clean && (NITRO[now] && core.real ? k >= NITRO[now] : hard < 9); // the hardest landing counts, m/s into the road
  drive.tip = hard >= 14 ? (k ? 'Two stars: less nitrous.' : 'Two stars: softer. Lift off for a moment.') : !clean ? 'Two stars: land in the middle.' : NITRO[now] ? (core.real ? 'Third star: again, with a breath of nitrous.' : '') : 'Third star: softer still.'; finish('land', best ? 3 : clean ? 2 : 1, best ? 'Perfect' : clean ? 'Clean' : 'Rough'); }
function finish(kind, stars, word) {
  ended = { kind, stars, word, t: drive.n }; drive.end = drive.n; if (mode !== 'drive') return; runs++; if (stars > 0) { good++; misses = 0; kept = drive; ready = null; return; }
  if (!place.park) misses++; if (!told.time && core.real) { ended.long = true; say('time'); } // the first miss: that time can be turned back
}
// the park has no end: what is told there, each once, when it helps
let free = 0, bumped = 0; function stroll(s, on) { // bumped: when an ordinary car met the row of pickups for the first time
  if (ended) return; if (drive.lip < 0 && drive.n > 16 * TICKS) drive.lip = drive.n; // whoever does not jump gets the song all the same
  if (++free > 6 * TICKS && !told.nitro && on > .9 && s[13] > 6 && s[13] < 30) say('nitro');
  else if (!told.truck && ((bumped && free - bumped > 1.2 * TICKS) || free > 45 * TICKS)) say('truck');
  else if (!told.clip && told.truck && free > 20 * TICKS && on > .9 && ((drive.met && drive.n - drive.met > 1.5 * TICKS) || drive.lands.some((l) => l.air > 1.6 && drive.n - l.t > TICKS))) say('clip');
}

// ---------------------------------------------------------------- time runs backwards: while the key is held the record is read backwards, and where one lets go one drives on
let hands = still;
function back(dt) {
  if (mode !== 'drive' || !core.real || (busy && !core.back.on)) return false;
  if (!core.back.on) { if (!hands.back || !core.back.start()) return false; panel(null); told.time = true; hint(null); dry(); ready = null; }
  // out of a wreck and out of the sea at least to the moment before: nobody lets go where nothing can be driven any more
  const must = ended && !ended.stars ? ended.t - TICKS : drive.water >= 0 ? drive.water - TICKS : Infinity;
  const some = Math.min(dt, Math.max(0, core.back.at - drive.t0 - 2) / (7 * TICKS)); core.back.least -= dt - some; // not further back than this try: what was before it has not been driven
  if (core.back.run(some, hands.back || core.back.at - drive.t0 > must)) { view = core.back.at - drive.t0; return true; }
  drive.cut(core.s[15] - drive.t0 + 1); cam.read(drive.at(drive.n - 1), 34); ended = null; over = false; deep = null; eyeFor = smoothFor = 0; stood = 1; left = 0; view = drive.n - 1; loudAt.length = 0; if (drive.landed != null && drive.landed > drive.n) { drive.landed = null; } if (drive.splash >= drive.n) drive.splash = 0; if (kept === drive) kept = null;
  return false;
}

// ---------------------------------------------------------------- what the player does
function wake(kind) {
  if (paused) goOn(); loud(); body.dataset.by = kind;
  if (mode !== 'watch') return;
  mode = 'drive'; body.classList.add('on-road', 'driving'); keysFor(3); if (tunes[0]) ahead();
  if (drive.lip >= 0 || ended) again(); else if (core.real || !place.stair) core.auto(false); // over the edge already: from the start again, so that nobody wakes up in the middle of a fall
}
// one click before everything is there is not lost
let early = null; for (const e of ['pointerdown', 'keydown']) addEventListener(e, (x) => { if (!started && !(x.target && x.target.closest && x.target.closest('a, button'))) early = e === 'keydown' ? 'keys' : x.pointerType === 'mouse' ? 'mouse' : 'touch'; });
const touchy = () => matchMedia('(pointer: coarse)').matches;
function go() { if (busy || !ended || core.back.on || input.read().back) return; if (shown === 'end') next(); else if (mode === 'drive' && !ended.stars && drive.n - ended.t > (place.park ? 1.5 : .9) * TICKS) again(false, true); } // after a miss one need not wait for the end of the splash; gas while time runs back is for the drive that comes, not for the start
function again(watch = false, soft = false) { if (busy || performance.now() < restartAt) return; restartAt = performance.now() + 260; const v = $('veil'); v.textContent = ''; v.classList.add('on'); setTimeout(() => { if (!busy && !(soft && core.back.on)) fresh(watch); v.classList.remove('on'); }, 85); } // soft: nobody asked for it by name, so whoever turns back time in the same moment gets that

// ---------------------------------------------------------------- sound: begins with the first touch, as browsers want it
// Behind the first pictures, a few milliseconds each: the physics runs itself in, the engine's loops are made, then the instrument. So the touch only has to wake it.
function prepare() {
  if (!warm) { warm = !core.warm || core.warm(5); return; } if (snd || !ctx || !prepareSound(wanted ? 9 : 4)) return;
  snd = createSound(ctx, ctx.destination, song); snd.quiet(quiet, 0); snd.big(ride === TRUCK); if (wanted) loud();
}
let fell = 0; function open() { const A = window.AudioContext || window.webkitAudioContext; if (A) try { ctx = new A({ latencyHint: 'interactive' }); ctx.onerror = () => { if (++fell > 3) return; const old = ctx; ctx = snd = null; heard = false; open(); old.close().catch(() => {}); }; } catch { /* then without sound */ } } // a loudspeaker that fails in the middle is opened anew
function loud() {
  wanted = true; if (!ctx) return;
  const on = () => { if (!heard && snd && ctx.state === 'running') { heard = true; snd.start(ctx.currentTime + .01); } };
  if (ctx.state === 'running') on(); else ctx.resume().then(on).catch(() => {});
}
for (const e of ['touchend', 'click']) addEventListener(e, () => { if (ctx && !heard && mode === 'drive') loud(); }, { passive: true }); // some phones count only these as a touch
function hush() { quiet = !quiet; $('hush').setAttribute('aria-pressed', quiet); if (snd) snd.quiet(quiet, ctx.currentTime); }

// ---------------------------------------------------------------- the few things one reads
let hintOff = 0; const told = {}, by = () => body.dataset.by, key = (t) => `<kbd>${t}</kbd>`, BACK = /Mac|iP/.test(navigator.platform || '') ? 'Delete' : 'Backspace'; // told: every ability once, at the moment it helps
function hint(html, secs = 0) { const h = $('hint'); clearTimeout(hintOff); if (!html) { h.classList.remove('on'); for (const e of document.querySelectorAll('.tell')) e.classList.remove('tell'); return; } h.innerHTML = html.map((t) => `<span>${t}</span>`).join(''); h.classList.add('on'); hintOff = setTimeout(() => hint(null), secs * 1000); }
function keysFor(secs) { // how one drives, for three seconds
  hint(by() === 'touch' ? ['Hold to go', 'Slide to steer'] : by() === 'pad' ? [key('A') + ' go', 'Stick to steer', key('LT') + ' brake'] : by() === 'mouse' ? ['Hold to go, slide to steer', 'or ' + key('\u2191') + key('\u2190') + key('\u2192') + key('\u2193')] : [key('\u2191') + ' go', key('\u2190') + key('\u2192') + ' steer', key('\u2193') + ' brake'], secs);
}
const SAY = { nitro: ['Hold Shift', 'Hold B', 'nitrous', 'nitro'], time: ['Hold ' + BACK, 'LB', 'turn back time', 'time'], truck: ['C', 'D-pad', 'the monster truck', 'car'], clip: ['X', 'RB', 'saves a clip', 'clip'] };
let sayOff = 0; function say(what) { // one ability: the key and what it does; on a phone its own button lights up and says so. One after the other: only the way back in time may cut in
  if (told[what] || (what !== 'time' && performance.now() < sayOff)) return; told[what] = true; sayOff = performance.now() + 5500; const [k, p, words, place] = SAY[what], e = by() === 'touch' && document.querySelector(`[data-as="${place}"]`), secs = what === 'time' ? 5 : 4; if (by() !== 'touch') { const t = by() === 'pad' && p ? p : k; hint([t.startsWith('Hold ') ? `Hold ${key(t.slice(5))}: ${words}` : `${key(t)} ${words}`], secs); return; }
  hint(null); if (e) { e.classList.add('tell'); clearTimeout(hintOff); hintOff = setTimeout(() => hint(null), secs * 1000); }
}
// the panel at the lower edge: 'end' a finished try, 'way' the way on after three misses, 'rest' the pause, null nothing
function panel(what) {
  shown = what; const p = $('end'); p.className = what ? 'on ' + what : ''; body.classList.toggle('driving', mode === 'drive' && !what); if (!what) { shut(); return; }
  hint(null); const e = what === 'end'; $('word').textContent = e ? ended.word : ''; $('tip').textContent = e && ended.stars < 3 ? drive.tip || '' : ''; [...$('stars').children].forEach((s, i) => s.classList.toggle('lit', e && i < ended.stars)); clipButton('idle');
  if ((e && good > 1) || (what === 'rest' && runs)) setTimeout(() => { if (shown === what) card(); }, e ? 900 : 0);
}
function clipButton(state, part = 0) { const b = $('save'); b.dataset.state = state; b.style.setProperty('--part', part); $('savetext').textContent = state === 'busy' ? 'Saving' : state === 'share' ? 'Share' : state === 'done' ? 'Saved' : shown !== 'end' && drive && drive.n > 15 * TICKS ? 'Save the last 15 seconds' : 'Save this as a clip'; }
// the faint places under the thumb
const thumb = () => [...document.querySelectorAll('.thumb')], thumbAt = (x, y) => { for (const t of thumb()) { const r = t.getBoundingClientRect(); if (r.width && Math.hypot(x - r.x - r.width / 2, y - r.y - r.height / 2) < r.width / 2 + 7) return t.dataset.as; } return null; };
function thumbs(down) { for (const t of thumb()) t.classList.toggle('down', down.has(t.dataset.as)); }
let mouseOff = 0; addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons) return; body.classList.add('moving'); clearTimeout(mouseOff); mouseOff = setTimeout(() => body.classList.remove('moving'), 1800); }, { passive: true }); // while one drives the screen is empty; the buttons come when the mouse moves

// ---------------------------------------------------------------- the card: what the big game has that this one has not, and where to follow. The addresses come from settings.txt.
// Never before the first run is over, never twice in five minutes, one click closes it. Nothing is loaded from those places; they are only links.
let runs = 0, good = 0, cardAt = -Infinity, set = {}; const reel = {};
async function settle() { try { const t = new TextDecoder().decode(files ? await files['settings.txt']() : await fetch(page.dataset.settings, { cache: 'no-cache' }).then((r) => (r.ok ? r.arrayBuffer() : new ArrayBuffer(0)))); for (const l of t.split(/\r?\n/)) { const m = l.match(/^\s*(\w+)\s*=\s*(\S+)\s*$/); if (m) set[m[1].toLowerCase()] = m[2]; } } catch { /* then without the links */ } }
const film = () => once(reel, 'film', () => Promise.all([['toilet.webp', 'image/webp'], ['toilet.mp4', 'video/mp4']].map(([n, type]) => (reel[n] ? null : fetchBin(n).then((b) => { reel[n] = URL.createObjectURL(new Blob([b], { type })); })))));
const CALM = matchMedia('(prefers-reduced-motion: reduce)');
function card() {
  if (!runs || performance.now() - cardAt < 5 * 60000) return; const web = (k) => (/^https:\/\//.test(set[k] || '') ? set[k] : null), box = $('cardtext'); box.textContent = '';
  const put = (tag, text, to = box, cls = '') => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; to.append(e); return e; }, link = (to, t, u, main) => { const a = put('a', t, to, main ? 'main' : ''); a.href = u; a.target = '_blank'; a.rel = 'noopener'; };
  const v = $('reel'), show = () => { if (!$('card').classList.contains('on')) return; if (reel['toilet.webp']) v.poster = reel['toilet.webp']; if (reel['toilet.mp4'] && !CALM.matches) { v.src = reel['toilet.mp4']; v.play().catch(() => {}); } };
  put('p', 'That was the small one. The big one flushes.', box, 'head'); put('p', 'A giant toilet, a mountain, a playground, maps you make yourself. Coming to Steam.');
  const row = put('div', '', box, 'row'); if (web('steam')) { const u = new URL(web('steam')); u.searchParams.set('utm_source', set.from || 'browser'); u.searchParams.set('utm_campaign', 'wishlist'); u.searchParams.set('utm_content', 'browser_game'); link(row, 'Wishlist on Steam', u.href, 1); } else put('span', 'Wishlist on Steam: soon', row, 'soon');
  const l = [['TikTok', web('tiktok')], ['Instagram', web('instagram')], ['YouTube', web('youtube')], ['X', web('x')]].filter((x) => x[1]); if (l.length) { put('p', 'Follow the crashes:', box, 'small'); const r = put('div', '', box, 'row'); for (const [t, u] of l) link(r, t, u); }
  cardAt = performance.now(); $('card').classList.add('on'); body.classList.add('carded'); show(); film().then(show).catch(() => {});
}
function shut() { const c = $('card'); if (!c.classList.contains('on')) return; c.classList.remove('on'); body.classList.remove('carded'); $('reel').pause(); }
$('card').onclick = (e) => { if (!e.target.closest('a')) { shut(); $('shut').blur(); } }; // anywhere on it, but not on a link

// ---------------------------------------------------------------- the clip: a finished try from the edge to the end, or the last fifteen seconds of whatever it was
let stop = null, ready = null;
function clip() { if (busy || mode === 'watch') return; if (!shown || shown === 'way') { panel(null); rest(); } save(); }
async function save() {
  if (ready) { try { await navigator.share({ files: [ready] }); } catch { /* closed again */ } return; }
  if (busy) { if (stop) stop.abort(); return; } if (!drive || mode === 'watch' || drive.n < 2 * TICKS) return; const whole = shown === 'end' || !shown && kept === drive;
  if (whole) while (drive.n <= lastOf(drive) && drive.n - drive.end < 6 * TICKS) tick(); // whoever is quick with the button: the record first runs on to the end of the jet
  busy = true; stop = new AbortController(); clipButton('busy'); dry();
  try {
    const d = drive, blob = await makeClip({ g, drive: d, info: place, song: d.song, big: ride === TRUCK, part: whole ? null : lastSeconds(d), scene: (x, f) => look(d.t0 + x, f), signal: stop.signal, onPart: (x) => clipButton('busy', x) });
    const file = new File([blob], 'stunt-studio-' + d.course + (blob.type.includes('webm') ? '.webm' : '.mp4'), { type: blob.type });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { ready = file; clipButton('share'); }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); clipButton('done'); }
    window.dispatchEvent(new CustomEvent('clip', { detail: file }));
  } catch (e) { clipButton('idle'); if (e.name !== 'AbortError') console.warn('clip: ' + e.message); }
  busy = false; stop = null; last = 0; g.shot(0, 0); dry(); if (!raf) draw(0);
}

// ---------------------------------------------------------------- the picture, between two ticks
function size() { const d = Math.min(devicePixelRatio || 1, 3); g.size(Math.max(2, Math.round(innerWidth * d)), Math.max(2, Math.round(innerHeight * d)), 1); }
/** what the program knows beside the car at tick t: what stands about, the dents, the bottle */
function look(t, f) { if (!core.real) return; core.look(t); f.back = core.back.on; f.things = place.park ? core.things : null; f.dents = core.dents; f.broken = core.broken; f.nitro = core.nitro.left >= 0 ? core.nitro : null; core.nitro.back = core.back.on; core.nitro.tick = t; core.nitro.fills = true; } // fills: with time alone, 18 seconds from empty to full
function draw(dt) { drive.frame(view, innerWidth / innerHeight, clock, dt, f); look(Math.max(0, drive.t0 + view), f); g.frame(f); }
function run() { if (!raf && started) { last = 0; raf = requestAnimationFrame(loop); } }
function loop(t) {
  raf = requestAnimationFrame(loop);
  const dt = last ? Math.min(.1, (t - last) / 1000) : 1 / 60; last = t;
  if (busy && stop) return; // the machine draws the clip
  draw(forward(dt));
}
// Loose things are kept every second tick: in the park the picture stands one tick further back, so that a pushed pickup and the car that pushes it belong to the same moment.
const lag = () => (place.park ? 3 : 2);
function forward(dt) {
  prepare(); input.poll(); hands = test || input.read(); const was = view; let slow = 1;
  if (ended && ended.stars && mode === 'drive' && drive.n - ended.t > 14 * TICKS && !hands.back && !core.back.on) { left = 0; view = drive.n - 1; } // long over, the panel waits: the car lies still
  else if (back(dt)) slow = (view - was) / TICKS / dt; // so fast time runs, here backwards
  else {
    slow = pace(drive.water < 0 ? null : (view - drive.water) / TICKS); left += dt * TICKS * slow; const t0 = performance.now(); let k = 0; while (left >= 1) { left -= 1; tick(); if (++k > 14 || performance.now() - t0 > 12) { left = Math.min(left, .99); break; } } // a machine that cannot keep up sees it a little slower, not in jumps
    view = drive.n - lag() + left;
  }
  if (snd && heard) { const o = drive.ear(view, place, ear); o.back = core.back && core.back.on; if (o.back) o.gas = 0; snd.update(o, ctx.currentTime + .004, dt); }
  clock += dt * slow; return slow < 0 ? dt : dt * slow; // so much time has gone by in the world
}
function pause() { cancelAnimationFrame(raf); raf = 0; if (ctx && ctx.state === 'running') ctx.suspend(); }
function unpause() { run(); if (ctx && heard) ctx.resume(); }
// whoever leaves in the middle of a drive finds the car where it was, and goes on with a click; at the start and at the end nothing asks
let paused = false, listen = 0; // listen: in the pause the gamepad is asked by a clock, no picture runs
const playing = () => started && mode === 'drive' && (!shown || shown === 'way') && !busy;
function rest() { if (paused || !playing()) return; paused = true; pause(); listen = setInterval(() => input.poll(), 90); $('resttext').textContent = by() === 'touch' ? 'Tap to go on' : 'Click to go on'; body.classList.add('resting'); panel('rest'); }
function goOn() { if (!paused || busy) return; paused = false; clearInterval(listen); body.classList.remove('resting'); panel(null); unpause(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); if (!stop) pause(); } else if (!paused) unpause(); });
addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus()) rest(); }, 150)); // the keys go elsewhere now, for example to the page round the game

// ---------------------------------------------------------------- full screen, where the browser has it (not on an iPhone)
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function full() { if ($('full').hidden) return; const f = isFull() ? document.exitFullscreen || document.webkitExitFullscreen : page.requestFullscreen || page.webkitRequestFullscreen; try { const p = f.call(isFull() ? document : page); if (p && p.catch) p.catch(() => {}); } catch { /* then not */ } }
$('full').hidden = !(document.fullscreenEnabled || document.webkitFullscreenEnabled);
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => $('full').setAttribute('aria-pressed', isFull()));
addEventListener('resize', () => { if (g) { size(); if (!raf && drive) draw(0); } });
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); started = false; cancelAnimationFrame(raf); raf = 0; });
canvas.addEventListener('webglcontextrestored', async () => { try { g = await createGfx(canvas, { quality: 'auto', anyway }); g.car(bodies[ride]); g.look('last_light'); size(); const b = await get(now); if (now === 'park') g.park({ parked: b.parked }); else g.course(b.mesh); started = true; if (!paused) run(); } catch (e) { sorry(e); } });
// the buttons. In the pause they first let the game go on
const press = (id, fn) => { for (const b of document.querySelectorAll(id)) b.onclick = () => { fn(); b.blur(); }; };
press('#full', full); press('#hush', () => { loud(); hush(); }); press('#again', () => { if (paused) goOn(); again(); }); press('.car', () => { if (paused) goOn(); otherCar(); }); press('#next', () => { if (paused) goOn(); next(); }); press('#save', save); press('#pause', rest); press('#clipnow', clip);

function sorry(e) {
  const m = String(e && e.message), b = $('retry'); let t = 'Something went wrong while the game was starting. Loading the page again often helps.', go = 'Load again', to = () => location.reload();
  if (m.startsWith('no webgl2')) { t = 'Your browser cannot show this game yet. A newer Chrome, Edge, Firefox or Safari can. If yours is new, switch on \u201chardware acceleration\u201d in its settings and load the page again.'; }
  else if (m.startsWith('slow card')) { t = 'Your browser is drawing without the graphics card, so the game would crawl. Switch on \u201chardware acceleration\u201d in the browser\u2019s settings and load the page again.'; go = 'Try it anyway'; to = () => { history.replaceState(null, '', location.pathname + location.search + '#anyway'); location.reload(); }; }
  else if (m.startsWith('missing')) t = 'A part of the game did not arrive. Please check your connection and load the page again.';
  $('why').textContent = t; b.textContent = go; b.hidden = false; b.onclick = to; body.classList.add('sorry'); console.warn(e && (e.stack || e.message)); }
begin().catch(sorry);

// for our own tests only: drive the game by hand, picture by picture
let test = null;
window.STUNT = { get drive() { return drive; }, get kept() { return kept; }, get mode() { return mode; }, get ended() { return ended; }, get paused() { return paused; }, get shown() { return shown; }, get busy() { return busy; }, get told() { return told; }, get place() { return place; }, get ride() { return ride; }, get view() { return view; }, get cam() { return cam; }, get frame() { return f; }, rest, goOn, get g() { return g; }, get core() { return core; }, get snd() { return snd; }, get ctx() { return ctx; }, get song() { return song; }, get course() { return now; }, get runs() { return [runs, good, misses]; },
  /** hands of the test instead of the player's: {gas, brake, steer, keys, nitro, hand, back}; null gives them back */
  hands(o) { test = o ? { ...still, ...o } : null; }, hold() { cancelAnimationFrame(raf); raf = 0; started = false; }, free() { started = true; run(); }, move(dt) { draw(forward(dt)); }, draw, forward, async goto(id, veh) { const b = await get(id); if (veh) { if (id !== 'park' && veh === TRUCK) throw new Error('not there'); await car(veh); wear(veh); if (veh === TRUCK) met = true; } mode = 'drive'; body.classList.add('on-road', 'driving'); lay(id, b); fresh(true); }, again, next, otherCar, save, card(force) { if (force) { cardAt = -Infinity; runs = runs || 1; } card(); },
  listen: (solo) => { const d = kept || drive, [a, b] = span(d); return clipSound(d, a, b, place, d.song, 48000, solo); } };
