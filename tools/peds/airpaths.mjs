import { unzipAsset } from '../common/unzip-asset.mjs';
// Footpaths that run where there is no floor: lines of the municipal park plan go on past a railing, over a lower court or over the cliff, and people would walk through the air there.
//   node tools/peds/airpaths.mjs [--dry] [--list]     after the footpath network and the landmarks, before tools/peds/bake.py. Changes public/data/net/ped.gbin in place, the tables keep their size
// 1. a dead end in the air is cut back to the last floor (the railing), anywhere in the city;
// 2. a path with a gap close to a landmark (it brings its own floor and is newer than the plan) is closed, if there is another way round or only a stub of up to 60 m hangs on it;
// 3. everything else is only listed. Footbridges are never touched. Running it twice changes nothing.
import { readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url'; import { openWorld } from './floors.mjs';
const data = join(dirname(fileURLToPath(import.meta.url)), '../../public/data'), file = join(data, 'net/ped.gbin'), dry = process.argv.includes('--dry'), WALK = 2, AIR = 1.3 /* more than this and the game keeps people at the height of the path (hub.ts, Terrain.y) */, BESIDE = 25, ISLAND = 60, LANES = new Set(['path', 'promenade', 'plaza', 'stairs', 'ramp']);
const W = await openWorld(), P = W.ped, q = P.pt, trim = [], close = [], ask = [];
const feet = JSON.parse(readFileSync(join(data, 'landmarks.json'), 'utf8')).landmarks.map(l => l.footprint ?? []).filter(f => f.length > 2), beside = (x, z) => feet.some(f => { let c = false, d = 1e9; for (let i = 0, j = f.length - 1; i < f.length; j = i++) { const [ax, az] = f[i], [bx, bz] = f[j], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t)); if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c || d < BESIDE; });
const open = e => P.flags[e] & WALK, deg = n => { let k = 0; for (let i = P.ao[n]; i < P.ao[n + 1]; i++) if (open(P.ae[i])) k++; return k; };
const joined = (a, b, not) => { const seen = new Set([a]), Q = [a]; for (let i = 0; i < Q.length && i < 20000; i++) { if (Q[i] === b) return true; for (let k = P.ao[Q[i]]; k < P.ao[Q[i] + 1]; k++) { const e = P.ae[k]; if (!open(e) || e === not) continue; const m = P.ea[e] === Q[i] ? P.eb[e] : P.ea[e]; if (!seen.has(m)) { seen.add(m); Q.push(m); } } } return false; };
/** nothing but a stub of at most ISLAND metres hangs on this end */
const stub = (from, not) => { const seen = new Set([from]), E = new Set(), Q = [from]; let L = 0; while (Q.length) { const n = Q.pop(); for (let i = P.ao[n]; i < P.ao[n + 1]; i++) { const e = P.ae[i]; if (!open(e) || e === not || E.has(e)) continue; E.add(e); L += P.len[e]; if (L > ISLAND) return false; const m = P.ea[e] === n ? P.eb[e] : P.ea[e]; if (!seen.has(m)) { seen.add(m); Q.push(m); } } } return true; };
/** samples along an edge: arc length, place, height above the floor (Infinity = no floor) */
const walk = e => { const L = []; let s = 0; for (let i = P.eo[e]; i < P.eo[e + 1] - 1; i++) { const o = i * 3, l = Math.hypot(q[o + 3] - q[o], q[o + 5] - q[o + 2]), n = Math.max(1, Math.ceil(l / .25)); for (let k = 0; k < n; k++) { const t = (k + .5) / n, x = q[o] + (q[o + 3] - q[o]) * t, y = q[o + 1] + (q[o + 4] - q[o + 1]) * t, z = q[o + 2] + (q[o + 5] - q[o + 2]) * t, f = W.floor(x, z, y); L.push({ s: s + l * t, l: l / n, x, y, z, d: Number.isFinite(f) ? y - f : Infinity }); } s += l; } return L; };
/** the edge ends at arc length s (counted from the kept end): the points behind it close up in the last centimetres before the cut */
function shorten(e, s, keepA) {
  const a = P.eo[e], n = P.eo[e + 1] - a, id = [...Array(n).keys()].map(k => keepA ? a + k : a + n - 1 - k), old = id.map(i => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]), at = [0]; for (let k = 1; k < n; k++) at.push(at[k - 1] + Math.hypot(old[k][0] - old[k - 1][0], old[k][2] - old[k - 1][2]));
  const point = v => { let k = 1; while (k < n - 1 && at[k] < v) k++; const t = Math.max(0, Math.min(1, (v - at[k - 1]) / (at[k] - at[k - 1] || 1))); return [0, 1, 2].map(c => old[k - 1][c] + (old[k][c] - old[k - 1][c]) * t); }, late = at.findIndex(v => v >= s), m = n - late; for (let k = late; k < n; k++) { const p = point(s - .02 * (n - 1 - k)); q.set(p, id[k] * 3); }
  P.len[e] = s; const end = keepA ? P.eb[e] : P.ea[e]; P.np.set(point(s), end * 3); void m;
}
let todo = [...Array(P.m).keys()];
for (let pass = 0; pass < 4; pass++) { let hit = 0; ask.length = 0; const air = []; // later passes only look again at the edges that were off the floor
  for (const e of todo) {
    const type = P.types[P.type[e]]; if (!open(e) || type === 'footbridge') continue; const L = walk(e), bad = L.filter(p => Math.abs(p.d) > AIR), off = bad.reduce((a, p) => a + p.l, 0); if (off < .4) continue; air.push(e); const w = bad.reduce((a, p) => Math.abs(p.d) > Math.abs(a.d) ? p : a), note = { e, type, len: P.len[e], off, w };
    if (LANES.has(type)) {
      const da = deg(P.ea[e]) === 1, db = deg(P.eb[e]) === 1, high = w.d > AIR;
      if (high && da !== db) { const T = db ? L : L.slice().reverse(), i = T.findIndex(p => Math.abs(p.d) > AIR), end = L[L.length - 1].s + L[L.length - 1].l / 2, s = i < 1 ? 0 : (db ? T[i].s : end - T[i].s) - .5; if (s > 2) { if (T.slice(i).filter(p => Math.abs(p.d) <= AIR).reduce((a, p) => a + p.l, 0) < 12) { trim.push({ ...note, to: s }); shorten(e, s, db); hit++; continue; } } else { close.push(note); P.flags[e] &= ~WALK; hit++; continue; } }
      if (high && da && db) { close.push(note); P.flags[e] &= ~WALK; hit++; continue; }
      if (beside(w.x, w.z) && (joined(P.ea[e], P.eb[e], e) || stub(P.ea[e], e) || stub(P.eb[e], e))) { close.push(note); P.flags[e] &= ~WALK; hit++; continue; }
    }
    ask.push(note);
  } todo = air; if (!hit) break; }
