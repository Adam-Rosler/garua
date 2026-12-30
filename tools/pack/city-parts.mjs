// The far city in parts, nearest first: every part holds whole cells of 256 m with all that belongs to them (walls, boxes, roofs, patterns),
// so that the street where the game begins can be drawn before the other side of the district has arrived. Nothing is left out or changed:
// check() puts the parts together again and compares every wall, box, triangle and pattern with the original.
import assert from 'node:assert/strict';
const KIND = ['wall', 'box2', 'box1', 'cx2', 'cx1'], IREC = 8, TREC = 4, CREC = 20, CT = { f32: Float32Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array };
export function read(b) { const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), dv = new DataView(ab), jl = dv.getUint32(8, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 16, jl))), arr = {}; for (const k in j.arrays) { const d = j.arrays[k]; arr[k] = new CT[d.t](ab, 16 + jl + d.o, d.n); } return { meta: j.meta, arr, version: dv.getUint32(4, true), flags: dv.getUint32(12, true) }; }
export function write(meta, arr, version = 1, flags = 0) {
  const arrays = {}; let o = 0; for (const k in arr) { o = Math.ceil(o / 16) * 16; arrays[k] = { t: arr[k] instanceof Int32Array ? 'i32' : 'u32', o, n: arr[k].length }; o += arr[k].byteLength; }
  let j = Buffer.from(JSON.stringify({ meta, arrays })); j = Buffer.concat([j, Buffer.alloc((16 - j.length % 16) % 16, 32)]); const b = Buffer.alloc(16 + j.length + o); b.write('GBIN', 0, 'latin1'); b.writeUInt32LE(version, 4); b.writeUInt32LE(j.length, 8); b.writeUInt32LE(flags, 12); j.copy(b, 16);
  for (const k in arr) Buffer.from(arr[k].buffer, arr[k].byteOffset, arr[k].byteLength).copy(b, 16 + j.length + arrays[k].o); return b;
}
/** words of a wall that name its patterns: [first word, how many]; one storey role stands in the wall itself */
const roles = (w, i) => { const e = w[i * IREC + 7], n = Math.min((e >>> 8 & 255) - (e & 255), 3) + 1; return [w[i * IREC + 6], n]; };
/** at: point [x, z] where the game begins. raw: city.gbin, unpacked. steps: distances (m) at which a new part begins */
export function split(raw, at, steps = [450, 900, 1300, 1800, 2400, 3000, 3700]) {
  const g = read(raw), A = g.arr, C = A.cells, N = C.length / CREC, dist = i => { const q = i * CREC + 14; return Math.hypot(Math.max(C[q] - at[0], 0, at[0] - C[q + 3]), Math.max(C[q + 2] - at[1], 0, at[1] - C[q + 5])); };
  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => dist(a) - dist(b) || a - b), out = Object.fromEntries([...KIND, 'triV', 'triI', 'pat'].map(k => [k, new Uint32Array(k === 'pat' ? A.pat.length * 2 : A[k].length)])), n = Object.fromEntries(Object.keys(out).map(k => [k, 0])), cells = new Int32Array(C.length), P = A.pat, moved = new Map(), prog = new Map(), marks = [];
  const mark = c => marks.push({ cells: c, ...n }), pattern = v => { const a = v & 0x3fffff, key = a; let to = moved.get(key); const len = 1 + 2 * (v >>> 22 & 127); if (to === undefined || to.len < len) { n.pat = n.pat + 3 & ~3; to = { at: n.pat, len }; out.pat.set(P.subarray(a * 4, a * 4 + len), n.pat); n.pat += len; moved.set(key, to); } return (v & ~0x3fffff | to.at >> 2) >>> 0; };
  let step = 0; order.forEach((c, k) => {
    if (step < steps.length && dist(c) > steps[step]) { if (k) mark(k); while (step < steps.length && dist(c) > steps[step]) step++; }
    const o = c * CREC, q = k * CREC; cells.set(C.subarray(o, o + CREC), q);
    KIND.forEach((kind, i) => { const a = C[o + 2 + i * 2], m = C[o + 3 + i * 2], src = A[kind], dst = out[kind], to = n[kind] / IREC; dst.set(src.subarray(a * IREC, (a + m) * IREC), n[kind]); cells[q + 2 + i * 2] = to;
      if (kind === 'wall') for (let w = to; w < to + m; w++) { const [v, r] = roles(dst, w); if (r === 1) { dst[w * IREC + 6] = pattern(v); continue; } const L = Array.from(P.subarray(v, v + r), pattern), key = L.join(); let p = prog.get(key); if (p === undefined) { p = n.pat; out.pat.set(L, p); n.pat += r; prog.set(key, p); } dst[w * IREC + 6] = p; }
      n[kind] += m * IREC; });
    const ia = C[o + 12], im = C[o + 13]; cells[q + 12] = n.triI; if (im) { let lo = Infinity, hi = -1; for (let i = ia; i < ia + im; i++) { const v = A.triI[i]; if (v < lo) lo = v; if (v > hi) hi = v; } const to = n.triV / TREC, m = hi - lo + 1; if (n.triV + m * TREC > out.triV.length) out.triV = grow(out.triV, n.triV + m * TREC); out.triV.set(A.triV.subarray(lo * TREC, (hi + 1) * TREC), n.triV); for (let i = 0; i < im; i++) out.triI[n.triI + i] = A.triI[ia + i] - lo + to; n.triV += m * TREC; n.triI += im; }
  }); mark(N);
  const zero = Object.fromEntries(Object.keys(n).map(k => [k, 0])), parts = marks.map((m, i) => { const a = i ? marks[i - 1] : { cells: 0, ...zero }, arr = {}; if (!i) { arr.bld = A.bld; arr.shops = A.shops; arr.cells = cells; } for (const k of Object.keys(zero)) if (m[k] > a[k]) arr[k] = out[k].subarray(a[k], m[k]); return write({ ...(i ? {} : g.meta), part: i, from: { ...a }, to: { ...m }, ...(i ? {} : { total: { ...marks.at(-1) }, parts: marks.length }) }, arr, g.version, g.flags); });
  check(g, parts); return parts;
}
const grow = (a, n) => { const b = new Uint32Array(Math.ceil(n * 1.2)); b.set(a); return b; };
/** as the game puts them together */
export function join(parts) { const f = parts.map(read), t = f[0].meta.total, arr = { bld: f[0].arr.bld, shops: f[0].arr.shops, cells: f[0].arr.cells }; for (const k of [...KIND, 'triV', 'triI', 'pat']) { arr[k] = new Uint32Array(t[k]); for (const p of f) if (p.arr[k]) arr[k].set(p.arr[k], p.meta.from[k]); } return { meta: f[0].meta, arr }; }
/** every cell of the original is there once, with the same content once the addresses are followed */
export function check(g, parts) {
  const j = join(parts), A = g.arr, B = j.arr, key = (C, i) => C.subarray(i * CREC, i * CREC + 2).join() + '|' + C.subarray(i * CREC + 14, i * CREC + CREC).join(), at = new Map(), N = A.cells.length / CREC; assert.equal(B.cells.length, A.cells.length); for (let i = 0; i < N; i++) { const k = key(B.cells, i); assert(!at.has(k), 'cell twice'); at.set(k, i); }
  assert(Buffer.from(A.bld.buffer, A.bld.byteOffset, A.bld.byteLength).equals(Buffer.from(B.bld.buffer, B.bld.byteOffset, B.bld.byteLength))); const pat = (P, v) => { const a = (v & 0x3fffff) * 4, L = 1 + 2 * (v >>> 22 & 127); return [v >>> 22, a, L]; };
  const same = (v, w) => { const [h, a, L] = pat(A.pat, v), [k, b, M] = pat(B.pat, w); if (h !== k || L !== M) return false; for (let i = 0; i < L; i++) if (A.pat[a + i] !== B.pat[b + i]) return false; return true; }; let walls = 0;
  // what is read by a part must lie in this part or an earlier one
  const F = parts.map(read).map(p => p.meta), limit = i => F.find(m => i < m.to.cells).to;
  for (let i = 0; i < N; i++) { const o = i * CREC, r = at.get(key(A.cells, i)); assert(r !== undefined, 'cell missing'); const q = r * CREC, L = limit(r);
    KIND.forEach((kind, z) => { const a = A.cells[o + 2 + z * 2] * IREC, b = B.cells[q + 2 + z * 2] * IREC, m = A.cells[o + 3 + z * 2] * IREC; assert.equal(B.cells[q + 3 + z * 2] * IREC, m); assert(b + m <= L[kind]); for (let w = 0; w < m; w++) { if (kind === 'wall' && w % IREC === 6) continue; if (A[kind][a + w] !== B[kind][b + w]) throw Error(kind + ' differs'); }
      if (kind === 'wall') for (let w = 0; w < m / IREC; w++) { const [v, n] = roles(A.wall, a / IREC + w), [u, n2] = roles(B.wall, b / IREC + w); walls++; if (n !== n2) throw Error('roles'); if (n === 1 ? !same(v, u) : Array.from({ length: n }, (_, x) => same(A.pat[v + x], B.pat[u + x])).includes(false)) throw Error('pattern differs'); const last = n === 1 ? u : B.pat[u + n - 1]; if ((last & 0x3fffff) * 4 + 1 > L.pat || (n > 1 && u + n > L.pat)) throw Error('pattern comes later than its wall'); } });
    const a = A.cells[o + 12], b = B.cells[q + 12], m = A.cells[o + 13]; assert.equal(B.cells[q + 13], m); assert(b + m <= L.triI); for (let x = 0; x < m; x++) { const v = A.triI[a + x] * TREC, w = B.triI[b + x] * TREC; if (w + TREC > L.triV) throw Error('corner comes later'); for (let y = 0; y < TREC; y++) if (A.triV[v + y] !== B.triV[w + y]) throw Error('roof differs'); } }
  return walls;
}
