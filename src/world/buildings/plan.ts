// makePlan(rec): storeys, walls, openings and vertical shafts of one building. Pure, deterministic, worker-safe.
// Everything the façade generator, the interior generator, collision and destruction agree on comes from here (contract: ../plan.types.ts, notes: docs/runtime/buildings.md).
import { insetRing } from '../interiors/geo';
import type { Plan, Level, ExtWall, Opening, Core, BuildingRec } from '../plan.types';
import { hash32, hashStr, Rng } from '../../core/rng';
import { styleOf, stream, type StyleInst, type WinSpec, type Rail } from './styles';
import { curtainOf, openHash } from './look'; import { finOf, pitchAt } from './facts'; import { isSheet } from './sheds'; import { zonesOf, type Str, type Zones, type ZoneSt } from './zones';
import { area2, areaOf, bbox, boolean, boxClear, distRings, distSeg, dropCollinear, groups, innerPoint, mainAngle, offsetRing, orient, pip, type P2, type Ring } from './poly';

/** extra data the façade team keeps in the plan (superset of the contract) */
export interface Terrace { /** level whose floor this open deck belongs to */ level: number; y: number; rings: Ring[]; rail: Rail | 'parapet'; /** covered by a tiled roof: nobody walks there */ pitch?: boolean }
export interface Hut { x: number; z: number; w: number; d: number; yaw: number; h: number; kind: 'stairs' | 'machine'; core: number }
export interface PlanX extends Plan { wingEntry?: number; st: StyleInst; terraces: Terrace[]; huts: Hut[]; /** separate towers standing on the same podium: complete plans of their own, ids "<id>~1"… */ annex?: PlanX[]; deck: number; /** styles of the façade zones; walls carry zn (stretches), openings zn (index) */ zones?: ZoneSt[] }
interface FE { a: P2; b: P2; len: number; ux: number; uz: number; nx: number; nz: number; cls: ExtWall['cls']; party: number; i: number; ring: number }
interface Tpl { type: Opening['type']; s0: number; s1: number; y0: number; y1: number; style: string; panes: [number, number]; bal?: Opening['balcony']; door?: Opening['door']; shop?: number; zn?: number }

const cl = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v; const r2 = (v: number) => Math.round(v * 100) / 100, r3 = (v: number) => Math.round(v * 1000) / 1000;
export const SLAB = .2; const RETAIL = /^(retail|restaurant|bank|supermarket|mall|mixed|kiosk|casino)$/, PUBLIC = /^(church|school|kindergarten|university|hospital|clinic|police|fire|museum|theatre|cinema|gym|embassy|gov)$/;
/** shops whose whole front is a roller shutter rather than a glazed front */
export const ROLL = /^(convenience|hardware|copyshop|market|butcher|greengrocer|liquor|garage|tyres|moto|autoparts|carwash|tailor|laundry|vacant|stationery|florist|juice)$/;

const edgesOf = (r: Ring, ring: number, cls: string, party: number[], base: number): FE[] => r.map((a, i) => { const b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1e-6; const k = (cls[i] ?? 'Y') as ExtWall['cls']; return { a, b, len, ux: dx / len, uz: dz / len, nx: -dz / len, nz: dx / len, cls: k, party: party[i] ?? 0, i: base + i, ring }; });
const num = (v: any, d: number) => typeof v === 'number' && isFinite(v) ? v : d;

/** footprint in contract orientation plus index maps back to the record's edges */
function outline(rec: BuildingRec) { let poly: Ring = rec.poly, cls: string = rec.edges ?? '', party: number[] = (Array.isArray(rec.party) ? rec.party : []).map((v: any) => num(v, 0)); const n = poly.length; let map = poly.map((_, i) => i), flip = false; if (cls.length < n) cls = cls.padEnd(n, 'Y'); if (area2(poly) > 0) { flip = true; poly = poly.slice().reverse(); map = poly.map((_, j) => (2 * n - 2 - j) % n); cls = map.map(i => cls[i]).join(''); party = map.map(i => party[i] ?? 0); } return { poly, cls, party, map, flip }; }

/** covering of the highest part, when the survey knows it */
const topPitch = (rec: any): 'pitched' | 'flat' | null => { const P: any[] = Array.isArray(rec.parts) ? rec.parts : []; if (!rec.rcol && !P.some(q => q.rcol || q.roof)) return null; const t = P.length ? P.reduce((a, q) => (q.f1 ?? 0) > (a.f1 ?? 0) ? q : a) : null, c = innerPoint([t?.poly ?? rec.poly]); return pitchAt(rec, c[0], c[1], t?.f1 ?? num(rec.fl, 1)); };
export function makePlan(rec: BuildingRec): PlanX {
  // A courtyard unit can share a threshold with a taller podium. Keep the
  // city encoder, near geometry and interior on the same finished floor.
  if (!rec.annexOf && Number.isFinite(rec.y) && Number.isFinite(rec.accessY) && rec.y < rec.accessY)
    rec = { ...rec, y: rec.accessY };
  const st = styleOf(rec), seed = st.seed, warnings: string[] = []; const O = outline(rec), b0 = bbox(O.poly); const ox = r2((b0.x0 + b0.x1) / 2), oz = r2((b0.z0 + b0.z1) / 2); const loc = (r: Ring): Ring => r.map(p => [r3(p[0] - ox), r3(p[1] - oz)] as P2);
  const poly = loc(O.poly), holes: Ring[] = (rec.holes ?? []).filter((h: Ring) => h.length > 2).map((h: Ring) => orient(loc(h), true)); const FEs: FE[] = [...edgesOf(poly, 0, O.cls, O.party, 0)]; { let base = poly.length; holes.forEach((h, i) => { FEs.push(...edgesOf(h, i + 1, 'Y'.repeat(h.length), [], base)); base += h.length; }); }
  const use: string = rec.use ?? 'house', roofT: Plan['roof']['type'] = rec.roof ?? (topPitch(rec) ?? (rec.fac?.pitched === true && !rec.roofx?.length ? 'pitched' : 'flat')), canopy = roofT === 'canopy' || use === 'canopy'; const house = /^(house|townhouse)$/.test(use); const foot = [poly, ...holes], A = areaOf(foot);
  // ---- storeys: gh + (fl - 1) * fh = h = top of the roof slab
  const shops: any[] = Array.isArray(rec.shops) ? rec.shops : []; const flat = roofT === 'flat'; const n = canopy ? 1 : Math.max(1, Math.min(70, Math.round(num(rec.fl, Math.max(1, num(rec.h, 3) / 2.9))))); const par0 = flat && !canopy ? Math.min(st.parapet, Math.max(.2, num(rec.h, 3) * .3)) : 0;
  const hs: number[] = []; { const F = rec.fh, H = Math.max(2.5, num(rec.h, 3)); if (Array.isArray(F) && F.length) for (let i = 0; i < n; i++) hs.push(num(F[Math.min(i, F.length - 1)], 2.8)); else { const f = num(F, n > 1 ? (H - num(rec.gh, Math.min(st.ground, H / n + .6))) / (n - 1) : H); hs.push(num(rec.gh, n > 1 ? H - (n - 1) * f : H)); for (let i = 1; i < n; i++) hs.push(f); } for (let i = 0; i < n; i++) hs[i] = r3(Math.max(2.36, hs[i])); }
  const ys: number[] = [0]; for (const h of hs) ys.push(r3(ys[ys.length - 1] + h)); const deck = ys[n]; /** slabs get thinner under very low storeys so that 2.2 m stay clear */ const slabOf = (h: number) => r3(cl(h - 2.24, .12, SLAB));
  // ---- outline of every storey. Parts form a tree (podium → towers → set-backs); the tallest branch is the main stack, other branches are annex plans
  interface Pt { ring: Ring; f0: number; f1: number; cls: string; party: number[]; kids: Pt[]; top: number; raw: any } const FEof = new Map<Ring[], FE[]>(); FEof.set(foot, FEs); const shapes: Ring[][] = new Array(n).fill(foot); const annexR: Pt[] = [];
  if (Array.isArray(rec.parts) && rec.parts.length > 1) { const T: Pt[] = rec.parts.map((p: any, i: number) => ({ ring: i ? loc(p.poly ?? O.poly) : poly, f0: p.f0 ?? 0, f1: Math.min(n, p.f1 ?? n), cls: p.edges ?? '', party: p.party ?? [], kids: [], top: 0, raw: p })); const root = T[0]; for (const p of T) if (p !== root) { p.cls = p.cls.padEnd(p.ring.length, 'Y'); const c = innerPoint([p.ring]); const q = T.find(t => t !== p && t.f1 === p.f0 && pip(c[0], c[1], [t.ring])) ?? T.filter(t => t !== p && t.f1 <= p.f0 && t.f0 < p.f0 && pip(c[0], c[1], [t.ring])).sort((x, y) => y.f1 - x.f1)[0] ?? root; q.kids.push(p); } const topOf = (p: Pt): number => p.top = Math.max(p.f1, ...p.kids.map(topOf)); topOf(root); let c = root; while (c.kids.length) { const k = c.kids.slice().sort((x, y) => y.top - x.top || Math.abs(area2(y.ring)) - Math.abs(area2(x.ring))); annexR.push(...k.slice(1).filter(p => -area2(p.ring) > 14)); const m = k[0], R: Ring[] = [m.ring]; for (const h of m.raw.holes ? (m.raw.holes as Ring[]).map(h => orient(loc(h), true)) : holes) if (h.every(q => pip(q[0], q[1], [m.ring]) && distRings(q[0], q[1], [m.ring]) > .3)) R.push(h); FEof.set(R, [...edgesOf(m.ring, 0, m.cls, m.party, 0), ...R.slice(1).flatMap((h, i) => edgesOf(h, i + 1, 'Y'.repeat(h.length), [], 1000 * (i + 1)))]); for (let i = m.f0; i < n; i++) shapes[i] = R; c = m; } }
  // penthouse set back from the street
  const penth = st.penthouse > 0 && n >= 5 && shapes[n - 1] === foot ? setback(foot, FEs, st.penthouse) : null; if (penth) shapes[n - 1] = penth;
  // ---- walls
  const walls = new Map<Ring[], { rings: Ring[]; edges: FE[] }>(); const wallsOf = (R: Ring[]) => { let w = walls.get(R); if (!w) { const fe = FEof.get(R); walls.set(R, w = fe ? merge(R, fe) : classify(R, FEs)); } return w; };
  const Z = canopy || use === 'construction' ? null : zonesOf(rec, st, n); const thickOf = (e: FE) => e.cls === 'P' ? (st.fam === 'old' ? .35 : .18) : st.thick; let oid = 0; const levels: Level[] = []; const occ = groundPlan(rec, st, wallsOf(foot).edges, O, ox, oz, hs[0], use, shops, warnings, A, n, Z); const shopFloors = new Set(shops.map(s => s.floor ?? 0)); const tplCache = new Map<string, Tpl[]>(); const kindOf = (i: number): Level['kind'] => { if (i === 0) { if (canopy) return 'service'; if ((rec as any).gf === 'parking' && !shopFloors.has(0)) return 'parking'; if (shopFloors.has(0) || RETAIL.test(use)) return 'retail'; if (house) return 'home'; if (PUBLIC.test(use)) return 'public'; if (use === 'parking') return 'parking'; if (/^(industrial|garage|shed|fuel|construction|ruin)$/.test(use)) return use === 'fuel' ? 'retail' : 'industrial'; return 'lobby'; } if (shopFloors.has(i)) return 'retail'; if (/^(office|bank|gov)$/.test(use)) return 'office'; if (use === 'hotel') return 'hotel'; if (PUBLIC.test(use)) return 'public'; if (use === 'parking') return 'parking'; if (/^(mall|supermarket|casino)$/.test(use) || use === 'retail' && i < 3 || use === 'restaurant' && i < 2) return 'retail'; if (/^(industrial|garage|shed)$/.test(use)) return 'industrial'; if (use === 'retail' || use === 'restaurant') return 'office'; if (use === 'mixed' && /office|commercial_strip|glass/.test(st.style) && stream(seed, 'mix').bool(st.style === 'commercial_strip' ? .4 : .7)) return 'office'; return 'home'; };
  const partIdx = new Map<Ring[], number>(); for (let i = 0; i < n; i++) { const R = shapes[i], W = wallsOf(R), y = ys[i], h = hs[i], kind = kindOf(i); if (!partIdx.has(R)) partIdx.set(R, partIdx.size); const ws: ExtWall[] = W.edges.map((e, wi) => { let T: Tpl[]; let zs = Z ? Z.on(W.edges as any, wi, i) : null; if (i === 0) { T = occ.get(wi) ?? []; if (zs) zs = clearOf(zs, T); } else { const role = i === n - 1 && n > 2 ? 'top' : 'typ'; const hk = Math.round(h * 20); const key = `${e.a[0]},${e.a[1]},${e.b[0]},${e.b[1]},${role === 'top' && R !== shapes[Math.max(0, i - 1)] ? 't' : ''}${kind}${hk}${i === 1 ? '1' : ''}${zs ? '|' + zs.join() : ''}`; T = tplCache.get(key) ?? (zs ? zs.flatMap(([a, b, k]) => layoutWall(k < 0 ? st : Z!.st[k].st, W.edges, wi, h, kind, i, n, use, y, [a, b])) : layoutWall(st, W.edges, wi, h, kind, i, n, use, y)); tplCache.set(key, T); } const ops: Opening[] = T.map(t => { const q: Opening = { type: t.type, s0: r3(t.s0), s1: r3(t.s1), y0: r3(t.y0), y1: r3(t.y1), style: t.style, panes: t.panes, curtain: r2(curtainOf(openHash(seed, i, wi, (t.s0 + t.s1) / 2))), id: oid++ }; if (t.bal) q.balcony = { ...t.bal, s0: r3(t.bal.s0), s1: r3(t.bal.s1) }; if (t.door) q.door = { ...t.door }; if (t.shop !== undefined) q.shop = t.shop; if (zs) { const m = (t.s0 + t.s1) / 2, k = zs.find(v => m <= v[1])?.[2] ?? -1; if (k >= 0) (q as any).zn = k; } return q; }); return { ring: e.ring, a: [e.a[0], e.a[1]], b: [e.b[0], e.b[1]], len: r3(e.len), n: [e.nx, e.nz], thick: thickOf(e), cls: e.cls, openings: ops, covered: e.cls === 'P' ? e.party : 0, rv: st.reveal, ...(zs ? { zn: zs } : {}) } as ExtWall; });
    levels.push({ index: i, y, h, slab: slabOf(h), kind, use, rings: W.rings, walls: ws, part: partIdx.get(R)! }); }
  { const R = shapes[n - 1], W = wallsOf(R); levels.push({ index: n, y: deck, h: par0, slab: SLAB, kind: 'roof', use, rings: W.rings, walls: W.edges.map(e => ({ ring: e.ring, a: [e.a[0], e.a[1]], b: [e.b[0], e.b[1]], len: r3(e.len), n: [e.nx, e.nz], thick: .15, cls: e.cls, openings: [], covered: e.cls === 'P' ? e.party : 0 })), part: partIdx.get(R)! }); }
  const tiles = rec.rcol || (rec.parts as any[] | undefined)?.some?.(q => q.rcol || q.roof); const decks: { i: number; g: Ring[]; pitch?: boolean }[] = []; for (let i = 1; i < n; i++) if (shapes[i] !== shapes[i - 1]) { let R = boolean(shapes[i - 1], shapes[i], 'diff', .002).filter(r => Math.abs(area2(r)) > .3); for (const x of annexR) if (x.f0 === i) R = boolean(R, [x.ring], 'diff', .002).filter(r => Math.abs(area2(r)) > .3); for (const g of groups(R)) if (areaOf(g) >= 1.2) { const c = tiles ? innerPoint(g) : null; decks.push({ i, g, pitch: !!c && areaOf(g) > 4 && pitchAt(rec, c[0] + ox, c[1] + oz, i) === 'pitched' }); } }
  for (const { i, g, pitch } of decks) if (areaOf(g) > 3) { const L = levels[i], top = L.h - L.slab - .1; const out = (w: ExtWall, s: number, d: number): P2 => [w.a[0] + (w.b[0] - w.a[0]) / w.len * s + w.n[0] * d, w.a[1] + (w.b[1] - w.a[1]) / w.len * s + w.n[1] * d]; const bx = bbox(g[0]); const on = (w: ExtWall, o: Opening) => { const p = out(w, (o.s0 + o.s1) / 2, .5); return p[0] >= bx.x0 && p[0] <= bx.x1 && p[1] >= bx.z0 && p[1] <= bx.z1 && pip(p[0], p[1], g); }; if (pitch) { /* a tiled roof leans here: windows begin above it, nobody steps out */ const proto = L.walls.flatMap(w => w.openings).find(o => o.type === 'window' && o.style !== 'stair' && o.style !== 'bath'); for (const w of L.walls) for (const o of w.openings) { if (!on(w, o)) continue; if (o.type !== 'window') { o.type = 'window'; o.style = proto?.style ?? 'casement'; o.panes = [Math.max(1, Math.round((o.s1 - o.s0) / .8)), 1]; delete o.door; } delete o.balcony; o.y0 = r3(Math.min(Math.max(o.y0, .95), top - .45)); o.y1 = r3(Math.max(o.y1, o.y0 + .45)); } continue; } let has = false, bw: ExtWall | null = null, bo: Opening | null = null; for (const w of L.walls) if (!has) for (const o of w.openings) { if (!on(w, o)) continue; if (o.type === 'door' || o.type === 'balcony_door') has = true; else if (o.type === 'window' && o.style !== 'stair' && (!bo || o.s1 - o.s0 > bo.s1 - bo.s0)) { bo = o; bw = w; } } if (has) continue; if (bo && bw && bo.s1 - bo.s0 > .8) { bo.type = 'balcony_door'; bo.style = 'slide'; bo.y0 = .02; bo.y1 = r3(Math.min(Math.max(bo.y1, 2.1), top)); bo.panes = [Math.max(2, Math.round((bo.s1 - bo.s0) / 1.05)), 1]; bo.door = { leafs: 2, swing: 'slide', main: false }; continue; } const W2 = L.walls.filter(w => w.cls !== 'P' && w.len > 1.5 && on(w, { s0: w.len / 2, s1: w.len / 2 } as any)).sort((a, b) => b.len - a.len)[0]; if (W2) { const m = W2.len / 2; if (!W2.openings.some(o => o.s1 > m - .6 && o.s0 < m + .6)) { W2.openings.push({ type: 'door', s0: r3(m - .45), s1: r3(m + .45), y0: 0, y1: r3(Math.min(2.08, top)), style: 'back', panes: [1, 1], curtain: 0, id: oid++, door: { leafs: 1, swing: 'in', main: false } }); W2.openings.sort((a, b) => a.s0 - b.s0); const q = W2 as any; if (q.zn) { /* borders of façade zones give way to the new door */ q.zn = clearOf(q.zn, W2.openings as any) ?? undefined; const d = W2.openings.find(o => o.id === oid - 1)!, k = (q.zn as Str[] | undefined)?.find(v => m <= v[1])?.[2] ?? -1; if (k >= 0) (d as any).zn = k; } } } }
  // ---- main entrance
  let entry = { level: 0, wall: 0, opening: 0 }; { let best = -1; levels[0].walls.forEach((w, wi) => w.openings.forEach((o, k) => { const s = o.door?.main ? 4 : o.type === 'door' ? 2 : o.type === 'passage' ? 1.5 : o.door ? 1 : o.type === 'garage' ? .5 : -1; const q = s + (w.cls === 'S' ? .2 : 0); if (s > 0 && q > best) { best = q; entry = { level: 0, wall: wi, opening: k }; } })); if (best < 0) warnings.push('no entrance'); }
  if (!canopy && Array.isArray(rec.passages)) {
    for (const q of rec.passages) if (addPassage(levels[0], q, ox, oz, oid, entry)) ++oid;
  }
  if (!canopy && n > 1) retainWings(levels);
  const code = rec.routeCore?.[rec.id] ?? 0;
  const fit = code >= 1600 ? storeyFits[code - 1600] : undefined;
  const placement = fit?.base ?? code;
  const preference = placement < 400 ? placement : placement < 800 ? Math.floor((placement - 400) / 100) * 100 :
    placement < 1200 ? placement - 800 : Math.floor((placement - 1200) / 100) * 100;
  if (preference >= 100) thinEdges(levels, preference >= 200, preference >= 300 ? .06 : .08);
  const entryFloor = !canopy ? validateEntry(levels[0], entry) : undefined;
  // ---- vertical shafts
  const distinct: Ring[][] = []; for (const s of shapes) if (!distinct.includes(s)) distinct.push(s); const wantRoof = flat && !canopy && (n > 1 || A > 260 && !/kiosk|shed|fuel/.test(use) && !(rec.rcol ? isSheet(finOf(rec.rcol)?.mat ?? '') : st.fam === 'shed')); const cores: Core[] = [];
  const route = preference >= 100 ? preference % 100 : preference;
  if (n > 1 || wantRoof && A > 60) placeCores(cores, distinct, shapes.slice(0, n).map(q => distinct.indexOf(q)), levels, st, use, n, wantRoof ? n : n - 1, A, entry, warnings, hintsOf(rec, ox, oz), entryFloor, rec.accessCore?.includes(rec.id), route >= 71 ? 0 : route);
  // A narrow stair already in the right place may face a dead end. A
  // half turn preserves any shaft rectangle. Only square winders can
  // face a side wall without changing the shaft footprint.
  if (route >= 71 && route <= 73) for (const c of cores) {
    if (c.kind !== 'stairs' || c.w !== c.d && route !== 72) continue;
    const yaw = c.yaw + (route - 70) * Math.PI / 2;
    c.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  }
  if (route >= 74 && route <= 85) endStair(cores, levels, n, route);
  if (placement >= 400 && placement < 800) moveCore(cores, placement);
  const wing = placement >= 1200 ? wingMoves[placement % 100] : undefined;
  const flight = wing && addWing(cores, wing, n);
  if (fit) fitStoreys(fit, cores, n);
  const access = wantRoof && cores.some(c => c.kind === 'stairs' && c.to === n); dropBlocked(levels, cores, entry, decks);
  const wingEntry = flight && wing?.entry ? streetLanding(levels[0], entry, flight, wing.entry, oid++) : undefined;
  const huts: Hut[] = []; if (access) cores.forEach(c => { if (c.kind === 'stairs' && c.to === n) huts.push({ x: c.x, z: c.z, w: c.w + .3, d: c.d + .3, yaw: c.yaw, h: 2.45, kind: 'stairs', core: c.id }); }); { const L = cores.filter(c => c.kind === 'elevator' && c.to >= n - 1 /* a lift that ends below a setback has its motor in the shaft */); if (L.length && flat) { const c = L[0], k = L.length; const sx = Math.cos(c.yaw), sz = -Math.sin(c.yaw); huts.push({ x: c.x + sx * c.w * (k - 1) / 2, z: c.z + sz * c.w * (k - 1) / 2, w: c.w * k + .2, d: c.d + .2, yaw: c.yaw, h: 3.4, kind: 'machine', core: c.id }); } }
  // ---- open decks where the building steps back
  const terraces: Terrace[] = decks.map(({ i, g, pitch }) => ({ level: i, y: ys[i], rings: g, ...(pitch ? { pitch } : {}), rail: penth && i === n - 1 ? st.bal.rail === 'solid' ? 'parapet' : st.bal.rail === 'french' ? 'bars' : st.bal.rail : 'parapet' }));
  const frame = st.frame; const plan: PlanX = { id: rec.id ?? 'x', rec, seed, origin: [ox, num(rec.y, 0), oz], levels, cores, roof: { type: canopy ? 'canopy' : roofT, access, polys: levels[n].rings }, look: { wall: st.wall.mat, tint: st.wall.c, accent: st.accent.c, frame, interior: st.interior }, entry, st, terraces, huts, deck }; if (Z?.st.length) plan.zones = Z.st;
  if (wingEntry !== undefined) plan.wingEntry = wingEntry;
  if (annexR.length) { const W = (r: Ring) => r.map(p => [r2(p[0] + ox), r2(p[1] + oz)] as P2); plan.annex = annexR.map((x, k) => { const y0 = ys[x.f0], par = shapes[x.f0 - 1] ?? foot; const E = edgesOf(x.ring, 0, x.cls, x.party, 0); let bi = 0, bs = -1; E.forEach((e, i) => { const mx = (e.a[0] + e.b[0]) / 2 + e.nx * .9, mz = (e.a[1] + e.b[1]) / 2 + e.nz * .9; const q = (e.cls === 'P' ? .1 : 1) * e.len * (pip(mx, mz, par) ? 1 : .05); if (q > bs) { bs = q; bi = i; } }); const sub: any[] = []; const walk = (p: Pt) => { sub.push({ ...p.raw, poly: W(p.ring), f0: p.f0 - x.f0, f1: p.f1 - x.f0, party: p.party.map(v => Math.max(0, v - y0)) }); p.kids.forEach(walk); }; walk(x); return makePlan({ ...rec, id: `${rec.id}~${k + 1}`, poly: W(x.ring), holes: undefined, edges: x.cls, party: x.party.map(v => Math.max(0, v - y0)), fl: x.top - x.f0, gh: undefined, fh: hs.slice(x.f0, x.top), h: r3(ys[x.top] - y0), y: num(rec.y, 0) + y0, door: [bi, .5], front: bi, garage: undefined, shops: undefined, parts: sub.length > 1 ? sub : undefined, ...(sub.length === 1 ? { rcol: x.raw.rcol ?? (rec.parts as any[]).some(q => q.rcol) ? x.raw.rcol : rec.rcol, roof: x.raw.roof === 'pitched' ? 'pitched' : undefined } : { roof: undefined }), lot: undefined, inner: undefined, annexOf: rec.id, annexF: (rec.annexF ?? 0) + x.f0, col: rec.col ?? st.wall.c, seed: st.seed }); }); }
  if (warnings.length) plan.warnings = warnings; return plan; }

