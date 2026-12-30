// Fracture of furniture, street furniture and trees (runs in workers). Reads the model from its pack, takes it apart into its real components,
// splits those the way their material breaks (planks snap with splinters, ceramics shatter, cabinets fall into panels, sheet metal comes off bent)
// and reports which pieces touch, so that what loses its support falls and nothing floats.
import { loadGBin, type GBin } from '../core/gbin';
import { PS } from '../core/types';
import { MB, r3, support3, type P3 } from './geom';
import { first } from './mats';
import { S, Soup, basis, cap, clip, closed, crumple, dot, emit, facet, hollow, islands, splinters, type CapStyle } from './soup';
import type { Frag } from './wallgeo';

export type Fam = 'wood' | 'metal' | 'glass' | 'mirror' | 'ceramic' | 'stone' | 'plastic' | 'fabric' | 'paper' | 'food' | 'plant' | 'light';
export const ROCK_SPALL = 1, ROCK_CORE = 2;
export interface PropRec { id: string; pack: string; model: string; min: number[]; max: number[]; mass: number; fam: Fam; /** pieces wanted by the manifest */ pieces: number; mount: string; anchored: boolean; mode: 'kit' | 'pole' | 'tree' | 'rock'; /** height of the break of poles and trees */ cut: number; elec?: boolean; tree?: { trunkRadius: number; crownRadius: number; centre: number[]; palm: boolean } }
export interface PropJob { rec: PropRec; /** world material per material of the pack */ ids: number[]; seed: number; cook: boolean; maxTris: number; /** material class per material of the pack */ cls?: string[] }
/** a flat pane that belongs to a prop: broken by the glass module */
export interface PropPane { piece: number; c: P3; q: number[]; w: number; h: number; t: number; kind: 'float' | 'tempered' | 'mirror'; mat: number }
export interface PartFrag extends Frag { fam: Fam; surface: number; /** convex parts of a piece that is not convex, relative to com */ hulls?: Float32Array[]; parent?: number }
export interface Fracture { list: PartFrag[]; dust: PartFrag[]; /** triples: piece, piece, touching area in m² */ links: number[]; ground: number[]; panes: PropPane[]; tris: number }

const RX: [RegExp, Fam][] = [[/^em_|bulb|filament/, 'light'], [/mirror/, 'mirror'], [/glass|acrylic/, 'glass'], [/porcelain|ceramic|mosaic|terracotta|clay/, 'ceramic'], [/wood|plywood|bark|cork|bamboo|wicker/, 'wood'], [/concrete|granite|marble|terrazzo|brick|stone|plaster|rock/, 'stone'], [/canvas|cotton|linen|leather|velvet|denim|terry|boucle|textile|fabric|nylon|^net$|rope|cloth|foam|carpet/, 'fabric'], [/paper|cardboard|a_books|a_press|a_games/, 'paper'], [/crust|meat|greens|a_food|a_edible|fruit/, 'food'], [/leaf|soil|plant|grass/, 'plant'], [/rubber|plastic|lacquer|a_clean|a_pharma|a_drinks|water/, 'plastic'], [/steel|alu|galv|chrome|brass|metal|iron|rust|paint|plate|wire|a_street|a_signs|a_panel|a_stick|a_ads/, 'metal']];
export const familyOf = (name: string, def: Fam, single: boolean): Fam => { const n = name.toLowerCase(); if (single) return def; for (const [r, f] of RX) if (r.test(n)) return f; return def; };
/** kg/m³ of the solid material */
const RHO: Record<Fam, number> = { wood: 620, metal: 7600, glass: 2500, mirror: 2500, ceramic: 2300, stone: 2400, plastic: 1050, fabric: 180, paper: 600, food: 900, plant: 500, light: 1200 };
const SURF: Record<Fam, number> = { wood: PS.wood, metal: PS.metal, glass: PS.glass, mirror: PS.glass, ceramic: PS.ceramic, stone: PS.concrete, plastic: PS.plastic, fabric: PS.fabric, paper: PS.wood, food: PS.foliage, plant: PS.foliage, light: PS.plastic };
/** wall thickness a hollow thing of that material has, m */
const WALL: Partial<Record<Fam, number>> = { metal: .0022, plastic: .0035, ceramic: .009, glass: .0035, mirror: .004, paper: .003, fabric: .02, wood: .016, light: .002 };

// ---------------------------------------------------------------- reading a model
const packs = new Map<string, { p: Promise<GBin>; t: number }>();
export function pack(path: string): Promise<GBin> { let e = packs.get(path); if (!e) { e = { p: loadGBin(path, 6), t: 0 }; packs.set(path, e); e.p.catch(() => packs.delete(path)); if (packs.size > 7) { let old = '', t = 1e18; for (const [k, v] of packs) if (v.t < t && k !== path) { t = v.t; old = k; } packs.delete(old); } } e.t = performance.now(); return e.p; }
export interface PackInfo { mats: any[]; models: { name: string; mats: number[] }[] }
export async function packInfo(path: string): Promise<PackInfo> { const g = await pack(path); return { mats: g.meta.materials, models: g.meta.models.map((m: any) => ({ name: m.name, mats: [...new Set(m.lods.flatMap((l: any) => l.prims.map((p: any) => p.mat as number)))] as number[] })) }; }
type Xf = { t: number[]; r: number[]; s: number[] }[];
const qrot = (q: number[], p: number[]) => { const tx = 2 * (q[1] * p[2] - q[2] * p[1]), ty = 2 * (q[2] * p[0] - q[0] * p[2]), tz = 2 * (q[0] * p[1] - q[1] * p[0]); return [p[0] + q[3] * tx + q[1] * tz - q[2] * ty, p[1] + q[3] * ty + q[2] * tx - q[0] * tz, p[2] + q[3] * tz + q[0] * ty - q[1] * tx]; };
function chainOf(nodes: any[] | undefined, i: number): Xf { const o: Xf = []; let k = i, g = 0; while (nodes && k >= 0 && nodes[k] && g++ < 16) { const n = nodes[k]; const t = n.t ?? [0, 0, 0], r = n.r ?? [0, 0, 0, 1], s = n.s ?? [1, 1, 1]; if (t.some((v: number) => v) || r[3] < .99999 || s.some((v: number) => v !== 1)) o.push({ t, r, s }); k = n.parent ?? -1; } return o; }
/** triangles of a model with world materials; keep decides per pack material */
export function read(g: GBin, model: string, ids: number[], maxTris: number, keep?: (mat: any) => boolean): { s: Soup; lod: number; model: any } {
  const mm = g.meta.models.find((m: any) => m.name === model) ?? g.meta.models[0], M = g.meta.materials, L = mm.lods; let l = 0; while (l < L.length - 1 && L[l].tris > maxTris && !L[l + 1].prims.some((p: any) => M[p.mat].veg === 'impostor')) l++; const a = g.arr, s = new Soup(Math.max(16, L[l].tris)), T = new Float32Array(3 * S);
  for (const p of L[l].prims) { if (keep && !keep(M[p.mat])) continue; const X = chainOf(mm.nodes, p.node ?? -1), id = ids[p.mat] ?? 0; for (let k = p.firstIndex; k + 2 < p.firstIndex + p.indexCount; k += 3) { for (let e = 0; e < 3; e++) { const v = a.idx[k + e] + p.baseVertex, o = e * S; let P = [a.pos[v * 3], a.pos[v * 3 + 1], a.pos[v * 3 + 2]], N = [a.nrm[v * 4] / 127, a.nrm[v * 4 + 1] / 127, a.nrm[v * 4 + 2] / 127]; for (const x of X) { P = qrot(x.r, [P[0] * x.s[0], P[1] * x.s[1], P[2] * x.s[2]]); P = [P[0] + x.t[0], P[1] + x.t[1], P[2] + x.t[2]]; N = qrot(x.r, N); } T.set(P, o); T.set(N, o + 3); T[o + 6] = a.uv[v * 2]; T[o + 7] = a.uv[v * 2 + 1]; if (a.col) { T[o + 8] = a.col[v * 4]; T[o + 9] = a.col[v * 4 + 1]; T[o + 10] = a.col[v * 4 + 2]; T[o + 11] = a.col[v * 4 + 3]; } else T[o + 8] = T[o + 9] = T[o + 10] = T[o + 11] = 255; } s.tri(T, 0, T, S, T, 2 * S, id); } }
  return { s, lod: l, model: mm }; }

