// Which rooms can be seen: flat view wedges that are cut down by every door, pane, counter and window they pass. Stairwells and light wells hand the wedge on to the storeys above and below.
import type { LevelRT, RoomRT } from './runtime'; import type { DoorRT } from './doors'; import type { Renderer } from '../../gfx/renderer';
export interface Portal { to: number; /** world, relative to nothing */ ax: number; az: number; bx: number; bz: number; /** id of the door that has to be open, −1 always free */ door: number; glass: boolean }
/** opening in the façade */ export interface Front { room: number; ax: number; az: number; bx: number; bz: number; nx: number; nz: number; mn: number[]; mx: number[]; oid: number; door: number; glass: boolean; size: number }
export interface Graph { P: Portal[][]; F: Front[]; doors: Map<number, DoorRT> }
/** edges of the wedge, relative to the camera; full = all round */ interface Wedge { full: boolean; x0: number; z0: number; x1: number; z1: number }
export function graphOf(L: LevelRT): Graph { const o = L.o; const P: Portal[][] = o.rooms.map(() => []); const F: Front[] = []; const two = (a: number, b: number, p: number[], q: number[], door: number, glass: boolean) => { if (a < 0 || b < 0 || a === b) return; P[a]?.push({ to: b, ax: p[0], az: p[2], bx: q[0], bz: q[2], door, glass }); P[b]?.push({ to: a, ax: p[0], az: p[2], bx: q[0], bz: q[2], door, glass }); };
  const front = (room: number, a: number[], b: number[], n: number[], y0: number, y1: number, oid: number, door: number, glass: boolean) => { const nx = -(n[0] * o.f.c + n[1] * o.f.s), nz = -(-n[0] * o.f.s + n[1] * o.f.c); const y = L.origin[1]; const mn = [Math.min(a[0], b[0]) - .05, y + y0, Math.min(a[2], b[2]) - .05], mx = [Math.max(a[0], b[0]) + .05, y + y1, Math.max(a[2], b[2]) + .05]; F.push({ room, ax: a[0], az: a[2], bx: b[0], bz: b[2], nx, nz, mn, mx, oid, door, glass, size: Math.hypot(b[0] - a[0], b[2] - a[2]) * (y1 - y0) }); };
  for (const d of o.doors) { const w = d.w / 2; const a = d.ax === 0 ? L.w(d.pos, 0, d.c - w) : L.w(d.c - w, 0, d.pos), b = d.ax === 0 ? L.w(d.pos, 0, d.c + w) : L.w(d.c + w, 0, d.pos); const free = d.kind === 'open' || d.kind === 'arch'; if (d.oid >= 0) { const r = d.a >= 0 ? d.a : d.b; if (r < 0) continue; const n = d.ax === 0 ? [d.a >= 0 ? -1 : 1, 0] : [0, d.a >= 0 ? -1 : 1]; front(r, a, b, n, 0, d.h, d.oid, d.id, d.glass); } else two(d.a, d.b, a, b, free ? -1 : d.id, d.glass); }
  for (const w of o.walls) if (w.kind === 'glass' || w.kind === 'low') two(w.a, w.b, w.ax === 0 ? L.w(w.pos, 0, w.from) : L.w(w.from, 0, w.pos), w.ax === 0 ? L.w(w.pos, 0, w.to) : L.w(w.to, 0, w.pos), -1, w.kind === 'glass');
  for (const w of o.wins) { if (w.room < 0) continue; const a = L.w(w.a[0], 0, w.a[1]), b = L.w(w.b[0], 0, w.b[1]); if (w.wall >= 0) { if (w.kind === 'door' || w.kind === 'garage') continue; front(w.room, a, b, w.n, w.y0, w.y1, w.oid, -1, true); } else if (w.well >= 0) two(w.room, w.well, a, b, -1, true); }
  return { P, F, doors: new Map() }; }
