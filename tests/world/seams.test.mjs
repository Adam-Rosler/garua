// node tests/world/seams.test.mjs [--public other-public-directory] [--list]
// Do neighbouring ground tiles meet?  Walks along every border between two tiles in steps of 12.5 cm and compares the height of the ground on both sides.  Where they differ by more than
// 3 cm an upright face has to close the step: one of the tiles' own, or a strip of data/stream/patch.gbin that is drawn towards both sides (the game shows a face from its front only).
// Rebuilding one tile without its neighbours is what opens a border.  Rebuild the neighbour too, or run tools/.venv/bin/python tools/world/mends.py for strips; it also takes away strips that
// are no longer needed.  A whole border may leave 0.02 m² open: that is a crack nobody sees.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, load, opt } from './lib.mjs';
const [{ parseGBin, maybeGunzip }] = await load('src/core/gbin.ts'), PUB = path.resolve(opt('public', path.join(ROOT, 'public'))), LIST = process.argv.includes('--list');
const bin = async f => { const b = fs.readFileSync(path.join(PUB, 'data', f)); return parseGBin(await maybeGunzip(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); };
const STEP = .125, N = 128 / STEP, SMALL = .03, CRACK = .02, NEAR = .003;

/** edges of the triangles on the plane "axis = value", dealt out to the samples of that border: top of the ground, and the reach of the upright faces */
const empty = () => ({ top: new Float64Array(N).fill(-1e9), lo: new Float64Array(N).fill(1e9), hi: new Float64Array(N).fill(-1e9) });
function lay(b, T, axis, value, from) {
  const on = T.map(p => Math.abs(p[axis] - value) < NEAR), all = on[0] && on[1] && on[2], o = 2 - axis;
  for (let e = 0; e < 3; e++) { const f = (e + 1) % 3; if (!on[e] || !on[f]) continue; let p = T[e], q = T[f]; if (p[o] > q[o]) [p, q] = [q, p]; const w = q[o] - p[o]; if (w < 1e-6) continue;
    for (let i = Math.max(0, Math.ceil((p[o] - from) / STEP - .5)); i < N; i++) { const u = from + (i + .5) * STEP; if (u > q[o]) break; const y = p[1] + (u - p[o]) / w * (q[1] - p[1]); if (all) { if (y < b.lo[i]) b.lo[i] = y; if (y > b.hi[i]) b.hi[i] = y; } else if (y > b.top[i]) b.top[i] = y; } }
}
const tiles = new Map(); let corner = 0;
for (const f of fs.readdirSync(path.join(PUB, 'data/ground'))) { const k = /^(-?\d+)_(-?\d+)\.gbin$/.exec(f); if (!k) continue; const x = +k[1], z = +k[2], { meta: m, arr: a } = await bin('ground/' + f), P = a.pos, E = Math.round(128 / m.qxz), side = [[0, 0, x * 128, z * 128], [0, E, x * 128 + 128, z * 128], [2, 0, z * 128, x * 128], [2, E, z * 128 + 128, x * 128]].map(s => [...s, empty()]);
  const at = i => [x * 128 + P[i * 4] * m.qxz, m.y0 + P[i * 4 + 1] * m.qy, z * 128 + P[i * 4 + 2] * m.qxz];
  for (const g of m.groups) if (g.surface < 40) for (let j = g.start; j < g.start + g.count; j += 3) { const i0 = a.idx[j], i1 = a.idx[j + 1], i2 = a.idx[j + 2]; for (const [ax, e, value, from, b] of side) if ((P[i0 * 4 + ax] === e) + (P[i1 * 4 + ax] === e) + (P[i2 * 4 + ax] === e) >= 2) { lay(b, [at(i0), at(i1), at(i2)], ax, value, from); corner++; } }
  tiles.set(x + '_' + z, { x, z, W: side[0][4], E: side[1][4], N: side[2][4], S: side[3][4] }); }
assert.ok(tiles.size > 2000 && corner > 1e5, 'the ground of the city is there');

// upright faces of the patches that lie in a border, front and back apart
const strips = new Map(), lies = new Map(), { meta, arr } = await bin('stream/patch.gbin');
for (const d of meta.decks) for (const g of d.groups) if (g.surface < 40) for (let k = d.i0 + g.start; k < d.i0 + g.start + g.count; k += 3) {
  const T = [0, 1, 2].map(e => { const i = (arr.idx[k + e] + d.v0) * 3; return [arr.pos[i], arr.pos[i + 1], arr.pos[i + 2]]; });
  for (const ax of [0, 2]) { const v = Math.round(T[0][ax] / 128) * 128; if (!T.every(p => Math.abs(p[ax] - v) < NEAR)) continue; const [a, b, c] = T, r = ax === 0 ? (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]) : (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (let t = Math.floor(Math.min(...T.map(p => p[2 - ax])) / 128); t <= Math.floor(Math.max(...T.map(p => p[2 - ax])) / 128); t++) { const key = `${ax} ${v / 128} ${t} ${r > 0 ? '+' : '-'}`; if (!strips.has(key)) strips.set(key, empty()); lay(strips.get(key), T, ax, v, t * 128); if (d.id.startsWith('seam_')) lies.set(d.id, (lies.get(d.id) ?? new Set()).add(`${ax} ${v / 128} ${t}`)); } } }

let seams = 0, stepped = 0, closed = 0, bare = 0; const open = [];
for (const t of tiles.values()) for (const [ax, n, mine, theirs] of [[0, `${t.x + 1}_${t.z}`, 'E', 'W'], [2, `${t.x}_${t.z + 1}`, 'S', 'N']]) {
  const u = tiles.get(n); if (!u) continue; seams++; const A = t[mine], B = u[theirs], line = ax === 0 ? t.x + 1 : t.z + 1, along = ax === 0 ? t.z : t.x, F = ['+', '-'].map(s => strips.get(`${ax} ${line} ${along} ${s}`)); let area = 0, most = 0, where = 0, height = 0, had = 0;
  for (let i = 0; i < N; i++) { const a = A.top[i], b = B.top[i]; if (a < -1e8 || b < -1e8) { if (a > -1e8 !== b > -1e8) bare++; continue; } const lo = Math.min(a, b), hi = Math.max(a, b); if (hi - lo < SMALL) continue; had += (hi - lo) * STEP;
    const cover = Math.max(0, Math.min(hi, Math.max(A.hi[i], B.hi[i])) - Math.max(lo, Math.min(A.lo[i], B.lo[i]))), strip = Math.min(...F.map(f => f ? Math.max(0, Math.min(hi, f.hi[i]) - Math.max(lo, f.lo[i])) : 0)), gap = hi - lo - Math.min(hi - lo, cover + strip); if (gap < SMALL) continue; area += gap * STEP; if (gap > most) { most = gap; where = (along * 128) + (i + .5) * STEP; height = lo; } }
  if (had > CRACK) stepped++; const spot = ax === 0 ? [line * 128, height, where] : [where, height, line * 128];
  if (area > CRACK) open.push([area, `${t.x}_${t.z} | ${n}: ${area.toFixed(2)} m² open, up to ${most.toFixed(2)} m, at ${spot.map(v => v.toFixed(1)).join(', ')}`]); else if (had > CRACK) closed++; }
open.sort((a, b) => b[0] - a[0]); console.log(`${tiles.size} tiles, ${seams} borders: ${stepped} with a step, ${closed} of them closed by an upright face, ${open.length} open; ${bare} samples with ground on one side only`); if (LIST || open.length) for (const o of open.slice(0, 40)) console.log('  ' + o[1]);

// a strip whose tiles meet again only gets in the way
const step = k => { const [ax, line, along] = k.split(' ').map(Number), A = tiles.get(ax === 0 ? `${line - 1}_${along}` : `${along}_${line - 1}`), B = tiles.get(ax === 0 ? `${line}_${along}` : `${along}_${line}`); if (!A || !B) return false; const P = A[ax === 0 ? 'E' : 'S'].top, Q = B[ax === 0 ? 'W' : 'N'].top; for (let i = 0; i < N; i++) if (P[i] > -1e8 && Q[i] > -1e8 && Math.abs(P[i] - Q[i]) >= SMALL) return true; return false; };
const left = meta.decks.filter(d => d.id.startsWith('seam_') && ![...lies.get(d.id) ?? []].some(step));
assert.equal(open.length, 0, `${open.length} borders between ground tiles are open. Rebuild the neighbour as well, or run tools/world/mends.py`); assert.equal(left.length, 0, `strips without a step: ${left.map(d => d.id).join(', ')}. Run tools/world/mends.py again`);