// ---------------------------------------------------------------- pieces
interface Pc { s: Soup[]; fam: Fam; mn: P3; mx: P3; w: number; c: P3; comp: number; own?: boolean; tag?: number }
const boxOf = (s: Soup[]) => { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const q of s) { const b = q.box(); for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], b.mn[a]); mx[a] = Math.max(mx[a], b.mx[a]); } } return { mn, mx }; };
/** weight and centre of closed or open geometry */
const heavy = (s: Soup, f: Fam) => { const m = s.mass(), t = WALL[f] ?? .01, V = Math.abs(m.V); return V > m.A * 2e-4 ? { w: V * RHO[f], c: m.cv } : { w: m.A * .5 * Math.min(t, .003) * RHO[f] + 1e-6, c: m.ca }; };
const piece = (s: Soup, f: Fam, comp: number): Pc => { const b = s.box(), h = heavy(s, f); const c = h.c.map((v, a) => Math.min(b.mx[a], Math.max(b.mn[a], v))); return { s: [s], fam: f, mn: b.mn, mx: b.mx, w: h.w, c, comp }; };
const gap = (a: { mn: P3; mx: P3 }, b: { mn: P3; mx: P3 }) => { let g = 0; for (let k = 0; k < 3; k++) { const d = Math.max(a.mn[k], b.mn[k]) - Math.min(a.mx[k], b.mx[k]); if (d > 0) g += d * d; } return Math.sqrt(g); };
const dims = (b: { mn: P3; mx: P3 }) => { const d = [b.mx[0] - b.mn[0], b.mx[1] - b.mn[1], b.mx[2] - b.mn[2]], o = [0, 1, 2].sort((p, q) => d[q] - d[p]); return { d, o, a: d[o[0]], b: d[o[1]], c: d[o[2]] }; };
const join = (a: Pc, b: Pc) => { a.s.push(...b.s); const w = a.w + b.w; a.c = a.c.map((v, k) => (v * a.w + b.c[k] * b.w) / w); a.w = w; for (let k = 0; k < 3; k++) { a.mn[k] = Math.min(a.mn[k], b.mn[k]); a.mx[k] = Math.max(a.mx[k], b.mx[k]); } };

/** evenly spread points on the surface */
function sites(s: Soup, k: number, seed: number, metric: P3): P3[] { const A = new Float32Array(s.n); let t = 0; for (let i = 0; i < s.n; i++) { const o = i * 3 * S, v = s.v, p = o + S, q = p + S; const x = (v[p + 1] - v[o + 1]) * (v[q + 2] - v[o + 2]) - (v[p + 2] - v[o + 2]) * (v[q + 1] - v[o + 1]), y = (v[p + 2] - v[o + 2]) * (v[q] - v[o]) - (v[p] - v[o]) * (v[q + 2] - v[o + 2]), z = (v[p] - v[o]) * (v[q + 1] - v[o + 1]) - (v[p + 1] - v[o + 1]) * (v[q] - v[o]); t += Math.hypot(x, y, z); A[i] = t; } const C: P3[] = []; for (let i = 0; i < Math.max(40, k * 14); i++) { const w = r3(i, 1, seed) * t; let a = 0, b = s.n - 1; while (a < b) { const m = (a + b) >> 1; if (A[m] < w) a = m + 1; else b = m; } let u = r3(i, 2, seed), v = r3(i, 3, seed); if (u + v > 1) { u = 1 - u; v = 1 - v; } const o = a * 3 * S; C.push([0, 1, 2].map(e => s.v[o + e] + (s.v[o + S + e] - s.v[o + e]) * u + (s.v[o + 2 * S + e] - s.v[o + e]) * v)); }
  const out: P3[] = [C[0]], D = C.map(() => 1e9); while (out.length < k) { const l = out[out.length - 1]; let b = -1, bd = -1; for (let i = 0; i < C.length; i++) { const d = ((C[i][0] - l[0]) * metric[0]) ** 2 + ((C[i][1] - l[1]) * metric[1]) ** 2 + ((C[i][2] - l[2]) * metric[2]) ** 2; if (d < D[i]) D[i] = d; const q = D[i] * (.55 + .9 * r3(i, 7, seed)); if (q > bd) { bd = q; b = i; } } if (b < 0 || bd <= 0) break; out.push(C[b]); } return out; }

interface Cut { sites: P3[]; metric: P3; style(n: P3): CapStyle; /** direction of the grain: breaks across it splinter */ grain?: P3; splint?: { mat: number; len: number; tint?: number[] } }
/** Voronoi cells of a closed soup */
function shatter(s: Soup, c: Cut, seed: number): { s: Soup; site: number; nb: [number, number][] }[] { const M = c.metric.map(v => v * v), out: { s: Soup; site: number; nb: [number, number][] }[] = []; c.sites.forEach((p, i) => { let q: Soup | null = s; const nb: [number, number][] = [], L = c.sites.map((t, k) => ({ t, k, d: M[0] * (t[0] - p[0]) ** 2 + M[1] * (t[1] - p[1]) ** 2 + M[2] * (t[2] - p[2]) ** 2 })).filter(x => x.k !== i && x.d > 1e-12).sort((a, b) => a.d - b.d); for (const { t, k } of L) { if (!q) return; let n = [M[0] * (t[0] - p[0]), M[1] * (t[1] - p[1]), M[2] * (t[2] - p[2])]; const l = Math.hypot(n[0], n[1], n[2]), d = (M[0] * (t[0] ** 2 - p[0] ** 2) + M[1] * (t[1] ** 2 - p[1] ** 2) + M[2] * (t[2] ** 2 - p[2] ** 2)) / 2 / l; n = n.map(v => v / l); const B = basis(n), seg: number[][] = [], r: Soup | null = clip(q, B, d, seg); if (!r) { q = null; break; } if (r === q) continue; q = r; const ac = cap(q, B, d, seg, c.style(n), seed + i * 31 + k); if (ac.area > 0) nb.push([k, ac.area]); if (c.splint && c.grain && Math.abs(dot(n, c.grain)) > .45) splinters(q, B, d, ac.rings, c.grain, c.splint.mat, seed + i * 7 + k * 13, c.splint.len, c.splint.tint); } if (q && q.n > 3) out.push({ s: q, site: i, nb }); }); return out; }