// ---------------------------------------------------------------- outlines
/** A rear building may have no outside frontage at all. Stage 7b pairs its
 * entrance with an opening in the building in front. The rear door owns the
 * moving leaf. Locate the passage by position, including on courtyard rings. */
function addPassage(level: Level, q: { at: P2; n: P2; w: number }, ox: number, oz: number, id: number, entry: Plan['entry']) {
  if (!q?.at?.every(Number.isFinite) || !q.n?.every(Number.isFinite) || !(q.w >= .9 && q.w <= 2.5)) return false;
  const main = level.walls[entry.wall].openings[entry.opening];
  for (const w of level.walls) {
    const dx = q.at[0] - ox - w.a[0], dz = q.at[1] - oz - w.a[1], [nx, nz] = w.n;
    if (q.n[0] * nx + q.n[1] * nz < .999 || Math.abs(dx * nx + dz * nz) > .03) continue;
    const mid = dx * nz - dz * nx, s0 = r3(mid - q.w / 2), s1 = r3(mid + q.w / 2);
    if (s0 < .07 || s1 > w.len - .07) continue;
    const overlaps = (o: Opening) => o.s0 < s1 + .09 && o.s1 > s0 - .09;
    if (w.openings.some(o => overlaps(o) && o.type !== 'window' && o.type !== 'vent' &&
        !(o.style === 'back' && !o.door?.main && o.shop === undefined))) return false;
    w.openings = w.openings.filter(o => !overlaps(o));
    w.openings.push({ type: 'passage', style: 'through', id, s0, s1, y0: 0, y1: Math.min(2.22, level.h - level.slab - .04),
      panes: [1, 1], curtain: 0 });
    w.openings.sort((a, b) => a.s0 - b.s0);
    if (w.cls === 'P') w.cls = 'Y'; // only this ground-floor wall now connects to a courtyard
    if (w === level.walls[entry.wall]) entry.opening = w.openings.indexOf(main);
    return true;
  }
  return false;
}

/** Move a blocking stair to the end of a long, narrow wing. Search in
 * the chosen landing frame. Check the whole shaft and a usable approach
 * on every served footprint, including the floor where a setback starts. */
function endStair(cores: Core[], levels: Level[], n: number, option: number) {
  const stair = cores.findLast(c => c.kind === 'stairs'), compact = option >= 78, winder = option >= 82;
  if (!stair || (winder ? stair.d >= 2.75 : stair.w < 1.6 || compact && stair.w <= 1.7)) return;
  const width = compact ? 1.7 : stair.w, depth = winder ? 1.7 : compact ? Math.min(3, stair.d) : stair.d;
  const yaw = stair.yaw + [0, Math.PI, Math.PI / 2, -Math.PI / 2][(option - 74) % 4];
  const co = Math.cos(yaw), si = Math.sin(yaw);
  const local = ([x, z]: number[]): P2 => [x * co - z * si, x * si + z * co];
  const [u, v] = local([stair.x, stair.z]), hw = width / 2 - .05, hd = depth / 2 - .05;
  const plates: Ring[][] = [], seen = new Set<Level['rings']>();
  let back = -Infinity;
  for (let i = stair.from; i < n && i <= stair.to; ++i) {
    const l = levels[i];
    if (seen.has(l.rings)) continue;
    seen.add(l.rings);
    const inner = innerOutline(l.walls.filter(w => !w.ring));
    if (!inner) return;
    const outer = inner.pts.map(local);
    back = Math.max(back, Math.min(...outer.map(p => p[1])) + hd);
    plates.push([outer, ...l.rings.slice(1).map(r => r.map(local))]);
  }
  if (!plates.length) return;
  const avoid = cores.filter(c => c !== stair && c.from <= stair.to && c.to >= stair.from).map(c => {
    const [x, z] = local([c.x, c.z]), swap = Math.abs(Math.cos(c.yaw - yaw)) < .5;
    return { x, z, w: (swap ? c.d : c.w) / 2 + width / 2, d: (swap ? c.w : c.d) / 2 + depth / 2 };
  });
  if (!stair.from) for (const w of levels[0].walls) for (const o of w.openings) {
    if (!o.door && o.type !== 'garage' && o.type !== 'door' && o.type !== 'passage') continue;
    const m = (o.s0 + o.s1) / (2 * w.len);
    for (const t of [.18, .55, .95]) {
      const [x, z] = local([w.a[0] + (w.b[0] - w.a[0]) * m - w.n[0] * t,
        w.a[1] + (w.b[1] - w.a[1]) * m - w.n[1] * t]);
      avoid.push({ x, z, w: hw + .4, d: hd + .4 });
    }
  }
  // Start at the far end. Only shift sideways enough to clear the wall.
  const offsets = [0, .075, -.075, .15, -.15, .225, -.225, .3, -.3, .45, -.45, .6, -.6, .8, -.8, 1.2, -1.2];
  for (let j = 0; j <= 180; ++j) {
    const z = back + .012 + j * .16;
    if (z > v - .2) break;
    for (const du of offsets) {
      const x = u + du;
      if (avoid.some(r => Math.abs(x - r.x) < r.w && Math.abs(z - r.z) < r.d)) continue;
      if (!plates.every(r => pip(x, z, r) && boxClear(r, x - hw, z - hd, x + hw, z + hd) &&
          boxClear(r, x - .44, z + hd, x + .44, z + hd + .83))) continue;
      stair.w = width;
      stair.d = depth;
      stair.x = r3(x * co + z * si);
      stair.z = r3(-x * si + z * co);
      stair.yaw = Math.atan2(si, co);
      return;
    }
  }
}

