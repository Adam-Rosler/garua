// One storey as the people in it see it: where one can walk, which doors lead where, seats round a table, shelves to look at, stairs. Built from the floor plan and the furniture that the interiors service has loaded.
import { hash32 } from '../../core/rng';
/** door of the plan */ export interface FDoor { i: number; id: string; a: number; b: number; ax: 0 | 1; u: number; v: number; w: number; t: number; kind: string; role: string; /** leads into the open */ out: boolean; /** outward normal (or towards the high side) */ nu: number; nv: number }
/** The public side of an opening from the street or a flight from below. */
export interface Arrival { d: FDoor; x: number; z: number; section: number }
export interface Hop { d: FDoor; /** metres along the way */ s: number }
export interface Way { pts: number[][]; hops: Hop[]; len: number }
/** place in front of a shelf, a rack, a show case */ export interface Look { u: number; v: number; yaw: number; h: number; room: number }
/** place for a person as the interiors service gives it, plus who uses it */ export interface FSpot { type: string; pos: number[]; yaw: number; room: number; roomType: string; seatY?: number; role?: string; taken?: any; id: string; unit: number; /** seats round the same table share a number */ table: number; by: any; k: number }
interface Rect { u0: number; v0: number; u1: number; v1: number }
const R = .19, WALL = .17, SOFT = /chair|stool|pouf|ottoman|basket|bin|toy|crate|box/; const cl = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;
export class Floor {
  key: string; id: string; li: number; y: number; ver = -1; ok = false; dead = false; cs = .125; nu = 0; nv = 0; u0 = 0; v0 = 0; /** clearance in metres, 0 = blocked */ clr: Float32Array = new Float32Array(0); /** room number, −1 wall, −2 outside in front of a door */ rm: Int16Array = new Int16Array(0); /** 1 + door number */ dr: Uint8Array = new Uint8Array(0); doors: FDoor[] = []; spots: FSpot[] = []; looks: Look[] = []; /** places at worktops of kitchens, workshops, laboratories */ works: Look[] = []; /** places at a window with a view out */ panes: Look[] = []; /** free cells of every room */ cells = new Map<number, Int32Array>(); units = new Map<number, any>(); /** middle of the storey, for distances */ cx = 0; cz = 0; private g: Float32Array = new Float32Array(0); private from: Int32Array = new Int32Array(0); private mark: Uint16Array = new Uint16Array(0); private run = 0; private heap: number[] = []; private hk: number[] = []; stats = { ms: 0, routes: 0, routeMs: 0 };
  constructor(readonly I: any, readonly L: any) { this.key = L.key; this.id = L.o.id; this.li = L.o.li; this.y = L.origin[1]; this.cx = (L.mn[0] + L.mx[0]) / 2; this.cz = (L.mn[2] + L.mx[2]) / 2; }
  get lay(): any { return this.L.o; }
  room(id: number): any { return this.L.o.rooms[id]; } type(id: number): string { return this.L.o.rooms[id]?.type ?? ''; } /** without the shop template */ base(id: number): string { const t = this.type(id), i = t.indexOf(':'); return i < 0 ? t : t.slice(0, i); }
  unitOf(room: number): any { return this.L.o.units[this.L.o.rooms[room]?.unit] ?? null; }
  world(u: number, v: number): [number, number] { const p = this.L.w(u, 0, v); return [p[0], p[2]]; } uv(x: number, z: number): [number, number] { return this.L.uv(x, z); } /** heading in the plan → in the world */ yaw(a: number): number { return a + this.L.o.f.r; }
  private idx(u: number, v: number): number { const i = Math.floor((u - this.u0) / this.cs), j = Math.floor((v - this.v0) / this.cs); return i < 0 || j < 0 || i >= this.nu || j >= this.nv ? -1 : j * this.nu + i; }
  at(k: number): [number, number] { return [this.u0 + (k % this.nu + .5) * this.cs, this.v0 + ((k / this.nu | 0) + .5) * this.cs]; }
  roomAt(x: number, z: number): number { const [u, v] = this.uv(x, z), k = this.idx(u, v); return k < 0 ? -1 : this.rm[k]; }
  free(x: number, z: number): boolean { const [u, v] = this.uv(x, z), k = this.idx(u, v); return k >= 0 && this.clr[k] > 0; }
  // ---------------------------------------------------------------- building the picture of the storey
  /** in small steps; every yield is a point where the frame may end */
  *build(): Generator<void> {
    const L = this.L, o = L.o, t0 = performance.now(); this.ver = L.ver; this.things.clear(); const bb = o.bb, m = 1.3; const A = (bb.u1 - bb.u0 + 2 * m) * (bb.v1 - bb.v0 + 2 * m); if (!isFinite(A) || A <= 0) return; const cs = this.cs = Math.max(.125, Math.sqrt(A / 150000)); this.u0 = bb.u0 - m; this.v0 = bb.v0 - m; const nu = this.nu = Math.ceil((bb.u1 - bb.u0 + 2 * m) / cs), nv = this.nv = Math.ceil((bb.v1 - bb.v0 + 2 * m) / cs), N = nu * nv, ROW = Math.max(4, Math.floor(9000 / nu)); const rm = new Int16Array(N).fill(-1), W = new Float32Array(N).fill(9), dr = new Uint8Array(N); this.units.clear(); for (const U of o.units) if (U) this.units.set(U.id, U); yield;
    const D: number[][] = o.D ?? []; const inside = (u: number, v: number) => { if (D.length < 3) return true; let q = false; for (let i = 0, j = D.length - 1; i < D.length; j = i++) { const a = D[i], c = D[j]; if (a[1] > v !== c[1] > v && u < (c[0] - a[0]) * (v - a[1]) / (c[1] - a[1]) + a[0]) q = !q; } return q; };
    const box = (r: Rect, f: (k: number, u: number, v: number) => void) => { const i0 = Math.max(0, Math.ceil((r.u0 - this.u0) / cs - .5)), i1 = Math.min(nu - 1, Math.floor((r.u1 - this.u0) / cs - .5)), j0 = Math.max(0, Math.ceil((r.v0 - this.v0) / cs - .5)), j1 = Math.min(nv - 1, Math.floor((r.v1 - this.v0) / cs - .5)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nu + i, this.u0 + (i + .5) * cs, this.v0 + (j + .5) * cs); };
    const slant = D.length > 4 || D.length === 4 && D.some((a, i) => { const b = D[(i + 1) % 4]; return Math.abs(a[0] - b[0]) > .02 && Math.abs(a[1] - b[1]) > .02; });
    let w = 0; for (const r of o.rooms) { const b = this.base(r.id); if (b === 'elevator' || b === 'shaft' || b === 'well') continue; for (const c of r.clear as Rect[]) { box({ u0: c.u0 - .004, v0: c.v0 - .004, u1: c.u1 + .004, v1: c.v1 + .004 }, (k, u, v) => { if (!slant || inside(u, v)) rm[k] = r.id; }); w += (c.u1 - c.u0) * (c.v1 - c.v0) / cs / cs; if (w > 9000) { w = 0; yield; } } }
    // flights of stairs are not floor: only the landing is
    for (const p of L.parts ?? []) for (const s of p.o?.stairs ?? []) { const g = s.g, sn = Math.sin(g.yaw), c = Math.cos(g.yaw); const r = o.rooms[s.room]; if (!r) continue; for (const q of r.clear as Rect[]) box(q, (k, u, v) => { if (rm[k] !== s.room) return; const du = u - g.cu, dv = v - g.cv, z = du * sn + dv * c; if (g.kind === 'U' ? z < g.z0 - .02 : z < g.D / 2 - .9) rm[k] = -1; }); } yield;
    // distance to the nearest wall (chamfer), thin walls included
    const d2 = cs * 1.4142; for (let j = 0; j < nv; j++) { for (let i = 0; i < nu; i++) { const k = j * nu + i, r = rm[k]; if (r === -1) { W[k] = 0; continue; } if (i === 0 || j === 0 || i === nu - 1 || j === nv - 1 || rm[k - 1] !== r || rm[k + 1] !== r || rm[k - nu] !== r || rm[k + nu] !== r) W[k] = cs / 2; } if (j % ROW === ROW - 1) yield; }
    for (let j = 1; j < nv; j++) { for (let i = 1; i < nu - 1; i++) { const k = j * nu + i; let x = W[k]; if (x === 0) continue; const a = W[k - 1] + cs, b = W[k - nu] + cs, c = W[k - nu - 1] + d2, d = W[k - nu + 1] + d2; if (a < x) x = a; if (b < x) x = b; if (c < x) x = c; if (d < x) x = d; W[k] = x; } if (j % ROW === ROW - 1) yield; }
    for (let j = nv - 2; j >= 0; j--) { for (let i = nu - 2; i > 0; i--) { const k = j * nu + i; let x = W[k]; if (x === 0) continue; const a = W[k + 1] + cs, b = W[k + nu] + cs, c = W[k + nu + 1] + d2, d = W[k + nu - 1] + d2; if (a < x) x = a; if (b < x) x = b; if (c < x) x = c; if (d < x) x = d; W[k] = x; } if (j % ROW === 0) yield; }
    for (let k = 0; k < N; k++) { const x = W[k]; if (x > 0) W[k] = x < WALL ? x > .09 ? -.12 : 0 : Math.min(2, x - WALL + R); } yield;
    // doorways
    const doors: FDoor[] = []; for (const d of o.doors) { if (d.kind === 'elevator') continue; const out = d.a < 0 || d.b < 0; const i = doors.length; if (i > 250) break; const sg = d.a < 0 ? -1 : 1; const q: FDoor = { i, id: `${o.id}/${o.li}/${d.id}`, a: d.a, b: d.b, ax: d.ax, u: d.ax === 0 ? d.pos : d.c, v: d.ax === 0 ? d.c : d.pos, w: d.w, t: d.t ?? .12, kind: d.kind, role: d.role, out, nu: d.ax === 0 ? sg : 0, nv: d.ax === 0 ? 0 : sg }; const ra = o.rooms[d.a], rb = o.rooms[d.b]; if (out && (ra ?? rb)?.outdoor) continue; const was = this.doors[i]; doors.push(was?.id === q.id ? was : q); if (d.kind === 'balcony' && out && d.role !== 'shop' && d.role !== 'main') continue; const h = Math.max(cs * .55, d.w / 2 - .17), z = Math.max(q.t / 2 + .3, cs * 2 + .1), za = out && d.a < 0 ? z + .75 : z, zb = out && d.b < 0 ? z + .75 : z; const r: Rect = d.ax === 0 ? { u0: q.u - za, u1: q.u + zb, v0: q.v - h, v1: q.v + h } : { u0: q.u - h, u1: q.u + h, v0: q.v - za, v1: q.v + zb }; box(r, (k, u, v) => { const e = Math.max(.02, h - Math.abs(d.ax === 0 ? v - q.v : u - q.u)); if (rm[k] < 0) { const a = (d.ax === 0 ? u - q.u : v - q.v) * sg; rm[k] = out && a > q.t / 2 + .05 ? -2 : d.a >= 0 ? d.a : d.b; W[k] = 0; } W[k] = Math.max(W[k], Math.min(.4, R + e * .5)); dr[k] = i + 1; }); } yield;
    // furniture: exact distance to every box. Negative clearance = only for squeezing through (chairs that give way, gaps a little too narrow)
    const put = (u: number, v: number, hw: number, hd: number, yaw: number, soft: boolean) => { const s = Math.sin(yaw), c = Math.cos(yaw), e = .62, r = Math.hypot(hw, hd) + e; box({ u0: u - r, v0: v - r, u1: u + r, v1: v + r }, (k, a, b) => { const x0 = W[k]; if (x0 === 0) return; const x = a - u, z = b - v, lx = Math.abs(x * c - z * s) - hw, lz = Math.abs(x * s + z * c) - hd; const d = lx > 0 && lz > 0 ? Math.sqrt(lx * lx + lz * lz) : lx > lz ? lx : lz; const n = d >= R ? d : d > .1 ? -d : soft ? -.05 : 0; if (n === 0) W[k] = 0; else if (x0 > 0) { if (n < x0) W[k] = n; } else if (n < 0 && n > x0) W[k] = n; }); };
    const lib = L.lib; let n = 0; for (const r of L.rooms ?? []) { for (let i = 0; i < r.o.items.length; i++) { const it = r.o.items[i]; if (it.k !== 'b' || r.inst?.[i] === -1) continue; const y = it.p[1], h = it.h ?? .5; if (y > 1.7 || y + h < .16) continue; const hw = it.hw ?? .25, hd = it.hd ?? .25, m2 = lib?.def?.(it.m)?.m; let u = it.p[0], v = it.p[2]; if (m2?.min && m2?.max) { const s = typeof it.s === 'number' ? it.s : 1, ox = (m2.min[0] + m2.max[0]) / 2 * s, oz = (m2.min[2] + m2.max[2]) / 2 * s, c = Math.cos(it.yaw), q = Math.sin(it.yaw); u += ox * c + oz * q; v += -ox * q + oz * c; } put(u, v, hw, hd, it.yaw, SOFT.test(it.m)); if (++n % 14 === 0) yield; } for (const s of r.o.solids ?? []) { if (s.c[1] - s.h[1] > 1.7 || s.c[1] + s.h[1] < .16) continue; put(s.c[0], s.c[2], s.h[0], s.h[2], s.yaw, s.h[0] < .27 && s.h[2] < .27 && s.c[1] + s.h[1] < 1.05); if (++n % 14 === 0) yield; } } yield;
    this.rm = rm; this.clr = W; this.dr = dr; this.doors = doors; if (this.g.length < N) { this.g = new Float32Array(N); this.from = new Int32Array(N); this.mark = new Uint16Array(N); this.run = 0; }
    yield* this.access();
    // A single room can wrap around a stairwell and have isolated patches.
    // Prefer standing places reachable from an entrance. Keep the floor
    // of isolated rooms usable, e.g. while adjoining rooms are loading.
    const counts = new Int32Array(o.rooms.length), accessible = new Int32Array(counts.length);
    for (let k = 0; k < N; k++) if (W[k] > 0 && rm[k] >= 0 && !dr[k]) {
      counts[rm[k]]++;
      if (this.section[k]) accessible[rm[k]]++;
    }
    this.cells.clear();
    const at: (Int32Array | null)[] = [];
    for (let r = 0; r < counts.length; r++) {
      const a = counts[r] ? new Int32Array(accessible[r] || counts[r]) : null;
      at.push(a);
      if (a) this.cells.set(r, a);
    }
    counts.fill(0); yield;
    for (let k = 0; k < N; k++) {
      const r = rm[k];
      if (W[k] > 0 && r >= 0 && !dr[k] && (this.section[k] || !accessible[r])) at[r]![counts[r]++] = k;
    }
    yield; yield* this.shelves(); yield* this.windows(); this.seats(); this.ok = true; this.stats.ms = performance.now() - t0;
  }

