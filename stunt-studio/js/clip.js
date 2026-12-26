// Stunt Studio, made by Stockout Studio
// clip.js: "save this as a clip": a try from the edge to the end, or the last fifteen seconds. The recorded drive is drawn again, upright, picture by picture, and its sound is calculated again.
// Where the browser can code pictures itself (WebCodecs) every picture gets its exact time, however fast or slow the machine is;
// elsewhere the canvas is filmed while it plays (MediaRecorder). Nothing leaves the device.
import { emptyFrame, TICKS } from './drive.js';
import { createSound } from './sound.js';
import { mp4 } from './mp4.js';

const FPS = 60;
const breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const stopped = (s) => { if (s && s.aborted) throw new DOMException('stopped', 'AbortError'); };

// The clip begins shortly before an edge: the first one, or on the long stair the first of the last four, so that it is a quarter of a minute and
// not half of one (that would also take twice as long to save). The drop of the song falls on that edge.
export const edgeOf = (d) => (d.stair && d.water >= 0 && d.lips.find((x) => d.water - x <= 9.4 * TICKS)) || (d.lip >= 0 ? d.lip : 0);
export const lastOf = (d) => (d.water >= 0 ? d.water + 4.2 * TICKS : d.end >= 0 ? d.end + 1.2 * TICKS : d.n); // the jet has risen and falls again
// from the last moments before the edge to the end of the splash
export function span(d) {
  const lip = edgeOf(d); let a = Math.max(0, lip - (lip > d.lip && d.lip >= 0 ? 1.75 : 2.6) * TICKS); const b = Math.min(d.n - 1, lastOf(d));
  if (b - a > 34 * TICKS) a = b - 34 * TICKS; return [a, b];
}
/** the last seconds of a drive that has no end; the song's drop falls on the first jump in it, else on the first blow, else on the beginning */
export function lastSeconds(d, secs = 15) {
  const b = d.n - 1, a = Math.max(0, b - secs * TICKS), from = a + 1.4 * TICKS, jump = d.lips.find((t) => t >= from), blow = d.noises.find((e) => e.t >= from && e.force > .5); return { from: a, to: b, drop: jump !== undefined ? jump : blow ? blow.t : a };
}
export async function clipSound(d, a, b, info, song, rate = 48000, solo = null, { drop = null, big = false } = {}) {
  let secs = 0; for (let x = a; x < b; x = d.go(x, 1 / 240)) secs += 1 / 240;
  const off = new OfflineAudioContext(2, Math.ceil(secs * rate), rate), s = createSound(off, off.destination, song), e = {}, dt = 1 / 60, lip = drop !== null ? drop : d.lip >= 0 ? edgeOf(d) : -1; let ev = [...d.events, ...d.noises].filter((x) => x.t >= a).sort((x, y) => x.t - y.t); s.big(big);
  if (solo) s.solo(solo); s.start(0, .12);
  for (let t = 0, x = a; t < secs; t += dt) { const y = d.go(x, dt); s.update(d.ear(x, info, e, lip), t, dt); while (ev.length && ev[0].t <= y) { const h = ev.shift(); s.hit(h.type, h.type === 'water' ? 1 : h.force, t + dt * Math.max(0, (h.t - x) / (y - x))); } x = y; }
  const out = await off.startRendering();
  for (let c = 0; c < 2; c++) { const p = out.getChannelData(c), n = Math.min(p.length, Math.round(rate * .7)); for (let i = 0; i < n; i++) p[p.length - 1 - i] *= i / n; } // the end fades
  return out;
}

// drawn once, then laid on every picture
function nameMark(k) {
  const c = document.createElement('canvas'), u = 300 * k / 1492.26; c.width = Math.ceil(345 * k); c.height = Math.ceil(66 * k); const p = c.getContext('2d'); p.globalAlpha = .88; p.shadowColor = 'rgba(5,5,14,.55)'; p.shadowBlur = 10 * k; p.fillStyle = '#f2ece2';
  p.translate(20 * k, 18 * k); p.scale(u, u); p.transform(1, 0, -.21256, 1, 31.26, 25); for (const d of document.querySelectorAll('#name path')) p.fill(new Path2D(d.getAttribute('d')), 'evenodd'); return { c, k };
}
// scene(x, f): what stood about and how the car was dented at that moment; part: { from, to, drop } instead of the whole try
export async function makeClip({ g, drive, info, song, signal, onPart = () => {}, scene = () => {}, part = null, big = false }) {
  const [a, b] = part ? [part.from, part.to] : span(drive), when = [], f = emptyFrame(); for (let x = a; x < b; x = drive.go(x, 1 / FPS)) when.push(x);
  const frames = when.length;
  let w = 1080, h = 1920;
  const paper = document.createElement('canvas'), pen = paper.getContext('2d', { alpha: false });
  let mark = null;
  const paint = (i) => {
    const x = when[Math.min(i, frames - 1)], k = w / 1080; scene(x, f); const c = g.shot(w, h, drive.frame(x, w / h, (x - a) / TICKS, i ? (x - when[Math.min(i, frames - 1) - 1]) / TICKS : 0, f)); pen.drawImage(c, 0, 0, w, h);
    if (!mark || mark.k !== k) mark = nameMark(k); pen.drawImage(mark.c, 40 * k, 190 * k); // the game's name, small, where no app lays its buttons
  };
  const shape = (x, y) => { w = paper.width = x; h = paper.height = y; };
  // how fast is this machine at the full size? (a few pictures, the first one does not count)
  shape(1080, 1920); paint(0); pen.getImageData(0, 0, 1, 1); const t0 = performance.now(); for (let i = 1; i < 4; i++) { paint(i); pen.getImageData(0, 0, 1, 1); } const each = (performance.now() - t0) / 3;
  const exact = typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined';
  if (each > (exact ? 70 : 13)) { shape(720, 1280); g.shot(0, 0); }
  const sound = await clipSound(drive, a, b, info, song, 48000, null, { drop: part ? part.drop : null, big }); stopped(signal);
  if (exact) { const r = await coded({ paper, paint, frames, sound, signal, onPart, shape }); if (r) return r; }
  return filmed({ paper, paint, frames, sound, signal, onPart });
}