/** Use the thin interior lining already used at a pinched podium.
 * Restrict it to walls bordering a narrow passage unless the full
 * footprint needs the same finish to keep the intersection continuous. */
function thinEdges(levels: Level[], full: boolean, depth: number) {
  for (const l of levels) {
    if (l.kind === 'roof') continue;
    const walls = l.walls.filter(w => !w.ring);
    for (let i = 0; i < walls.length; ++i) {
      const w = walls[i];
      if (!full && !walls.some((q, j) => {
        const k = Math.abs(i - j);
        if (k < 2 || k === walls.length - 1) return false;
        const d = Math.min(distSeg(w.a[0], w.a[1], q.a, q.b), distSeg(w.b[0], w.b[1], q.a, q.b),
          distSeg(q.a[0], q.a[1], w.a, w.b), distSeg(q.b[0], q.b[1], w.a, w.b));
        return d > .45 && d < 1.25;
      })) continue;
      w.thick = Math.min(depth, w.thick);
    }
  }
}

// Local offsets in the stair frame, in metres. A width and a quarter
// turn apply to the last winder alone. Otherwise move the entire block,
// preserving the relationship between the lifts, stairs and service risers.
export const coreMoves: readonly [number, number, number?, number?][] = [
  [0, -1.7, 1.65, 0],
  [-0.3, 0.1, 1.65, 1],
  [0.3, 0, 1.65, 2],
  [0, 0, 1.65, 2],
  [0, -0.1, 1.7, 0],
  [-0.26, -0.12, 1.65, 0],
  [0, 0.35],
  [0, -2.4],
  [0.65, 0],
  [-0.9, -1.8],
  [1.8, 0.9],
  [-0.175, -0.35],
  [-0.65, 0],
  [0, -0.9],
  [0.95, 0],
  [-0.4, 0],
  [-0.35, -0.35],
  [0.4, 0],
  [0, -0.35],
  [-0.55, 0.55],
  [-0.55, 0],
  [0.35, -0.175],
  [0, 0.9],
  [0.45, 0.85],
  [-0.95, 0],
  [-0.275, -0.55],
  [1.2, 0],
  [0.35, 0.175],
  [0, -1.8],
  [0.275, -0.55],
];

function moveCore(cores: Core[], option: number) {
  const delta = coreMoves[option % 100];
  if (!delta) return;
  const [u, v, size, turn] = delta;
  const stair = size ? cores.findLast(c => c.kind === 'stairs') : cores.find(c => c.kind === 'stairs');
  if (!stair || size && stair.d >= 2.75) return;
  const co = Math.cos(stair.yaw), si = Math.sin(stair.yaw);
  for (const c of cores) {
    if (size && c !== stair) continue;
    c.x = r3(c.x + u * co + v * si);
    c.z = r3(c.z - u * si + v * co);
    if (size) {
      c.w = c.d = size;
      const yaw = c.yaw + (turn ?? 0) * Math.PI / 2;
      c.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    }
  }
}

// A lift bank and a stair side by side can seal the full width of a
// narrow tower. Stagger just the flight along the tower. Its lift, riser
// and other stairs stay in place. Stage 7b checks the landings and both
// sides of each former obstruction before choosing an arrangement.
type StoreyFit = {
  base: number;
  move?: [stair: number, u: number, v: number, turn: number, width: number, depth: number];
  extend?: [stair: number, to: number];
};
export const storeyFits: readonly StoreyFit[] = [
  { base: 1100, move: [0, -0.28, -4.16, 0, 1.7, 3] },
  { base: 800, move: [3, 0, 5.9, 2, 2, 3.4] },
  { base: 1000, move: [0, 0, 4.16, 0, 1.7, 3] },
  { base: 1100, move: [4, -0.28, 4.36, 0, 1.7, 3] },
  { base: 1000, move: [0, -0.28, -2.68, 0, 1.65, 1.65] },
  { base: 1000, move: [0, 0.28, 4.16, 0, 1.7, 3] },
  { base: 800, move: [0, 0, 2.71, 2, 1.7, 1.7] },
  { base: 800, move: [0, 0, 3.82, 2, 1.7, 3] },
  { base: 1000, move: [0, 0, -3.82, 0, 1.7, 3] },
  { base: 1000, move: [0, -0.28, -4.36, 0, 1.7, 3] },
  { base: 800, move: [0, 0, 11, 2, 1.7, 3] },
  { base: 800, move: [0, 0, -4.36, 0, 1.7, 3] },
  { base: 800, move: [0, 0, -4.02, 0, 1.7, 3] },
  { base: 1100, move: [0, -0.28, 2.68, 0, 1.65, 1.65] },
  { base: 857, extend: [3, 3] },
];

function fitStoreys(fit: StoreyFit, cores: Core[], n: number) {
  if (fit.move) {
    const [index, u, v, turn, w, d] = fit.move;
    const c = cores[index];
    if (c?.kind !== 'stairs') return;
    const co = Math.cos(c.yaw), si = Math.sin(c.yaw), yaw = c.yaw + turn * Math.PI / 2;
    c.x = r3(c.x + u * co + v * si);
    c.z = r3(c.z - u * si + v * co);
    c.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    c.w = w;
    c.d = d;
  }
  if (fit.extend) {
    const [index, to] = fit.extend, stair = cores[index];
    if (stair?.kind === 'stairs' && stair.to < to && to < n) stair.to = to;
  }
}

// A free-standing wing can be separated from the rest of the building
// by less than a wall thickness. Give it its own flight from the street.
// Offsets are in the first staircase's frame, with a quarter-turn count.
type Wing = { u: number; v: number; turn: number; to: number; entry?: 'window' } |
  { extend: true; entry: 'wall' };
export const wingMoves: readonly Wing[] = [
  { u: 13.82, v: 3.77, turn: 3, to: 2 },
  { u: 32.56, v: 3.54, turn: 3, to: 3 },
  { u: 2.77, v: -12.65, turn: 0, to: 10 },
  { u: -21.4, v: -52.79, turn: 0, to: 1 },
  { u: -21.28, v: 11.95, turn: 1, to: 19, entry: 'window' },
  { extend: true, entry: 'wall' },
];

function addWing(cores: Core[], wing: Wing, n: number) {
  if ('extend' in wing) {
    const stair = cores.findLast(c => c.kind === 'stairs' && c.from > 0);
    if (stair) stair.from = 0;
    return stair;
  }
  const base = cores.find(c => c.kind === 'stairs');
  if (!base || wing.to >= n) return;
  const co = Math.cos(base.yaw), si = Math.sin(base.yaw);
  const u = Math.round((base.x * co - base.z * si + wing.u) * 10) / 10;
  const v = Math.round((base.x * si + base.z * co + wing.v) * 10) / 10;
  const yaw = base.yaw + wing.turn * Math.PI / 2;
  const flight: Core = { id: cores.length, kind: 'stairs', x: r3(u * co + v * si), z: r3(-u * si + v * co),
    w: 1.7, d: 3, from: 0, to: wing.to, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
  cores.push(flight);
  return flight;
}

// Give a detached stair an actual door on the nearest exposed frontage.
// Keep the numbered main door, garage, shops and all party walls intact.
function streetLanding(level: Level, entry: Plan['entry'], stair: Core, kind: 'window' | 'wall', id: number) {
  const x = stair.x + Math.sin(stair.yaw) * (stair.d / 2 + .91);
  const z = stair.z + Math.cos(stair.yaw) * (stair.d / 2 + .91);
  let best: { w: ExtWall; s: number } | undefined, distance = 8;
  for (const w of level.walls) {
    if (w.ring || w.cls !== 'S' || w.len < 1.34) continue;
    const dx = x - w.a[0], dz = z - w.a[1];
    const s = Math.max(.65, Math.min(w.len - .65, dx * w.n[1] - dz * w.n[0]));
    const d = Math.hypot(dx - s * w.n[1], dz + s * w.n[0]);
    if (d < distance) { distance = d; best = { w, s }; }
  }
  if (!best) return;
  const { w } = best;
  let s = best.s;
  if (kind === 'window') {
    const windows = w.openings.filter(o => o.type === 'window').map(o => (o.s0 + o.s1) / 2);
    if (!windows.length) return;
    s = windows.sort((a, b) => Math.abs(a - s) - Math.abs(b - s))[0];
  }
  const hit = (o: Opening) => o.s0 < s + .65 && o.s1 > s - .65;
  if (s < .64 || s > w.len - .64 || w.openings.some(o => hit(o) && o.type !== 'window')) return;
  const main = level.walls[entry.wall].openings[entry.opening];
  w.openings = w.openings.filter(o => !hit(o));
  w.openings.push({ type: 'door', style: 'back', id, s0: r3(s - .54), s1: r3(s + .54), y0: 0,
    y1: Math.min(2.12, level.h - level.slab - .04), panes: [1, 1], curtain: 0,
    door: { leafs: 1, swing: 'in', main: false } });
  w.openings.sort((a, b) => a.s0 - b.s0);
  if (w === level.walls[entry.wall]) entry.opening = w.openings.indexOf(main);
  return id;
}

function innerOutline(walls: ExtWall[], limit = Infinity) {
  return insetRing(walls.map((w, i) => ({ p: w.a, d: [(w.b[0] - w.a[0]) / w.len, (w.b[1] - w.a[1]) / w.len],
    n: w.n, t: Math.min(w.thick, limit), tag: i })), -1);
}

/** A stepped tower can have a long, pinched podium. If the inset loses a
 * complete wing, try a thin lining before deciding where the shafts fit.
 * Repeat the same lining on every storey sharing the podium outline. */
function retainWings(levels: Level[]) {
  const base = levels[0], walls = base.walls.filter(w => !w.ring);
  if (walls.length < 8 || !levels.some(l => l.kind !== 'roof' && l.rings !== base.rings)) return;
  const net = Math.abs(area2(base.rings[0] as Ring)) - walls.reduce((s, w) => s + w.len * w.thick, 0);
  if (net < 40) return;
  const nominal = innerOutline(walls);
  if (!nominal || Math.abs(area2(nominal.pts as Ring)) > net * .7) return;
  const slim = innerOutline(walls, .08);
  if (!slim || Math.abs(area2(slim.pts as Ring)) < Math.abs(area2(nominal.pts as Ring)) + net * .2) return;
  for (const l of levels) if (l.rings === base.rings && l.kind !== 'roof')
    for (const w of l.walls) if (!w.ring) w.thick = Math.min(w.thick, .08);
}
// A long street edge can belong to a shallow spur, or to a wing too narrow
// to survive the wall inset. The main frame needs a real floor behind it.
function validateEntry(level: Level, entry: Plan['entry'], slim = false): Ring[] | undefined {
  const walls = level.walls, old = walls[entry.wall], door = old?.openings[entry.opening];
  const outer = walls.filter(w => w.ring === 0);
  const ring = innerOutline(outer);
  if (!ring) return;
  const footprint = [ring.pts, ...level.rings.slice(1)] as Ring[];
  if (!door?.door?.main || door.type !== 'door') return footprint;
  const clear = (w: ExtWall, s: number) => {
    const x = w.a[0] + (w.b[0] - w.a[0]) * s / w.len, z = w.a[1] + (w.b[1] - w.a[1]) * s / w.len;
    for (const d of [.08, .34, slim ? .51 : .68]) {
      const u = x - (w.thick + d) * w.n[0], v = z - (w.thick + d) * w.n[1];
      if (!pip(u, v, footprint) || d > .3 && distRings(u, v, footprint) < (slim && d > .5 ? .23 : .29)) return false;
    }
    return true;
  };
  const mid = (door.s0 + door.s1) / 2;
  if (!slim && door.s1 - door.s0 >= .78 && clear(old, mid)) return footprint;
  // Prefer a slide along the existing street frontage. Keep both the door id
  // and its shop assignment, and never remove another door, garage or storefront.
  let best: { wall: ExtWall; s: number; width: number } | undefined, score = Infinity;
  for (const wall of outer) {
    if (wall.cls === 'P' && wall !== old || wall.len < 1.02) continue;
    const width = Math.min(Math.max(.85, door.s1 - door.s0), wall.len - .2, 1.6);
    const n = Math.max(1, Math.ceil((wall.len - width) / .32));
    for (let j = 0; j <= n; j++) {
      const s = width / 2 + .1 + (wall.len - width - .2) * j / n;
      const cost = (wall === old ? 0 : wall.cls === 'S' ? 12 : 30) + Math.abs(s - (wall === old ? mid : wall.len / 2));
      if (cost >= score || !clear(wall, s)) continue;
      if (wall.openings.some(o => o !== door && o.type !== 'window' && o.type !== 'vent' &&
          o.s1 > s - width / 2 - .12 && o.s0 < s + width / 2 + .12)) continue;
      score = cost; best = { wall, s, width };
    }
  }
  if (!best) {
    // On a projecting stair tower the front may have disappeared entirely
    // after inset. A valid secondary frame makes a safer starting point.
    for (const wall of outer) for (const o of wall.openings) {
      if (!o.door || o === door || o.type !== 'door' || o.s1 - o.s0 < .78 || !clear(wall, (o.s0 + o.s1) / 2)) continue;
      door.door.main = false; o.door.main = true;
      entry.wall = walls.indexOf(wall); entry.opening = wall.openings.indexOf(o);
      return footprint;
    }
    if (!slim) {
      // Slim down just the walls bounding a very narrow entry wing. Keep the
      // surveyed exterior and the neighbour's party wall closed.
      const close = outer.filter(w => w === old || distSeg(old.a[0], old.a[1], w.a, w.b) < 1.3 ||
        distSeg(old.b[0], old.b[1], w.a, w.b) < 1.3);
      const thick = close.map(w => w.thick);
      for (const w of close) w.thick = Math.min(.06, w.thick);
      const floor = validateEntry(level, entry, true);
      if (floor) return floor;
      close.forEach((w, i) => w.thick = thick[i]);
    }
    return slim ? undefined : footprint;
  }
  const { wall, s, width } = best;
  old.openings.splice(old.openings.indexOf(door), 1);
  door.s0 = r3(s - width / 2); door.s1 = r3(s + width / 2);
  if (width < 1.3) { door.door.leafs = 1; door.door.swing = 'in'; }
  wall.openings = wall.openings.filter(o => o.s1 <= door.s0 - .12 || o.s0 >= door.s1 + .12);
  wall.openings.push(door);
  wall.openings.sort((a, b) => a.s0 - b.s0);
  entry.wall = walls.indexOf(wall); entry.opening = wall.openings.indexOf(door);
  return footprint;
}

/** fuse collinear neighbours of the same class into one wall */
function merge(rings: Ring[], F: FE[]): { rings: Ring[]; edges: FE[] } { const out: FE[] = [], R: Ring[] = []; rings.forEach((_, ri) => { const E = F.filter(e => e.ring === ri && e.len > .004).map(e => ({ ...e })); if (E.length > 3) { let i = 0, guard = 0; while (i < E.length && E.length > 3 && guard++ < 999) { const e = E[i], j = (i + 1) % E.length, q = E[j]; if (e.ux * q.ux + e.uz * q.uz > .99985 && e.cls === q.cls && (e.cls !== 'P' || Math.abs(e.party - q.party) < .5)) { e.b = q.b; const dx = e.b[0] - e.a[0], dz = e.b[1] - e.a[1]; e.party = (e.party * e.len + q.party * q.len) / (e.len + q.len); e.len = Math.hypot(dx, dz); e.ux = dx / e.len; e.uz = dz / e.len; e.nx = -e.uz; e.nz = e.ux; E.splice(j, 1); if (j < i) i--; } else i++; } } R.push(E.map(e => e.a)); out.push(...E); }); return { rings: R, edges: out }; }
/** give the edges of a derived outline the classes of the footprint edges they lie on (or face) */
function classify(rings: Ring[], F: FE[]): { rings: Ring[]; edges: FE[] } { const raw: FE[] = []; rings.forEach((r, ri) => { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); if (len < .005) continue; const ux = dx / len, uz = dz / len, nx = -uz, nz = ux; const iv: { t0: number; t1: number; e: FE }[] = []; for (const e of F) { if (e.ux * ux + e.uz * uz < .9995) continue; if (Math.abs((e.a[0] - a[0]) * nx + (e.a[1] - a[1]) * nz) > .09) continue; const t0 = Math.max(0, (e.a[0] - a[0]) * ux + (e.a[1] - a[1]) * uz), t1 = Math.min(len, (e.b[0] - a[0]) * ux + (e.b[1] - a[1]) * uz); if (t1 - t0 > .08) iv.push({ t0, t1, e }); } iv.sort((p, q) => p.t0 - q.t0); const push = (t0: number, t1: number, cls: FE['cls'], party: number) => { if (t1 - t0 < .04) return; raw.push({ a: [r3(a[0] + ux * t0), r3(a[1] + uz * t0)], b: [r3(a[0] + ux * t1), r3(a[1] + uz * t1)], len: t1 - t0, ux, uz, nx, nz, cls, party, i, ring: ri }); };
  const gap = (t0: number, t1: number) => { const m = (t0 + t1) / 2, mx = a[0] + ux * m, mz = a[1] + uz * m; let bd = 1e9, be: FE | null = null; for (const e of F) { if (e.nx * nx + e.nz * nz < .9) continue; const d = (e.a[0] - mx) * nx + (e.a[1] - mz) * nz, s = (mx - e.a[0]) * e.ux + (mz - e.a[1]) * e.uz; if (d < -.1 || d > bd || s < -1 || s > e.len + 1) continue; bd = d; be = e; } let cls: FE['cls'] = 'Y', party = 0; if (be) { if (be.cls === 'P') { if (bd < 1.5) { cls = 'P'; party = be.party; } } else cls = be.cls === 'A' && bd > 1.5 ? 'Y' : be.cls; } push(t0, t1, cls, party); };
  let t = 0; iv.forEach((v, k) => { const s = Math.max(t, v.t0); if (s - t > .3) gap(t, s); let e = v.t1; if (k + 1 === iv.length && len - e < .3) e = len; if (e > s) { push(s - t > .3 ? s : t, e, v.e.cls, v.e.party); t = e; } }); if (len - t > .04) gap(t, len); } }); const E = raw; return merge(rings, E); }