/** faces of a box-like body by direction */
function panels(s: Soup): Soup[] { const g: Soup[] = Array.from({ length: 6 }, () => new Soup(32)), A = new Float32Array(6), v = s.v; let t = 0; for (let i = 0; i < s.n; i++) { const o = i * 3 * S, p = o + S, q = p + S; const n = [(v[p + 1] - v[o + 1]) * (v[q + 2] - v[o + 2]) - (v[p + 2] - v[o + 2]) * (v[q + 1] - v[o + 1]), (v[p + 2] - v[o + 2]) * (v[q] - v[o]) - (v[p] - v[o]) * (v[q + 2] - v[o + 2]), (v[p] - v[o]) * (v[q + 1] - v[o + 1]) - (v[p + 1] - v[o + 1]) * (v[q] - v[o])]; let a = 0; for (let k = 1; k < 3; k++) if (Math.abs(n[k]) > Math.abs(n[a])) a = k; const l = a * 2 + (n[a] < 0 ? 1 : 0), w = Math.hypot(n[0], n[1], n[2]); A[l] += w; t += w; g[l].tri(v, o, v, p, v, q, s.m[i]); }
  const big = g.map((q, i) => ({ q, i })).filter(x => x.q.n && A[x.i] > t * .055), rest = g.map((q, i) => ({ q, i })).filter(x => x.q.n && A[x.i] <= t * .055); if (big.length < 3) return [s]; for (const r of rest) { const c = r.q.mass().ca; let b = big[0], bd = 1e9; for (const x of big) { const k = x.q.mass().ca, d = Math.hypot(k[0] - c[0], k[1] - c[1], k[2] - c[2]); if (d < bd) { bd = d; b = x; } } b.q.add(r.q); } return big.map(x => x.q); }

interface Kit { splint: number; pith: number; cer: number; stone: number; glass: number; sheet: number }
const kitOf = (): Kit => ({ splint: first('wood_splintered', 'dx_splint'), pith: first('dx_pith', 'dx_splint'), cer: first('dx_ceramic'), stone: first('concrete_broken', 'dx_conc'), glass: first('dx_glassedge'), sheet: first('dx_sheet') });

/** thin flat glass: broken by the glass module, not here */
function paneOf(s: Soup, f: Fam, safety: boolean): Omit<PropPane, 'piece'> | null { const N = [0, 0, 0], v = s.v; for (let i = 0; i < s.n; i++) { const o = i * 3 * S, p = o + S, q = p + S; const n = [(v[p + 1] - v[o + 1]) * (v[q + 2] - v[o + 2]) - (v[p + 2] - v[o + 2]) * (v[q + 1] - v[o + 1]), (v[p + 2] - v[o + 2]) * (v[q] - v[o]) - (v[p] - v[o]) * (v[q + 2] - v[o + 2]), (v[p] - v[o]) * (v[q + 1] - v[o + 1]) - (v[p + 1] - v[o + 1]) * (v[q] - v[o])]; const g = dot(n, N) < 0 ? -1 : 1; for (let a = 0; a < 3; a++) N[a] += n[a] * g; } const l = Math.hypot(N[0], N[1], N[2]); if (l < 1e-9) return null; const n = N.map(q => q / l); if (n[2] < 0 || n[2] === 0 && n[0] < 0) for (let a = 0; a < 3; a++) n[a] = -n[a]; const B = basis(n), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < s.n * 3; i++) { const p = [v[i * S], v[i * S + 1], v[i * S + 2]]; [B.u, B.v, B.n].forEach((e, a) => { const d = dot(p, e); if (d < lo[a]) lo[a] = d; if (d > hi[a]) hi[a] = d; }); } const w = hi[0] - lo[0], h = hi[1] - lo[1], t = hi[2] - lo[2]; if (t > .03 || w < .12 || h < .12) return null; const A = s.mass().A; if (A < w * h * (t < .0005 ? .8 : 1.55)) return null; const m = [0, 1, 2].map(a => (lo[a] + hi[a]) / 2), c = [0, 1, 2].map(a => B.u[a] * m[0] + B.v[a] * m[1] + B.n[a] * m[2]);
  // rotation that takes x,y,z to u,v,n
  const { u, v: y, n: z } = B, tr = u[0] + y[1] + z[2]; let q: number[]; if (tr > 0) { const k = Math.sqrt(tr + 1) * 2; q = [(y[2] - z[1]) / k, (z[0] - u[2]) / k, (u[1] - y[0]) / k, k / 4]; } else if (u[0] > y[1] && u[0] > z[2]) { const k = Math.sqrt(1 + u[0] - y[1] - z[2]) * 2; q = [k / 4, (y[0] + u[1]) / k, (z[0] + u[2]) / k, (y[2] - z[1]) / k]; } else if (y[1] > z[2]) { const k = Math.sqrt(1 + y[1] - u[0] - z[2]) * 2; q = [(y[0] + u[1]) / k, k / 4, (z[1] + y[2]) / k, (z[0] - u[2]) / k]; } else { const k = Math.sqrt(1 + z[2] - u[0] - y[1]) * 2; q = [(z[0] + u[2]) / k, (z[1] + y[2]) / k, k / 4, (u[1] - y[0]) / k]; } return { c, q, w, h, t: Math.max(.004, Math.min(.012, t)), kind: f === 'mirror' ? 'mirror' : safety ? 'tempered' : 'float', mat: s.m[0] }; }