const say = n => `  ${n.type} ${n.e}, ${n.len.toFixed(0)} m${n.to ? ` cut to ${n.to.toFixed(0)}` : ''}, ${n.off.toFixed(1)} m of it off the floor, worst ${Number.isFinite(n.w.d) ? n.w.d.toFixed(1) : 'no floor'} at (${n.w.x.toFixed(1)}, ${n.w.y.toFixed(1)}, ${n.w.z.toFixed(1)})`, sum = (L, f) => L.reduce((a, n) => a + f(n), 0).toFixed(0);
console.log(`${trim.length} dead ends cut back (${sum(trim, n => n.len - n.to)} m), ${close.length} paths closed (${sum(close, n => n.len)} m), ${ask.length} only listed (${sum(ask, n => n.off)} m off the floor)`);
if (process.argv.includes('--list')) for (const [k, L] of Object.entries({ 'cut back': trim, closed: close, 'only listed': ask })) { console.log(k); for (const n of L) console.log(say(n)); }
if (!dry && trim.length + close.length) { let b = readFileSync(file); const z = b[0] === 0x1f; if (z) b = unzipAsset(b); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), A = W.M.parseGBin(ab).arr; A.e_flags.set(P.flags); A.pt.set(P.pt); A.n_pos.set(P.np); A.e_len.set(P.len); const o = Buffer.from(ab); writeFileSync(file, z ? gzipSync(o, { level: 6 }) : o); console.log('ped.gbin written'); }
