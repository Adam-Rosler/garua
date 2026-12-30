// A room as the builders see it: wall faces with their openings, height, finishes. Shared by shell, bake and furnishing.
import { type P2, type Rect, bound, area, clipRect, pointIn, segIn } from './geo'; import type { FWall, LC, Win } from './lc'; import type { Door, Face, IWall, Layout, Room, Unit } from './types'; import { skinOf, type Skin } from './styles'; import { base, isShop, rtype } from './rooms'; import { frameDepth } from '../buildings/plan';
/** opening in a wall face; s from the left end seen from inside. rd = depth of the reveal that belongs to this room */
export interface Op { s0: number; s1: number; y0: number; y1: number; kind: 'door' | 'pass' | 'win' | 'ext' | 'well' | 'lift'; door?: Door; win?: Win; rd: number; /** opening of the frame/leaf without lining */ c0: number; c1: number; ch: number }
export interface FaceG { f: Face; i: number; a: P2; b: P2; L: number; d: P2; n: P2; /** model yaw that looks into the room */ yaw: number; ops: Op[]; iw: IWall | null; ew: FWall | null; t: number; /** interior corner (90° into the room) at a / b */ cc0: boolean; cc1: boolean; nb: number; /** low parapet or glass partition height; H otherwise */ h: number; accent: boolean }
export interface RoomG { room: Room; id: number; H: number; skin: Skin; faces: FaceG[]; bb: Rect; area: number; clear: Rect[]; D: P2[]; unit: Unit | null; outdoor: boolean; inside(u: number, v: number, e?: number): boolean }
export const JAMB = .035, HEAD = .035; const framed = (k: Door['kind']) => k !== 'open' && k !== 'arch' && k !== 'elevator' && k !== 'curtain';
export const isStairs = (r: Room) => r.core >= 0 && (base(r.type) === 'stairs' || r.type === 'roofstair'); export const isLift = (r: Room) => base(r.type) === 'elevator';
export function roomGeo(L: Layout, lc: LC): RoomG[] {
  const lv = lc.lv, look = lc.plan.look?.interior ?? 'modern'; const out: RoomG[] = [];
  for (const room of L.rooms) { const unit = L.units[room.unit] ?? null; const skin = skinOf(L, room, unit, look); const b = base(room.type); let top = 0; for (const w of room.wins) top = Math.max(top, w.y1 + (w.kind === 'garage' ? .02 : .05)); for (const d of room.doors) top = Math.max(top, L.doors[d].h + .12); let H = L.clear; const shop = isShop(room.type), fit = Math.max(2.65, Math.min(3.9, 2.5 + Math.sqrt(room.area) * .085)); if (skin.drop) H = Math.max(Math.min(H, 2.45), Math.min(H - skin.drop, shop ? fit : 9), top); else if (shop && H > fit + .25 && skin.ceil.m !== 'ceiling_concrete' && !(skin.ceil.m === 'wall_paint' && (skin.ceil.t?.[0] ?? 1) < .3) && (L.seed + room.id * 7) % 5) H = Math.max(fit, top); else if (/^(bath|halfbath|hall|closet|service_bath|wc|wc_m|wc_f)$/.test(b) && H > 2.9) H = Math.max(2.5, top); H = Math.min(H, L.clear); if (isStairs(room) && !L.high) H = L.clear; if (room.type === 'roofstair') H = 2.3; const outdoor = b === 'well' || b === 'patio' && L.clear > 0;
    const rects = room.clear, bb = room.bb; const inside = (u: number, v: number, e = 0) => { let ok = false; for (const r of rects) if (u > r.u0 - 1e-4 && u < r.u1 + 1e-4 && v > r.v0 - 1e-4 && v < r.v1 + 1e-4) { ok = true; break; } if (!ok) return false; if (!pointIn(L.D.pts, u, v)) return false; if (e > 0) return inside(u - e, v) && inside(u + e, v) && inside(u, v - e) && inside(u, v + e); return true; };
    const G: RoomG = { room, id: room.id, H, skin, faces: [], bb, area: room.area, clear: rects, D: L.D.pts, unit, outdoor, inside };
    for (const f of room.faces) { const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); if (l < .01) continue; const d: P2 = [(f.b[0] - f.a[0]) / l, (f.b[1] - f.a[1]) / l], n: P2 = [-d[1], d[0]]; const iw = f.wall >= 0 && f.wall < 32767 ? L.walls[f.wall] : null, ew = f.wall < 0 ? lc.walls[-1 - f.wall] ?? null : null; const nb = iw ? (iw.a === room.id ? iw.b : iw.a) : -1; G.faces.push({ f, i: G.faces.length, a: f.a, b: f.b, L: l, d, n, yaw: Math.atan2(n[0], n[1]), ops: [], iw, ew, t: iw ? iw.t : ew ? ew.t : .1, cc0: false, cc1: false, nb, h: iw?.kind === 'low' ? 1.08 : H, accent: false }); }
    for (const F of G.faces) for (const Q of G.faces) { if (Q === F) continue; if (Math.hypot(F.b[0] - Q.a[0], F.b[1] - Q.a[1]) < .02 && F.d[0] * Q.d[1] - F.d[1] * Q.d[0] > .3) { F.cc1 = true; Q.cc0 = true; } }
    for (const F of G.faces) { const s0 = F.f.s0, dir = Math.sign(F.f.s1 - s0) || 1; const at = (x: number) => (x - s0) * dir; const add = (lo: number, hi: number, o: Omit<Op, 's0' | 's1' | 'c0' | 'c1'> & { c?: P2 }) => { const a = Math.max(0, Math.min(lo, hi)), e = Math.min(F.L, Math.max(lo, hi)); if (e - a < .05) return; F.ops.push({ ...o, s0: a, s1: e, y1: Math.min(o.y1, H), c0: o.c ? Math.max(a, o.c[0]) : a, c1: o.c ? Math.min(e, o.c[1]) : e }); };
      if (F.iw) { for (const di of room.doors) { const d = L.doors[di]; if (d.wall !== F.iw.i) continue; const c = at(d.c); if (c < -.05 || c > F.L + .05) continue; if (d.kind === 'elevator') add(c - .58, c + .58, { kind: 'lift', door: d, y0: 0, y1: 2.29, rd: F.t / 2, ch: 2.1, c: [c - d.w / 2, c + d.w / 2] }); else { const j = framed(d.kind) ? JAMB : 0; add(c - d.w / 2 - j, c + d.w / 2 + j, { kind: j ? 'door' : 'pass', door: d, y0: 0, y1: d.h + (j ? HEAD : 0), rd: F.t / 2, ch: d.h, c: [c - d.w / 2, c + d.w / 2] }); } } for (const w of L.wins) if (w.iw === F.iw.i) { const a = at(w.s0), e = at(w.s1); add(a, e, { kind: 'well', win: w, y0: w.y0, y1: w.y1, rd: F.t / 2, ch: w.y1 }); } }
      else if (F.ew) { const pw = lv.walls[F.ew.i]; for (const w of L.wins) { if (w.wall !== F.ew.i || w.well !== undefined) continue; const a = at(w.s0), e = at(w.s1); if (Math.max(a, e) < .03 || Math.min(a, e) > F.L - .03) continue; const [, inn] = frameDepth(pw, w.o); add(a, e, { kind: 'ext', win: w, door: L.doors.find(d => d.win === w), y0: Math.max(0, w.y0), y1: w.y1, rd: Math.max(0, F.ew.t - inn), ch: w.y1 }); } }
      F.ops.sort((x, y) => x.s0 - y.s0); }
    if (room.type === 'roofstair') {
      // A clipped roof can give the stair room an unrelated, much longer
      // facade segment. Centre the opening on the actual stair hut instead.
      const core = lc.cores[room.core], side = core.door, box = core.r;
      const out: P2 = side === 0 ? [-1, 0] : side === 1 ? [1, 0] : side === 2 ? [0, -1] : [0, 1];
      const u = side === 0 ? box.u0 : side === 1 ? box.u1 : (box.u0 + box.u1) / 2;
      const v = side === 2 ? box.v0 : side === 3 ? box.v1 : (box.v0 + box.v1) / 2;
      let face: FaceG | undefined, distance = Infinity, middle = 0;
      for (const f of G.faces) {
        if (f.L < .95 || f.n[0] * out[0] + f.n[1] * out[1] >= -.9) continue;
        const x = u - f.a[0], z = v - f.a[1];
        const s = Math.max(.45, Math.min(f.L - .45, x * f.d[0] + z * f.d[1]));
        const d = (x - s * f.d[0]) ** 2 + (z - s * f.d[1]) ** 2;
        if (d < distance) { face = f; distance = d; middle = s; }
      }
      if (face) face.ops = [{ s0: middle - .45, s1: middle + .45, y0: 0, y1: 2.05, kind: 'ext',
        rd: face.t / 2 + .15, c0: middle - .45, c1: middle + .45, ch: 2.05 }];
    }
    if (skin.accent) { let best: FaceG | null = null, bs = 0; for (const F of G.faces) { if (F.L < 1.8 || F.h < H) continue; let o = 0; for (const p of F.ops) o += p.s1 - p.s0; const s = F.L - o * 1.6 + (F.ew ? -.8 : 0); if (s > bs) { bs = s; best = F; } } if (best) for (const F of G.faces) if (F.d[0] * best.d[0] + F.d[1] * best.d[1] > .99 && Math.abs((F.a[0] - best.a[0]) * best.n[0] + (F.a[1] - best.a[1]) * best.n[1]) < .02) F.accent = true; }
    out.push(G); }
  return out; }
/** polygon pieces of the floor: disjoint clear rectangles clipped to the inner outline */
export const floorPolys = (g: RoomG): P2[][] => g.clear.map(r => clipRect(g.D, r)).filter(p => p.length > 2 && Math.abs(area(p)) > 1e-4);
export { bound, segIn }; export const isShopRoom = (g: RoomG) => isShop(g.room.type); export const famOf = (g: RoomG) => rtype(g.room.type).fam;
export const atFace = (F: FaceG, s: number, out = 0): P2 => [F.a[0] + F.d[0] * s + F.n[0] * out, F.a[1] + F.d[1] * s + F.n[1] * out];
