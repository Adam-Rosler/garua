// Makes the containers of a public folder smaller without changing a bit of what the game reads (src/core/unsort.mjs).
//   node tools/pack/sort.mjs <dist> [out]   without out: replaced in place, and the stamp ../.garua-pages is renewed
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { gzipSync, gunzipSync, deflateRawSync } from 'node:zlib'; import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
import { unsort, SORTED } from '../../src/core/unsort.mjs';
const SZ = { f32: 4, i8: 1, u8: 1, i16: 2, u16: 2, i32: 4, u32: 4, f16: 2 }, STEPS = [1, 2, 3, 4, 6, 8, 12, 16, 20, 24, 28, 32, 36, 40, 48];
const gz = b => b[0] === 0x1f && b[1] === 0x8b, tight = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
/** a file of the public folder as the game sees it */
export const unpack = b => { const r = gz(b) ? gunzipSync(b) : b; return r.length >= 16 && r.readUInt32LE(0) === SORTED ? Buffer.from(unsort(tight(r))) : r; };
const weight = b => deflateRawSync(b, { level: 6 }).length;
function arrange(a, s, w) {
  const n = a.length / s, o = Buffer.allocUnsafe(a.length);
  if (!w) { for (let k = 0; k < s; k++) for (let i = 0, q = k, p = k * n; i < n; i++, q += s) o[p + i] = a[q]; return o; }
  const bits = w * 8, mask = w === 4 ? -1 : (1 << bits) - 1, up = 32 - bits;
  for (let k = 0; k < s; k += w) { let v = 0; for (let i = 0, q = k; i < n; i++, q += s) { const x = w === 4 ? a.readInt32LE(q) : w === 2 ? a.readUInt16LE(q) : a[q]; let d = (x - v) << up >> up; v = x; d = (d << 1 ^ d >> 31) & mask; for (let b = 0; b < w; b++) o[(k + b) * n + i] = d >>> 8 * b & 255; } }
  return o;
}
function best(a, w, off) {
  let plain = weight(a), win = [plain, 0, 0]; const many = a.length > 400000, C = [];
  for (const s of STEPS) { if (s % w || a.length % s) continue; const from = (a.length >> 2) - (a.length >> 2) % s, m = many ? a.subarray(from, from + 230400 - 230400 % s) : a; if (s > 1) C.push([weight(arrange(m, s, 0)), s, 0]); for (const k of [1, 2, 4]) if (s % k === 0 && off % k === 0 && (k >= w || w === 1)) C.push([weight(arrange(m, s, k)), s, k]); }
  C.sort((p, q) => p[0] - q[0]); for (const c of C.slice(0, many ? 3 : 1)) { const y = many ? weight(arrange(a, c[1], c[2])) : c[0]; if (y < win[0] * .97) win = [y, c[1], c[2]]; }
  return win;
}
/** arrays: [offset, bytes, word] inside raw */
function pack(raw, arrays) {
  const list = [], body = Buffer.from(raw); for (const [o, len, w] of arrays.sort((a, b) => a[0] - b[0])) { if (len < 256) continue; const a = raw.subarray(o, o + len), [, s, k] = best(a, w, o); if (!s) continue; arrange(a, s, k).copy(body, o); list.push([o, len, s, k]); }
  if (!list.length) return null; let j = Buffer.from(JSON.stringify(list)); j = Buffer.concat([j, Buffer.alloc((16 - j.length % 16) % 16, 32)]); const h = Buffer.alloc(16); h.writeUInt32LE(SORTED, 0); h.writeUInt32LE(raw.length, 4); h.writeUInt32LE(j.length, 8); return Buffer.concat([h, j, body]);
}
const table = raw => { if (raw.length < 32 || raw.toString('latin1', 0, 4) !== 'GBIN') return null; const jl = raw.readUInt32LE(8), j = JSON.parse(raw.toString('utf8', 16, 16 + jl)); return Object.values(j.arrays).map(d => [16 + jl + d.o, d.n * SZ[d.t], SZ[d.t]]); };
function one({ file, to }) {
  const old = fs.readFileSync(file), raw = unpack(old); const T = table(raw); if (!T) return [old.length, old.length]; const p = pack(raw, T) ?? raw; if (p === raw && gz(old)) return [old.length, old.length]; const z = gzipSync(p, { level: 9 });
  if (z.length > old.length * .97) return [old.length, old.length]; if (!unpack(z).equals(raw)) throw Error('not the same after unpacking: ' + file);
  fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to + '.new', z); fs.renameSync(to + '.new', to); return [old.length, z.length];
}
const TOPS = ['models', 'chars', 'anim', 'data', 'tex/init-v1', 'tex/env', 'tex/atmos', 'tex/fx'];
export async function sortAll(dist, out, threads = 6) {
  const jobs = []; for (const top of TOPS) { if (!fs.existsSync(path.join(dist, top))) continue; for (const f of fs.readdirSync(path.join(dist, top), { recursive: true })) if (/\.(gbin|gmdl)$/.test(f)) { const file = path.join(dist, top, f); jobs.push({ file, to: path.join(out ?? dist, top, f), size: fs.statSync(file).size }); } }
  jobs.sort((a, b) => b.size - a.size); let next = 0, n = 0, a = 0, b = 0; await Promise.all(Array.from({ length: threads }, () => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: 'sort' }); const go = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { w.terminate(); ok(); } }; w.on('message', r => { a += r[0]; b += r[1]; if (r[1] !== r[0]) n++; go(); }); w.on('error', no); go(); })));
  console.log(`${n} of ${jobs.length} containers rearranged, ${(a / 1e6).toFixed(1)} -> ${(b / 1e6).toFixed(1)} MB, every one checked against the original`); return n;
}
/** the same sum as pages.mjs, so that GARUA_PAGES_BASE accepts the folder */
export function stamp(dist) { const h = createHash('sha256'), L = []; for (const s of ['data', 'anim', 'audio', 'chars', 'fonts', 'models', 'tex']) for (const f of fs.readdirSync(path.join(dist, s), { recursive: true })) L.push(path.join(s, f)); for (const f of L.sort()) { const p = path.join(dist, f); if (fs.lstatSync(p).isFile()) h.update(f).update(fs.readFileSync(p)); } const v = h.digest('hex').slice(0, 10); fs.writeFileSync(path.join(dist, '../.garua-pages'), v); return v; }
if (!isMainThread && workerData === 'sort') parentPort.on('message', j => parentPort.postMessage(one(j)));
else if (isMainThread && process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) { const [dist, out] = process.argv.slice(2).map(p => path.resolve(p)); await sortAll(dist, out); if (!out) console.log('stamp', stamp(dist)); }