  readonly arrivals: Arrival[] = [];
  private section = new Uint8Array(0);
  /** Physical connectivity only. The actual route still checks door permissions. */
  sectionAt(x: number, z: number): number { return this.section[this.near(...this.uv(x, z), .55)] ?? 0; }
  /** A suite may have doors in two separate wings. Prefer the one with the
   * greatest area of its main rooms when there is no staffed counter. */
  mainSection(rooms: number[]): number {
    const first = this.arrivals[0]?.section ?? 0;
    if (this.arrivals.every(a => a.section === first)) return first;
    const count = new Int32Array(this.arrivals.length + 1);
    let best = 0;
    for (const r of rooms) for (const k of this.cells.get(r) ?? []) {
      const s = this.section[k];
      if (s && ++count[s] > count[best]) best = s;
    }
    return best;
  }
  /** Prefer the suite's own doors, then a shared lobby in the same wing. */
  streetDoors(unit: number, section = 0): FDoor[] {
    const own: FDoor[] = [], shared: FDoor[] = [];
    for (const a of this.arrivals) {
      const d = a.d;
      if (!d.out || section && a.section !== section) continue;
      const room = this.room(d.a >= 0 ? d.a : d.b);
      if (room?.unit === unit) own.push(d);
      else if (/^(common|public)$/.test(this.units.get(room?.unit)?.kind)) shared.push(d);
    }
    return own.length ? own : shared;
  }
  private *access(): Generator<void> {
    const { clr, nu, doors } = this;
    // On the first build we can borrow the A* buffer for the flood.
    // A live floor may serve path requests between yields on a rebuild.
    const queue = this.ok ? new Int32Array(clr.length) : this.from;
    const section = new Uint8Array(clr.length), arrivals: Arrival[] = [];
    const stairs = new Set<number>();
    for (const p of this.L.parts ?? []) for (const s of p.o?.stairs ?? []) if (s.g.down) stairs.add(s.room);
    const street = new Set(this.entries());
    const offsets = [-1, 1, -nu, nu];
    let label = 0, work = 0;
    for (const d of doors) {
      const side = street.has(d) ? (d.a < 0 ? -1 : 1) : stairs.has(d.a) ? -1 : stairs.has(d.b) ? 1 : 0;
      if (!side) continue;
      const [x, z] = this.beside(d, side, .45);
      const start = this.near(...this.uv(x, z), .22);
      if (start < 0) continue;
      if (!section[start]) {
        let n = 0;
        section[start] = ++label; queue[n++] = start;
        for (let j = 0; j < n; j++) {
          const k = queue[j];
          // A* requires both neighbours to be free on diagonals. Four
          // directions give the same components, including narrow gaps.
          for (const step of offsets) {
            const m = k + step;
            if (m < 0 || m >= clr.length || section[m] || !clr[m]) continue;
            if (step === 1 && m % nu === 0 || step === -1 && k % nu === 0) continue;
            section[m] = label; queue[n++] = m;
          }
          if (++work === 9000) { work = 0; yield; }
        }
      }
      arrivals.push({ d, x, z, section: section[start] });
    }
    this.section = section;
    this.arrivals.splice(0, this.arrivals.length, ...arrivals);
  }
  /** fronts of tall furniture that somebody can stand before and look at, fronts of worktops */
  private *shelves(): Generator<void> { this.looks.length = this.works.length = 0; let m = 0; for (const r of this.L.rooms ?? []) { const b = this.base(r.id), shop = /^(shop|back|library|exhibition|archive|warehouse)$/.test(b), work = /^(shopkitchen|kitchen|lab|laundry|workshop|pantry|coldroom)$/.test(b); if (!shop && !work) continue; const to = work ? this.works : this.looks; const add = (u: number, v: number, hw: number, hd: number, yaw: number, h: number) => { if (h < .7 || hw < .22 || work && h > 1.15) return; const n = Math.max(1, Math.floor(hw * 2 / .75)); for (const side of [1, -1]) { if (side < 0 && h > 1.5 && hd < .3) continue; const s = Math.sin(yaw) * side, c = Math.cos(yaw) * side; for (let i = 0; i < n; i++) { const a = ((i + .5) / n * 2 - 1) * hw, d = hd + (work ? .3 : .42), x = u + a * Math.cos(yaw) + s * d, z = v - a * Math.sin(yaw) + c * d, k = this.idx(x, z); if (k < 0 || this.clr[k] <= 0 || this.rm[k] !== r.id || this.dr[k]) continue; to.push({ u: x, v: z, yaw: Math.atan2(-s, -c), h: Math.min(1.5, h * .72), room: r.id }); } } };
      for (const it of r.o.items) if (it.k === 'b' && (it.h ?? 0) > .7 && !/chair|stool|bench|sofa|bed|table|plant|desk/.test(it.m)) { add(it.p[0], it.p[2], it.hw ?? .3, it.hd ?? .3, it.yaw, it.h); if (++m % 60 === 0) yield; } for (const s of r.o.solids ?? []) if (s.h[1] > .35 && s.c[1] - s.h[1] < .4) { add(s.c[0], s.c[2], s.h[0], s.h[2], s.yaw, s.c[1] + s.h[1]); if (++m % 60 === 0) yield; } } if (this.looks.length > 400) this.looks.length = 400; }
  /** where one stands to look out of a window */
  private *windows(): Generator<void> { this.panes.length = 0; for (const w of this.L.o.wins ?? []) { if (w.room < 0 || w.kind === 'garage' || w.well >= 0 || (w.y0 ?? .9) > 1.3 || !this.L.byId?.has?.(w.room)) continue; const u = (w.a[0] + w.b[0]) / 2 + w.n[0] * .5, v = (w.a[1] + w.b[1]) / 2 + w.n[1] * .5, k = this.idx(u, v); if (k < 0 || this.clr[k] <= 0 || this.rm[k] !== w.room) continue; this.panes.push({ u, v, yaw: Math.atan2(-w.n[0], -w.n[1]), h: 1.4, room: w.room }); } yield; }
  /** height of the piece of furniture that covers a point (world), 0 = nothing between knee and chest */
  top(x: number, z: number, max = 1.25): number { const [u, v] = this.uv(x, z), room = this.roomAt(x, z); let b = 0; const hit = (cu: number, cv: number, hw: number, hd: number, yaw: number) => { const s = Math.sin(yaw), c = Math.cos(yaw), a = u - cu, q = v - cv; return Math.abs(a * c - q * s) <= hw + .02 && Math.abs(a * s + q * c) <= hd + .02; }; for (const r of this.L.rooms ?? []) { if (room >= 0 && r.id !== room) continue; for (const it of r.o.items) { if (it.k !== 'b') continue; const t = it.p[1] + (it.h ?? 0); if (t > b && t <= max && t > .3 && hit(it.p[0], it.p[2], it.hw ?? .2, it.hd ?? .2, it.yaw) && !/chair|stool/.test(it.m)) b = t; } for (const s of r.o.solids ?? []) { const t = s.c[1] + s.h[1]; if (t > b && t <= max && t > .3 && hit(s.c[0], s.c[2], s.h[0], s.h[2], s.yaw)) b = t; } } return b; }
  /** spots of the service; seats that face the same table belong together */
  private seats() { const old = new Map(this.spots.map(s => [s.id, s])); this.spots.length = 0; const L = this.I.spots?.(this.id, this.li) ?? []; const tb: { x: number; z: number; n: number; room: number }[] = []; L.forEach((s: any, i: number) => { const q: FSpot = old.get(s.id) ?? ({ by: null } as any); q.type = s.type; q.pos = s.pos; q.yaw = s.yaw; q.room = s.room; q.roomType = s.roomType; q.seatY = s.seatY; q.role = s.role; q.id = s.id; q.unit = s.unit; q.table = -1; q.k = i; Object.defineProperty(q, 'taken', { get: () => s.taken, set: v => { s.taken = v; }, enumerable: false, configurable: true }); this.spots.push(q); if (q.type !== 'seat' && q.type !== 'table' || !q.seatY) return; const x = s.pos[0] + Math.sin(s.yaw) * .62, z = s.pos[2] + Math.cos(s.yaw) * .62; let b = -1, bd = .85; tb.forEach((t, j) => { if (t.room !== s.room) return; const d = Math.hypot(t.x / t.n - x, t.z / t.n - z); if (d < bd) { bd = d; b = j; } }); if (b < 0) { b = tb.length; tb.push({ x: 0, z: 0, n: 0, room: s.room }); } const t = tb[b]; t.x += x; t.z += z; t.n++; q.table = b; }); this.tables = tb.map(t => { const x = t.x / t.n, z = t.z / t.n; return { x, z, n: t.n, room: t.room, top: this.top(x, z) }; }); }
  private things = new Map<number, number[][]>();
  /** small things the interior has already put on tables and counters of a room: x, z, radius, height */
  clutter(room: number): number[][] { let o = this.things.get(room); if (o) return o; o = []; const r = this.L.byId?.get?.(room), lib = this.L.lib; for (const it of r?.o?.items ?? []) { if (it.k !== 's' || it.p[1] < .3 || it.p[1] > 1.3) continue; const m = lib?.def?.(it.m)?.m, s = typeof it.s === 'number' ? it.s : 1, q = m?.min && m?.max ? Math.max(m.max[0] - m.min[0], m.max[2] - m.min[2]) / 2 * s : Math.max(it.hw ?? .06, it.hd ?? .06), [x, z] = this.world(it.p[0], it.p[2]); o.push([x, z, Math.min(.3, q), it.p[1]]); } this.things.set(room, o); return o; }
  /** groups of seats that look at the same point; top = height of the table there, 0 = none */ tables: { x: number; z: number; n: number; room: number; top: number }[] = [];
  // ---------------------------------------------------------------- ways
  /** nearest cell where a person fits; room ≥ 0: only there */
  near(u: number, v: number, max = 1.4, room = -9): number { const c = this.idx(u, v); if (c >= 0 && this.clr[c] > 0 && (room === -9 || this.rm[c] === room)) return c; const n = Math.ceil(max / this.cs), i0 = Math.floor((u - this.u0) / this.cs), j0 = Math.floor((v - this.v0) / this.cs); let b = -1, bd = 1e9; for (let r = 1; r <= n; r++) { if (bd < (r - 1) * (r - 1)) break; for (let a = -r; a <= r; a++) for (const [i, j] of [[i0 + a, j0 - r], [i0 + a, j0 + r], [i0 - r, j0 + a], [i0 + r, j0 + a]]) { if (i < 0 || j < 0 || i >= this.nu || j >= this.nv) continue; const k = j * this.nu + i; if (this.clr[k] <= 0 || room !== -9 && this.rm[k] !== room) continue; const d = (i + .5 - (u - this.u0) / this.cs) ** 2 + (j + .5 - (v - this.v0) / this.cs) ** 2; if (d < bd) { bd = d; b = k; } } } return b; }
  private push(k: number, f: number) { const H = this.heap, K = this.hk; let i = H.length; H.push(k); K.push(f); while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= f) break; H[i] = H[p]; K[i] = K[p]; i = p; } H[i] = k; K[i] = f; }
  private pop(): number { const H = this.heap, K = this.hk, r = H[0], l = H.pop()!, f = K.pop()!; const n = H.length; if (n) { let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= f) break; H[i] = H[c]; K[i] = K[c]; i = c; } H[i] = l; K[i] = f; } return r; }
  /** way over the floor between two world points, through the doors. shut(d) = this door is no way */
  route(x0: number, z0: number, x1: number, z1: number, shut?: (d: FDoor) => boolean): Way | null { return this.search(x0, z0, x1, z1, shut, false) ?? this.search(x0, z0, x1, z1, shut, true); }
  private search(x0: number, z0: number, x1: number, z1: number, shut: ((d: FDoor) => boolean) | undefined, sq: boolean): Way | null {
    const t0 = performance.now(); this.stats.routes++; const [u0, v0] = this.uv(x0, z0), [u1, v1] = this.uv(x1, z1), a = this.near(u0, v0), b = this.near(u1, v1); if (a < 0 || b < 0 || this.section[a] !== this.section[b]) return null; if (++this.run > 65000) { this.run = 1; this.mark.fill(0); } const { nu, cs, g, from, mark, clr, dr, run } = this; const bi = b % nu, bj = b / nu | 0; const H = (k: number) => { const x = Math.abs(k % nu - bi), y = Math.abs((k / nu | 0) - bj); return (x > y ? x + .4142 * y : y + .4142 * x) * cs; };
    const no = new Set<number>(); if (shut) for (const d of this.doors) if (shut(d)) no.add(d.i + 1); this.heap.length = this.hk.length = 0; g[a] = 0; from[a] = -1; mark[a] = run; this.push(a, H(a)); let found = false, n = 0; const O = [-1, 1, -nu, nu, -nu - 1, -nu + 1, nu - 1, nu + 1];
    while (this.heap.length) { const estimate = this.hk[0], k = this.pop(); if (estimate > g[k] + H(k) + 1e-5) continue; if (k === b) { found = true; break; } if (++n > clr.length) break; const gk = g[k], i = k % nu; for (let q = 0; q < 8; q++) { if (i === 0 && (q === 0 || q === 4 || q === 6) || i === nu - 1 && (q === 1 || q === 5 || q === 7)) continue; const m = k + O[q]; if (m < 0 || m >= clr.length) continue; const c = clr[m]; if (sq ? c === 0 : c <= 0) continue; if (no.size && dr[m] && no.has(dr[m])) continue; if (q > 3) { const e = clr[k + (q < 6 ? -nu : nu)], f = clr[k + (q % 2 ? 1 : -1)]; if (sq ? e === 0 || f === 0 : e <= 0 || f <= 0) continue; } const w = gk + (q > 3 ? 1.4142 : 1) * cs * (c < 0 ? 9 : 1 + (c < .5 ? (.5 - c) * 2.2 : 0)) + (dr[m] && !dr[k] ? .35 : 0); if (mark[m] !== run || w < g[m] - 1e-5) { mark[m] = run; g[m] = w; from[m] = k; this.push(m, w + H(m)); } } }
    this.stats.routeMs += performance.now() - t0; if (!found) return null; const P: number[] = []; for (let k = b; k >= 0; k = from[k]) P.push(k); P.reverse(); return this.taut(P, u0, v0, u1, v1, sq, no); }
  /** Test every cell the line crosses, including short cuts across a corner.
   * An obstacle can lie entirely between two half-cell samples.
   */
  sees(u0: number, v0: number, u1: number, v1: number, min = 0, sq = false, shut?: Set<number>): boolean {
    const start = this.idx(u0, v0), end = this.idx(u1, v1);
    if (start < 0 || end < 0) return false;
    const { clr, dr, nu, cs } = this;
    const ok = (k: number) => (sq ? clr[k] !== 0 : clr[k] > min) && !(dr[k] && shut?.has(dr[k]));
    if (!ok(start)) return false;
    const du = (u1 - u0) / cs, dv = (v1 - v0) / cs, su = Math.sign(du), sv = Math.sign(dv);
    const x = (u0 - this.u0) / cs, z = (v0 - this.v0) / cs;
    const stepU = su ? 1 / Math.abs(du) : Infinity, stepV = sv ? 1 / Math.abs(dv) : Infinity;
    let tu = su ? (Math.floor(x) + (su > 0 ? 1 : 0) - x) / du : Infinity;
    let tv = sv ? (Math.floor(z) + (sv > 0 ? 1 : 0) - z) / dv : Infinity;
    const toCol = end % nu, toRow = Math.floor(end / nu);
    let k = start;
    while (k !== end) {
      // On a boundary use the endpoint's own containing cell. At an exact
      // diagonal crossing follow the same no-corner-cut rule as A*.
      if (k % nu === toCol || (Math.floor(k / nu) !== toRow && tv < tu - 1e-9)) {
        k += sv * nu; tv += stepV;
      } else if (Math.floor(k / nu) === toRow || tu < tv - 1e-9) {
        k += su; tu += stepU;
      } else {
        if (!ok(k + su) || !ok(k + sv * nu)) return false;
        k += su + sv * nu; tu += stepU; tv += stepV;
      }
      if (!ok(k)) return false;
    }
    return true;
  }

  /** Keep door crossings on the actual A* path. A door's geometric centre
   * can be obstructed by a shelf, a pillar or the edge of the neighbouring room.
   */
  private taut(P: number[], ua: number, va: number, ub: number, vb: number, sq: boolean, shut: Set<number>): Way {
    const pts: number[][] = [], hops: Hop[] = [];
    let len = 0;
    const add = (u: number, v: number) => {
      const [x, z] = this.world(u, v), p = pts.at(-1);
      if (p) {
        const d = Math.hypot(p[0] - x, p[2] - z);
        if (d < 1e-6) return;
        len += d;
      }
      pts.push([x, this.y, z]);
    };
    // The off-grid approach (e.g. standing up from a chair) ends at the
    // nearest valid cell. A target off the floor stops at its valid cell.
    let [u, v] = this.at(P[0]);
    add(ua, va);
    if (this.idx(ua, va) !== P[0]) add(u, v);
    else { u = ua; v = va; }
    for (let i = 0; i < P.length - 1;) {
      const key = this.dr[P[i]];
      let end = i + 1;
      while (end + 1 < P.length && this.dr[P[end]] === key) end++;
      let best = i;
      for (let q = i + 1; q <= end; q++) {
        const [a, b] = this.at(P[q]);
        // A squeeze beside a chair stays local. Long shortcuts need full clearance.
        if (this.sees(u, v, a, b, 0, sq && q === i + 1, shut)) best = q;
        else if (q > best + 6) break;
      }
      if (best === i) {
        // A point within the first cell may need to move to the cell centre
        // before the first diagonal step is clear.
        [u, v] = this.at(P[i]); add(u, v);
        best = i + 1;
      }
      const [a, b] = this.at(P[best]);
      if (key) {
        const d = this.doors[key - 1];
        const before = d.ax === 0 ? u - d.u : v - d.v;
        const after = d.ax === 0 ? a - d.u : b - d.v;
        if ((before < 0) !== (after < 0)) {
          const s = len + Math.hypot(a - u, b - v) * before / (before - after);
          if (hops.at(-1)?.d !== d || s - hops.at(-1)!.s > .6) hops.push({ d, s });
        }
      }
      add(a, b);
      u = a; v = b; i = best;
    }
    if (this.idx(ub, vb) === P.at(-1)) add(ub, vb);
    return { pts, hops, len };
  }
  /** room on both sides of every piece of a way, for the corridor people walk in */
  widths(pts: ArrayLike<number>[]): number[] { const o: number[] = []; for (let i = 1; i < pts.length; i++) { const [u0, v0] = this.uv(pts[i - 1][0], pts[i - 1][2]), [u1, v1] = this.uv(pts[i][0], pts[i][2]), n = Math.max(1, Math.ceil(Math.hypot(u1 - u0, v1 - v0) / .2)); let m = 1; for (let q = 0; q <= n; q++) { const k = this.idx(u0 + (u1 - u0) * q / n, v0 + (v1 - v0) * q / n); m = Math.min(m, k < 0 ? .25 : Math.abs(this.clr[k])); } o.push(Math.max(.05, Math.min(.8, m - R * .75))); } return o; }
  // ---------------------------------------------------------------- places
  /** some free place in a room with space around; null when it is packed */
  stand(room: number, rnd: () => number, o: { clear?: number; ok?: (x: number, z: number) => boolean; tries?: number } = {}): [number, number] | null { const C = this.cells.get(room); if (!C?.length) return null; let b: [number, number] | null = null, bs = -1; for (let t = 0; t < (o.tries ?? 9); t++) { const k = C[Math.floor(rnd() * C.length) % C.length], c = this.clr[k]; const [u, v] = this.at(k), [x, z] = this.world(u, v); if (o.ok && !o.ok(x, z)) continue; const s = Math.min(c, o.clear ?? .5) + rnd() * .15; if (s > bs) { bs = s; b = [x, z]; } } return b; }
  /** outer doors of a unit (or of the house): where people come in */
  entries(unit = -1): FDoor[] {
    const list = this.doors.filter(d => d.out && !/^(balcony|garage|service)$/.test(d.role)
      && (unit < 0 || this.lay.rooms[d.a >= 0 ? d.a : d.b]?.unit === unit));
    // The first shop door can lead only to that shop. Prefer an actual lobby
    // for the building as a whole, preserving the unit's own entrance order.
    if (unit < 0 && list.length > 1) {
      const lobby = list.findIndex(d => d.role === 'main' && this.base(d.a >= 0 ? d.a : d.b) === 'lobby');
      if (lobby > 0) list.unshift(...list.splice(lobby, 1));
    }
    return list;
  }
  /** doors between a unit and the rest of the storey */
  gates(unit: number): FDoor[] { const R = this.lay.rooms; return this.doors.filter(d => { const a = d.a >= 0 ? R[d.a]?.unit ?? -1 : -9, b = d.b >= 0 ? R[d.b]?.unit ?? -1 : -9; return a !== b && (a === unit || b === unit) && d.role !== 'balcony' && d.role !== 'garage'; }); }
  /** point beside a door; side −1 = low side (room a), +1 = high side (room b) */
  beside(d: FDoor, side: number, dist = .6): [number, number] { const z = (d.t / 2 + dist) * side; return this.world(d.u + (d.ax === 0 ? z : 0), d.v + (d.ax === 0 ? 0 : z)); }
  /** outside in front of an outer door */ outside(d: FDoor, dist = .8): [number, number] { return this.beside(d, d.a < 0 ? -1 : 1, dist); } within(d: FDoor, dist = .6): [number, number] { return this.beside(d, d.a < 0 ? 1 : -1, dist); }
  /** live door object */ leaf(d: FDoor): any { return this.I.door?.(d.id) ?? null; }
  free1(s: FSpot): boolean { return !s.taken && (!s.by || s.by.dead); }
  /** stairs of the storey: feet of the way up, world points from this landing to the next one */
  climb(room?: number): number[][] | null { for (const p of this.L.parts ?? []) for (const s of p.o?.stairs ?? []) { const g = s.g; if (!g.up || room !== undefined && s.room !== room) continue; const sn = Math.sin(g.yaw), c = Math.cos(g.yaw), out: number[][] = []; const put = (x: number, z: number, y: number) => { const w = this.world(g.cu + x * c + z * sn, g.cv - x * sn + z * c); out.push([w[0], this.y + y, w[1]]); }; if (g.kind === 'spiral') { /* narrow houses: round the newel post, from the landing over +x, −z, −x back above the landing */ const hw = g.W / 2, hd = g.D / 2, ca = Math.atan2(hd, hw), half = Math.min(1, Math.max(.7, ca < .9 ? Math.PI / 2 - ca : .75)), a0 = Math.PI / 2 - half, sw = Math.PI * 2 - 2 * half, at = (a: number, y: number, q = .6) => { const x = Math.cos(a), z = Math.sin(a), k = Math.min(Math.abs(x) > 1e-6 ? hw / Math.abs(x) : 9, Math.abs(z) > 1e-6 ? hd / Math.abs(z) : 9, 1.05) * q; put(x * k, z * k, y); }; at(Math.PI / 2, 0, .62); for (let i = 0; i <= 10; i++) at(a0 - sw * i / 10, g.h * i / 10); at(Math.PI / 2, g.h, .62); return out; } const xr = (g.gap / 2 + g.W / 2) / 2; let y = 0, left = g.nR; put(xr, Math.min(g.D / 2 - .35, g.z0 + .45), 0); for (let t = 0; t < g.turns; t++) { const n1 = Math.ceil(left / ((g.turns - t) * 2)); left -= n1; const n2 = Math.ceil(left / ((g.turns - t) * 2 - 1)); left -= n2; const zl = g.z0 - (n1 - 1) * g.g, z2 = g.z0 - (n2 - 1) * g.g; put(xr, g.z0 + .12, y); put(xr, zl - .12, y + n1 * g.rh); y += n1 * g.rh; const zm = Math.max(-g.D / 2 + .38, Math.min(zl, z2) - .42); put(xr, zm, y); put(-xr, zm, y); put(-xr, z2 - .12, y); put(-xr, g.z0 + .12, y + n2 * g.rh); y += n2 * g.rh; } put(-xr, Math.min(g.D / 2 - .35, g.z0 + .45), y); return out; } return null; }
  seed(room: number): number { return hash32(this.lay.rooms[room]?.unit ?? 0, room, this.li * 31 + 7); }
}
void cl;
