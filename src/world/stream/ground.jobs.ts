import { GROUND_PS } from '../../core/types'; import { packMeshes, packedTransfer } from '../../gfx/pack'; import { mat } from '../mats'; import { loadGBin } from '../../core/gbin'; import { MB } from './mb'; import { Lanes } from './lanes'; import { S, h2, vnoise } from './grid'; import { CODE, byColour, codeOf, setMeans, tintOf } from './tint'; import { ground, cellIndex, setCarve, type Carve, type Geo } from './tiledata'; import { cookMesh, cookTransfer } from '../../phys/cook';
/** uv layouts: 0 world plane, 1 along the street, 2 box/tri-planar, 3 kerb, 4 wall (along the wall, height), 5 world plane turned to the street grid */
export const MODE = new Uint8Array(64); for (const s of [S.concrete_road, S.sidewalk, S.sidewalk_pavers, S.bike_lane, S.parking, S.tactile]) MODE[s] = 1; for (const s of [S.cliff_rock, S.cliff_vegetation, S.soil]) MODE[s] = 2; MODE[S.kerb] = MODE[S.kerb_yellow] = 3; MODE[S.retaining_wall] = MODE[S.steps] = 4; for (const s of [S.path_pavers, S.plaza_stone, S.lot_paved, S.wood_deck, S.pool, S.court_hard]) MODE[s] = 5;
/** which way the paving runs, per 8 m in half degrees (tools/world/grid.py): slabs of plazas, lots and park paths lie parallel to the streets around them */
interface Paving { a: Uint8Array; x0: number; z0: number; nx: number; nz: number } let paving: Paving | null = null, pavingP: Promise<void> | null = null; const TURN = Float64Array.from({ length: 360 }, (_, i) => i < 180 ? Math.sin(i * Math.PI / 360) : Math.cos((i - 180) * Math.PI / 360));
const loadPaving = () => pavingP ??= loadGBin('data/stream/grid.gbin', 25).then(g => { paving = { ...(g.meta as Paving), a: g.arr.a as Uint8Array }; }).catch(() => { });
const turnAt = (x: number, z: number) => { const p = paving; if (!p) return 173; const i = Math.floor((x - p.x0) / 8), j = Math.floor((z - p.z0) / 8); return i < 0 || j < 0 || i >= p.nx || j >= p.nz ? 0 : p.a[j * p.nx + i]; };
const pick = <T,>(a: T[], h: number) => a[Math.min(a.length - 1, Math.floor(h * a.length))];
export function material(s: number, road: number, ny: number, y: number): string {
  const h = h2(road, 77); switch (s) {
    case S.asphalt: return 'asphalt_worn'; case S.asphalt_worn: return h < .55 ? 'asphalt_cracked' : 'asphalt_patched'; case S.concrete_road: return 'concrete_road';
    case S.sidewalk: return h < .34 ? 'sidewalk_slab' : h < .60 ? 'sidewalk_scored' : h < .86 ? 'sidewalk_slab_old' : 'pavers_grey'; case S.sidewalk_pavers: return h < .4 ? 'pavers_red' : h < .75 ? 'pavers_herringbone' : 'pavers_grey';
    case S.kerb: return 'kerb_concrete'; case S.kerb_yellow: return 'kerb_yellow'; case S.grass_verge: return 'grass_lawn'; case S.grass_park: return 'grass_lawn'; case S.path_pavers: return 'pavers_grey'; case S.plaza_stone: return 'plaza_granite'; case S.soil: return ny < .80 ? 'w:cliff_dirt' : 'soil';
    case S.sand: return 'sand'; case S.pebbles: return 'pebbles'; case S.cliff_rock: return 'w:cliff_rock'; case S.cliff_vegetation: return ny > .93 ? 'grass_wild' : 'w:cliff_rock'; /* the green on it comes from the tone pass and the creepers */ case S.bike_lane: return 'bike_lane'; case S.median_planted: return 'grass_lawn'; case S.pitch_grass: return 'turf_synthetic'; case S.court_hard: return 'court_green'; case S.playground_rubber: return 'rubber_playground'; case S.parking: return 'parking_asphalt';
    case S.lot_paved: return 'lot_concrete'; case S.lot_garden: return 'grass_lawn'; case S.huaca_adobe: return 'adobe_plaster'; case S.pool: case S.fountain_water: return 'pool_tile'; case S.wood_deck: return 'wood_deck'; case S.tactile: return 'tactile_yellow'; case S.steps: return 'concrete_smooth'; case S.retaining_wall: return 'concrete_weathered'; case S.seabed: return 'sand'; case S.flowerbed: return 'mulch'; case S.gravel: return 'gravel';
  } return 'lot_concrete';
}
/** slow change of brightness for the few surfaces the tone pass does not colour (courts, decks, basins, walls) */
export function slow(s: number, wx: number, wz: number, o: number[]) { if (s === S.playground_rubber) { o[0] *= .886; o[1] *= .502; o[2] *= .47; return; } const q = .91 + .09 * vnoise(wx * .031, wz * .031); o[0] *= q; o[1] *= q; o[2] *= q; }
/** material, colour (bytes) and kind of ground of a face: the same for the near tiles and the far ground */
export function look(s: number, road: number, ny: number, y: number, tint: number, o: number[]): { name: string; code: number } { const n = byColour(s, material(s, road, ny, y), tint, h2(road, 31)); tintOf(n, s, tint, o); return { name: 'g:' + n, code: codeOf(s, ny) }; }
const TT = [255, 255, 255];
/** arc length along chains of vertical faces (kerbs, walls): position key → metres, plus tangent */
function arcs(G: Geo, tris: number[]) {
  const key = (i: number) => G.qx[i] * 65536 + G.qz[i]; const adj = new Map<number, number[]>(), pt = new Map<number, number>(); const link = (a: number, b: number, d: number) => { let l = adj.get(a); if (!l) adj.set(a, l = []); for (let i = 0; i < l.length; i += 2) if (l[i] === b) return; l.push(b, d); };
  for (const t of tris) for (let e = 0; e < 3; e++) { const a = G.idx[t * 3 + e], b = G.idx[t * 3 + (e + 1) % 3], ka = key(a), kb = key(b); if (ka === kb) continue; pt.set(ka, a); pt.set(kb, b); const dx = G.x[b] - G.x[a], dz = G.z[b] - G.z[a], nx = G.nrm[a * 4] + G.nrm[b * 4], nz = G.nrm[a * 4 + 2] + G.nrm[b * 4 + 2], sg = dx * nz - dz * nx >= 0 ? 1 : -1, L = Math.hypot(dx, dz) * sg; link(ka, kb, L); link(kb, ka, -L); }
  const u = new Map<number, number>(), tan = new Map<number, [number, number]>(); for (const k0 of adj.keys()) { if (u.has(k0)) continue; u.set(k0, (G.qx[pt.get(k0)!] + G.qz[pt.get(k0)!]) / 256); const st = [k0]; while (st.length) { const k = st.pop()!, l = adj.get(k)!, uk = u.get(k)!; for (let i = 0; i < l.length; i += 2) if (!u.has(l[i])) { u.set(l[i], uk + l[i + 1]); st.push(l[i]); } } }
  for (const [k, l] of adj) { const a = pt.get(k)!; let tx = 0, tz = 0; for (let i = 0; i < l.length; i += 2) { const b = pt.get(l[i])!, s = l[i + 1] < 0 ? -1 : 1, L = Math.abs(l[i + 1]) || 1; tx += (G.x[b] - G.x[a]) / L * s; tz += (G.z[b] - G.z[a]) / L * s; } const L = Math.hypot(tx, tz) || 1; tan.set(k, [tx / L, tz / L]); }
  return { u, tan, key };
}
/** triangles without the road paint, with their physical surface */
function soup(G: Geo) { let nc = 0; for (let t = 0; t < G.nt; t++) if (G.ts[t] < 40) nc++; const ci = new Uint32Array(nc * 3), ps = new Uint8Array(nc), pos = new Float32Array(G.n * 3); for (let i = 0; i < G.n; i++) { pos[i * 3] = G.x[i]; pos[i * 3 + 1] = G.y[i]; pos[i * 3 + 2] = G.z[i]; } let k = 0; const map = new Int32Array(G.nt).fill(-1); for (let t = 0; t < G.nt; t++) if (G.ts[t] < 40) { ci[k * 3] = G.idx[t * 3]; ci[k * 3 + 1] = G.idx[t * 3 + 1]; ci[k * 3 + 2] = G.idx[t * 3 + 2]; ps[k] = GROUND_PS[G.ts[t]] ?? 2; map[t] = k++; } return { pos, ci, ps, map, nc }; }
export const jobs = {
  /** (sent to every worker) ground that broke away, null = whole again */
  'world.carve': async (o: { id: string; c: Carve | null }) => { setCarve(o.id, o.c); return { result: null, transfer: [] }; },
  /** (sent to every worker) mean colours of the ground textures */
  'world.means': async (o: Record<string, number[]>) => { setMeans(o); return { result: null, transfer: [] }; },
  /** finished collision mesh of one tile */
  'world.groundCol': async (o: { tx: number; tz: number }) => { const G = await ground(o.tx, o.tz), q = soup(G), col = await cookMesh(q.pos, q.ci, { surface: q.ps }); return { result: col, transfer: cookTransfer(col) }; },
  /** full-detail ground of one tile: render mesh (opaque + road paint), collision soup with surface per triangle, height query index */
  'world.ground': async (o: { tx: number; tz: number; segs: Float32Array }) => {
    await loadPaving(); const G = await ground(o.tx, o.tz), L = new Lanes(o.segs, G.ox, G.oz), { x, y, z, nrm, idx, ts, ox, oz } = G; const main = new MB(G.n + 1024), paint = new MB(1024); const vert: number[] = []; const ny3 = (t: number) => (nrm[idx[t * 3] * 4 + 1] + nrm[idx[t * 3 + 1] * 4 + 1] + nrm[idx[t * 3 + 2] * 4 + 1]) / 381; for (let t = 0; t < G.nt; t++) if (ny3(t) < .3 && ny3(t) > -.7 && ts[t] < 40 && MODE[ts[t]] !== 2) vert.push(t); const A = arcs(G, vert);
    const seen = new Map<number, number>();
    for (const gr of G.groups) { const s = gr.surface, mode = MODE[s], t0 = gr.start / 3, t1 = t0 + gr.count / 3; seen.clear();
      if (s >= 40) { const m = mat(s === S.paint_yellow ? 'w:paint_yellow' : 'w:paint_white'); for (let t = t0; t < t1; t++) { const v = [0, 0, 0]; for (let e = 0; e < 3; e++) { const i = idx[t * 3 + e]; let k = seen.get(i); if (k === undefined) { k = paint.v(x[i], y[i], z[i], nrm[i * 4] / 127, nrm[i * 4 + 1] / 127, nrm[i * 4 + 2] / 127, ox + x[i], oz + z[i], m, 255, 255, 255, 255 - 215 * G.tint[i] / 65535); seen.set(i, k); } v[e] = k; } paint.t(v[0], v[1], v[2]); } continue; }
      for (let t = t0; t < t1; t++) { const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], ny = ny3(t), cx = (x[a] + x[b] + x[c]) / 3 + ox, cz = (z[a] + z[b] + z[c]) / 3 + oz, cy = (y[a] + y[b] + y[c]) / 3; let md = mode, slot = 0, lane = -1; const ceil = ny <= -.7 && mode !== 2, steep = ny < .3 && !ceil && mode !== 2; if (steep) md = 4; else if (mode === 4 || ceil) md = 5; /* a ceiling is flat: as a wall its texture would be one smeared line */
        if (md === 1 || md === 3) { lane = L.nearest(cx, cz); if (lane >= 0 && L.d < 26 * 26) slot = lane + 1; else { lane = -1; if (md === 1) md = 5; } } let ga = 0; if (md === 5) { ga = ceil ? 0 : turnAt(cx, cz); slot = ga + 1; }
        const lk = look(s, lane >= 0 ? L.road(lane) : 0, ny, cy, G.tint[a], TT), m = mat(lk.name), code = lk.code, c0 = TT[0], c1 = TT[1], c2 = TT[2]; const v = [0, 0, 0];
        if (md === 2) { const nx = Math.abs(nrm[a * 4] + nrm[b * 4] + nrm[c * 4]), nz = Math.abs(nrm[a * 4 + 2] + nrm[b * 4 + 2] + nrm[c * 4 + 2]); slot = 1000 + (code - 250) * 3 + (ny > .62 ? 0 : nx > nz ? 1 : 2); }
        let u0 = 0, k0 = 0; if (md === 4) { k0 = A.key(a); u0 = A.u.get(k0) ?? 0; }
        // kerb tops: reference vertex on the outer (road) side
        let ref = -1; if (md === 3) for (const i of [a, b, c]) if (A.u.has(A.key(i))) { ref = i; break; }
        for (let e = 0; e < 3; e++) { const i = idx[t * 3 + e], wx = ox + x[i], wz = oz + z[i]; let uu = wx, vv = wz, key = i * 1024 + slot, ao = 255;
          if (md === 1) { L.frame(lane, wx, wz); uu = L.d; vv = L.s; } else if (md === 5) { const S = TURN[ga], C = TURN[ga + 180]; uu = wx * C - wz * S; vv = wx * S + wz * C; } else if (md === 2) { if (slot % 3 === 2) { uu = wz; vv = y[i]; } else if (slot % 3 === 0) { uu = wx; vv = y[i]; } }
          else if (md === 4) { const k = A.key(i); let u = A.u.get(k) ?? 0; if (k !== k0 && k0) { const i0 = a, dx = x[i] - x[i0], dz = z[i] - z[i0], T = A.tan.get(k0); if (T) { const d = dx * T[0] + dz * T[1]; if (Math.abs(u - u0 - d) > .1 + .15 * Math.abs(d)) { u = u0 + d; key = -(t * 4 + e + 1); } } } uu = u; vv = y[i]; slot = 0; }
          else if (md === 3 && ref >= 0) { const k = A.key(i), ur = A.u.get(k); if (ur !== undefined) { uu = ur; vv = y[i]; } else { const kr = A.key(ref), T = A.tan.get(kr)!, dx = x[i] - x[ref], dz = z[i] - z[ref], al = dx * T[0] + dz * T[1]; uu = A.u.get(kr)! + al; vv = y[i] + Math.abs(dx * T[1] - dz * T[0]); key = -(t * 4 + e + 1); } }
          let k = key >= 0 ? seen.get(key) : undefined;
          if (k === undefined) { TT[0] = c0; TT[1] = c1; TT[2] = c2; if (steep) { TT[0] *= .925; TT[1] *= .925; TT[2] *= .925; } else if (code === CODE.none) slow(s, wx, wz, TT);
            if (steep && (s === S.kerb || s === S.kerb_yellow || s === S.retaining_wall)) { let hi = -1e9; for (const j of [a, b, c]) hi = Math.max(hi, y[j]); if (y[i] < hi - .06) { TT[0] *= .80; TT[1] *= .80; TT[2] *= .77; ao = 205; } }
            k = main.v(x[i], y[i], z[i], nrm[i * 4] / 127, nrm[i * 4 + 1] / 127, nrm[i * 4 + 2] / 127, uu, vv, m, TT[0], TT[1], TT[2], ao, code); if (key >= 0) seen.set(key, k); }
          v[e] = k; }
        main.t(v[0], v[1], v[2]); } }
    const pack = packMeshes([{ cls: 'opaque', m: main.data() }, { cls: 'decal', m: paint.data() }]);
    // walkable triangles for height queries on the main thread (the solid version comes from world.groundCol)
    const { pos, ci, ps, map, nc } = soup(G);
    const top = new Uint32Array(G.top.length); for (let i = 0; i < top.length; i++) top[i] = map[G.top[i]]; const cell = cellIndex(x, z, ci, top); const surf = G.surf.slice(), tsur = new Uint8Array(nc); for (let t = 0; t < G.nt; t++) if (map[t] >= 0) tsur[map[t]] = ts[t];
    return { result: { pack, pos, idx: ci, ps, ts: tsur, off: cell.off, list: cell.list, surf, minY: G.meta.minY, maxY: G.meta.maxY }, transfer: [...packedTransfer(pack), pos.buffer, ci.buffer, ps.buffer, tsur.buffer, cell.off.buffer, cell.list.buffer, surf.buffer] };
  },
};