/** drop slivers left by boolean operations on rounded data */
function clean(R: Ring[]): Ring[] { const out: Ring[] = []; for (const g of groups(R)) { const a = areaOf(g); if (a < 6) continue; const o = dropCollinear(g[0], .05); let r = o; for (let k = 0; k < 3; k++) { const q = r.filter((p, i) => { const s = r[(i + 1) % r.length]; return Math.hypot(p[0] - s[0], p[1] - s[1]) > .12; }); if (q.length === r.length || q.length < 3) break; r = dropCollinear(q, .05); } out.push(r); for (const h of g.slice(1)) if (Math.abs(area2(h)) > 3) out.push(dropCollinear(h, .05)); } return out; }
/** street edges moved inwards by d; null when the outline does not allow it */
function setback(foot: Ring[], F: FE[], d: number): Ring[] | null { const r = foot[0], E = F.filter(e => e.ring === 0); if (E.length !== r.length || r.length > 14) return null; const S = E.filter(e => e.cls === 'S').reduce((s, e) => s + e.len, 0); if (S < 5) return null; const q = offsetRing(r, i => E[i].cls === 'S' ? -d : 0, 6).map(p => [r3(p[0]), r3(p[1])] as P2); const o = dropCollinear(q, .01); if (o.length < 3) return null; const a = -area2(o); if (a < -area2(r) * .5 || a < 45) return null; for (let i = 0; i < q.length; i++) { const p = q[i], s = q[(i + 1) % q.length], e = E[i]; const l = (s[0] - p[0]) * e.ux + (s[1] - p[1]) * e.uz; if (l < Math.min(.6, e.len * .5) || !pip(p[0] - (e.nx) * .05, p[1] - e.nz * .05, foot) && distRings(p[0], p[1], foot) > .06) return null; } for (const h of foot.slice(1)) for (const p of h) if (!pip(p[0], p[1], [o]) || distRings(p[0], p[1], [o]) < 1) return null; const x = boolean([o], foot, 'inter', .002); const g = groups(x); if (g.length !== 1 || Math.abs(areaOf(g[0]) - (a + areaOf(foot) + area2(r))) > a * .02) return null; const b = bbox(o); if (Math.min(b.w, b.d) < 5) return null; return [o, ...foot.slice(1)]; }

// ---------------------------------------------------------------- bays
interface Cell { t: string; a: number; b: number }
/** choose and stretch a motif so that it fills `len` exactly */
function fit(st: StyleInst, motifs: string[], len: number, r: Rng, sym: boolean): Cell[] { const C = st.cell; type Cand = { seq: string; cost: number }; let best: Cand | null = null; const rev = (s: string) => [...s].reverse().join(''); const consider = (seq: string, bias: number) => { let mn = 0, na = 0, mx = 0; for (const c of seq) { const w = C[c] ?? C.W; mn += w[0]; na += w[1]; mx += w[2]; } if (len < mn * .985 || len > mx * 1.03) return; const cost = Math.abs(Math.log(len / na)) + bias; if (!best || cost < best.cost) best = { seq, cost }; }; for (const m of motifs) { const bias = r.range(0, .06); const na = [...m].reduce((s, c) => s + (C[c] ?? C.W)[1], 0); const k = Math.max(1, Math.round(len / na)); for (const q of [k - 1, k, k + 1]) { if (q < 1 || q > 60) continue; let s = ''; for (let i = 0; i < q; i++) s += sym && i >= q / 2 ? rev(m) : m; consider(s, bias); } if (m.length > 1 && len > na * 1.6) { let s = m + rev(m); const k2 = Math.max(1, Math.round(len / na / 2)); s = s.repeat(k2); consider(s, bias + (sym ? -.05 : .05)); } if (m.length > 1) for (const c of m) if (c !== '-') consider(c, bias + .25); }
  if (!best) { const t = motifs[0].replace(/-/g, '')[0] ?? 'W', w = C[t] ?? C.W; const k = Math.round(len / w[1]); if (k >= 1 && len / k >= w[0] * .9) best = { seq: t.repeat(k), cost: 9 }; else if (len >= C.W[0] * .7) best = { seq: 'W', cost: 9 }; else if (len >= .9) best = { seq: 'w', cost: 9 }; else return []; }
  const seq = [...(best as Cand).seq], w = seq.map(c => C[c] ?? C.W); const na = w.reduce((s, x) => s + x[1], 0), lim = w.reduce((s, x) => s + (len < na ? x[0] : x[2]), 0); const u = Math.abs(lim - na) > 1e-6 ? cl((len - na) / (lim - na), 0, 1) : 0; const ws = w.map(x => x[1] + ((len < na ? x[0] : x[2]) - x[1]) * u), k = len / ws.reduce((s, x) => s + x, 0); const out: Cell[] = []; let p = 0; seq.forEach((t, i) => { const e = p + ws[i] * k; out.push({ t, a: p, b: e }); p = e; }); return out; }
/** round façades come as chains of short edges: position of edge k in its chain, null for straight ones */
function chainOf(E: FE[], k: number): { i: number; n: number } | null { const N = E.length, ok = (e: FE) => e.len > .45 && e.len < 4.7 && e.cls !== 'P'; if (N < 5 || !ok(E[k])) return null; const turn = (i: number) => { const p = E[(i + N) % N], q = E[(i + 1 + N) % N], c = p.ux * q.uz - p.uz * q.ux, d = p.ux * q.ux + p.uz * q.uz; return ok(p) && ok(q) && d > .76 && Math.abs(c) > .06 ? Math.sign(c) : 0; }; const run = (sg: number) => { let a = 0, b = 0; while (a < N - 1 && turn(k - 1 - a) === sg) a++; while (a + b < N - 1 && turn(k + b) === sg) b++; return { i: a, n: a + b + 1 }; }; const x = run(1), y = run(-1), z = x.n >= y.n ? x : y; return z.n >= 3 ? z : null; }
const convex = (p: FE, q: FE) => p.ux * q.uz - p.uz * q.ux < -.05; const concave = (p: FE, q: FE) => p.ux * q.uz - p.uz * q.ux > .05;
/** window layout of an upper-floor wall (metres along the wall) */
function layoutWall(st: StyleInst, W: FE[], wi: number, h: number, kind: Level['kind'], li: number, n: number, use: string, y: number, /** only this stretch of the wall */ rng?: [number, number]): Tpl[] { const e = W[wi]; if (e.cls === 'P' || e.len < .6 || st.blind) return []; const ringE = W.filter(x => x.ring === e.ring), k = ringE.indexOf(e), arc = chainOf(ringE, k); if (e.len < 1 && !arc) return []; const prev = ringE[(k + ringE.length - 1) % ringE.length], next = ringE[(k + 1) % ringE.length]; const A = rng?.[0] ?? 0, B = rng?.[1] ?? e.len; const r = new Rng(hash32(st.seed, Math.round(e.a[0] * 10), Math.round(e.a[1] * 10), Math.round(e.b[0] * 10), 5 + Math.round(A * 10))); const s = e.cls === 'S' || e.cls === 'Y' && e.len > 5 && st.fam !== 'strip' && kind !== 'industrial' && r.bool(st.fam === 'house' || st.fam === 'glass' ? .75 : .35); const clear = h - SLAB, top = clear - .1; // Apply these patterns inside this facade zone. Adjacent patterns on
  // the same wall have their own local origin, including parking vents.
  if (use === 'construction') return B - A < 1.6 ? [] : split(B - A, .35, 3.4, .5).filter(() => r.bool(.86)).map(([a, b]) => { const d = r.bool(.3), w = Math.min(b - a, d ? 2.6 : 1.9), m = A + (a + b) / 2; return { type: 'vent', s0: m - w / 2, s1: m + w / 2, y0: d ? .02 : .95, y1: Math.min(top, 2.3), style: 'raw', panes: [1, 1] as [number, number] }; }); if (kind === 'parking') { const m = .5; return B - A < 3 ? [] : split(B - A, m, 5.2, .4).map(([a, b]) => ({ type: 'vent', s0: A + a, s1: A + b, y0: 1.05, y1: Math.min(top, 2.4), style: 'parking', panes: [1, 1] as [number, number] })); }
  /* a round façade: every facet is one piece of the same long window, or carries one window of the usual size */
  if (arc && e.cls !== 'A' && kind !== 'industrial') { const M = st.motif.join(''), big = st.fam !== 'old' && st.fam !== 'house' && (/[BLRC]/.test(M) || st.win.w >= 2), a0 = A + (A > 0 ? .06 : arc.i === 0 ? Math.min(.3, st.corner) : .05), b0 = B - (B < e.len ? .06 : arc.i === arc.n - 1 ? Math.min(.3, st.corner) : .05), w = b0 - a0; if (w < .4) return []; if (big) { const door = /[BL]/.test(M) && !/[RC]/.test(M) && (st.big.sill < .3 || /B/.test(M)), C = /C/.test(M); const sill = C ? st.apron ?? .02 : door ? .05 : Math.min(top - .8, Math.max(.45, st.big.sill < .3 ? .95 : st.big.sill)), y1 = C ? clear - .25 : door ? Math.min(2.3, top) : Math.min(top, sill + (st.big.sill < .3 ? 1.4 : st.big.h)); return [{ type: 'window', s0: a0, s1: b0, y0: sill, y1, style: C ? 'curtain' : door ? 'slide_rail' : 'ribbon', panes: [Math.max(1, Math.round(w / 1.2)), C ? 2 : 1] }]; }
    if (e.len >= 1.05) { const sp = st.win, q = Math.min(sp.w, e.len - .5, w), m = (a0 + b0) / 2, y1 = Math.min(sp.sill + (st.fam === 'old' ? Math.min(sp.h, top - sp.sill - .3) : sp.h), top); if (q >= .4 && y1 - sp.sill > .35) return [{ type: 'window', s0: m - q / 2, s1: m + q / 2, y0: sp.sill, y1, style: sp.kind, panes: [Math.max(1, Math.round(sp.nx * cl(q / sp.w, .4, 3))), sp.ny] }]; } return []; }
  const bal = s && e.cls !== 'A'; const inA = concave(prev, e), inB = concave(e, next); const pad = bal && /B|O/.test(st.motif.join('')) ? st.bal.depth + .35 : .35; const mid = st.motif.includes('C') ? .06 : Math.min(.3, st.corner); const c0 = A + (A > 0 ? mid : Math.max(inA ? pad : prev.cls === 'P' ? Math.max(st.corner, .3) : st.corner, 0)), c1 = B < e.len ? mid : Math.max(inB ? pad : next.cls === 'P' ? Math.max(st.corner, .3) : st.corner, 0); const L = B - c0 - c1; if (L < .85) return [];
  let motifs: string[]; if (s) motifs = st.motif; else if (e.cls === 'A') motifs = use === 'office' ? ['w'] : ['w-', '-w', 'w']; else if (kind === 'office') motifs = st.motif.includes('C') ? ['R', 'W'] : ['W', 'R']; else if (kind === 'home' || kind === 'hotel') motifs = ['Ww', 'wW', 'W', 'WwW']; else motifs = ['W', 'WW']; if (kind === 'industrial') motifs = ['R']; if (e.cls === 'A' && !r.bool(.75)) return [];
  const cells = fit(st, motifs, L, r, s && st.sym); const out: Tpl[] = []; const isOld = st.fam === 'old'; for (const c of cells) { const cw = c.b - c.a, m = c0 + (c.a + c.b) / 2, a0 = c0 + c.a, b0 = c0 + c.b; const put = (w: number, y0: number, hh: number, sp: WinSpec, type: Opening['type'] = 'window', extra: Partial<Tpl> = {}) => { w = Math.min(w, cw - .12); if (w < .35) return null; const y1 = Math.min(y0 + hh, top); if (y1 - y0 < .35) y0 = Math.max(0, y1 - .5); const t: Tpl = { type, s0: m - w / 2, s1: m + w / 2, y0, y1, style: sp.kind, panes: [Math.max(1, Math.round(sp.nx * cl(w / sp.w, .4, 3))), sp.ny], ...extra }; out.push(t); return t; };
    switch (c.t) { case '-': break;
      case 'W': { const sp = st.win; const hh = isOld ? Math.min(sp.h, top - sp.sill - .3) : sp.h; put(cl(sp.w, .8, cw - (isOld ? .8 : .5)), sp.sill, hh, sp); break; }
      case 'L': { const sp = st.big; const low = sp.sill < .3; const w = cl(cw - .6, 1.2, sp.w * 1.5); put(w, sp.sill, sp.h, sp, 'window', low && li > 0 && e.cls !== 'A' ? { style: sp.kind === 'fixed' ? 'fixed' : 'slide_rail' } : {}); break; }
      case 'w': { const sp = st.small; put(sp.w, Math.min(sp.sill, top - sp.h - .05), sp.h, sp); break; }
      case 'V': put(cl(cw * .45, .5, .8), .1, 2.2, { ...st.win, nx: 1, ny: 2, kind: 'fixed' }); break;
      case 'R': { const w = cw - .3; put(w, st.win.kind === 'jalousie' ? Math.max(1.2, top - 1.1) : st.big.sill < .3 ? .95 : st.big.sill, st.win.kind === 'jalousie' ? .8 : st.big.sill < .3 ? 1.4 : st.big.h, { ...st.big, w, nx: Math.max(2, Math.round(w / 1.15)), kind: st.win.kind === 'jalousie' ? 'jalousie' : 'ribbon' }); break; }
      case 'C': { out.push({ type: 'window', s0: a0, s1: b0, y0: st.apron ?? (st.style === 'glass_retail' ? .1 : .02), y1: clear - .25, style: 'curtain', panes: [Math.max(2, Math.round(cw / 1.35)), 2] }); break; }
      case 'B': { const sp = st.big, w = cl(cw - .7, 1.4, 4.2), y1 = Math.min(2.25, top); const d = bal ? st.bal.depth : 0; out.push({ type: 'balcony_door', s0: m - w / 2, s1: m + w / 2, y0: .02, y1, style: 'slide', panes: [Math.max(2, Math.round(w / 1.05)), 1], door: { leafs: 2, swing: 'slide', main: false }, bal: d ? { depth: d, s0: a0 + .1, s1: b0 - .1, rail: st.bal.rail, roof: li < n - 1 } : undefined }); void sp; break; }
      case 'F': { const sp = st.win; const w = Math.min(sp.w, cw - .7), hh = Math.min(sp.h, top - .35); const wide = s && r.bool(.8); out.push({ type: wide ? 'balcony_door' : 'window', s0: m - w / 2, s1: m + w / 2, y0: wide ? .02 : .5, y1: Math.min((wide ? .02 : .5) + hh, top - .15), style: 'french', panes: [2, 3], door: wide ? { leafs: 2, swing: 'in', main: false } : undefined, bal: wide && li > 0 ? { depth: st.bal.depth, s0: m - w / 2 - .25, s1: m + w / 2 + .25, rail: 'french', roof: false } : undefined }); break; }
      case 'O': { const w = Math.min(1.2, cw - .8), y1 = Math.min(2.5, top - .1); out.push({ type: 'balcony_door', s0: m - w / 2, s1: m + w / 2, y0: .02, y1, style: 'oriel', panes: [2, 3], door: { leafs: 2, swing: 'in', main: false }, bal: s && li > 0 ? { depth: .8, s0: Math.max(a0 + .1, m - 1.5), s1: Math.min(b0 - .1, m + 1.5), rail: 'solid', roof: true } : undefined }); break; } } }
  // continuous balconies: one slab behind several doors
  if (st.bal.cont && bal) { let i = 0; while (i < out.length) { if (!out[i].bal || out[i].style === 'oriel' || out[i].bal!.rail === 'french') { i++; continue; } let j = i; while (j + 1 < out.length && (out[j + 1].bal || out[j + 1].y0 < 1.2)) j++; while (j > i && !out[j].bal) j--; if (j > i) { const S0 = out[i].bal!.s0, S1 = out[j].bal!.s1; for (let q = i; q <= j; q++) if (out[q].bal) out[q].bal = { ...out[q].bal!, s0: S0, s1: S1 }; } i = j + 1; } }
  void y; return out; }
