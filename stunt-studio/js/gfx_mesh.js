// Stunt Studio, made by Stockout Studio
// gfx_mesh.js: grows the finished pieces of a course out of its stations (data/mesh_<course>.bin: where the road is, how it lies, how wide,
// how bent up, how thick). Thin plates, a lens underneath, a rim with a line of light let into it, cut ends.
// A point = 32 bytes: place 3 x float, normal and kind 4 x i8, then 4 x float: metres across, metres along, metres to the edge, metres to the end.

export const PSTRIDE = 32;
export const KIND = { road: 0, under: 1, rim: 2, light: 3, cut: 4 };

/** the container of gfx's own files: "EDM1", length, JSON, numbers */
export function readBin(buffer) {
  const u = new Uint32Array(buffer, 0, 2); if (u[0] !== 0x314d4445) throw new Error('not a mesh file');
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, u[1]))), base = 8 + u[1], T = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, i8: Int8Array, u8: Uint8Array, u32: Uint32Array };
  for (const k in head.arrays) { const [at, n, t] = head.arrays[k]; head[k] = new T[t](buffer, base + at, n); }
  return head;
}

export function buildCourse(buffer) {
  const h = readBin(buffer), st = h.st, S = h.stride, pieces = h.pieces, out = [];
  let nv = 0, ni = 0; const plan = pieces.map(p => { let sd = 0; for (let i = 0; i < p.count; i++) sd = Math.max(sd, st[(p.first + i) * S + 11]); const side = sd > .05 ? 12 : 0, floor = 8, m = floor + 2 * side + 1; const v = p.count * (2 * m + 12) + 4 * m, k = (p.count - 1) * ((m - 1) * 2 + 10) * 6 + (m - 1) * 12; nv += v; ni += k; return { side, floor, m }; });
  const buf = new ArrayBuffer(nv * PSTRIDE), F = new Float32Array(buf), B = new Int8Array(buf), idx = new Uint32Array(ni); let v = 0, q = 0;
  const put = (x, y, z, nx, ny, nz, kind, a, s, e, d) => { const o = v * 8; F[o] = x; F[o + 1] = y; F[o + 2] = z; const b = v * PSTRIDE + 12; B[b] = Math.round(nx * 127); B[b + 1] = Math.round(ny * 127); B[b + 2] = Math.round(nz * 127); B[b + 3] = kind; F[o + 4] = a; F[o + 5] = s; F[o + 6] = e; F[o + 7] = d; return v++; };
  const quad = (a, b, c, d) => { idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c; };
  pieces.forEach((p, pi) => {
    const { side, floor, m } = plan[pi], at = i => (p.first + i) * S, s0 = st[at(0) + 9], s1 = st[at(p.count - 1) + 9]; let last = null; const i0 = q;
    /** one point of the cross section: across k = 0..m-1 -> [metres across, sideways, up, normal sideways, normal up, thickness] */
    const sec = (o, k) => {
      const w = st[o + 10], sd = side ? st[o + 11] : 0, R = Math.max(st[o + 12], .5), T0 = st[o + 13], hw = w / 2, fh = hw - sd, T = T0 < 2 ? T0 * .62 : 1.24 + (T0 - 2) * .28, te = Math.min(.24, T);
      const a = k < side ? -hw + sd * k / side : k > side + floor ? fh + sd * (k - side - floor) / side : -fh + 2 * fh * (k - side) / floor, g = Math.sign(a), th = Math.max(0, Math.abs(a) - fh) / R, r = Math.min(1, Math.abs(a) / hw);
      return [a, a - g * Math.max(0, Math.abs(a) - fh) + g * R * Math.sin(th), R * (1 - Math.cos(th)), -g * Math.sin(th), Math.cos(th), te + (T - te) * (1 - r ** 2.6)];
    };
    for (let i = 0; i < p.count; i++) {
      const o = at(i), P = [st[o], st[o + 1], st[o + 2]], f = [st[o + 3], st[o + 4], st[o + 5]], u = [st[o + 6], st[o + 7], st[o + 8]], r = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]], s = st[o + 9], hw = st[o + 10] / 2, d = Math.min(s - s0, s1 - s);
      const world = (y, z) => [P[0] + r[0] * y + u[0] * z, P[1] + r[1] * y + u[1] * z, P[2] + r[2] * y + u[2] * z], turn = (y, z) => [r[0] * y + u[0] * z, r[1] * y + u[1] * z, r[2] * y + u[2] * z], row = { top: [], bot: [], rim: [[], []] }, cs = [];
      for (let k = 0; k < m; k++) { const c = sec(o, k); cs.push(c); const w = world(c[1], c[2]), n = turn(c[3], c[4]); row.top.push(put(...w, ...n, KIND.road, c[0], s, hw - Math.abs(c[0]), d)); }
      for (let k = 0; k < m; k++) { const c = cs[k], w = world(c[1] - c[3] * c[5], c[2] - c[4] * c[5]), k0 = cs[Math.max(0, k - 1)], k1 = cs[Math.min(m - 1, k + 1)]; let ny = (k1[2] - k1[4] * k1[5]) - (k0[2] - k0[4] * k0[5]), nz = -((k1[1] - k1[3] * k1[5]) - (k0[1] - k0[3] * k0[5])); const l = Math.hypot(ny, nz) || 1; row.bot.push(put(...w, ...turn(ny / l, nz / l), KIND.under, c[0], s, hw - Math.abs(c[0]), d)); }
      // the rim: dark, a line of light, dark; the middle stands out by 5 cm
      [0, m - 1].forEach((k, e) => { const c = cs[k], g = e ? 1 : -1, ty = c[4] * g, tz = -c[3] * g; for (const [t, bulge, kind] of [[0, 0, KIND.rim], [.36, .05, KIND.rim], [.36, .05, KIND.light], [.64, .05, KIND.light], [.64, .05, KIND.rim], [1, 0, KIND.rim]]) row.rim[e].push(put(...world(c[1] - c[3] * c[5] * t + ty * bulge, c[2] - c[4] * c[5] * t + tz * bulge), ...turn(ty, tz), kind, c[0], s, (t - .5) * c[5], d)); });
      if (last) { for (let k = 0; k < m - 1; k++) { quad(last.top[k], last.top[k + 1], row.top[k], row.top[k + 1]); quad(last.bot[k + 1], last.bot[k], row.bot[k + 1], row.bot[k]); } for (const e of [0, 1]) for (const k of [0, 2, 4]) e ? quad(last.rim[e][k], last.rim[e][k + 1], row.rim[e][k], row.rim[e][k + 1]) : quad(last.rim[e][k + 1], last.rim[e][k], row.rim[e][k + 1], row.rim[e][k]); }
      if (i === 0 || i === p.count - 1) { // the cut end
        const g = i ? 1 : -1, a = [], b = []; for (const c of cs) { a.push(put(...world(c[1], c[2]), f[0] * g, f[1] * g, f[2] * g, KIND.cut, c[0], 0, hw - Math.abs(c[0]), c[5])); b.push(put(...world(c[1] - c[3] * c[5], c[2] - c[4] * c[5]), f[0] * g, f[1] * g, f[2] * g, KIND.cut, c[0], c[5], hw - Math.abs(c[0]), c[5])); }
        for (let k = 0; k < m - 1; k++) i ? quad(a[k], a[k + 1], b[k], b[k + 1]) : quad(a[k + 1], a[k], b[k + 1], b[k]);
      }
      last = row;
    }
    const a = at(0), b = at(p.count - 1), c = at(p.count >> 1); let rad = 0; for (let i = 0; i < p.count; i++) rad = Math.max(rad, Math.hypot(st[at(i)] - st[c], st[at(i) + 1] - st[c + 1], st[at(i) + 2] - st[c + 2]) + st[at(i) + 10] * .6);
    out.push({ first: i0, count: q - i0, mid: [st[c], st[c + 1], st[c + 2]], rad, look: p.look || h.look });
  });

  let hint = 0;
  /** the road under a place: {n, p, w (0..1 how much it counts), dist, half} ; the plane that touches the surface where the car is */
  function under(P) {
    const n = st.length / S, D = i => { const o = i * S; return (st[o] - P[0]) ** 2 + (st[o + 1] - P[1]) ** 2 + (st[o + 2] - P[2]) ** 2; };
    let best = hint, bd = D(hint); for (let i = Math.max(0, hint - 12); i < Math.min(n, hint + 12); i++) { const d = D(i); if (d < bd) { bd = d; best = i; } } if (bd > 400) for (let i = 0; i < n; i++) { const d = D(i); if (d < bd) { bd = d; best = i; } } hint = best;
    const pc = pieces.find(p => best >= p.first && best < p.first + p.count); let res = null;
    for (const [i, j] of [[best - 1, best], [best, best + 1]]) {
      if (i < pc.first || j >= pc.first + pc.count) continue; const a = i * S, b = j * S, e = [st[b] - st[a], st[b + 1] - st[a + 1], st[b + 2] - st[a + 2]], l2 = e[0] ** 2 + e[1] ** 2 + e[2] ** 2, t0 = ((P[0] - st[a]) * e[0] + (P[1] - st[a + 1]) * e[1] + (P[2] - st[a + 2]) * e[2]) / l2, t = Math.min(1, Math.max(0, t0)), g = k => st[a + k] * (1 - t) + st[b + k] * t;
      const c = [g(0), g(1), g(2)], f = [g(3), g(4), g(5)], u = [g(6), g(7), g(8)], r = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]], d = [P[0] - c[0], P[1] - c[1], P[2] - c[2]], y = d[0] * r[0] + d[1] * r[1] + d[2] * r[2], z = d[0] * u[0] + d[1] * u[1] + d[2] * u[2], past = Math.abs(t0 - t) * Math.sqrt(l2), hw = g(10) / 2, sd = g(11), R = g(12), fh = hw - sd;
      let ny = 0, nz = 1, dist = z; if (sd > .1 && Math.abs(y) > fh) { const cy = Math.sign(y) * fh, vy = cy - y, vz = R - z, l = Math.hypot(vy, vz) || 1; ny = vy / l; nz = vz / l; dist = R - l; }
      const look = pc.look || h.look, nn = [r[0] * ny + u[0] * nz, r[1] * ny + u[1] * nz, r[2] * ny + u[2] * nz], over = Math.max(0, Math.abs(y) - hw), w = Math.max(0, 1 - past / 2.5) * Math.max(0, 1 - Math.max(0, dist) / 14) * (dist > -1.5 ? 1 : 0) * Math.max(0, 1 - over / 2);
      if (!res || w > res.w) res = { n: nn, p: [P[0] - nn[0] * dist, P[1] - nn[1] * dist, P[2] - nn[2] * dist], w, dist, f, look };
    }
    return res || { n: [0, 0, 1], p: [P[0], P[1], P[2] - 100], w: 0, dist: 100, f: [1, 0, 0] };
  }
  return { head: h, data: buf, index: idx, pieces: out, under, points: nv, look: h.look, target: h.target };
}

export function uploadCourse(gl, c) {
  const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, c.data, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, c.index, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, PSTRIDE, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, false, PSTRIDE, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, PSTRIDE, 16);
  gl.bindVertexArray(null); c.data = null; c.index = null;
  return { vao, free() { gl.deleteVertexArray(vao); gl.deleteBuffer(vb); gl.deleteBuffer(ib); } };
}