export class Vis { private n = 0; private cx = 0; private cz = 0; private now = 0; private seen: (Wedge & { L: LevelRT; r: number })[] = []; /** opening to the street in view */ out = false; stat = { rooms: 0, visits: 0 };
  constructor(private levels: Map<string, LevelRT>) { }
  private g(L: LevelRT): Graph { const l = L as any; if (!l.graph) l.graph = graphOf(L); return l.graph; }
  private door(L: LevelRT, id: number): DoorRT | undefined { const m = this.g(L).doors; let d = m.get(id); if (!d) { d = L.doors.find(q => q.d.id === id); if (d) m.set(id, d); } return d; }
  private mark(L: LevelRT, id: number): RoomRT | undefined { const r = L.byId.get(id); if (r) r.seen = this.now; return r; }
  private visit(L: LevelRT, id: number, W: Wedge, depth: number) {
    if (this.n++ > 420) return; for (const q of this.seen) if (q.L === L && q.r === id && (q.full || !W.full && side(q.x0, q.z0, W.x0, W.z0) >= -1e-6 && side(W.x1, W.z1, q.x1, q.z1) >= -1e-6 && side(q.x0, q.z0, W.x1, W.z1) >= 0)) return; this.seen.push({ L, r: id, ...W }); this.mark(L, id); if (depth <= 0) return;
    const G = this.g(L), room = L.o.rooms[id]; if (!room) return;
    if (room.stairs || room.outdoor) for (const s of [1, -1]) { const N = this.levels.get(L.o.id + '/' + (L.o.li + s)); if (!N) continue; const c = room.clear[0]; if (!c) continue; let t = -1; if (room.stairs) { t = N.o.rooms.findIndex(r => r.stairs && r.core === room.core); if (t < 0) t = N.roomAt((c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2); } else t = N.roomAt((c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2); if (t >= 0 && (N.o.rooms[t].stairs || N.o.rooms[t].outdoor)) this.visit(N, t, W, depth - 1); }
    for (const p of G.P[id]) { if (p.door >= 0 && !p.glass) { const d = this.door(L, p.door); if (d) { if (d.open < .015 && !d.moving) continue; } else { /* no leaf: broken out, or the rooms are still being put up */ const a = L.byId.get(id), b = L.byId.get(p.to); if (!a?.part.ready || !b?.part.ready) continue; } } const V = this.cut(W, p.ax, p.az, p.bx, p.bz); if (V) this.visit(L, p.to, V, depth - 1); }
    if (!this.out) for (const f of G.F) if (f.room === id && (f.glass || (this.door(L, f.door)?.open ?? 1) > .01) && this.cut(W, f.ax, f.az, f.bx, f.bz)) { this.out = true; break; } }
  /** rest of the wedge behind an opening */
  private cut(W: Wedge, ax: number, az: number, bx: number, bz: number): Wedge | null { ax -= this.cx; az -= this.cz; bx -= this.cx; bz -= this.cz; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9; let t = -(ax * dx + az * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = ax + dx * t, qz = az + dz * t; if (qx * qx + qz * qz < .3) return W; /* standing in it */
    if (!W.full) { for (let k = 0; k < 2; k++) { const f = (x: number, z: number) => k ? side(x, z, W.x1, W.z1) : side(W.x0, W.z0, x, z); const a = f(ax, az), b = f(bx, bz); if (a < 0 && b < 0) return null; if (a < 0) { const s = a / (a - b); ax += (bx - ax) * s; az += (bz - az) * s; } else if (b < 0) { const s = b / (b - a); bx += (ax - bx) * s; bz += (az - bz) * s; } } if (ax * (W.x0 + W.x1) + az * (W.z0 + W.z1) < 0 && bx * (W.x0 + W.x1) + bz * (W.z0 + W.z1) < 0) return null; }
    const s = side(ax, az, bx, bz); if (Math.abs(s) < 1e-4 * Math.sqrt((ax * ax + az * az) * (bx * bx + bz * bz))) return null; return s > 0 ? { full: false, x0: ax, z0: az, x1: bx, z1: bz } : { full: false, x0: bx, z0: bz, x1: ax, z1: az }; }
  /** visits meshed rooms near a world point, falling back to the nearest meshed room on the storey */
  private visitNear(L: LevelRT, px: number, pz: number, W: Wedge, pad: number, depth: number): boolean {
    const g = L.uv(px, pz);
    let hit = false;
    let best: RoomRT | null = null, bestD2 = Infinity;
    for (const r of L.rooms) {
      if (!r.chunk) continue;
      const b = r.o.bb;
      const du = g[0] < b.u0 ? b.u0 - g[0] : g[0] > b.u1 ? g[0] - b.u1 : 0;
      const dv = g[1] < b.v0 ? b.v0 - g[1] : g[1] > b.v1 ? g[1] - b.v1 : 0;
      const d2 = du * du + dv * dv;
      if (d2 < bestD2) { bestD2 = d2; best = r; }
      if (du <= pad && dv <= pad) {
        this.visit(L, r.id, W, depth);
        hit = true;
      }
    }
    if (!hit && best) { this.visit(L, best.id, W, depth); hit = true; }
    return hit;
  }
  /** marks what the camera sees this frame; `also` keeps the player's room visible if the camera clips into a wall or shaft */
  run(gfx: Renderer, view: { pos: ArrayLike<number>; fwd: ArrayLike<number>; fov: number }, aspect: number, home: { L: LevelRT; room: number } | null, now: number, also?: { L: LevelRT; room: number; pos?: ArrayLike<number> } | null) { this.now = now; this.n = 0; this.seen.length = 0; this.out = !home; this.cx = view.pos[0]; this.cz = view.pos[2]; const fx = view.fwd[0], fy = view.fwd[1], fz = view.fwd[2], h = Math.hypot(fx, fz); const t = Math.tan(view.fov / 2); const ha = Math.atan(t * aspect / Math.max(.1, h - Math.abs(fy) * t)) + .12; const full = h - Math.abs(fy) * t < .25 || ha > 1.45; const a = Math.atan2(fx, fz); /* side(e0,e1) > 0 goes from +x to +z */ const e = (q: number) => [Math.sin(a + q), Math.cos(a + q)]; const p = e(ha), q = e(-ha); const W: Wedge = full ? { full: true, x0: 0, z0: 0, x1: 0, z1: 0 } : { full: false, x0: p[0], z0: p[1], x1: q[0], z1: q[1] };
    if (home) {
      const hrt = home.room >= 0 ? home.L.byId.get(home.room) : undefined;
      const lift = home.room >= 0 && home.L.o.rooms[home.room]?.type === 'elevator';
      if (home.room >= 0 && (hrt?.chunk || lift)) {
        this.visit(home.L, home.room, W, 14);
      } else {
        /* camera inside a wall, unmeshed shaft, or unmounted room: fall back to the nearest drawn room */
        const hit = this.visitNear(home.L, this.cx, this.cz, W, 3.5, 8);
        if (!hit) this.out = true;
      }
      if (home.L.o.rooms[home.room]?.outdoor) this.out = true;
    }
    if (also && (also.L !== home?.L || also.room !== home?.room)) {
      const art = also.room >= 0 ? also.L.byId.get(also.room) : undefined;
      if (also.room >= 0 && art?.chunk) this.visit(also.L, also.room, W, 6);
      else if (also.pos) this.visitNear(also.L, also.pos[0], also.pos[2], W, 3.5, 5);
    }
    if (this.out) for (const L of this.levels.values()) { if (!L.taken || L.dead) continue; if (!gfx.visible(L.mn as any, L.mx as any)) continue; const G = this.g(L); for (const f of G.F) { const dx = this.cx - (f.ax + f.bx) / 2, dz = this.cz - (f.az + f.bz) / 2; if (dx * f.nx + dz * f.nz < -.02) continue; const r = L.byId.get(f.room); if (!r) continue; if (!f.glass) { const d = this.door(L, f.door); if (d ? d.open < .015 && !d.moving : !r.part.ready) continue; } const near = dx * dx + dz * dz; if (near > 9 && !gfx.visible(f.mn as any, f.mx as any)) continue; const V = this.cut(W, f.ax, f.az, f.bx, f.bz); if (V) this.visit(L, f.room, V, near < 500 ? 3 : near < 1800 ? 2 : 1); else if (near < 4) this.mark(L, f.room); } }
    let k = 0; for (const L of this.levels.values()) { if (L.dead) continue; for (const r of L.rooms) { const on = now - r.seen < .3; if (on) k++; L.show(r, on); } for (const d of L.doors) { const v = (L.byId.get(d.roomA)?.vis ?? false) || (L.byId.get(d.roomB)?.vis ?? false); d.show(d.exterior ? L.taken && (v || this.out) : v); } } this.stat.rooms = k; this.stat.visits = this.n; } }
const side = (ax: number, az: number, bx: number, bz: number) => ax * bz - az * bx;