/** borders of zones never cut through a door or a shop window: they move to the side of it */
function clearOf(zs: Str[], T: Tpl[]): Str[] | null { const o = zs.map(q => q.slice() as Str), B: [number, number][] = []; for (const t of T.slice().sort((a, b) => a.s0 - b.s0)) { const l = B[B.length - 1]; if (l && t.s0 - l[1] < .16) l[1] = Math.max(l[1], t.s1); else B.push([t.s0, t.s1]); } for (let i = 0; i + 1 < o.length; i++) { const v = o[i][1], t = B.find(q => v > q[0] - .05 && v < q[1] + .05); if (t) o[i][1] = o[i + 1][0] = v - t[0] < t[1] - v ? t[0] - .07 : t[1] + .07; } const L = o.filter(q => q[1] - q[0] > .25); if (!L.length) return null; L[0][0] = 0; for (let i = 1; i < L.length; i++) L[i][0] = L[i - 1][1]; L[L.length - 1][1] = zs[zs.length - 1][1]; return L; }
const split = (len: number, m: number, bay: number, pier: number): [number, number][] => { const L = len - 2 * m, k = Math.max(1, Math.round(L / bay)), w = L / k; return Array.from({ length: k }, (_, i) => [m + i * w + pier / 2, m + (i + 1) * w - pier / 2]); };