export function fracture(all: Soup, rec: PropRec, fams: Map<number, Fam>, seed: number): Fracture {
  const Z = Math.max(.02, ...rec.max.map((v, a) => v - rec.min[a])), tol = Math.max(6e-5, Z * 2e-5), K = kitOf(), famOf = (s: Soup): Fam => { const w: Partial<Record<Fam, number>> = {}; for (let i = 0; i < s.n; i++) { const f = fams.get(s.m[i]) ?? rec.fam, o = i * 3 * S, v = s.v; w[f] = (w[f] ?? 0) + (f === 'light' ? .2 : 1) * (Math.abs(v[o] - v[o + S]) + Math.abs(v[o + 1] - v[o + S + 1]) + Math.abs(v[o + 2] - v[o + S + 2]) + 1e-4); } let b: Fam = rec.fam, m = -1; for (const k in w) if (w[k as Fam]! > m) { m = w[k as Fam]!; b = k as Fam; } return b; };
  const comps = islands(all, tol).map(s => ({ s, b: s.box(), f: famOf(s), m: s.mass() })), P: Pc[] = [], tiny: Pc[] = [], panes: PropPane[] = [], paneOfPiece = new Map<Pc, Omit<PropPane, 'piece'>>(), L = new Map<Pc, [Pc, number][]>(); const small = Math.max(.02, .065 * Z), T = Math.max(1, rec.pieces); const total = comps.reduce((a, c) => a + c.m.A, 0) || 1;
  // how many cells each component gets
  const work: { c: typeof comps[0]; k: number; hollowT: number; shut: boolean }[] = []; for (const c of comps) { const d = dims(c.b); const round = c.f === 'food' && d.a < .2 && d.a > .035 && d.c > d.a * .55; if (!round && (d.a < small || c.m.A < total * .0012 || c.f === 'light' && d.c < .02)) { tiny.push(piece(c.s, c.f, -1)); continue; } if (c.f === 'glass' || c.f === 'mirror') { const p = paneOf(c.s, c.f, rec.mass > 40 || c.m.A > 1.2); if (p) { const q = piece(c.s, c.f, P.length); q.own = true; P.push(q); paneOfPiece.set(q, p); continue; } } if (round) { const q = piece(c.s, c.f, P.length); q.own = true; P.push(q); continue; }
    const cell = c.f === 'ceramic' ? Math.min(.24, Math.max(.035, Z * .34)) : c.f === 'glass' || c.f === 'mirror' ? Math.max(.03, Z * .3) : c.f === 'stone' ? Math.min(.6, Math.max(.05, Z * .34)) : c.f === 'plastic' ? Math.max(.10, Z * .55) : c.f === 'paper' || c.f === 'food' || c.f === 'fabric' ? Math.max(.15, Z * .6) : 1e9; let k = Math.round(c.m.A / (cell * cell * 2.4)); if (c.f === 'wood') k = d.a > 2.6 * d.b ? d.a > .55 ? r3(P.length, 1, seed) < .8 ? 2 : 1 : 1 : d.c < .07 && d.a > .45 ? Math.min(5, 1 + Math.round(d.a * d.b / .28)) : 1; const shut = closed(c.s, tol), wt = WALL[c.f]; const vol = Math.abs(c.m.V); const hollowT = wt && (!shut || vol > c.m.A * wt * 1.6) && c.f !== 'fabric' && !(c.f === 'wood' && d.c < .09) && !(c.f === 'metal' && shut && (d.c < .07 || c.s.n > 700)) ? Math.min(wt, d.c * .3) : 0; work.push({ c, k: Math.max(1, Math.min(26, k)), hollowT, shut }); }
  let budget = Math.max(2500, 15000 - all.n * 2.2); const cut = (s: Soup, e: number) => { if (budget < 200) return s; const n = s.n, q = facet(s, e, Math.min(2600, n + budget / 2)); budget -= (q.n - n) * 2; return q; };
  const sum = work.reduce((a, w) => a + w.k, 0), want = Math.max(T, Math.min(sum, T * 2.4)), scale = sum > 0 ? Math.min(3, want / sum) : 1; if (scale !== 1) for (const w of work) if (w.k > 1 || scale > 1 && w.c.f !== 'metal' && w.c.f !== 'wood') w.k = Math.max(1, Math.min(26, Math.round(w.k * scale)));
  let ci = 0; for (const { c, k, hollowT, shut } of work) { ci++; const sd = seed + ci * 101, d = dims(c.b), f = c.f, comp = 1000 + ci; const g = [0, 0, 0]; g[d.o[0]] = 1;
    // cabinets and sheet-metal housings come apart at their edges
    if ((f === 'wood' || f === 'metal' || f === 'plastic') && hollowT && d.c > (f === 'wood' ? .16 : .14) && c.m.A > .28 && rec.mode === 'kit') { const Q = panels(c.s); if (Q.length > 2) { for (const [i, q] of Q.entries()) { let h = q; const D = dims(q.box()); if (f !== 'wood') h = cut(q, Math.max(.05, D.a / 8)); h = hollow(h, f === 'wood' ? .016 : hollowT, tol, f === 'wood' ? .9 : .7, f === 'wood' ? undefined : undefined); if (f === 'metal') crumple(h, D.a * (.018 + .035 * r3(i, 2, sd)), D.a, sd + i); const parts = f === 'wood' && D.a > .8 && D.c < .08 && r3(i, 3, sd) < .6 ? snap(h, D, sd + i, K) : [h]; let last: Pc | null = null; for (const x of parts) { const p = piece(x, f, comp); P.push(p); if (last) link(L, last, p, .002); last = p; } } continue; } }
    let s = c.s; if (hollowT) s = hollow(s, hollowT, tol, f === 'ceramic' || f === 'glass' ? 1 : .66); if (f === 'metal') { if (d.a > .3 && d.b > .06) { s = cut(s, Math.max(.05, d.a / 9)); crumple(s, d.a * .016, d.a, sd); } P.push(piece(s, f, comp)); continue; }
    if (k < 2 || !shut && !hollowT) { P.push(piece(s, f, comp)); continue; }
    if (f === 'wood') { const n0 = P.length; for (const x of snap(s, d, sd, K, k)) P.push(piece(x, f, comp)); for (let i = n0 + 1; i < P.length; i++) link(L, P[i - 1], P[i], d.b * d.c * .5); continue; }
    const style: CapStyle = f === 'ceramic' ? { mat: K.cer } : f === 'glass' || f === 'mirror' ? { mat: K.glass } : f === 'stone' ? { mat: K.stone, rough: Math.min(.035, Z * .035), pitch: Math.max(.02, Math.min(.09, d.a / 9)) } : { mat: c.s.m[0], tint: [.55, .55, .55] }; const I = sites(s, k, sd, [1, 1, 1]), R = shatter(s, { sites: I, metric: [1, 1, 1], style: () => style }, sd), at = new Map<number, Pc>(); for (const r of R) { const parts = hollowT ? islands(r.s, 1.2e-3).filter(q => q.n > 3) : [r.s]; parts.sort((p, q) => q.n - p.n); const A = r.s.mass().A; for (const [i, q] of parts.entries()) { if (i && q.mass().A < A * .05) continue; const p = piece(q, f, comp); P.push(p); if (!i) at.set(r.site, p); else link(L, at.get(r.site)!, p, 1e-4); } } for (const r of R) for (const [n, a] of r.nb) { const p = at.get(r.site), q = at.get(n); if (p && q && r.site < n) link(L, p, q, a); } }
  if (!P.length) { if (!tiny.length) return { list: [], dust: [], links: [], ground: [], panes: [], tris: 0 }; tiny.sort((a, b) => b.w - a.w); P.push(tiny.shift()!); }
  for (const t of tiny) { let b = P[0], bd = 1e9; const c = [0, 1, 2].map(a => (t.mn[a] + t.mx[a]) / 2); for (const p of P) { if (paneOfPiece.has(p) || p.own) continue; const g = gap(t, p), d = g * 10 + Math.hypot(c[0] - p.c[0], c[1] - p.c[1], c[2] - p.c[2]) * .15; if (d < bd) { bd = d; b = p; } } if (t.fam === 'light') { t.w *= .1; } join(b, t); }
  // not more bodies than the thing is worth: the smallest pieces stay with their neighbour
  const most = Math.max(3, Math.min(46, rec.fam === 'metal' ? Math.round(T * 1.8) + 1 : Math.round(T * 2.6) + 2)); let free = P.filter(p => !p.own); while (free.length > most) { let a = free[0]; for (const p of free) if (p.w < a.w) a = p; let b: Pc | null = null, bd = 1e9; for (const p of free) { if (p === a) continue; const d = gap(a, p) * 6 + Math.hypot(a.c[0] - p.c[0], a.c[1] - p.c[1], a.c[2] - p.c[2]) + (p.fam === a.fam ? 0 : .1 * Z); if (d < bd) { bd = d; b = p; } } if (!b) break; join(b, a); for (const [q, l] of L) { if (q === a) { for (const [o, w] of l) if (o !== b) link(L, b, o, w); L.delete(a); } else for (const e of l) if (e[0] === a) e[0] = b; } P.splice(P.indexOf(a), 1); free = P.filter(p => !p.own); }
  return finish(P, rec, fams, seed, L, paneOfPiece, panes); }

