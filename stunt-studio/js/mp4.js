// Stunt Studio, made by Stockout Studio
// mp4.js: writes an mp4 file from coded pictures (H.264) and coded sound (AAC or Opus). Boxes in boxes, nothing more.
const text = (s) => [...s].map((c) => c.charCodeAt(0));
const u8 = (...v) => v, u16 = (v) => [v >> 8 & 255, v & 255], u32 = (v) => [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255];
const zeros = (n) => new Array(n).fill(0);
function box(name, ...parts) {
  let n = 8; for (const p of parts) n += p.length; const b = new Uint8Array(n); b.set(u32(n)); b.set(text(name), 4); let o = 8; for (const p of parts) { b.set(p, o); o += p.length; } return b;
}
const full = (name, version, flags, ...p) => box(name, u8(version, flags >> 16 & 255, flags >> 8 & 255, flags & 255), ...p);
const list = (rows) => { const b = new Uint8Array(rows.length * 4), v = new DataView(b.buffer); rows.forEach((r, i) => v.setUint32(i * 4, r >>> 0)); return b; };
const MATRIX = [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824].flatMap(u32);

function entry(t) {
  if (t.kind === 'video') return box('avc1', zeros(6), u16(1), zeros(16), u16(t.w), u16(t.h), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(24), u16(65535), box('avcC', t.config), box('colr', text('nclx'), u16(1), u16(1), u16(1), u8(0)));
  const head = [...zeros(6), ...u16(1), ...zeros(8), ...u16(t.channels), ...u16(16), ...zeros(4), ...u32(t.rate * 65536)];
  if (t.codec === 'opus') return box('Opus', head, box('dOps', u8(0, t.channels), u16(312), u32(t.rate), u16(0), u8(0)));
  const c = t.config, size = (tag, body) => [tag, body.length, ...body];
  return box('mp4a', head, full('esds', 0, 0, size(3, [...u16(2), 0, ...size(4, [0x40, 0x15, 0, 0, 0, ...u32(192000), ...u32(160000), ...size(5, [...c])]), ...size(6, [2])])));
}
// t = {kind, scale, config, samples: [{data, dur, key, shift}]} ; at = where the first of its chunks lies; every track is one chunk after the other in `order`
function track(t, id, movie, offsets, counts) {
  const s = t.samples, total = s.reduce((a, x) => a + x.dur, 0), secs = Math.round(total / t.scale * movie), video = t.kind === 'video';
  const runs = (f) => { const r = []; for (const x of s) { const v = f(x); if (r.length && r[r.length - 1][1] === v) r[r.length - 1][0]++; else r.push([1, v]); } return r; };
  const stts = runs((x) => x.dur), shift = s.some((x) => x.shift), ctts = shift ? runs((x) => x.shift) : null, keys = s.flatMap((x, i) => (x.key ? [i + 1] : []));
  const stsc = []; counts.forEach((c, i) => { if (!i || counts[i - 1] !== c) stsc.push(i + 1, c, 1); });
  const stbl = [full('stsd', 0, 0, u32(1), entry(t)), full('stts', 0, 0, u32(stts.length), list(stts.flat()))];
  if (ctts) stbl.push(full('ctts', 1, 0, u32(ctts.length), list(ctts.flat())));
  if (video && keys.length < s.length) stbl.push(full('stss', 0, 0, u32(keys.length), list(keys)));
  stbl.push(full('stsc', 0, 0, u32(stsc.length / 3), list(stsc)), full('stsz', 0, 0, u32(0), u32(s.length), list(s.map((x) => x.data.byteLength))), full('stco', 0, 0, u32(offsets.length), list(offsets)));
  const parts = [full('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(secs), zeros(8), u16(0), u16(0), u16(video ? 0 : 256), u16(0), MATRIX, u32((t.w || 0) * 65536), u32((t.h || 0) * 65536))];
  if (t.skip) parts.push(box('edts', full('elst', 0, 0, u32(1), u32(secs), u32(t.skip), u16(1), u16(0))));
  parts.push(box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(t.scale), u32(total), u16(0x55C4), u16(0)), full('hdlr', 0, 0, u32(0), text(video ? 'vide' : 'soun'), zeros(12), text(video ? 'picture' : 'sound'), [0]),
    box('minf', video ? full('vmhd', 0, 1, zeros(8)) : full('smhd', 0, 0, zeros(4)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), box('stbl', ...stbl))));
  return box('trak', ...parts);
}
export function mp4(tracks) {
  tracks = tracks.filter((t) => t && t.samples.length);
  // half a second of each, in turns, so that a player finds picture and sound side by side
  const chunks = tracks.map((t) => { const c = [], per = t.scale / 2; let sum = 0, n = 0; for (const s of t.samples) { n++; sum += s.dur; if (sum >= per) { c.push(n); n = 0; sum = 0; } } if (n) c.push(n); return c; });
  const ftyp = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41')), movie = 1000, long = Math.max(...tracks.map((t) => t.samples.reduce((a, x) => a + x.dur, 0) / t.scale));
  const build = (base) => {
    const offs = tracks.map(() => []), pos = tracks.map(() => 0), order = []; let at = base;
    for (let i = 0; i < Math.max(...chunks.map((c) => c.length)); i++) tracks.forEach((t, k) => { if (i >= chunks[k].length) return; offs[k].push(at); for (let j = 0; j < chunks[k][i]; j++) { const d = t.samples[pos[k]++].data; order.push(d); at += d.byteLength; } });
    const moov = box('moov', full('mvhd', 0, 0, u32(0), u32(0), u32(movie), u32(Math.round(long * movie)), u32(65536), u16(256), zeros(10), MATRIX, zeros(24), u32(tracks.length + 1)), ...tracks.map((t, k) => track(t, k + 1, movie, offs[k], chunks[k])));
    return { moov, order, end: at };
  };
  const size = build(0).moov.length, base = ftyp.length + size + 8, b = build(base);
  return new Blob([ftyp, b.moov, new Uint8Array([...u32(b.end - base + 8), ...text('mdat')]), ...b.order], { type: 'video/mp4' });
}