// ---------------------------------------------------------------- ground floor
/** doors, garages, shopfronts and ground windows per wall of storey 0 */
function groundPlan(rec: BuildingRec, st: StyleInst, W: FE[], O: ReturnType<typeof outline>, ox: number, oz: number, h: number, use: string, shops: any[], warnings: string[], A: number, n: number, Z: Zones | null = null): Map<number, Tpl[]> { const out = new Map<number, Tpl[]>(); const busy = W.map(() => [] as [number, number][]); const add = (w: number, t: Tpl, m = .18) => { let a = out.get(w); if (!a) out.set(w, a = []); a.push(t); busy[w].push([t.s0 - m, t.s1 + m]); }; const clear = h - SLAB, top = clear - .1, st0 = st; const r = stream(st.seed, 'ground'); const house = /^(house|townhouse)$/.test(use);
  if (rec.roof === 'canopy' || use === 'canopy') { W.forEach((e, i) => { if (e.len > 1.2) add(i, { type: 'passage', s0: .3, s1: e.len - .3, y0: 0, y1: Math.max(2, h - .55), style: 'open', panes: [1, 1], door: undefined }); }); return out; }
  const N = O.poly.length; /** point on a record edge (t = 0…1) → wall and position */ const locate = (edge: number, t: number): { w: number; s: number } | null => { const j = O.flip ? (2 * N - 2 - edge) % N : edge; const a = O.poly[j % N], b = O.poly[(j + 1) % N]; if (!a || !b) return null; const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const u = O.flip ? 1 - t : t, x = a[0] + (b[0] - a[0]) * u - ox, z = a[1] + (b[1] - a[1]) * u - oz; let bw = -1, bd = .25, bs = 0; W.forEach((e, i) => { if (e.ring) return; const s = (x - e.a[0]) * e.ux + (z - e.a[1]) * e.uz, d = distSeg(x, z, e.a, e.b); const al = (b[0] - a[0]) * e.ux + (b[1] - a[1]) * e.uz; if (al < 0) return; if (d < bd - 1e-4) { bd = d; bw = i; bs = s; } }); return bw < 0 ? null : { w: bw, s: bs }; };
  /** nearest free interval of width w around s */ const free = (w: number, s: number, width: number, m = .3): number | null => { const L = W[w].len; if (L < width + 2 * m) return null; let best: number | null = null, bd = 1e9; const lo = m + width / 2, hi = L - m - width / 2; const cand = [cl(s, lo, hi)]; for (const [a, b] of busy[w]) cand.push(a - width / 2 - .02, b + width / 2 + .02); for (const c of cand) { if (c < lo - 1e-6 || c > hi + 1e-6) continue; if (busy[w].some(([a, b]) => c + width / 2 > a && c - width / 2 < b)) continue; const d = Math.abs(c - s); if (d < bd) { bd = d; best = c; } } return best; };
  const edgeT = (v: any): [number, number] | null => Array.isArray(v) ? [v[0], v[1]] : v && typeof v === 'object' ? [v.edge ?? v.e, v.t ?? v.s ?? 0] : null;
  // garage first: it is the least flexible
  const G = rec.garage !== undefined && rec.garage !== null ? edgeT(rec.garage) : null; if (G && isFinite(G[1])) { const p = locate(G[0], G[1]); if (p && W[p.w].cls !== 'P') { const want = Array.isArray(rec.garage) && rec.garage[2] ? cl(rec.garage[2], 2.4, 6) : n > 6 && A > 350 ? Math.max(st.garage.w, 4.6) : st.garage.w; for (const w of [want, 3, 2.5]) { const s = free(p.w, p.s, w, .25); if (s === null) continue; add(p.w, { type: 'garage', s0: s - w / 2, s1: s + w / 2, y0: 0, y1: Math.min(st.garage.h, top), style: st.garage.style, panes: [1, 1], door: { leafs: st.garage.style === 'swing' || st.garage.style === 'wood' ? 2 : 1, swing: st.garage.style === 'roll' ? 'roll' : st.garage.style === 'swing' || st.garage.style === 'wood' ? 'out' : 'slide', main: false } }, .22); break; } } }
  const st1 = cl(clear - .85, 2.15, 3.3); const SI: { q: any; si: number; w: number; s0: number; s1: number; dup: boolean }[] = []; { const seen = new Set<string>(); shops.forEach((q, si) => { if ((q.floor ?? 0) > 0 || q.edge === undefined) return; const [a, b] = Array.isArray(q.t) ? q.t : [NaN, NaN]; if (!isFinite(a) || !isFinite(b)) return; const P0 = locate(q.edge, a + .001), P1 = locate(q.edge, b - .001); if (!P0 && !P1) return; let w = (P0 ?? P1)!.w; if (P0 && P1 && P0.w !== P1.w) w = W[P0.w].len > W[P1.w].len ? P0.w : P1.w; if (W[w].cls === 'P') return; const s0 = P0?.w === w ? P0.s : 0, s1 = P1?.w === w ? P1.s : W[w].len; const k = q.cat + '|' + q.name; SI.push({ q, si, w, s0: Math.max(Math.min(s0, s1), .15), s1: Math.min(Math.max(s0, s1), W[w].len - .15), dup: seen.has(k) }); seen.add(k); }); }
  // main door
  const D = edgeT(rec.door); let p = D && isFinite(D[1]) ? locate(D[0], D[1]) : null; const dw = [st.door.w, 1.2, .95, .85]; const tryDoor = (w: number, s: number) => { for (const x of dw) { const width = Math.min(x, st.door.w); const c = free(w, s, width, W[w].len < 2 ? .12 : .22); if (c === null) continue; const leafs = width >= 1.3 ? st.door.leafs : 1; const glass = /glass/.test(st.door.style); const own = SI.find(q => q.w === w && c > q.s0 && c < q.s1); if (own) { const big = own.s1 - own.s0 > 6.5 || /supermarket|bank|mall|hotel|cinema|casino/.test(own.q.cat), dw2 = Math.min(big ? 1.9 : 1, own.s1 - own.s0 - .1), c2 = cl(c, own.s0 + dw2 / 2 + .02, own.s1 - dw2 / 2 - .02); own.dup = true; add(w, { type: 'door', s0: c2 - dw2 / 2, s1: c2 + dw2 / 2, y0: 0, y1: st1, style: 'shop_glass', panes: [1, 2], shop: own.si, door: { leafs: big ? 2 : 1, swing: big ? 'slide' : 'in', main: true } }, 0); return true; } add(w, { type: 'door', s0: c - width / 2, s1: c + width / 2, y0: 0, y1: Math.min(st.door.h, top), style: st.door.style, panes: [1, 1], door: { leafs, swing: st.door.style === 'glass_office' && width > 2 ? 'slide' : 'in', main: true } }, glass ? .1 : .18); return true; } return false; }; // Only stage 7b's paired entrance can use an otherwise blind wall.
  let ok = !!p && (W[p.w].cls !== 'P' || rec.inner && rec.doorVia) && tryDoor(p.w, p.s);
  if (!ok) {
    const rank = (e: FE) => e.cls === 'S' ? 3 : e.cls !== 'P' ? 2 : e.party <= 0 ? 1 : 0;
    const order = W.map((e, i) => i).filter(i => W[i].ring === 0)
      .sort((a, b) => rank(W[b]) - rank(W[a]) || W[b].len - W[a].len);
    for (const i of order) {
      if (W[i].cls === 'P') break;
      if (tryDoor(i, W[i].len / 2)) { ok = true; break; }
    }
    // Some narrow lots have a single street edge. Slide a centred garage
    // slightly to one side to fit a pedestrian frame, retaining its full width.
    if (!ok) for (const i of order) {
      if (W[i].cls === 'P') break;
      const garage = out.get(i)?.find(o => o.type === 'garage');
      if (!garage) continue;
      const length = W[i].len, width = garage.s1 - garage.s0;
      const gap = length - width - .25;
      if (gap < 1.33) continue;
      const s0 = garage.s0, s1 = garage.s1;
      const left = (p?.w === i ? p.s : length / 2) <= (s0 + s1) / 2;
      const space = Math.min(1.43, gap);
      garage.s0 = left ? space : length - space - width;
      garage.s1 = garage.s0 + width;
      busy[i][0] = [garage.s0 - .22, garage.s1 + .22];
      if (tryDoor(i, left ? 0 : length)) { ok = true; break; }
      garage.s0 = s0; garage.s1 = s1;
      busy[i][0] = [s0 - .22, s1 + .22];
    }
    if (!ok) for (const i of order) {
      if (W[i].cls !== 'P' || !tryDoor(i, W[i].len / 2)) continue;
      ok = true; warnings.push('entrance on a party wall'); break;
    }
  }
  if (!ok) { let i = 0; W.forEach((e, k) => { if (e.len > W[i].len) i = k; }); const L = W[i].len, w = Math.min(.8, L * .7); out.delete(i); busy[i] = []; add(i, { type: 'door', s0: (L - w) / 2, s1: (L + w) / 2, y0: 0, y1: Math.min(2.05, top), style: 'steel', panes: [1, 1], door: { leafs: 1, swing: 'in', main: true } }); warnings.push('tiny outline, forced entrance'); }
  // further numbered doors: [edge, t, 'main' | 'service' | 'garage' | 'shop', number?, width?]
  const at = new Map<number, number>(); for (const d of Array.isArray(rec.doors) ? rec.doors as any[] : []) { if (!Array.isArray(d) || !isFinite(d[0]) || !isFinite(d[1])) continue; const q = locate(d[0], d[1]); if (!q || W[q.w].cls === 'P') continue; const kind = String(d[2] ?? 'main'); if (kind === 'garage') { for (const w of [cl(num(d[4], st.garage.w), 2.3, 6), 2.6, 2.3]) { const s = free(q.w, q.s, w, .2); if (s === null || Math.abs(s - q.s) > 2) continue; const swing = st.garage.style === 'swing' || st.garage.style === 'wood'; add(q.w, { type: 'garage', s0: s - w / 2, s1: s + w / 2, y0: 0, y1: Math.min(st.garage.h, top), style: st.garage.style, panes: [1, 1], door: { leafs: swing ? 2 : 1, swing: st.garage.style === 'roll' ? 'roll' : swing ? 'out' : 'slide', main: false, ...(d[3] ? { num: String(d[3]) } : {}) } }, .22); break; } continue; } const own = SI.find(x => x.w === q.w && q.s > x.s0 && q.s < x.s1); if (own) { if (!at.has(own.si)) at.set(own.si, q.s); continue; } const w = cl(num(d[4], kind === 'service' ? .85 : .98), .75, 1.9), s = free(q.w, q.s, w, .14); if (s === null || Math.abs(s - q.s) > 1.6) continue; const plain = kind === 'service' || /^(industrial|garage|shed)$/.test(use); add(q.w, { type: 'door', s0: s - w / 2, s1: s + w / 2, y0: 0, y1: Math.min(plain ? 2.08 : st.door.h, top), style: plain ? 'steel' : /glass/.test(st.door.style) ? 'wood_modern' : st.door.style, panes: [1, 1], door: { leafs: w > 1.25 ? 2 : 1, swing: 'in', main: false, ...(d[3] ? { num: String(d[3]) } : {}) } }, .16); }
  // shopfronts
  for (const q of SI) shopFront(q.q, q.si, q.w, q.s0 + .14, q.s1 - .14, q.dup, at.get(q.si));
  function shopFront(q: any, si: number | undefined, w: number, s0: number, s1: number, noDoor = false, door?: number) { // free stretches inside the interval
    let iv: [number, number][] = [[s0, s1]]; for (const [a, b] of busy[w]) iv = iv.flatMap(([x, y]) => b <= x || a >= y ? [[x, y]] as [number, number][] : [[x, a], [b, y]] as [number, number][]).filter(([x, y]) => y - x > .5); if (!iv.length) return; iv.sort((a, b) => b[1] - b[0] - (a[1] - a[0])); const cat = String(q?.cat ?? q?.type ?? q?.kind ?? ''); const R = new Rng(hash32(st.seed, si ?? 99, 31)); iv.forEach(([x, y], k) => { const len = y - x; const roll = si !== undefined && len < 5.2 && (ROLL.test(cat) || st.fam === 'strip' && R.bool(.3)); const plinth = roll ? 0 : R.bool(.45) ? 0.06 : R.range(.25, .55); const T1 = roll ? Math.min(st1, 2.7) : st1; const glass = (a: number, b: number): Tpl => ({ type: 'shopfront', s0: a, s1: b, y0: plinth, y1: T1, style: 'shop_glass', panes: [Math.max(1, Math.round((b - a) / 1.7)), 1], shop: si }); if (k > 0 || noDoor || len < 1) { if (len > .5) add(w, glass(x, y), .1); return; } if (roll) { add(w, { type: 'shopfront', s0: x, s1: y, y0: 0, y1: T1, style: 'shop_roll', panes: [1, 1], shop: si, door: { leafs: 0, swing: 'roll', main: false } }, .1); return; } const big = len > 6.5 || /supermarket|bank|pharmacy|department/.test(cat) && len > 4; const d = big ? 1.9 : Math.min(.98, len - .05); if (len < d + 1.1) { const dd = Math.min(len, 1.6); const m = (x + y) / 2; add(w, { type: 'door', s0: m - dd / 2, s1: m + dd / 2, y0: 0, y1: Math.min(T1, 2.35), style: 'shop_glass', panes: [1, 1], shop: si, door: { leafs: dd > 1.25 ? 2 : 1, swing: 'in', main: false } }, .1); return; } const c = door !== undefined && door > x - .2 && door < y + .2 ? cl(door - d / 2, x, y - d) : R.bool(.5) && len > d + 2.6 ? x + (len - d) / 2 : R.bool(.5) ? x : y - d; const T: Tpl[] = []; if (c - x > .5) T.push(glass(x, c)); T.push({ type: 'door', s0: c - x > .5 ? c : x, s1: y - c - d > .5 ? c + d : y, y0: 0, y1: T1, style: 'shop_glass', panes: [1, 2], shop: si, door: { leafs: big ? 2 : 1, swing: big && R.bool(.6) ? 'slide' : 'in', main: false } }); if (y - c - d > .5) T.push(glass(c + d, y)); T.forEach(t => { let a = out.get(w); if (!a) out.set(w, a = []); a.push(t); }); busy[w].push([x - .1, y + .1]); }); }
  // what the photograph shows at street level: gf = wall | garage | shop | lobby | porch | parking (porch: compose.ts)
  const gf = String((rec as any).gf ?? ''), has = (f: (t: Tpl) => boolean) => [...out.values()].some(T => T.some(f)); if (gf === 'garage' && !has(t => t.type === 'garage')) { let k = !house && A > 260 ? 2 : 1; const swing = st.garage.style === 'swing' || st.garage.style === 'wood'; for (const i of W.map((_, i) => i).filter(i => W[i].cls === 'S' && !W[i].ring && W[i].len > 3).sort((a, b) => W[b].len - W[a].len)) for (const t of [.24, .76]) { if (!k) break; for (const w of [house ? Math.min(3.2, st.garage.w) : 3.6, 2.7, 2.35]) { const s = free(i, W[i].len * t, w, .25); if (s === null) continue; add(i, { type: 'garage', s0: s - w / 2, s1: s + w / 2, y0: 0, y1: Math.min(st.garage.h, top), style: st.garage.style, panes: [1, 1], door: { leafs: swing ? 2 : 1, swing: st.garage.style === 'roll' ? 'roll' : swing ? 'out' : 'slide', main: false } }, .22); k--; break; } } }
  if (gf === 'lobby') for (const [i, T] of out) { const d = T.find(t => t.door?.main && t.shop === undefined); if (!d || W[i].cls === 'P') continue; let lo = .3, hi = W[i].len - .3; for (const t of T) if (t !== d) { if (t.s1 <= d.s0 + .01) lo = Math.max(lo, t.s1 + .25); else hi = Math.min(hi, t.s0 - .25); } for (const [a, b] of [[Math.max(lo, d.s0 - 3.4), d.s0 - .05], [d.s1 + .05, Math.min(hi, d.s1 + 3.4)]]) if (b - a > .7) { T.push({ type: 'window', s0: a, s1: b, y0: .08, y1: Math.min(Math.max(d.y1, 2.35), top), style: 'fixed', panes: [Math.max(1, Math.round((b - a) / 1.25)), 1] }); busy[i].push([a - .1, b + .1]); } }
  const commercial = RETAIL.test(use) && use !== 'mixed' || use === 'gym' || use === 'cinema'; W.forEach((e, i) => { if (e.cls === 'P') return; if (e.cls === 'S' && commercial && e.len > 2.2) { shopFront(null, undefined, i, .4, e.len - .4, true); return; }
    // free stretches get ordinary ground-floor windows
    let iv: [number, number][] = [[0, e.len]]; for (const [a, b] of busy[i]) iv = iv.flatMap(([x, y]) => b <= x || a >= y ? [[x, y]] as [number, number][] : [[x, a], [b, y]] as [number, number][]).filter(([x, y]) => y - x > .8); if (n === 1 && /shed|kiosk/.test(use) && e.cls !== 'S') return; if (use === 'parking' || use === 'garage' && e.cls !== 'S') return; const zs = Z?.on(W as any, i, 0); if (zs) iv = iv.flatMap(([x, y]) => zs.map(([a, b]) => [Math.max(x, a), Math.min(y, b)] as [number, number]).filter(([a, b]) => b - a > .8)); iv.forEach(([x, y], k) => { const zk = zs ? zs.find(v => (x + y) / 2 <= v[1])?.[2] ?? -1 : -1, st1_ = zk < 0 ? st0 : Z!.st[zk].st, st = gf === 'wall' && e.cls === 'S' ? { ...st1_, motif: ['w-', '-w', '--w'] } : st1_; const L = y - x; if (L < 1.3 && e.cls !== 'S') return; if (gf === 'parking' && e.cls === 'S') { if (L > 2.6) for (const [a, b] of split(L, .2, 3.3, .42)) add(i, { type: 'passage', s0: x + a, s1: x + b, y0: 0, y1: Math.min(2.6, top), style: 'open', panes: [1, 1] }, .05); return; } const inner = busy[i].length > 0 && k > 0; void inner; const kind = house ? 'home' : /office|bank|gov/.test(use) ? 'office' : 'lobby'; const sub: FE = { ...e, a: [e.a[0] + e.ux * x, e.a[1] + e.uz * x], b: [e.a[0] + e.ux * y, e.a[1] + e.uz * y], len: L }; const T = layoutWall({ ...st, bal: { ...st.bal, cont: false } }, [sub, { ...sub, a: sub.b, b: [sub.b[0] - e.nx, sub.b[1] - e.nz], ux: -e.nx, uz: -e.nz, nx: e.ux, nz: e.uz, len: 1, cls: 'Y' }, { ...sub, ux: -e.ux, uz: -e.uz, nx: -e.nx, nz: -e.nz, cls: 'Y' }], 0, h, kind === 'lobby' ? 'home' : kind as any, 0, n, use, 0); for (const t of T) { t.s0 += x; t.s1 += x; t.bal = undefined; if (t.type === 'balcony_door') { if (e.cls === 'S' && !house) { t.type = 'window'; t.door = undefined; t.y0 = st.fam === 'glass' ? .3 : .9; t.y1 = Math.min(2.3, top); t.style = st.fam === 'glass' ? 'fixed' : 'slide'; } else if (e.cls === 'S') { t.type = 'window'; t.door = undefined; t.y0 = .6; } else { t.type = 'door'; t.style = 'patio_slide'; t.y0 = 0; } } else if (t.style === 'slide_rail') { t.style = 'slide'; if (e.cls === 'S') t.y0 = Math.max(t.y0, .55); } if (e.cls === 'S' && !house && st.fam === 'modern' && t.y0 < .85 && t.type === 'window') t.y0 = Math.min(.9, t.y1 - .5); add(i, t, .05); } }); });
  // back doors: one to every yard, patio or light well (= run of walls between street and neighbours), so that all open ground of a plot can be reached; houses behind others are entered from there
  if (use !== 'kiosk' && !(rec.lot?.back === false && house)) { const back = (i: number, w: number) => { const L = out.get(i) ?? [], c = cl(W[i].len * r.range(.25, .75), .2 + w / 2, W[i].len - .2 - w / 2); const keep = L.filter(t => t.s1 < c - w / 2 - .12 || t.s0 > c + w / 2 + .12); out.set(i, keep); keep.push({ type: 'door', s0: c - w / 2, s1: c + w / 2, y0: 0, y1: Math.min(2.08, top), style: st.fam === 'glass' ? 'glass_plain' : 'back', panes: [1, 1], door: { leafs: 1, swing: 'in', main: false } }); }; const door = (i: number) => (out.get(i) ?? []).some(t => t.type === 'door' || t.type === 'passage'), longest = (I: number[]) => I.sort((a, b) => W[b].len - W[a].len)[0];
    const first = longest(W.map((e, i) => i).filter(i => W[i].cls === 'Y' && W[i].len > 2.4 && !door(i))); if (first !== undefined) back(first, .9);
    const runs: number[][] = []; for (let k = 0; k <= Math.max(...W.map(e => e.ring)); k++) { const I = W.map((_, i) => i).filter(i => W[i].ring === k), open = (i: number) => W[i].cls === 'Y' || W[i].cls === 'A'; const s0 = I.findIndex(i => !open(i)); let run: number[] = []; for (let q = 0; q < I.length; q++) { const i = I[(q + Math.max(0, s0)) % I.length]; if (open(i)) run.push(i); else if (run.length) { runs.push(run); run = []; } } if (run.length) runs.push(run); }
    let more = 4; for (const run of runs.sort((a, b) => b.reduce((s, i) => s + W[i].len, 0) - a.reduce((s, i) => s + W[i].len, 0))) { if (!more || run.some(door)) continue; const own = (i: number) => { const e = W[i], m = 1.15; return !!rec.lot?.poly && pip((e.a[0] + e.b[0]) / 2 + e.nx * m + ox, (e.a[1] + e.b[1]) / 2 + e.nz * m + oz, [rec.lot.poly as Ring]); }; const i = longest(run.filter(i => W[i].cls === 'Y' && W[i].len > 1.3)) ?? longest(run.filter(i => W[i].len > 1.4 && own(i))); if (i === undefined) continue; back(i, W[i].len > 2 ? .9 : .8); more--; } }
  for (const L of out.values()) L.sort((a, b) => a.s0 - b.s0); return out; }