const link = (L: Map<Pc, [Pc, number][]>, a: Pc, b: Pc, w: number) => { if (a === b) return; const l = L.get(a); if (l) l.push([b, w]); else L.set(a, [[b, w]]); };
/** planks and boards break across the grain, wide boards also along it */
function snap(s: Soup, d: ReturnType<typeof dims>, seed: number, K: Kit, k = 2): Soup[] { const g = [0, 0, 0]; g[d.o[0]] = 1; const metric = [1, 1, 1]; metric[d.o[0]] = d.a > 2.6 * d.b ? 1 : .42; const b = s.box(), mid = b.mn.map((v, a) => (v + b.mx[a]) / 2); let I: P3[]; if (k === 2 || d.a > 2.6 * d.b) { const t = .34 + .32 * r3(1, 1, seed), at = b.mn[d.o[0]] + d.a * t, h = Math.min(d.a * .25, d.b * 1.2 + .02), p = mid.slice(), q = mid.slice(); p[d.o[0]] = at - h; q[d.o[0]] = at + h; p[d.o[1]] += (r3(2, 1, seed) - .5) * d.b * .5; q[d.o[2]] += (r3(3, 1, seed) - .5) * d.c * .4; I = [p, q]; } else I = sites(s, k, seed, metric); const len = Math.min(.17, Math.max(.012, d.b * .45)); return shatter(s, { sites: I, metric, grain: g, splint: { mat: K.splint, len }, style: n => Math.abs(dot(n, g)) > .45 ? { mat: K.splint, rough: Math.min(.012, d.b * .12), pitch: Math.max(.006, d.b / 7) } : { mat: K.pith, rough: .003, pitch: Math.max(.02, d.a / 14) } }, seed).map(r => r.s); }

/** pieces → physics data, links, ground contact */
function finish(P: Pc[], rec: PropRec, fams: Map<number, Fam>, seed: number, L: Map<Pc, [Pc, number][]>, paneOfPiece: Map<Pc, Omit<PropPane, 'piece'>>, panes: PropPane[]): Fracture {
  const glow = new Set<number>(); for (const [m, f] of fams) if (f === 'light') glow.add(m); const W = P.reduce((a, p) => a + p.w, 0) || 1, k = rec.mass / W; P.sort((a, b) => Math.hypot(...b.mx.map((v, i) => v - b.mn[i])) - Math.hypot(...a.mx.map((v, i) => v - a.mn[i]))); const ix = new Map(P.map((p, i) => [p, i])); let tris = 0;
  const list: PartFrag[] = P.map((p, i) => frag(p, p.w * k, glow, n => tris += n)); const links: number[] = [], seen = new Set<number>(), add = (a: number, b: number, w: number) => { if (a === b || a === undefined || b === undefined) return; const q = a < b ? a * 1024 + b : b * 1024 + a; if (seen.has(q)) return; seen.add(q); links.push(a, b, w); };
  for (const [a, l] of L) for (const [b, w] of l) add(ix.get(a)!, ix.get(b)!, w); const Z = Math.max(...rec.max.map((v, a) => v - rec.min[a])), touch = Math.max(.004, Math.min(.02, Z * .012)); for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { if (P[i].comp === P[j].comp && P[i].comp >= 1000 && L.has(P[i])) continue; let g = -1e9; const o: number[] = []; for (let a = 0; a < 3; a++) { const d = Math.min(P[i].mx[a], P[j].mx[a]) - Math.max(P[i].mn[a], P[j].mn[a]); g = Math.max(g, -d); o.push(Math.max(.002, d)); } if (g > touch) continue; o.sort((a, b) => b - a); add(i, j, Math.min(o[0] * o[1], .25) * .35); }
  const ground = P.map((p, i) => (rec.mount === 'wall' ? p.mn[2] < rec.min[2] + .02 : rec.mount === 'ceiling' ? p.mx[1] > rec.max[1] - .03 : p.mn[1] < rec.min[1] + Math.max(.015, Z * .02)) ? i : -1).filter(i => i >= 0); for (const [p, q] of paneOfPiece) panes.push({ piece: ix.get(p)!, ...q });
  // parts that were modelled with a small gap hang on their nearest neighbour until the first good knock
  if (P.length > 1) { const gap = (i: number, j: number) => { let d = 0; for (let a = 0; a < 3; a++) d += Math.max(0, Math.max(P[i].mn[a], P[j].mn[a]) - Math.min(P[i].mx[a], P[j].mx[a])) ** 2; return Math.sqrt(d); }, on = new Uint8Array(P.length), q = ground.length ? [...ground] : [0]; for (const i of q) on[i] = 1; const spread = () => { while (q.length) { const a = q.pop()!; for (let i = 0; i < links.length; i += 3) { const b = links[i] === a ? links[i + 1] : links[i + 1] === a ? links[i] : -1; if (b >= 0 && !on[b]) { on[b] = 1; q.push(b); } } } }; spread(); for (;;) { let w = Math.max(.03, Z * .05), I = -1, J = -1; for (let i = 0; i < P.length; i++) if (!on[i]) for (let j = 0; j < P.length; j++) if (on[j]) { const g = gap(i, j); if (g < w) { w = g; I = i; J = j; } } if (I < 0) break; add(I, J, .0015); on[I] = 1; q.push(I); spread(); }
    if (ground.length && rec.mount !== 'wall' && rec.mount !== 'ceiling') P.forEach((p, i) => { if (!on[i] && p.mn[2] < rec.min[2] + .07) { ground.push(i); on[i] = 1; q.push(i); spread(); } }); } // fittings screwed to the wall behind (shower)
  return { list, dust: crumbs(P, seed), links, ground, panes, tris }; }
function frag(p: Pc, mass: number, glow: Set<number>, count: (n: number) => void): PartFrag { const c = p.c, b = new MB(256); b.light(1, 1, 1); let r = 0; const H: Float32Array[] = []; const V: number[] = []; const by = p.s.map(s => ({ s, b: s.box() })).sort((a, q) => vol(q.b) - vol(a.b)); for (const { s } of by) { emit(b, s, c, glow); count(s.n); } const n = b.n; for (let i = 0; i < n; i++) { const x = b.pos[i * 3], y = b.pos[i * 3 + 1], z = b.pos[i * 3 + 2]; r = Math.max(r, x * x + y * y + z * z); V.push(x, y, z); }
  const big = by.length ? vol(by[0].b) : 0; for (const { s, b: q } of by.slice(0, 7)) { if (H.length && (vol(q) < big * .03 || Math.hypot(...q.mx.map((v, a) => v - q.mn[a])) < .05)) continue; const m = new Float32Array(s.n * 9); for (let i = 0; i < s.n * 3; i++) for (let a = 0; a < 3; a++) m[i * 3 + a] = s.v[i * S + a] - c[a]; H.push(fat(support3(m))); }
  return { com: c, pts: fat(support3(V)), mass: Math.max(.002, mass), r: Math.sqrt(r), kind: 'part', vol: p.w, b, fam: p.fam, surface: SURF[p.fam], tag: p.tag, hulls: H.length > 1 ? H : undefined }; }
const vol = (b: { mn: P3; mx: P3 }) => (b.mx[0] - b.mn[0] + .004) * (b.mx[1] - b.mn[1] + .004) * (b.mx[2] - b.mn[2] + .004);
/** hulls need some thickness to be stable */
function fat(p: Float32Array): Float32Array { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], p[i + a]); mx[a] = Math.max(mx[a], p[i + a]); } const need = [0, 1, 2].filter(a => mx[a] - mn[a] < .008); if (!need.length) return p; const o = new Float32Array(p.length * 2); o.set(p); o.set(p, p.length); for (const a of need) for (let i = 0; i < p.length; i += 3) { o[i + a] += .004; o[p.length + i + a] -= .004; } return o; }

