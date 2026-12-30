import { unzipAsset } from '../common/unzip-asset.mjs';
// Real floors under the people's spots: ground tiles, bridges and landmark models, read from public/data the way the game reads them. No graphics.
//   node tools/peds/floors.mjs [--list]     checks every spot of public/data/peds/city.gbin against the floor, exit code 1 when one has none
// tools/peds/balance.mjs calls dropLoose() and leaves the spots without a floor out.
import { build } from 'esbuild'; import { existsSync, readFileSync, mkdtempSync, readdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname, resolve } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), D = join(root, 'public/data');
export async function openWorld() {
  const out = join(mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'pedfloor-')), 'm.mjs');
  await build({ stdin: { contents: "export * from './src/world/stream/floor'; export { parseGBin } from './src/core/gbin'; export { PedGraph } from './src/ai/nav/ped'; export { Heights } from './src/world/stream/heights';", resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
  const M = await import(pathToFileURL(out).href), bin = n => { let b = readFileSync(join(D, n)); if (b[0] === 0x1f) b = unzipAsset(b); return M.parseGBin(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const F = new M.Floors(), P = new M.PedGraph(bin('net/ped.gbin')), T = new Map();
  { const { meta, arr } = bin('decks.gbin'); for (const d of meta.decks) if (d.top) F.add(M.floorIndex(arr.pos.subarray(d.v0 * 3, (d.v0 + d.vn) * 3), arr.idx.slice(d.i0, d.i0 + d.top), new Uint8Array(d.top / 3)), [0, 0, 0], 'deck:' + d.id); }
  // landmark floors stand turned: the points go into the city frame first
  for (const m of JSON.parse(readFileSync(join(D, 'landmarks.json'), 'utf8')).landmarks) { const n = `stream/lm/${m.id}_w.gbin`; if (!existsSync(join(D, n))) continue; const { arr } = bin(n), c = Math.cos(m.yaw), s = Math.sin(m.yaw), q = new Float32Array(arr.pos.length); for (let i = 0; i < q.length; i += 3) { const x = arr.pos[i], z = arr.pos[i + 2]; q[i] = x * c + z * s; q[i + 1] = arr.pos[i + 1]; q[i + 2] = -x * s + z * c; } F.add(M.floorIndex(q, arr.idx, arr.ps), m.pos, 'landmark:' + m.id); }
  // the ground as the game reads it (src/world/stream/ground.ts): every triangle counts, also the steep ones of the cliff
  const tile = k => { const n = `ground/${k}.gbin`; if (!existsSync(join(D, n))) return null; const { meta, arr } = bin(n), I = [], cell = Array.from({ length: 4096 }, () => []), A = arr.pos, q = meta.qxz; for (const G of meta.groups) if (G.surface < 40) for (let i = G.start; i < G.start + G.count; i++) I.push(arr.idx[i] * 4);
    for (let t = 0; t < I.length; t += 3) { const X = [0, 1, 2].map(e => A[I[t + e]] * q), Z = [0, 1, 2].map(e => A[I[t + e] + 2] * q), lim = v => Math.min(63, Math.max(0, Math.floor(v / 2))); for (let b = lim(Math.min(...Z)); b <= lim(Math.max(...Z)); b++) for (let a = lim(Math.min(...X)); a <= lim(Math.max(...X)); a++) cell[b * 64 + a].push(t); }
    return { I, cell, A, q, y: meta.qy, y0: meta.y0 }; };
  const ground = (x, z) => { const i = Math.floor(x / 128), j = Math.floor(z / 128), k = i + '_' + j; let g = T.get(k); if (g === undefined) T.set(k, g = tile(k)); if (!g) return -1e9; const lx = x - i * 128, lz = z - j * 128, { I, A, q } = g; let best = -1e9;
    for (const t of g.cell[Math.min(63, lz >> 1) * 64 + Math.min(63, lx >> 1)]) { const a = I[t], b = I[t + 1], c = I[t + 2], ax = A[a] * q, az = A[a + 2] * q, bx = A[b] * q - ax, bz = A[b + 2] * q - az, ex = A[c] * q - ax, ez = A[c + 2] * q - az, d = bx * ez - bz * ex; if (Math.abs(d) < 1e-9) continue; const u = ((lx - ax) * ez - (lz - az) * ex) / d, v = (bx * (lz - az) - bz * (lx - ax)) / d; if (u < -2e-3 || v < -2e-3 || u + v > 1.002) continue; best = Math.max(best, (A[a + 1] + (A[b + 1] - A[a + 1]) * u + (A[c + 1] - A[a + 1]) * v) * g.y + g.y0); } return best; };
  // ramps behind a closed gate (shut.json) are no way for people: nothing in them counts as a floor, so the footpaths are led round them
  const f0 = join(root, 'tools/peds/shut.json'), shut = existsSync(f0) ? JSON.parse(readFileSync(f0, 'utf8')).map(s => s.poly) : [], isShut = (x, z) => shut.some(f => { let c = false; for (let i = 0, j = f.length - 1; i < f.length; j = i++) { const [ax, az] = f[i], [bx, bz] = f[j]; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; });
  /** all floors at a place, highest first */
  const all = (x, z) => { const L = []; if (isShut(x, z)) return L; let y = 1e4; for (let k = 0; k < 40; k++) { const f = F.y(x, y, z); if (f < -1e8) break; L.push(f); y = f - .05; } const g = ground(x, z); if (g > -1e8) L.push(g); return L.sort((a, b) => b - a); };
  /** the floor nearest to a height, NaN when there is none */
  const floor = (x, z, y) => { let b = NaN, d = 1e9; for (const f of all(x, z)) if (Math.abs(f - y) < d) { d = Math.abs(f - y); b = f; } return b; };
  return { M, bin, floors: F, ped: P, ground, all, floor };
}
const STEP = .4, CLIMB = .6, LEVEL = 1.2, SPECIAL = new Set(['ball', 'surf', 'fish']); // players, surfers and anglers have their own rules for where they stand
/** can one walk over from the footpath to the spot? Follows the floor in small steps, no step higher than a kerb or a low wall. Gives the height at the end, NaN when the way is cut */
export function walkOver(W, e, x, z) { let y = e.y; const L = Math.hypot(x - e.x, z - e.z), n = Math.max(1, Math.ceil(L / STEP)); for (let k = 1; k <= n; k++) { const f = W.floor(e.x + (x - e.x) * k / n, e.z + (z - e.z) * k / n, y); if (!(Math.abs(f - y) <= CLIMB)) return NaN; y = f; } return y; }
/** why nobody can use a spot, or '' */
export function loose(W, x, z, type) {
  if (SPECIAL.has(type)) return ''; const e = W.ped.nearest(x, z, 60); const f = W.floor(x, z, e ? e.y : 80); if (!Number.isFinite(f)) return 'no floor'; if (!e) return ''; /* a pitch far from any path: they stand on its ground */ /* a slope nobody stands or lies on */ for (const [u, v] of [[.5, 0], [0, .5]]) { const p = W.floor(x + u, z + v, f), r = W.floor(x - u, z - v, f); if (Math.abs(p - f) > .45 && Math.abs(r - f) > .45 && (p - f) * (r - f) < 0) return 'too steep'; } if (type !== 'sit' && W.floors.y(x, f + .35, z) - f > .1) return 'in a step'; /* feet inside a low wall; a seat on a bench of a landmark is meant to be above the ground */ const d = Math.abs(f - e.y); if (d <= LEVEL) return '';
  if (Number.isFinite(walkOver(W, e, x, z))) return ''; /* another footpath, on the level of the spot itself */ const q = W.ped.nearest(x, z, 40, undefined, f); if (q && q.e !== e.e && Math.abs(q.y - f) < 4 && Number.isFinite(walkOver(W, q, x, z))) return ''; return 'cut off';
}
/** takes the spots nobody can stand on out of the tables of city.gbin (px pz pa pk pv, vo, vc). Returns what was left out */
export function dropLoose(W, g) {
  const c = g.arr, m = g.meta, N = m.nP, V = m.nV, keep = new Uint8Array(N), out = []; let v = 0;
  for (let i = 0; i < N; i++) { while (c.vo[v + 1] <= i) v++; const why = loose(W, c.px[i], c.pz[i], m.spots[c.pk[i]]); if (why) out.push({ i, venue: v, name: m.vname[v], type: m.spots[c.pk[i]], x: c.px[i], z: c.pz[i], why }); else keep[i] = 1; }
  if (!out.length) return out; const vo = new Uint32Array(V + 1), vc = c.vc.slice(); for (let k = 0; k < V; k++) { let n = 0; for (let i = c.vo[k]; i < c.vo[k + 1]; i++) n += keep[i]; vo[k + 1] = vo[k] + n; if (n < c.vo[k + 1] - c.vo[k]) vc[k] = Math.max(1, Math.round(c.vc[k] * n / (c.vo[k + 1] - c.vo[k]))); }
  for (const k of ['px', 'pz', 'pa', 'pk', 'pv']) c[k] = c[k].filter((_, i) => keep[i]); c.vo = vo; c.vc = vc; m.nP = vo[V]; return out;
}
/** the same answer as groundY of the running game (src/world/stream/index.ts) */
export function groundY(W, H, x, z) { const g = W.ground(x, z); if (g > -1e8) return g; const h = H.at(x, z), f = W.floors.y(x, h + 2.5, z); return f > h - 4 ? f : h; }
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const W = await openWorld(), g = W.bin('peds/city.gbin'), n = g.meta.nP, L = dropLoose(W, g), by = {}; for (const q of L) (by[q.name] ??= []).push(q);
  console.log(n, 'spots,', L.length, 'without a floor one can walk to', JSON.stringify(L.reduce((o, q) => (o[q.why + ' ' + q.type] = (o[q.why + ' ' + q.type] ?? 0) + 1, o), {}))); for (const k of Object.keys(by).sort((a, b) => by[b].length - by[a].length).slice(0, process.argv.includes('--list') ? 1e9 : 12)) console.log(' ', k, by[k].length, by[k].slice(0, 3).map(q => `${q.type} (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`).join(' ')); process.exitCode = L.length ? 1 : 0;
}