// ---------------------------------------------------------------- stairs, elevators, ducts
interface Size { w: number; d: number; /** lift shaft that goes with this stair */ lw?: number; ld?: number }
/** where the aerial photograph shows a stair hut or a lift room */ const hintsOf = (rec: any, ox: number, oz: number): P2[] => (Array.isArray(rec.roofx) ? rec.roofx : []).filter((q: any) => /^(hut|elevator|stairs)$/.test(q?.[0]) && isFinite(q[1]) && isFinite(q[2])).map((q: any) => [q[1] - ox, q[2] - oz] as P2);
/** shapes = different outlines from the ground up, lev[i] = outline of storey i. One block of stairs and lifts through all storeys where it fits; where the upper storeys are too small for it, the block serves the base and a further stair leads on from its last storey */
function placeCores(out: Core[], shapes: Ring[][], lev: number[], levels: Level[], st: StyleInst, use: string, n: number, top: number, A: number, entry: Plan['entry'], warnings: string[], hints: P2[] = [], ground?: Ring[], accessCore = false, routeCore = 0) { const house = /^(house|townhouse)$/.test(use) || A < 70 && n <= 4; const S: Size[] = house ? [{ w: 2.1, d: 3.9 }, { w: 2, d: 3.4 }, { w: 1.7, d: 3 }, { w: 1.7, d: 1.7 }, { w: 1.4, d: 1.4 }] : [{ w: 2.6, d: 5.2 }, { w: 2.5, d: 4.6 }, { w: 2.2, d: 4, lw: 1.8, ld: 1.9 }, { w: 2, d: 3.4, lw: 1.6, ld: 1.7 }, { w: 1.7, d: 3, lw: 1.45, ld: 1.55 }, { w: 1.7, d: 1.7, lw: 1.45, ld: 1.5 }, { w: 1.4, d: 1.4, lw: 1.35, ld: 1.4 }]; const lifts = n >= 5 ? n >= 16 && A > 420 ? 3 : n >= 9 && A > 200 || n >= 7 && A > 500 ? 2 : 1 : /hospital|mall|hotel/.test(use) && n >= 2 && A > 500 ? 1 : 0; const f = shapes[0][0]; const yaw0 = Math.PI / 2 - mainAngle(f); const cy = Math.cos(yaw0), sy = Math.sin(yaw0); // local axes for yaw0: x=(cy,-sy) z=(sy,cy)
  const LL = shapes.map(R => R.map(r => r.map(p => [p[0] * cy - p[1] * sy, p[0] * sy + p[1] * cy] as P2))); const W0 = levels[0].walls; const toL = (p: ArrayLike<number>): P2 => [p[0] * cy - p[1] * sy, p[0] * sy + p[1] * cy]; const party = W0.filter(w => w.cls === 'P' && w.len > 2).map(w => ({ a: toL(w.a), b: toL(w.b) })); const ew = W0[entry.wall], eo = ew?.openings[entry.opening]; const E: P2 = ew && eo ? toL([ew.a[0] + (ew.b[0] - ew.a[0]) * ((eo.s0 + eo.s1) / 2 / ew.len) - ew.n[0] * 1.1, ew.a[1] + (ew.b[1] - ew.a[1]) * ((eo.s0 + eo.s1) / 2 / ew.len) - ew.n[1] * 1.1]) : [0, 0]; const gates: P2[] = []; W0.forEach(w => w.openings.forEach(o => { if (o.type === 'garage' || o.type === 'door' || o.type === 'passage') { const m = (o.s0 + o.s1) / 2 / w.len, k = o.type === 'garage' ? 2.6 : .8; gates.push(toL([w.a[0] + (w.b[0] - w.a[0]) * m - w.n[0] * k, w.a[1] + (w.b[1] - w.a[1]) * m - w.n[1] * k])); } })); const wall = Math.max(st.thick, .2) + .06; const placed: { x0: number; z0: number; x1: number; z1: number; i0: number; i1: number }[] = []; const HN = hints.map(toL);
  const retailFront = levels[0].kind === 'retail' && W0.some(w => w.openings.some(o => o.shop !== undefined));
  /** search inside the storeys i0 … i1 */ const space = (i0: number, i1: number) => { const L = LL.filter((_, k) => { const a = lev.indexOf(k), b = lev.lastIndexOf(k); return a <= i1 && b >= i0; }); const lit = [...W0, ...levels[Math.max(0, i1)].walls].filter(w => w.cls === 'S' || w.cls === 'Y' && w.len > 2.5).map(w => ({ a: toL(w.a), b: toL(w.b), k: w.cls === 'S' ? 1 : .55 })); const T = LL[lev[i1]] ?? L[L.length - 1], bb = bbox(T[0]), cen: P2 = [(bb.x0 + bb.x1) / 2, (bb.z0 + bb.z1) / 2];
  // inside mask of all storeys together (summed area) → constant-time rectangle tests; survivors are verified exactly
  const cell = Math.max(.2, Math.max(bb.w, bb.d) / 150), gw = Math.ceil(bb.w / cell) + 1, gd = Math.ceil(bb.d / cell) + 1, sat = new Int32Array((gw + 1) * (gd + 1)); for (let j = 0; j < gd; j++) { const z = bb.z0 + (j + .5) * cell; const row = new Uint8Array(gw).fill(1); for (const R of L) { const xs: number[] = []; for (const q of R) for (let i = 0, m = q.length, p = m - 1; i < m; p = i++) { const a = q[i], b = q[p]; if ((a[1] > z) !== (b[1] > z)) xs.push((b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]); } xs.sort((a, b) => a - b); let i = 0; for (let k = 0; k <= xs.length; k += 2) { const x0 = k < xs.length ? xs[k] : 1e9, x1 = k + 1 < xs.length ? xs[k + 1] : 1e9; for (; i < gw; i++) { const x = bb.x0 + (i + .5) * cell; if (x >= x1) break; if (x < x0) row[i] = 0; } if (i >= gw) break; } } let acc = 0; for (let i = 0; i < gw; i++) { acc += row[i]; sat[(j + 1) * (gw + 1) + i + 1] = sat[j * (gw + 1) + i + 1] + acc; } }
  const solid = (x0: number, z0: number, x1: number, z1: number) => { const i0 = Math.max(0, Math.ceil((x0 - bb.x0) / cell - .5)), i1 = Math.min(gw, Math.floor((x1 - bb.x0) / cell + .5)), j0 = Math.max(0, Math.ceil((z0 - bb.z0) / cell - .5)), j1 = Math.min(gd, Math.floor((z1 - bb.z0) / cell + .5)); if (x0 < bb.x0 - .01 || z0 < bb.z0 - .01 || x1 > bb.x1 + .01 || z1 > bb.z1 + .01) return false; if (i1 <= i0 || j1 <= j0) return true; const W = gw + 1; return sat[j1 * W + i1] - sat[j0 * W + i1] - sat[j1 * W + i0] + sat[j0 * W + i0] === (i1 - i0) * (j1 - j0); };
  /** distance of an axis-aligned box to a wall, measured along the wall normal */ const boxTo = (s: { a: P2; b: P2 }, x: number, z: number, hw: number, hd: number) => { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz) || 1; return Math.max(0, distSeg(x, z, s.a, s.b) - (Math.abs(dz) * hw + Math.abs(dx) * hd) / l); };
  const edgeX: number[] = [], edgeZ: number[] = []; { const E2: [number, number, number][] = []; for (const r of T) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Math.abs(b[0] - a[0]) < .06 * l) E2.push([l, 0, (a[0] + b[0]) / 2]); else if (Math.abs(b[1] - a[1]) < .06 * l) E2.push([l, 1, (a[1] + b[1]) / 2]); } E2.sort((a, b) => b[0] - a[0]); for (const [, k, v] of E2) { const A2 = k ? edgeZ : edgeX; if (A2.length < 9 && !A2.some(q => Math.abs(q - v) < .15)) A2.push(v); } }
  const axisOf = (lo: number, hi: number, size: number, E3: number[], out2: number[]) => { const m = wall + size / 2 + .005; out2.length = 0; const put = (q: number) => { q = r3(q); if (q >= lo + m - .01 && q <= hi - m + .01 && !out2.includes(q)) out2.push(q); }; for (const e of E3) { put(e + m); put(e - m); } const st0 = Math.max(.5, (hi - lo) / 13); for (let q = lo + m; q <= hi - m + .001; q += st0) put(q); put((lo + hi) / 2); for (const h of HN) put(cl(h[E3 === edgeX ? 0 : 1], lo + m, hi - m)); return out2; };
  const find = (w: number, d: number, front: number, far: boolean): { x: number; z: number; k: number; s: number } | null => { const mine = placed.filter(q => q.i0 <= i1 && q.i1 >= i0); const cand: { x: number; z: number; k: number; s: number; b: number[] }[] = []; const X: number[] = [], Z: number[] = []; for (let k = 0; k < 4; k++) { const sw = k & 1, W = sw ? d : w, D = sw ? w : d, hw = W / 2, hd = D / 2; axisOf(bb.x0, bb.x1, W, edgeX, X); axisOf(bb.z0, bb.z1, D, edgeZ, Z); for (const x of X) for (const z of Z) { const bx0 = x - hw, bx1 = x + hw, bz0 = z - hd, bz1 = z + hd; let x0 = bx0 - wall, x1 = bx1 + wall, z0 = bz0 - wall, z1 = bz1 + wall; if (k === 0) z1 += front; else if (k === 1) x1 += front; else if (k === 2) z0 -= front; else x0 -= front; if (!solid(x0, z0, x1, z1)) continue; let ok = true; for (const q of mine) if (bx0 - 1.4 < q.x1 && bx1 + 1.4 > q.x0 && bz0 - 1.4 < q.z1 && bz1 + 1.4 > q.z0) { ok = false; break; } if (!ok) continue; if (!i0) for (const g of gates) if (g[0] > bx0 - .7 && g[0] < bx1 + .7 && g[1] > bz0 - .7 && g[1] < bz1 + .7) { ok = false; break; } if (!ok) continue; let s = 0, dl = 7; for (const q of lit) dl = Math.min(dl, boxTo(q, x, z, hw, hd) / q.k); s += dl * 1.1; let pp = 9; for (const q of party) pp = Math.min(pp, boxTo(q, x, z, hw, hd)); if (pp < .5) s += 2.6; else if (pp < 1.3) s -= 1.5; s -= Math.hypot(x - cen[0], z - cen[1]) * .12; const de = Math.hypot(x - E[0], z - E[1]); s -= Math.max(0, de - 9) * .05; if (de < 2) s -= 2; if (HN.length) { let m = 1e9; for (const h of HN) if (!mine.some(q => h[0] > q.x0 - .8 && h[0] < q.x1 + .8 && h[1] > q.z0 - .8 && h[1] < q.z1 + .8)) m = Math.min(m, Math.hypot(x - h[0], z - h[1])); if (m < 1e8) s += 14 / (1 + m * m * .5); } if (far && mine.length) { let m = 1e9; for (const q of mine) m = Math.min(m, Math.hypot(x - (q.x0 + q.x1) / 2, z - (q.z0 + q.z1) / 2)); s += Math.min(m, 40) * .35; } /* do not cut thin plates in two */ const fx = Math.max(bx0 - bb.x0, bb.x1 - bx1), fz = Math.max(bz0 - bb.z0, bb.z1 - bz1); if (Math.min(bb.w - W, bb.d - D) < 1.1 && fx < 1 && fz < 1) s -= 4;
    // A block spanning a narrow wing can sever it even in a very wide
    // building. If the doors face away from the main entrance, require a
    // continuous side passage, or try the next orientation / smaller core.
    if (!i0 && !mine.length) {
      const towards = sw ? (E[0] - x) * (k === 1 ? 1 : -1) : (E[1] - z) * (k === 0 ? 1 : -1);
      const width = wall + .9;
      const side = sw ? E[1] - z : E[0] - x;
      const half = sw ? hd : hw;
      const depth = sw ? hw : hd;
      const left = sw ? solid(x0, bz0 - width, x1, bz0) : solid(bx0 - width, z0, bx0, z1);
      const right = sw ? solid(x0, bz1, x1, bz1 + width) : solid(bx1, z0, bx1 + width, z1);
      if (gates.length === 1 && !left && !right && towards >= depth && Math.abs(side) > half + 1) {
        // In a U-shaped courtyard the entry may be on another wing. A full
        // width stair needs a continuous landing back towards that entrance.
        const lo = Math.min(0, side), hi = Math.max(0, side);
        const across = k === 0 ? solid(x + lo, bz1, x + hi, bz1 + width) :
          k === 1 ? solid(bx1, z + lo, bx1 + width, z + hi) :
          k === 2 ? solid(x + lo, bz0 - width, x + hi, bz0) :
          solid(bx0 - width, z + lo, bx0, z + hi);
        if (!across) continue;
      }
      if (towards < depth) {
        // On an L-shaped plate the strip on the far side of the core is
        // useful only when there is also space to cross behind the stairs.
        if (!left && !right) continue;
        if (side < -half && !left || side > half && !right || Math.abs(side) <= half && towards < -depth) {
          const rear = k === 0 ? solid(bx0, bz0 - width, bx1, bz0) :
            k === 1 ? solid(bx0 - width, bz0, bx0, bz1) :
            k === 2 ? solid(bx0, bz1, bx1, bz1 + width) : solid(bx1, bz0, bx1 + width, bz1);
          if (!rear) continue;
          s -= 5;
        }
      }
      // Ground-floor shops also need the area behind the stairs. Prefer a
      // narrower stair over a complete barrier between the shop and its door.
      if (!left && !right && retailFront) continue;
      // Stage 7b compares both room graphs before opting a particular
      // tower into the smaller core. Its side aisle must reach past the
      // rear corners too, so it cannot stop at a setback behind the lift.
      if (accessCore) {
        if (!left && !right && levels[0].kind === 'public') continue;
        const behind = k === 0 ? bz0 - bb.z0 : k === 1 ? bx0 - bb.x0 : k === 2 ? bb.z1 - bz1 : bb.x1 - bx1;
        if (use === 'apartments' && behind > 1.25) {
          const a = sw ? bx0 - (k === 1 ? 1 : 0) : bz0 - (k === 0 ? 1 : 0);
          const b = sw ? bx1 + (k === 3 ? 1 : 0) : bz1 + (k === 2 ? 1 : 0);
          const passL = left && (sw ? solid(a, bz0 - width, b, bz0) : solid(bx0 - width, a, bx0, b));
          const passR = right && (sw ? solid(a, bz1, b, bz1 + width) : solid(bx1, a, bx1 + width, b));
          if (!passL && !passR) continue;
        }
      }
    }
    // An irregular wing can be wider than the core yet have only one way
    // around it. Stage 7b checks the finished rooms before choosing an
    // alternative. The game evaluates just that placement preference.
    if (routeCore) {
      if (routeCore <= 3) {
        const g = wall + 1.15;
        const a = solid(bx0 - g, bz0, bx0, bz1), b = solid(bx1, bz0, bx1 + g, bz1);
        const c = solid(bx0, bz0 - g, bx1, bz0), e = solid(bx0, bz1, bx1, bz1 + g);
        const count = +a + +b + +c + +e;
        const full = solid(bx0 - g, bz0 - g, bx1 + g, bz1 + g);
        const clear = full || count >= 3 && (sw ? b && a : c && e);
        if (routeCore === 2 && count < 3 || routeCore === 3 && !full) continue;
        s += count * 5 + (clear ? 7 : 0) + (full ? 20 : 0);
      } else if (routeCore === 4) {
        const behind = k === 0 ? bz0 - bb.z0 : k === 1 ? bx0 - bb.x0 : k === 2 ? bb.z1 - bz1 : bb.x1 - bx1;
        s += behind < .6 ? 40 : -behind * 2;
      } else if (routeCore <= 6) {
        s += Math.hypot(x - cen[0], z - cen[1]) * (routeCore === 5 ? -2 : 2);
      } else {
        // Try the outer corners of stepped plates, facing into the building.
        const group = (routeCore - 7) & 3;
        const tx = group & 1 ? bb.x1 : bb.x0, tz = group & 2 ? bb.z1 : bb.z0;
        s -= Math.hypot(x - tx, z - tz) * 2;
        if (k === (routeCore < 11 ? (group & 1 ? 3 : 1) : (group & 2 ? 2 : 0))) s += 9;
      }
    }
     if (cand.length < 28 || s > cand[cand.length - 1].s) { let i = cand.length; while (i > 0 && cand[i - 1].s < s) i--; cand.splice(i, 0, { x, z, k, s, b: [x0, z0, x1, z1] }); if (cand.length > 28) cand.pop(); } } } for (const c of cand) {
    if (!i0 && ground && !pip(c.x * cy + c.z * sy, -c.x * sy + c.z * cy, ground)) continue;
    let ok = true; for (const R of L) if (!pip(c.x, c.z, R) || !boxClear(R, c.b[0] + .05, c.b[1] + .05, c.b[2] - .05, c.b[3] - .05)) { ok = false; break; } if (ok) return c; } return null; }; return find; };
  const commit = (b: { x: number; z: number; k: number }, w: number, d: number, stair: Size, nl: number, i0: number, i1: number) => { const last = i1 >= n - 1 ? top : i1; const yaw = yaw0 + b.k * Math.PI / 2; const lx = [Math.cos(yaw), -Math.sin(yaw)], lz = [Math.sin(yaw), Math.cos(yaw)]; const wx = b.x * cy + b.z * sy, wz = -b.x * sy + b.z * cy; const at = (u: number, v: number): [number, number] => [r3(wx + lx[0] * u + lz[0] * v), r3(wz + lx[1] * u + lz[1] * v)]; const y = Math.atan2(Math.sin(yaw), Math.cos(yaw)); let u = -w / 2 + stair.w / 2; const p = at(u, d / 2 - stair.d / 2); out.push({ kind: 'stairs', x: p[0], z: p[1], w: stair.w, d: stair.d, yaw: y, from: i0, to: last, id: out.length }); const lw = stair.lw ?? 1.9, ld = stair.ld ?? 2.1; u = -w / 2 + stair.w; for (let i = 0; i < nl; i++) { const q = at(u + lw * (i + .5), d / 2 - ld / 2); out.push({ kind: 'elevator', x: q[0], z: q[1], w: lw, d: ld, yaw: y, from: i0, to: i1, id: out.length }); } if (nl && d - ld > .7) { const q = at(u + lw * nl / 2, -d / 2 + (d - ld) / 2); out.push({ kind: 'shaft', x: q[0], z: q[1], w: r3(lw * nl), d: r3(d - ld), yaw: y, from: i0, to: i1, id: out.length }); } const sw = b.k & 1, W = sw ? d : w, D = sw ? w : d; placed.push({ x0: b.x - W / 2, x1: b.x + W / 2, z0: b.z - D / 2, z1: b.z + D / 2, i0, i1 }); };
  type Find = ReturnType<typeof space>; const block = (find: Find, i0: number, i1: number, most: number, least: number): boolean => { for (let nl = most; nl >= least; nl--) for (const s of S) { if (nl > 1 && s.d < 3) continue; const w = s.w + (s.lw ?? 1.9) * nl, d = Math.max(s.d, nl ? s.ld ?? 2.1 : 0); for (const front of [1.35, .95]) { const b = find(w, d, front, false); if (b) { commit(b, w, d, s, nl, i0, i1); if (nl < lifts && !i0) warnings.push(`elevators reduced to ${nl}`); return true; } } } return false; };
  /** nothing fits with clearances: spiral at the most interior point */ const spiral = (i0: number, i1: number) => { const sh = shapes.filter((_, k) => { const a = lev.indexOf(k), b = lev.lastIndexOf(k); return a <= i1 && b >= i0; }), R0 = shapes[lev[i1]] ?? sh[sh.length - 1]; const free = (x: number, z: number) => { const q = toL([x, z]); return !placed.some(b => b.i0 <= i1 && b.i1 >= i0 && q[0] > b.x0 - .9 && q[0] < b.x1 + .9 && q[1] > b.z0 - .9 && q[1] < b.z1 + .9); }; const gap = (x: number, z: number) => { if (!free(x, z)) return -1; let m = 1e9; for (const R of sh) { if (!pip(x, z, R)) return -1; m = Math.min(m, distRings(x, z, R)); } return m; }; let p: P2 = innerPoint(R0), d = gap(p[0], p[1]); const b = bbox(R0[0]); for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) { const x = b.x0 + b.w * i / 24, z = b.z0 + b.d * j / 24, q = gap(x, z); if (q > d) { d = q; p = [x, z]; } } if (d < 0 && i0) return false; let w = r3(cl((d - .1) * 1.4, .7, 1.7)), yaw = yaw0;
    // Tiny walk-ups have no room for the usual block. Reserve the entrance
    // strip as well as the winders, with the landing facing the available gap.
    if (!i0 && ew && eo) {
      const mid = (eo.s0 + eo.s1) / (2 * ew.len), dep = ew.thick + .52;
      const gate = toL([ew.a[0] + (ew.b[0] - ew.a[0]) * mid - ew.n[0] * dep,
        ew.a[1] + (ew.b[1] - ew.a[1]) * mid - ew.n[1] * dep]);
      let best = -Infinity;
      for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
        const x = b.x0 + b.w * i / 24, z = b.z0 + b.d * j / 24, rad = gap(x, z);
        if (rad < .55) continue;
        const q = toL([x, z]), dx = gate[0] - q[0], dz = gate[1] - q[1];
        const u = Math.abs(dx) > Math.abs(dz), dist = u ? Math.abs(dx) : Math.abs(dz);
        const size = Math.min(1.7, (rad - .1) * 1.4, 2 * (dist - .42));
        if (size < .83) continue;
        if (accessCore) {
          // On a tiny L-shaped annex the deepest point can face a wall.
          // Leave room both for a landing and for the walk to the door.
          const entrance = (length: number, side: number) => {
            const a = q[0] + (u ? Math.sign(dx) * length : side);
            const b = q[1] + (u ? side : Math.sign(dz) * length);
            return sh.every(R => pip(a * cy + b * sy, -a * sy + b * cy, R));
          };
          if (![size / 2 + .35, size / 2 + .85].every(d => [-.38, .38].every(t => entrance(d, t)))) continue;
        }
        const outside = toL([ew.a[0] + (ew.b[0] - ew.a[0]) * mid, ew.a[1] + (ew.b[1] - ew.a[1]) * mid]);
        const gapX = Math.max(Math.min(outside[0], gate[0]) - q[0], q[0] - Math.max(outside[0], gate[0]));
        const gapZ = Math.max(Math.min(outside[1], gate[1]) - q[1], q[1] - Math.max(outside[1], gate[1]));
        if (Math.max(gapX, gapZ) - size / 2 < .39) continue;
        // A tiny shop needs its sales floor between the entrance and the
        // stair. A spiral just inside the door would seal off the whole bay.
        const approach = retailFront ? Math.min(dist, 16) * .25 : -Math.abs(dist - size / 2 - .65) * .18;
        const score = size * 3 - Math.abs(u ? dz : dx) * .38 + approach;
        if (score <= best) continue;
        p = [x, z]; w = r3(size); yaw = yaw0 + (u ? Math.sign(dx) * Math.PI / 2 : dz > 0 ? 0 : Math.PI);
        best = score;
      }
    }
    out.push({ kind: 'stairs', x: r3(p[0]), z: r3(p[1]), w, d: w, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), from: i0, to: i1 >= n - 1 ? top : i1, id: out.length }); warnings.push('spiral stair without clearances'); return true; };
  const second = routeCore > 42 ? routeCore - 42 : 0;
  if (second) routeCore = 0;
  // The next two sets use the existing compact U stairs with the same
  // placement preferences. The offline selector rejects a lost lift or
  // any replacement of a regular stair by a tight spiral.
  if (routeCore > 14) {
    const maxWidth = routeCore > 28 ? 1.7 : 2;
    S.splice(0, S.findIndex(q => q.w <= maxWidth));
    routeCore = (routeCore - 1) % 14 + 1;
  }
  const all = space(0, n - 1); let base = n - 1, find: Find = all; const cuts: number[] = []; for (let i = n - 1; i > 0; i--) if (lev[i] !== lev[i - 1]) cuts.push(i);
  // Splitting below storey 1 would create a staircase from 0 to 0 in the lobby.
  /** block for the storeys below a setback and a stair of their own for the storeys above it; the smaller upper part chooses first */ const split = (least: number, from: number) => { for (const m of cuts) { if (m <= 1 || m < from) continue; const lower = space(0, m - 1), upper = space(m - 1, n - 1), w0 = warnings.length; const A1 = () => block(lower, 0, m - 1, lifts, least), B1 = () => block(upper, m - 1, n - 1, 0, 0), C1 = () => spiral(m - 1, n - 1); for (const [p, q] of [[B1, A1], [A1, B1], [A1, C1]]) { if (p() && q()) { base = m - 1; find = lower; out.sort((a, b) => a.from - b.from).forEach((c, i) => { c.id = i; }); return true; } out.length = placed.length = 0; warnings.length = w0; } } return false; };
  if (!(lifts && block(all, 0, n - 1, lifts, 1)) && !(lifts && split(1, Math.max(4, Math.ceil(n * .4)))) && !block(all, 0, n - 1, 0, 0) && !split(0, 1)) { spiral(0, n - 1); return; }
  const extra = house ? 0 : Math.min(3, Math.floor((A - 500) / 1000) + (n >= 8 && A > 600 ? 1 : 0)); for (let i = 0; i < extra; i++) { const s = S[0], b = find(s.w, s.d, 1.35, true); if (!b) break; commit(b, s.w, s.d, s, 0, 0, base); }
  // Where two wings meet at a pinch point, a second stair may be the
  // only way into the upper wing. Always begin at street level and use
  // the normal shaft, opening, stair mesh and landing collision.
  if (second && base >= 1) {
    const last = second > 14 ? 1 : base;
    const locate = last === base ? find : space(0, last);
    routeCore = (second - 1) % 14 + 1;
    for (const s of [{ w: 2, d: 3.4 }, { w: 1.7, d: 3 }]) {
      const b = locate(s.w, s.d, 1.15, true);
      if (!b) continue;
      commit(b, s.w, s.d, s, 0, 0, last);
      break;
    }
  }
}
/** The space behind a lift bank is an unoccupied service void. Keep a
 * shutter on its retail bay, or put a terrace door beside the landing.
 * Preserve the opening id used by the shop and damage systems. */