/** small stuff that comes with the break: shards, chips, splinters */
function crumbs(P: Pc[], seed: number): PartFrag[] { const out: PartFrag[] = [], K = kitOf(); P.forEach((p, i) => { const f = p.fam; const n = f === 'ceramic' || f === 'glass' && !p.own ? 4 : f === 'stone' ? 5 : f === 'wood' ? 3 : f === 'plastic' ? 1 : 0; if (!n || out.length > 110) return; const s = p.s[0], D = Math.hypot(...p.mx.map((v, a) => v - p.mn[a])); for (let k = 0; k < n; k++) { const R = (q: number) => r3(i * 64 + k, q, seed), t = Math.min(s.n - 1, Math.floor(R(1) * s.n)), o = t * 3 * S, at = [0, 1, 2].map(a => (s.v[o + a] + s.v[o + S + a] + s.v[o + 2 * S + a]) / 3), e = Math.min(f === 'stone' ? .05 : .03, Math.max(.005, D * .09)) * (.4 + R(2)); const b = new MB(24); b.light(1, 1, 1); b.ao = 255; const skin = s.m[t], tint = [s.v[o + 8], s.v[o + 9], s.v[o + 10]]; const wood = f === 'wood', lx = wood ? e * 2.6 : e, ly = wood ? e * .22 : e * (.5 + .4 * R(3)), lz = wood ? e * .16 : f === 'stone' ? e * .7 : Math.min(e * .3, .005); const q = [[-lx, -ly, -lz], [lx, -ly * .6, -lz], [lx * (R(4) * .8 - .1), ly, -lz], [-lx * .8, -ly * .8, lz], [lx * .8, -ly * .5, lz], [lx * (R(4) * .7), ly * .8, lz]]; const face = (a: number, c: number, d: number, m: number, own: boolean) => { b.m = m; if (own) { b.cr = tint[0]; b.cg = tint[1]; b.cb = tint[2]; } else b.tint(null); const A = q[a], C = q[c], E = q[d], u = C.map((v, j) => v - A[j]), w = E.map((v, j) => v - A[j]); let N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(N[0], N[1], N[2]) || 1; N = N.map(v => v / l); const h = [A, C, E].map(g => b.v(g[0], g[1], g[2], N[0], N[1], N[2], g[0] * 2, g[1] * 2)); b.t(h[0], h[1], h[2]); }; const inner = f === 'ceramic' ? K.cer : f === 'stone' ? K.stone : f === 'wood' ? K.splint : f === 'glass' ? K.glass : skin; face(0, 2, 1, inner, inner === skin); face(3, 4, 5, skin, true); for (const [a, c] of [[0, 1], [1, 2], [2, 0]]) { face(a, c, c + 3, inner, inner === skin); face(a, c + 3, a + 3, inner, inner === skin); } const pts = new Float32Array(q.flat()); out.push({ com: at, pts, mass: Math.max(.001, lx * ly * lz * 4 * RHO[f]), r: Math.max(lx, ly), kind: 'part', vol: 0, b, fam: f, surface: SURF[f], parent: i }); } }); return out; }

// ---------------------------------------------------------------- poles: snap off above the foot
export function topple(all: Soup, rec: PropRec, fams: Map<number, Fam>, seed: number): Fracture {
  const K = kitOf(), y = rec.cut, B = basis([0, 1, 0]), D = basis([0, -1, 0]), Z = rec.max[1] - rec.min[1], tol = Math.max(6e-5, Z * 1e-5), stone = rec.fam === 'stone', foot: Soup[] = [], top: Pc[] = [];
  for (const s0 of islands(all, tol)) { const b = s0.box(), f = fams.get(s0.m[0]) ?? rec.fam; if (b.mx[1] <= y + .001) { foot.push(s0); continue; } if (b.mn[1] >= y - .001) { top.push(piece(s0, f, 1)); continue; } let s = s0; const d = dims(b); if (f === 'metal' || f === 'plastic') { const thin = d.b < .5 ? .005 : .003; if (d.b > .02) s = hollow(s, Math.min(thin, d.b * .25), tol, .5); } const seg: number[][] = [], lo = clip(s, B, y, seg), sg2: number[][] = [], hi = clip(s, D, -y, sg2); const st: CapStyle = f === 'stone' ? { mat: K.stone, rough: .03, pitch: .03 } : f === 'wood' ? { mat: K.splint, rough: .02, pitch: .015 } : { mat: K.sheet }; if (lo && lo !== s) cap(lo, B, y, seg, st, seed); if (hi && hi !== s) cap(hi, D, -y, sg2, st, seed + 1); if (lo) foot.push(lo); if (hi) { if (f === 'metal') tear(hi, y, .10, seed); top.push(piece(hi, f, 1)); } if (lo && f === 'metal') tear(lo, y, -.06, seed + 3); }
  const P: Pc[] = []; let sections: Pc[] = []; if (top.length) { if (stone) { // a concrete pole breaks into lengths when it comes down
      const n = Math.max(2, Math.min(4, Math.round((rec.max[1] - y) / 2.6))), at = Array.from({ length: n - 1 }, (_, i) => y + (rec.max[1] - y) * (i + 1 + (r3(i, 3, seed) - .5) * .35) / n); let rest = top; for (const h of at) { const low: Pc[] = [], up: Pc[] = []; for (const p of rest) { const s = p.s[0], b = s.box(); if (b.mx[1] <= h) { low.push(p); continue; } if (b.mn[1] >= h) { up.push(p); continue; } const g1: number[][] = [], g2: number[][] = [], a = clip(s, B, h, g1), c = clip(s, D, -h, g2); const st: CapStyle = { mat: p.fam === 'stone' ? K.stone : K.sheet, rough: p.fam === 'stone' ? .03 : 0, pitch: .03 }; if (a) { if (a !== s) cap(a, B, h, g1, st, seed + 9); low.push(piece(a, p.fam, 1)); } if (c) { if (c !== s) cap(c, D, -h, g2, st, seed + 10); up.push(piece(c, p.fam, 1)); } } if (low.length) sections.push(merge(low)); rest = up; } if (rest.length) sections.push(merge(rest)); }
    P.push(merge(top.map(p => ({ ...p, s: p.s.slice(), mn: p.mn.slice(), mx: p.mx.slice() })))); } if (foot.length) P.push(merge(foot.map(s => piece(s, fams.get(s.m[0]) ?? rec.fam, 2))));
  const f = finish(P, rec, fams, seed, new Map(), new Map(), []); const ti = f.list.findIndex(p => p.com[1] > y); f.ground = f.list.map((p, i) => p.com[1] <= y ? i : -1).filter(i => i >= 0); f.links = f.list.length > 1 ? [0, 1, .01] : []; if (sections.length > 1 && ti >= 0) { const g = new Set<number>(); const W = sections.reduce((a, p) => a + p.w, 0) || 1; f.dust = sections.map((p, i) => { const q = frag(p, f.list[ti].mass * p.w / W, g, () => 0); q.parent = ti; return q; }); } return f; }
const merge = (p: Pc[]): Pc => { const a = p[0]; for (let i = 1; i < p.length; i++) join(a, p[i]); return a; };
/** sheet metal at a torn edge bends outwards */
function tear(s: Soup, y: number, reach: number, seed: number) { const v = s.v; let cx = 0, cz = 0, n = 0; for (let i = 0; i < s.n * 3; i++) if (Math.abs(v[i * S + 1] - y) < .002) { cx += v[i * S]; cz += v[i * S + 2]; n++; } if (!n) return; cx /= n; cz /= n; for (let i = 0; i < s.n * 3; i++) { const o = i * S, d = Math.abs(v[o + 1] - y); if (d > .003) continue; const a = Math.atan2(v[o + 2] - cz, v[o] - cx), r = Math.hypot(v[o] - cx, v[o + 2] - cz), k = .5 + .5 * Math.sin(a * 3 + r3(1, 1, seed) * 6) + .35 * Math.sin(a * 7 + r3(2, 1, seed) * 6); v[o] += Math.cos(a) * r * .22 * k; v[o + 2] += Math.sin(a) * r * .22 * k; v[o + 1] -= reach * .35 * k; } }

