// Containers of the public edition may be stored rearranged: every array sorted by byte place, words as
// differences to the record before. That says the same in far fewer bytes after gzip. This puts them back,
// bit for bit, right after unpacking, so that no reader has to know. Written by tools/pack/sort.mjs.
//   'GBNF' u32 · length of the original u32 · length of the list u32 · 0 · list as JSON [[offset, bytes, record, word]] padded to 16 · the original with those stretches rearranged
//   word 0: only sorted · 1, 2, 4: sorted differences of words of that size, sign in the lowest bit
export const SORTED = 0x464e4247;
/** @param {ArrayBuffer} buf @returns {ArrayBuffer} */
export function unsort(buf) {
  if (buf.byteLength < 16) return buf;
  const head = new DataView(buf); if (head.getUint32(0, true) !== SORTED) return buf;
  const size = head.getUint32(4, true), jl = head.getUint32(8, true), base = 16 + jl;
  if (buf.byteLength !== base + size) throw new Error('Incomplete container');
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 16, jl)));
  const src = new Uint8Array(buf, base, size), raw = new ArrayBuffer(size), out = new Uint8Array(raw);
  let at = 0;
  for (const [o, len, s, w] of list) { if (o > at) out.set(src.subarray(at, o), at); at = o + len; const f = w === 4 ? words4 : w === 2 ? words2 : w === 1 ? words1 : bytes; f(src, out, raw, o, len / s, s); }
  if (at < size) out.set(src.subarray(at), at);
  return raw;
}
// one small loop per word size: these run over up to 50 MB at the start
function bytes(src, out, raw, o, n, s) { for (let k = 0; k < s; k++) { const p = o + k * n; for (let i = 0, q = o + k; i < n; i++, q += s) out[q] = src[p + i]; } }
function words1(src, out, raw, o, n, s) { for (let k = 0; k < s; k++) { const p = o + k * n; let v = 0; for (let i = 0, q = o + k; i < n; i++, q += s) { const d = src[p + i]; v = v + ((d >>> 1) ^ -(d & 1)) & 255; out[q] = v; } } }
function words2(src, out, raw, o, n, s) {
  if (o & 1) throw new Error('Crooked container'); const O = new Uint16Array(raw, o, n * s >> 1), S = s >> 1;
  for (let k = 0; k < S; k++) { const a = o + 2 * k * n, b = a + n; let v = 0; for (let i = 0, q = k; i < n; i++, q += S) { const d = src[a + i] | src[b + i] << 8; v = v + ((d >>> 1) ^ -(d & 1)) & 65535; O[q] = v; } }
}
function words4(src, out, raw, o, n, s) {
  if (o & 3) throw new Error('Crooked container'); const O = new Int32Array(raw, o, n * s >> 2), S = s >> 2;
  for (let k = 0; k < S; k++) { const a = o + 4 * k * n, b = a + n, c = b + n, e = c + n; let v = 0; for (let i = 0, q = k; i < n; i++, q += S) { const d = src[a + i] | src[b + i] << 8 | src[c + i] << 16 | src[e + i] << 24; v = v + ((d >>> 1) ^ -(d & 1)) | 0; O[q] = v; } }
}