function clearServiceDoor(c: Core, cores: Core[], level: number, w: ExtWall,
    ux: number, uz: number, lo: number, hi: number, decks: { i: number; g: Ring[]; pitch?: boolean }[]) {
  const nx = Math.sin(c.yaw), nz = Math.cos(c.yaw), along = ux * nx + uz * nz;
  if (Math.abs(along) < .985) return;
  for (const o of w.openings) {
    if (!o.door || o.door.main || o.balcony) continue;
    const mid = (o.s0 + o.s1) / 2;
    if (mid < lo || mid > hi) continue;
    if (!level && o.type === 'shopfront' && o.style === 'shop_roll') {
      // Leave a half partition at the back of the shaft and space for
      // the return wall at the narrow end of a skew retail bay.
      const free = along < 0 ? o.s1 - hi : lo - o.s0;
      if (free < 1.02) continue;
      const end = Math.min(.18, free - 1.02);
      o.s0 = r3(along < 0 ? hi + .12 : o.s0 + end);
      o.s1 = r3(along < 0 ? o.s1 - end : lo - .12);
    } else if (level && o.type === 'balcony_door' && w.openings.length === 1) {
      const lift = cores.find(q => q.kind === 'elevator' && q.from <= level && q.to >= level &&
        Math.abs(q.yaw - c.yaw) < .01 && Math.abs((q.x - c.x) * nx + (q.z - c.z) * nz - (c.d + q.d) / 2) < .02 &&
        Math.abs((q.x - c.x) * nz - (q.z - c.z) * nx) < c.w / 2);
      if (!lift) continue;
      const s = (lift.x - w.a[0]) * ux + (lift.z - w.a[1]) * uz + along * (lift.d / 2 + .64);
      if (s < .75 || s > w.len - .75) continue;
      const on = (g: Ring[], x: number, d: number) =>
        pip(w.a[0] + ux * x + w.n[0] * d, w.a[1] + uz * x + w.n[1] * d, g);
      if (!decks.some(t => t.i === level && !t.pitch && on(t.g, mid, .5) &&
          [s - .48, s, s + .48].every(x => on(t.g, x, .1) && on(t.g, x, .92)))) continue;
      // Two hinged leaves give a full opening in a metre-wide landing.
      o.s0 = r3(s - .45); o.s1 = r3(s + .45);
      o.style = 'french'; o.panes = [2, 1]; o.door = { leafs: 2, swing: 'out', main: false };
    }
  }
}
/** a shaft standing against a wall blinds the windows behind it */
function dropBlocked(levels: Level[], cores: Core[], entry: Plan['entry'], decks: { i: number; g: Ring[]; pitch?: boolean }[]) { for (const c of cores) { const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw); const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [c.x + cs * u * c.w / 2 + sn * v * c.d / 2, c.z - sn * u * c.w / 2 + cs * v * c.d / 2]); for (const L of levels) { if (L.index < c.from || L.index > c.to || L.kind === 'roof') continue; for (const [wi, w] of L.walls.entries()) { if (!w.openings.length) continue; const ux = (w.b[0] - w.a[0]) / w.len, uz = (w.b[1] - w.a[1]) / w.len; let near = 1e9, s0 = 1e9, s1 = -1e9; for (const p of pts) { const s = (p[0] - w.a[0]) * ux + (p[1] - w.a[1]) * uz, d = -((p[0] - w.a[0]) * w.n[0] + (p[1] - w.a[1]) * w.n[1]); near = Math.min(near, d); s0 = Math.min(s0, s); s1 = Math.max(s1, s); } 
    if (c.kind === 'shaft' && near >= -.2 && near <= w.thick + .6)
      clearServiceDoor(c, cores, L.index, w, ux, uz, s0, s1, decks);
    if (near < -.2 || near > .75) continue; const eo = L.index === entry.level && wi === entry.wall ? w.openings[entry.opening] : null; const keep: Opening[] = []; for (const o of w.openings) { if (o === eo || o.type === 'garage' || o.type === 'shopfront' || o.type === 'door' && o.shop !== undefined || o.s1 < s0 - .02 || o.s0 > s1 + .02) { keep.push(o); continue; } if (c.kind === 'stairs' && o.type === 'window' && o.s0 > s0 + .1 && o.s1 < s1 - .1) { const m = (o.s0 + o.s1) / 2, h = Math.min(1.1, o.y1 - o.y0), y1 = Math.max(o.y1, 1.6); keep.push({ ...o, s0: r3(m - Math.min(.45, (o.s1 - o.s0) / 2)), s1: r3(m + Math.min(.45, (o.s1 - o.s0) / 2)), y0: r3(y1 - h), y1, style: 'stair', panes: [1, 1], curtain: 0 }); } } if (keep.length !== w.openings.length || keep.some((o, i) => o !== w.openings[i])) { w.openings = keep; if (eo) entry.opening = keep.indexOf(eo); } } } } }
/** distance from the outer wall face to the outer and inner side of the window/door frame (metres) */
export function frameDepth(w: ExtWall, o: Opening): [number, number] { const t = w.thick, rv = (w as any).rv ?? .1; if (o.style === 'curtain') return [.02, Math.min(.14, t * .7)]; const fr = o.type === 'door' || o.type === 'garage' ? .08 : o.type === 'shopfront' ? .07 : .06; let a = o.type === 'shopfront' || o.type === 'door' && o.shop !== undefined ? Math.max(rv, .12) : o.type === 'door' ? Math.max(rv, .1) : rv; a = Math.min(a, Math.max(.02, t * .8 - fr)); return [a, a + fr]; }
/** world-space helper: point on a wall */
export const wallPoint = (p: Plan, w: ExtWall, s: number, y: number, out = 0): [number, number, number] => [p.origin[0] + w.a[0] + (w.b[0] - w.a[0]) / w.len * s + w.n[0] * out, p.origin[1] + y, p.origin[2] + w.a[1] + (w.b[1] - w.a[1]) / w.len * s + w.n[1] * out];