// ---------------------------------------------------------------- trees
export function fell(bark: Soup, leaf: Soup, rec: PropRec, fams: Map<number, Fam>, seed: number): Fracture {
  const T = rec.tree!, K = kitOf(), y = rec.cut, B = basis([0, 1, 0]), D = basis([0, -1, 0]), glow = new Set<number>(), g1: number[][] = [], g2: number[][] = [], top = rec.max[1]; const lo = clip(bark, B, y, g1), hi = clip(bark, D, -y, g2); const len = Math.min(.55, T.trunkRadius * .9); for (const [s, F, d, g, k] of [[lo, B, y, g1, 1], [hi, D, -y, g2, 2]] as const) if (s) { const c = cap(s, F, d, g, { mat: K.splint, rough: T.trunkRadius * .3, pitch: T.trunkRadius / 5 }, seed + k); splinters(s, F, d, c.rings.map(r => r.map(q => q)), [.12 * (r3(k, 1, seed) - .5), 1, .12 * (r3(k, 2, seed) - .5)], K.splint, seed + k * 5, len); }
  const solo = !T.palm && T.crownRadius < 1.5; /* a young tree snaps off as a whole */ const trunk = new Soup(256), n = T.palm ? 5 : solo ? 1 : Math.max(4, Math.min(8, Math.round(T.crownRadius * 1.5))), C: P3[] = []; { // crown clusters from the leaves
    const c: P3[] = []; for (let i = 0; i < 260 && leaf.n; i++) { const t = Math.floor(r3(i, 1, seed) * leaf.n) * 3 * S; c.push([leaf.v[t], leaf.v[t + 1], leaf.v[t + 2]]); } if (c.length) { C.push(c[0]); while (C.length < n) { let b = c[0], bd = -1; for (const p of c) { let d = 1e9; for (const q of C) d = Math.min(d, Math.hypot(p[0] - q[0], (p[1] - q[1]) * .7, p[2] - q[2])); if (d > bd) { bd = d; b = p; } } C.push(b); } for (let it = 0; it < 3; it++) { const m = C.map(() => [0, 0, 0, 0]); for (const p of c) { const k = near(C, p); m[k][0] += p[0]; m[k][1] += p[1]; m[k][2] += p[2]; m[k][3]++; } m.forEach((q, i) => { if (q[3]) C[i] = [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; }); } } }
  const wood = C.map(() => new Soup(64)), leaves = C.map(() => new Soup(256)); const yc = T.palm ? top : T.centre[1] + (top - T.centre[1]) * .35; if (hi) for (let i = 0; i < hi.n; i++) { const o = i * 3 * S, v = hi.v, c = [0, 1, 2].map(a => (v[o + a] + v[o + S + a] + v[o + 2 * S + a]) / 3), t = Math.min(1, Math.max(0, (c[1] - y) / Math.max(.5, yc - y))), ax = [T.centre[0] * t, T.centre[2] * t], r = Math.hypot(c[0] - ax[0], c[2] - ax[1]); const on = !C.length || c[1] < yc && r < T.trunkRadius * (1.7 - .7 * t) + .06 || T.palm && r < T.trunkRadius * 2.2; (on ? trunk : wood[near(C, c)]).tri(v, o, v, o + S, v, o + 2 * S, hi.m[i]); }
  let lk = 0; for (let i = 0; i < leaf.n; i++) { const o = i * 3 * S, v = leaf.v; let sh = 0; if (i) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (Math.abs(v[o + a * S] - v[o - 3 * S + b * S]) + Math.abs(v[o + a * S + 1] - v[o - 3 * S + b * S + 1]) + Math.abs(v[o + a * S + 2] - v[o - 3 * S + b * S + 2]) < 1e-5) sh++; /* cards stay whole */ if (sh < 2) lk = near(C, [v[o], v[o + 1], v[o + 2]]); leaves[lk].tri(v, o, v, o + S, v, o + 2 * S, leaf.m[i]); }
  let tris = 0; const count = (k: number) => tris += k, list: PartFrag[] = [], links: number[] = []; const A = leaves.map(s => s.n + 1), SA = A.reduce((a, b) => a + b, 0) || 1; const tp = piece(trunk.n ? trunk : hi ?? bark, 'wood', 0); if (solo) { for (const s of [wood[0], leaves[0]]) if (s?.n) tp.s.push(s); const b = boxOf(tp.s); tp.mn = b.mn; tp.mx = b.mx; } const tf = frag(tp, rec.mass * (solo ? 1 : T.palm ? .8 : .58), glow, count); // the trunk is a chain of round logs for the physics
  tf.hulls = logs(trunk.n ? trunk : bark, tf.com, y, T.palm ? top : yc); if (solo && leaves[0]?.n) { const q = frag(piece(leaves[0], 'wood', 1), 1, new Set(), () => { }); tf.hulls.push(q.pts.map((v, i) => v * .55 + q.com[i % 3] - tf.com[i % 3])); } if (tf.hulls.length < 2) tf.hulls = undefined; list.push(tf); if (!solo) C.forEach((c, i) => { if (leaves[i].n + wood[i].n < 4) return; const p: Pc = piece(leaves[i].n ? leaves[i] : wood[i], 'wood', i + 1); if (leaves[i].n && wood[i].n) { p.s.push(wood[i]); const b = boxOf(p.s); p.mn = b.mn; p.mx = b.mx; } const f = frag(p, rec.mass * (T.palm ? .2 : .42) * A[i] / SA, glow, count); f.fam = 'plant'; f.surface = PS.foliage; f.hulls = undefined; const s = f.pts; for (let k = 0; k < s.length; k++) s[k] *= T.palm ? .4 : .5; links.push(0, list.length, 1); list.push(f); });
  if (lo) { const f = frag(piece(lo, 'wood', 99), 200, glow, count); list.push(f); } return { list, dust: [], links, ground: lo ? [list.length - 1] : [], panes: [], tris }; }
const near = (C: P3[], p: ArrayLike<number>) => { let b = 0, d = 1e9; for (let i = 0; i < C.length; i++) { const q = (C[i][0] - p[0]) ** 2 + ((C[i][1] - p[1]) * .7) ** 2 + (C[i][2] - p[2]) ** 2; if (q < d) { d = q; b = i; } } return b; };
function logs(s: Soup, c: P3, y0: number, y1: number): Float32Array[] { const n = Math.max(2, Math.min(7, Math.round((y1 - y0) / 1.1))), o: Float32Array[] = [], v = s.v; const ring = (y: number) => { let x = 0, z = 0, k = 0; const h = (y1 - y0) / n * .6; for (let i = 0; i < s.n * 3; i++) if (Math.abs(v[i * S + 1] - y) < h) { x += v[i * S]; z += v[i * S + 2]; k++; } if (!k) return null; x /= k; z /= k; let r = 0; for (let i = 0; i < s.n * 3; i++) if (Math.abs(v[i * S + 1] - y) < h) r += Math.hypot(v[i * S] - x, v[i * S + 2] - z); return { x, z, r: Math.max(.03, r / k), y }; }; let a = ring(y0 + .05); for (let i = 1; i <= n; i++) { const b = ring(y0 + (y1 - y0) * i / n); if (a && b) { const p: number[] = []; for (const q of [a, b]) for (let k = 0; k < 8; k++) { const t = k / 8 * 6.283; p.push(q.x + Math.cos(t) * q.r - c[0], (q === a ? Math.max(y0, a.y) : b.y) - c[1], q.z + Math.sin(t) * q.r - c[2]); } o.push(new Float32Array(p)); } if (b) a = b; } return o; }

// ---------------------------------------------------------------- rocks: geological bedding cleavage & outer spalling
/** rotates soup positions and normals into (inv=false) or out of (inv=true) an orthonormal basis */
function rotSoup(s: Soup, B: { u: P3; v: P3; n: P3 }, inv: boolean): Soup {
  const v = s.v, { u, v: w, n } = B;
  for (let i = 0, e = s.n * 3 * S; i < e; i += S) {
    for (const off of [0, 3]) {
      const x = v[i + off], y = v[i + off + 1], z = v[i + off + 2];
      if (!inv) {
        v[i + off] = x * u[0] + y * u[1] + z * u[2];
        v[i + off + 1] = x * w[0] + y * w[1] + z * w[2];
        v[i + off + 2] = x * n[0] + y * n[1] + z * n[2];
      } else {
        v[i + off] = x * u[0] + y * w[0] + z * n[0];
        v[i + off + 1] = x * u[1] + y * w[1] + z * n[1];
        v[i + off + 2] = x * u[2] + y * w[2] + z * n[2];
      }
    }
  }
  return s;
}
/** Stratified, angular fracture for boulders and rocks: tilted bedding planes, anchored inner core blocks, and sharper outer spall wedges. */
export function rockFracture(all: Soup, rec: PropRec, fams: Map<number, Fam>, seed: number): Fracture {
  const Z = Math.max(.02, ...rec.max.map((v, a) => v - rec.min[a])), tol = Math.max(6e-5, Z * 2e-5);
  const rockMat = first('dx_stone', 'concrete_broken', 'dx_conc') || all.m[0] || 0;
  // Geological bedding frame: cleavage normal dipped 14–28 deg from vertical with deterministic strike azimuth
  const dip = (.24 + .25 * r3(1, 17, seed)), phi = r3(2, 17, seed) * 6.283185;
  const bn: P3 = [Math.sin(dip) * Math.cos(phi), Math.cos(dip), Math.sin(dip) * Math.sin(phi)];
  const B = basis(bn, [Math.cos(phi + 1.57), 0, Math.sin(phi + 1.57)]);
  const k = Math.max(2, Math.min(16, rec.pieces));
  const coreN = rec.anchored && k >= 7 ? (k >= 11 ? 3 : 2) : 0;
  const P: Pc[] = [], L = new Map<Pc, [Pc, number][]>();
  const comps = islands(all, tol).sort((a, b) => b.n - a.n);
  let ci = 0;
  for (const s0 of comps) {
    if (s0.n < 4) continue;
    ci++;
    const sd = seed + ci * 97, want = ci === 1 ? k : Math.max(1, Math.min(4, Math.round(k * s0.n / Math.max(1, all.n))));
    if (want < 2 || !closed(s0, tol)) { const p = piece(s0, 'stone', 1000 + ci); p.tag = ROCK_SPALL; P.push(p); continue; }
    const s = rotSoup(s0.clone(), B, false), b = s.box();
    const dx = b.mx[0] - b.mn[0], dy = b.mx[1] - b.mn[1], dz = b.mx[2] - b.mn[2];
    const mid: P3 = [(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, (b.mn[2] + b.mx[2]) / 2];
    // Anisotropic cleavage metric: slightly flattened along bedding normal (bn -> local z) for angular rock slabs & wedges
    const metric: P3 = [.88, 1.04, 1.44];
    const I: P3[] = [];
    const cCount = ci === 1 ? Math.min(coreN, want - 2) : 0;
    for (let j = 0; j < cCount; j++) {
      const a = (j + r3(j, 3, sd) * .45) / Math.max(1, cCount) * 6.283;
      I.push([
        mid[0] + Math.cos(a) * dx * (.12 + .1 * r3(j, 4, sd)),
        mid[1] + Math.sin(a) * dy * (.12 + .1 * r3(j, 5, sd)),
        b.mn[2] + dz * (.24 + .22 * r3(j, 6, sd)),
      ]);
    }
    const surf = sites(s, Math.max(want * 3, 24), sd + 11, metric);
    while (I.length < want && surf.length) {
      let best = -1, bd = -1;
      for (let i = 0; i < surf.length; i++) {
        const q = surf[i];
        let d = 1e9;
        for (const p of I) d = Math.min(d, ((q[0] - p[0]) * metric[0]) ** 2 + ((q[1] - p[1]) * metric[1]) ** 2 + ((q[2] - p[2]) * metric[2]) ** 2);
        const w = d * (.7 + .6 * r3(i, 9 + I.length, sd));
        if (w > bd) { bd = w; best = i; }
      }
      if (best < 0) break;
      I.push(surf.splice(best, 1)[0]);
    }
    const rough = Math.min(.048, Math.max(.004, Z * .036)), pitch = Math.max(.04, Math.min(.22, Z / 6.5));
    const R = shatter(s, {
      sites: I,
      metric,
      style: n => {
        const h = Math.abs(n[0] * .73 + n[1] * .51 + n[2] * .45);
        const shade = .34 + .15 * ((h * 7.3) % 1);
        return { mat: rockMat, rough, pitch, tint: [shade * 1.08, shade * .97, shade * .84] };
      },
    }, sd);
    const at = new Map<number, Pc>();
    for (const r of R) {
      rotSoup(r.s, B, true);
      const p = piece(r.s, 'stone', 1000 + ci);
      p.tag = r.site < cCount ? ROCK_CORE : ROCK_SPALL;
      P.push(p);
      at.set(r.site, p);
    }
    for (const r of R) for (const [n, a] of r.nb) { const p = at.get(r.site), q = at.get(n); if (p && q && r.site < n) link(L, p, q, a); }
  }
  if (!P.length) P.push(piece(all, 'stone', 1000));
  const out = finish(P, rec, fams, seed, L, new Map(), []);
  for (const f of out.list) { f.surface = PS.stone; if (!f.tag) f.tag = ROCK_SPALL; }
  for (const d of out.dust) d.surface = PS.stone;
  return out;
}

/** everything one job does */
export async function propFracture(j: PropJob): Promise<Fracture> { const g = await pack(j.rec.pack), M = g.meta.materials, mm = g.meta.models.find((m: any) => m.name === j.rec.model) ?? g.meta.models[0], used = new Set<number>(mm.lods.flatMap((l: any) => l.prims.map((p: any) => p.mat))), fams = new Map<number, Fam>(); for (const m of used) fams.set(j.ids[m], familyOf(M[m].name, j.rec.fam, used.size < 2 || /^ph:/.test(j.rec.id) && !/glass|mirror|leaf|soil/.test(M[m].name)));
  if (j.rec.mode === 'tree') { const b = read(g, j.rec.model, j.ids, j.maxTris, m => m.veg === 'bark'), l = read(g, j.rec.model, j.ids, j.maxTris, m => m.veg === 'leaf'); return fell(b.s, l.s, j.rec, fams, j.seed); }
  const s = read(g, j.rec.model, j.ids, j.maxTris).s; return j.rec.mode === 'pole' ? topple(s, j.rec, fams, j.seed) : j.rec.mode === 'rock' ? rockFracture(s, j.rec, fams, j.seed) : fracture(s, j.rec, fams, j.seed); }