// ---------------------------------------------------------------- the exact way
async function coded({ paper, paint, frames, sound, signal, onPart, shape }) {
  const vc = async (w, h) => { for (const codec of ['avc1.64002a', 'avc1.4d002a', 'avc1.42002a', 'avc1.640033']) { const c = { codec, width: w, height: h, framerate: FPS, bitrate: w > 800 ? 12e6 : 7e6, avc: { format: 'avc' }, latencyMode: 'quality' }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch { /* the next one */ } } return null; };
  const ac = async () => { for (const codec of ['mp4a.40.2', 'opus']) { const c = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 }; try { if ((await AudioEncoder.isConfigSupported(c)).supported) return c; } catch { /* the next one */ } } return null; };
  let V = await vc(paper.width, paper.height); if (!V && paper.width > 800) { shape(720, 1280); V = await vc(720, 1280); } const S = await ac(); if (!V || !S) return null;
  let bad = null; const vt = { kind: 'video', scale: 90000, w: paper.width, h: paper.height, samples: [] }, at = { kind: 'audio', scale: 48000, rate: 48000, channels: 2, codec: S.codec, samples: [] };
  const keep = (t, scale) => (chunk, meta) => { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); if (meta && meta.decoderConfig && meta.decoderConfig.description) { const x = meta.decoderConfig.description; t.config = t.config || new Uint8Array(x.buffer ? x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) : x.slice(0)); }
    t.samples.push({ data, key: chunk.type === 'key', pts: chunk.timestamp, dur: Math.round((chunk.duration || 0) * scale / 1e6) }); };
  const ve = new VideoEncoder({ output: keep(vt, 90000), error: (e) => { bad = e; } }), ae = new AudioEncoder({ output: keep(at, 48000), error: (e) => { bad = e; } });
  try {
    ve.configure(V); ae.configure(S);
    const L = sound.getChannelData(0), R = sound.getChannelData(1), N = 1024;
    for (let i = 0; i < L.length; i += N) { const n = Math.min(N, L.length - i), p = new Float32Array(n * 2); p.set(L.subarray(i, i + n)); p.set(R.subarray(i, i + n), n); const d = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: i / 48000 * 1e6, data: p }); ae.encode(d); d.close(); }
    for (let i = 0; i < frames; i++) {
      stopped(signal); if (bad) throw bad; paint(i);
      const p = new VideoFrame(paper, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); ve.encode(p, { keyFrame: i % 120 === 0 }); p.close();
      onPart(i / frames); while (ve.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 2)); if (i % 2) await breathe();
    }
    await ve.flush(); await ae.flush(); if (bad) throw bad;
  } catch (e) { for (const x of [ve, ae]) if (x.state !== 'closed') x.close(); if (e.name === 'AbortError') throw e; console.warn('coder: ' + e.message); return null; }
  ve.close(); ae.close(); if (!vt.config) return null;
  // times: the pictures in the order they were coded, each 1/60 s; if the coder shuffled them, say by how much
  vt.samples.forEach((s, i) => { s.dur = 1500; s.shift = Math.round(s.pts * .09) - i * 1500; });
  for (const s of at.samples) s.dur = s.dur || (S.codec === 'opus' ? 960 : 1024); if (S.codec !== 'opus') for (const s of at.samples) s.dur = 1024;
  if (!at.config && S.codec !== 'opus') at.config = new Uint8Array([0x11, 0x90]);
  return mp4([vt, at]);
}

// ---------------------------------------------------------------- the other way: play it and film it
async function filmed({ paper, paint, frames, sound, signal, onPart }) {
  if (typeof MediaRecorder === 'undefined') throw new Error('this browser cannot save a video');
  const A = window.AudioContext || window.webkitAudioContext, ctx = new A(), to = ctx.createMediaStreamDestination(), src = ctx.createBufferSource(); src.buffer = sound; src.connect(to); await ctx.resume();
  const type = ['video/mp4;codecs=avc1.64002a,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  paint(0); const film = paper.captureStream(FPS), rec = new MediaRecorder(new MediaStream([...film.getVideoTracks(), ...to.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 14e6, audioBitsPerSecond: 160000 }), parts = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; const over = new Promise((r) => { rec.onstop = r; });
  rec.start(1000); const t0 = ctx.currentTime + .06; src.start(t0);
  try { for (;;) { await new Promise((r) => requestAnimationFrame(r)); stopped(signal); const i = Math.round((ctx.currentTime - t0) * FPS); if (i >= frames) break; paint(Math.max(0, i)); onPart(Math.max(0, i) / frames); } } finally { if (rec.state !== 'inactive') rec.stop(); src.stop(); await over; ctx.close(); film.getTracks().forEach((t) => t.stop()); }
  return new Blob(parts, { type: (type || 'video/webm').split(';')[0] });
}
