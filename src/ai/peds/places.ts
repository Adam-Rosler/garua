// Fixed things around people: free seats and standing places, posts and trees to walk around, cars, queues. Everything is looked up lazily per small cell.
import type { Ctx } from '../../core/types'; import type { Agent } from './agent'; import type { City } from './city'; import { SP } from './city'; import type { Mover } from './sim'; import type { Rng } from '../../core/rng';
export interface Seat { i: number; x: number; y: number; z: number; yaw: number; /** height of the seat above the ground */ h: number; kind: number; prop?: any; /** false when world is loaded and no bench prop or step exists here */ supported?: boolean }
const SPOT_CLEAR = .45, SPOT_CLEAR2 = SPOT_CLEAR * SPOT_CLEAR;
const SEAT_KINDS = new Set<number>([SP.sit, SP.step, SP.table, SP.chess]);
/** who uses which place. Index = spot number of city.gbin */
export class SpotBook {
  taken = new Map<number, any>(); private claimed = new Map<number, [number, number]>(); private nav = new Map<number, any>(); private seats = new Map<number, Seat>(); private tmp: any[] = [];
  constructor(private ctx: Ctx, private c: () => City, private obst?: Obstacles) { }
  private clash(x: number, z: number, skip: number, by?: any): boolean {
    const c = this.c();
    for (const [j, o] of this.taken) {
      if (j === skip) continue;
      if (!o || o.dead || o.removed) { this.release(j); continue; }
      if (by !== undefined && o === by) continue;
      const dx0 = c.px[j] - x, dz0 = c.pz[j] - z;
      if (dx0 * dx0 + dz0 * dz0 < SPOT_CLEAR2) return true;
      const q = this.claimed.get(j);
      if (q) { const dx = q[0] - x, dz = q[1] - z; if (dx * dx + dz * dz < SPOT_CLEAR2) return true; }
    }
    return false;
  }
  free(i: number, by?: any) {
    const t = this.taken.get(i);
    if (t && t !== by && !t.dead && !t.removed) return false;
    const c = this.c();
    if (this.clash(c.px[i], c.pz[i], i, by)) return false;
    const s = this.seats.get(i);
    if (s && this.clash(s.x, s.z, i, by)) return false;
    return true;
  }
  take(i: number, by: Agent): boolean {
    if (this.taken.get(i) === by) return true;
    if (!this.free(i, by)) return false;
    const c = this.c();
    let rx = c.px[i], rz = c.pz[i];
    if (SEAT_KINDS.has(c.pk[i])) {
      const st = this.seat(i);
      if (this.clash(st.x, st.z, i, by)) return false;
      rx = st.x; rz = st.z;
      const n: any = this.ctx.nav, s = n?.spots?.('sit', [rx, 0, rz], .45)?.[0];
      if (s) { if (s.taken && s.taken !== by) return false; s.reserve(by); this.nav.set(i, s); }
    }
    this.taken.set(i, by); this.claimed.set(i, [rx, rz]); return true;
  }
  release(i: number, by?: any) { if (by === undefined || this.taken.get(i) === by) { this.taken.delete(i); this.claimed.delete(i); } const s = this.nav.get(i); if (s) { s.release(by); this.nav.delete(i); } }
  releaseAll(by: Agent) { if (by.spot !== undefined && by.spot >= 0) { this.release(by.spot, by); by.spot = -1; } }
  /** a free place of one of the wanted kinds in a venue; near = prefer the neighbourhood of a point */
  find(venue: number, kinds: number[], rng: Rng, near?: { x: number; z: number; r?: number } | null, ok?: (i: number) => boolean, by?: any): number {
    const c = this.c(), a = c.vo[venue], b = c.vo[venue + 1]; let best = -1, bs = -1; for (let i = a; i < b; i++) { const k = kinds.indexOf(c.pk[i]); if (k < 0 || !this.free(i, by) || ok && !ok(i)) continue; let s = rng.next() * (1 - k * .22); if (near) { const d = Math.hypot(c.px[i] - near.x, c.pz[i] - near.z); s = s * .3 + (near.r ?? 6) / ((near.r ?? 6) + d); } if (s > bs) { bs = s; best = i; } } return best; }
  /** exact seat from the bench, chair, table or step that stands there */
  seat(i: number): Seat {
    let s = this.seats.get(i); if (s) return s;
    const c = this.c(), x = c.px[i], z = c.pz[i], W: any = this.ctx.world;
    const y = W?.groundY?.(x, z), hasWorld = typeof y === 'number' && isFinite(y);
    s = { i, x, y: hasWorld ? y : 0, z, yaw: c.pa[i], h: c.pk[i] === SP.step ? .32 : .45, kind: c.pk[i], supported: !hasWorld };
    let fin = true, nearProp = false;
    const ready = !hasWorld || W.ready?.([x, y, z], 10) !== false && W.props?.stands?.(x, z, 6) !== false;
    if (W?.propsNear && (s.kind === SP.sit || s.kind === SP.chess || s.kind === SP.table)) {
      let bd = 1.1;
      for (const p of W.propsNear([x, s.y, z], 3.2, this.tmp)) {
        const S = p.def?.seats; if (!S || p.state !== 'up') continue;
        const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), k = p.scale ?? 1;
        for (const q of S) {
          const qx = p.pos[0] + (q.pos[0] * cy + q.pos[2] * sy) * k, qz = p.pos[2] + (-q.pos[0] * sy + q.pos[2] * cy) * k, d = Math.hypot(qx - x, qz - z);
          if (d < .75) nearProp = true;
          if (d >= bd) continue;
          const yaw = p.yaw + (q.yaw ?? 0), seatH0 = q.pos[1] * k, seatTop = p.pos[1] + seatH0;
          const yFeet = hasWorld ? W.groundY(qx + Math.sin(yaw) * .44, qz + Math.cos(yaw) * .44) : p.pos[1];
          const floor = typeof yFeet === 'number' && isFinite(yFeet) ? yFeet : p.pos[1];
          const effH = seatTop - floor;
          if (hasWorld && (effH < .2 || effH > Math.max(.65, seatH0 + .12) || Math.abs(floor - p.pos[1]) > .35)) continue;
          bd = d; s.x = qx; s.z = qz; s.yaw = yaw; s.h = effH; s.y = floor; s.prop = p; s.supported = true;
        }
      }
      fin = !!s.prop || ready;
    }
    if (!s.prop && !nearProp && hasWorld && ready && (s.kind === SP.sit || s.kind === SP.step)) {
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      const yF = W.groundY(x + fx * .44, z + fz * .44);
      const drop = isFinite(yF) ? y - yF : 0;
      const yB0 = W.groundY(x - fx * .2, z - fz * .2), yFar = W.groundY(x + fx * .64, z + fz * .64);
      const flatDrop = (!isFinite(yB0) || Math.abs(yB0 - y) < .14) || (!isFinite(yFar) || Math.abs(yFar - yF) < .14);
      if (drop >= .22 && drop <= .58 && flatDrop) {
        // Spot lies on top of a built-in step/ledge; feet rest on the lower tread in front.
        s.y = yF; s.h = drop; s.supported = true;
      } else {
        const yTop = W.floorY?.(x, y + .55, z);
        if (typeof yTop === 'number' && isFinite(yTop) && yTop - y >= .22 && yTop - y <= .58 && (!isFinite(yF) || Math.abs(yF - y) < .16)) {
          // Built-in landmark bench/stool above flat ground.
          s.y = y; s.h = yTop - y; s.supported = true;
        } else {
          // Check for a step riser immediately behind the spot so hips sit on the step edge.
          let found = false;
          if (!isFinite(yF) || Math.abs(yF - y) < .16) {
            for (const d of [.12, .22, .32, .42]) {
              const yB = W.groundY(x - fx * d, z - fz * d);
              const rise = isFinite(yB) ? yB - y : 0;
              const yB2 = W.groundY(x - fx * (d + .2), z - fz * (d + .2));
              if (rise >= .22 && rise <= .58 && (!isFinite(yB2) || Math.abs(yB2 - yB) < .14)) {
                const pull = d + .05;
                s.x = x - fx * pull; s.z = z - fz * pull; s.y = y; s.h = rise; s.supported = true; found = true; break;
              }
            }
          }
          if (!found) {
            fin = ready;
            s.h = 0; s.supported = false;
          }
        }
      }
    } else if (!s.prop && hasWorld) {
      fin = nearProp || ready;
      s.h = 0; s.supported = false;
    }
    if (fin) this.seats.set(i, s);
    if (this.seats.size > 3000) this.seats.clear();
    return s;
  }
  /** solid vertical wall behind the back within reach (needed before any back-leaning pose) */
  wallBehind(x: number, y: number, z: number, yaw: number): boolean {
    const bx = -Math.sin(yaw), bz = -Math.cos(yaw);
    const P: any = this.ctx.physics;
    if (P?.raycast) {
      const hit = P.raycast([x, y + .95, z], [bx, 0, bz], .62, 1);
      if (hit && hit.dist >= .1 && hit.dist <= .58 && Math.abs(hit.normal?.[1] ?? 0) < .45) return true;
    }
    if (this.obst?.hasSupport(x, y, z, bx, bz, .12, .58, .75)) return true;
    const W: any = this.ctx.world;
    if (W?.groundY || W?.floorY) {
      const yHere = W.groundY?.(x, z), base = typeof yHere === 'number' && isFinite(yHere) ? yHere : y;
      for (const d of [.28, .48]) {
        const tx = x + bx * d, tz = z + bz * d;
        const yf = W.floorY?.(tx, base + 1.4, tz), yg = W.groundY?.(tx, tz);
        const top = typeof yf === 'number' && isFinite(yf) ? yf : typeof yg === 'number' && isFinite(yg) ? yg : NaN;
        if (isFinite(top) && top - base >= .75) return true;
      }
    }
    return false;
  }
  /** railing or parapet ahead within reach (needed before lean_rail) */
  railAhead(x: number, y: number, z: number, yaw: number): boolean {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const P: any = this.ctx.physics;
    if (P?.raycast) {
      const hit = P.raycast([x, y + .85, z], [fx, 0, fz], .75, 1);
      if (hit && hit.dist >= .2 && hit.dist <= .72 && Math.abs(hit.normal?.[1] ?? 0) < .55) return true;
    }
    if (this.obst?.hasSupport(x, y, z, fx, fz, .22, .72, .55)) return true;
    const W: any = this.ctx.world;
    if (W?.groundY || W?.floorY) {
      const yHere = W.groundY?.(x, z), base = typeof yHere === 'number' && isFinite(yHere) ? yHere : y;
      for (const d of [.38, .62]) {
        const tx = x + fx * d, tz = z + fz * d;
        const yf = W.floorY?.(tx, base + 1.3, tz), yg = W.groundY?.(tx, tz);
        const top = typeof yf === 'number' && isFinite(yf) ? yf : typeof yg === 'number' && isFinite(yg) ? yg : NaN;
        if (isFinite(top) && top - base >= .65) return true;
      }
    }
    return false;
  }
}
/** static obstacles as discs, per 16 m cell */
const C = 16, key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
export class Obstacles {
  private cells = new Map<number, { d: Float32Array; t: number }>(); movers: Mover[] = []; private grid = new Map<number, Mover[]>(); private tmp: any[] = []; private vt = 0; stats = { cells: 0, discs: 0 }; /** closed areas: roadblocks, holes, stages */ blocks: { x: number; z: number; r: number }[] = [];
  constructor(private ctx: Ctx) { }
  private build(i: number, j: number): { d: Float32Array; t: number } { const W: any = this.ctx.world, o: number[] = []; const cx = (i + .5) * C, cz = (j + .5) * C; if (W?.propsNear && W.inited !== false) { const L = W.propsNear([cx, 0, cz], C * .5 + 3, this.tmp); for (const p of L) this.discs(p, o); } const c = { d: new Float32Array(o), t: this.ctx.time.now }; this.cells.set(key(i, j), c); this.stats.cells = this.cells.size; this.stats.discs += o.length / 3; if (this.cells.size > 900) { let n = 0; for (const k of this.cells.keys()) { this.cells.delete(k); if (++n > 300) break; } } return c; }
  private discs(p: any, o: number[]) { if (p.state === 'gone') return; if (p.tree) { o.push(p.pos[0], p.pos[2], Math.max(.12, p.tree.trunkRadius * 1.05)); return; } const d = p.def, co = d?.collider; if (!co || d.size && d.size[1] * p.scale < .3) return; const s = p.scale ?? 1, cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), put = (x: number, z: number, r: number) => o.push(p.pos[0] + (x * cy + z * sy) * s, p.pos[2] + (-x * sy + z * cy) * s, r * s);
    const part = (q: any) => { const c = q.c ?? [0, 0, 0]; if (q.type === 'box' && q.h) { if ((c[1] - q.h[1]) * s > 1.75 || (c[1] + q.h[1]) * s < .28) return; let [hx, , hz] = q.h; const long = Math.max(hx, hz), sh = Math.max(.06, Math.min(hx, hz)); const n = Math.max(1, Math.min(9, Math.ceil(long / Math.max(sh, .14)))); for (let k = 0; k < n; k++) { const t = n === 1 ? 0 : (k / (n - 1) * 2 - 1) * (long - sh); put(c[0] + (hx >= hz ? t : 0), c[2] + (hx >= hz ? 0 : t), sh * 1.08); } } else if (q.type === 'cyl' || q.type === 'cylinder' || q.type === 'capsule') { if (q.axis && q.axis !== 'y') return; if ((c[1] - (q.hh ?? 0)) * s > 1.75 || (c[1] + (q.hh ?? 0)) * s < .28) return; put(c[0], c[2], q.r); } else if (q.pts || q.points) { let a = 1e9, b = -1e9, e = 1e9, f = -1e9, h = -1e9, l = 1e9; for (const v of q.pts ?? q.points) { a = Math.min(a, v[0]); b = Math.max(b, v[0]); e = Math.min(e, v[2]); f = Math.max(f, v[2]); h = Math.max(h, v[1]); l = Math.min(l, v[1]); } if (h * s < .28 || l * s > 1.75) return; put((a + b) / 2, (e + f) / 2, Math.min(b - a, f - e) / 2); } }; if (co.type === 'compound') for (const q of co.parts) part(q); else part(co); }
  /** f(x, z, r) for everything solid within r */
  near(x: number, z: number, r: number, f: (x: number, z: number, r: number) => void) { const i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = (this.cells.get(key(i, j)) ?? this.build(i, j)).d; for (let k = 0; k < d.length; k += 3) { const dx = d[k] - x, dz = d[k + 1] - z, q = r + d[k + 2]; if (dx * dx + dz * dz < q * q && d[k] >= i * C && d[k] < (i + 1) * C && d[k + 1] >= j * C && d[k + 1] < (j + 1) * C) f(d[k], d[k + 1], d[k + 2]); } } for (const b of this.blocks) if (Math.hypot(b.x - x, b.z - z) < r + b.r) f(b.x, b.z, b.r); }
  /** something was knocked over, removed or built here */
  touch(x: number, z: number) { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) this.cells.delete(key(Math.floor(x / C) + a, Math.floor(z / C) + b)); } reset() { this.cells.clear(); }
  /** free of furniture? */
  clear(x: number, z: number, r: number): boolean { let ok = true; this.near(x, z, r, () => { ok = false; }); return ok; }
  /** solid prop tall enough (>= minH) along direction (dx, dz) in distance range [d0, d1] */
  hasSupport(x: number, y: number, z: number, dx: number, dz: number, d0: number, d1: number, minH: number): boolean {
    const W: any = this.ctx.world; if (!W?.propsNear || W.inited === false) return false;
    const L = W.propsNear([x + dx * d1 * .5, y, z + dz * d1 * .5], d1 + 2.5, this.tmp);
    for (const p of L) {
      if (p.state === 'gone') continue;
      const s = p.scale ?? 1, py = p.pos?.[1] ?? y;
      if (p.tree) {
        const r = Math.max(.12, p.tree.trunkRadius * 1.05);
        for (const d of [d0 + (d1 - d0) * .35, d0 + (d1 - d0) * .75]) if (Math.hypot(p.pos[0] - (x + dx * d), p.pos[2] - (z + dz * d)) <= r + .14) return true;
        continue;
      }
      const d = p.def, co = d?.collider; if (!co) continue;
      if (d.size && py + d.size[1] * s < y + minH) continue;
      const cy = Math.cos(p.yaw ?? 0), sy = Math.sin(p.yaw ?? 0);
      const hitPart = (q: any): boolean => {
        const c = q.c ?? [0, 0, 0];
        if (q.type === 'box' && q.h) {
          if (py + (c[1] + q.h[1]) * s < y + minH || py + (c[1] - q.h[1]) * s > y + 1.75) return false;
          for (const t of [d0 + (d1 - d0) * .3, d0 + (d1 - d0) * .65, d1]) {
            const wx = x + dx * t - p.pos[0], wz = z + dz * t - p.pos[2];
            const lx = (wx * cy - wz * sy) / s - c[0], lz = (wx * sy + wz * cy) / s - c[2];
            if (Math.abs(lx) <= q.h[0] + .12 && Math.abs(lz) <= q.h[2] + .12) return true;
          }
          return false;
        }
        if (q.type === 'cyl' || q.type === 'cylinder' || q.type === 'capsule') {
          if (q.axis && q.axis !== 'y') return false;
          if (py + (c[1] + (q.hh ?? 0)) * s < y + minH || py + (c[1] - (q.hh ?? 0)) * s > y + 1.75) return false;
          const cx = p.pos[0] + (c[0] * cy + c[2] * sy) * s, cz = p.pos[2] + (-c[0] * sy + c[2] * cy) * s;
          for (const t of [d0 + (d1 - d0) * .35, d0 + (d1 - d0) * .75]) if (Math.hypot(cx - (x + dx * t), cz - (z + dz * t)) <= (q.r ?? .2) * s + .12) return true;
          return false;
        }
        return false;
      };
      if (co.type === 'compound') { for (const q of co.parts) if (hitPart(q)) return true; }
      else if (hitPart(co)) return true;
    }
    return false;
  }
  /** cars as moving discs, refreshed several times per second */
  cars(x: number, z: number, r: number, dt: number) { if ((this.vt -= dt) > 0) return; this.vt = .12; const V: any = this.ctx.vehicles, M = this.movers; let n = 0; for (const a of this.grid.values()) a.length = 0; if (V?.all) for (const v of V.all) { const p = v.pos; if (Math.abs(p[0] - x) > r || Math.abs(p[2] - z) > r || v.removed || v.type === 'heli' || v.type === 'glider' || v.type === 'boat') continue; const L = (v.spec?.length ?? v.spec?.size?.[2] ?? v.spec?.dim?.[2] ?? 4.3) / 2, Wd = (v.spec?.width ?? v.spec?.size?.[0] ?? v.spec?.dim?.[0] ?? 1.8) / 2, yaw = v.yaw ?? 0, s = Math.sin(yaw), c = Math.cos(yaw), vx = v.vel?.[0] ?? s * (v.speed ?? 0), vz = v.vel?.[2] ?? c * (v.speed ?? 0); const k = Math.max(1, Math.round(L / Wd)); for (let i = 0; i < k; i++) { const t = k === 1 ? 0 : (i / (k - 1) * 2 - 1) * (L - Wd); let m = M[n]; if (!m) M[n] = m = { x: 0, z: 0, vx: 0, vz: 0, r: 0, share: 1, id: 0 }; n++; m.x = p[0] + s * t; m.z = p[2] + c * t; m.vx = vx; m.vz = vz; m.r = Wd * 1.05; m.share = 1; m.id = v; const g = key(Math.floor(m.x / 8), Math.floor(m.z / 8)); let b = this.grid.get(g); if (!b) this.grid.set(g, b = []); b.push(m); } } M.length = n; }
  carsNear(x: number, z: number, r: number, f: (m: Mover) => void) { const i0 = Math.floor((x - r - 2) / 8), i1 = Math.floor((x + r + 2) / 8), j0 = Math.floor((z - r - 2) / 8), j1 = Math.floor((z + r + 2) / 8); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.grid.get(key(i, j)); if (a) for (const m of a) if ((m.x - x) ** 2 + (m.z - z) ** 2 < (r + m.r) ** 2) f(m); } }
  /** seconds until a car gets onto the strip A→B (own estimate when traffic has no better one) */
  hazard(ax: number, az: number, bx: number, bz: number, half: number): number { let best = Infinity; const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L; for (const m of this.movers) { const v2 = m.vx * m.vx + m.vz * m.vz; if (v2 < .09) continue; const px = m.x - ax, pz = m.z - az; if (px * px + pz * pz > 6400) continue; /* across the strip */ const o = px * -uz + pz * ux, w = m.vx * -uz + m.vz * ux, a = px * ux + pz * uz, u = m.vx * ux + m.vz * uz, R = half + m.r; let t = Math.abs(o) < R ? 0 : Math.abs(w) < .1 ? Infinity : (Math.abs(o) - R) / (o * w < 0 ? Math.abs(w) : -1); if (t < 0 || t > 12) continue; const s = a + u * t; if (s < -m.r - .5 || s > L + m.r + .5) continue; if (t < best) best = t; } return best; }
}
/** people waiting one behind the other at a stall, a till, a door */
export class Queue { list: Agent[] = []; constructor(public x: number, public z: number, /** direction the first one looks */ public yaw: number, /** direction in which the line grows */ public ax: number, public az: number) { }
  at(i: number): [number, number] { const w = Math.sin(this.x * 3.1 + i * 2.3) * .13; return [this.x + this.ax * i * .78 - this.az * w, this.z + this.az * i * .78 + this.ax * w]; } join(a: Agent) { if (!this.list.includes(a)) this.list.push(a); return this.list.indexOf(a); } leave(a: Agent) { const i = this.list.indexOf(a); if (i >= 0) this.list.splice(i, 1); } pos(a: Agent) { return this.list.indexOf(a); } }
